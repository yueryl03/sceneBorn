import * as Phaser from "phaser";
import {
  assetFor,
  sorted,
  transformPoint,
  worldCollider,
  type Scene,
  type SceneObject,
} from "./scene";

export type PlayState = {
  ready: boolean;
  x: number;
  y: number;
  inventory: number;
  nearby: string;
  message: string;
  error: string;
};
export const initialPlay: PlayState = {
  ready: false,
  x: 0,
  y: 0,
  inventory: 0,
  nearby: "",
  message: "",
  error: "",
};
export function startGame(
  parent: HTMLElement,
  graph: Scene,
  report: (state: PlayState) => void,
) {
  const scene = structuredClone(graph);
  class World extends Phaser.Scene {
    private actor?: Phaser.Physics.Arcade.Image;
    private avatar?: Phaser.GameObjects.Image;
    private player?: SceneObject;
    private controls!: Record<string, Phaser.Input.Keyboard.Key>;
    private targets: {
      object: SceneObject;
      sprite: Phaser.GameObjects.Image;
    }[] = [];
    private avatarOffset = { x: 0, y: 0 };
    private state = { ...initialPlay };
    private lastReport = 0;
    private messageUntil = 0;
    private interactPressed = false;
    preload() {
      this.load.on("loaderror", () => {
        this.state.error = "A scene asset could not be loaded.";
        report({ ...this.state });
      });
      for (const asset of scene.assets.filter(
        (a) =>
          a.id !== scene.source.assetId ||
          scene.objects.some((o) => o.assetId === a.id) ||
          scene.backgroundAsset === a.id,
      ))
        this.load.image(asset.id, asset.url);
    }
    create() {
      if (this.state.error) return;
      const region = scene.walkable;
      this.physics.world.setBounds(
        region.x,
        region.y,
        region.width,
        region.height,
      );
      this.cameras.main.setBounds(0, 0, scene.width, scene.height);
      if (scene.backgroundVisible)
        this.add
          .image(0, 0, scene.backgroundAsset)
          .setOrigin(0)
          .setDisplaySize(scene.width, scene.height);
      const obstacles: Phaser.Physics.Arcade.Image[] = [];
      for (const o of sorted(scene).filter((o) => o.visible)) {
        const px = o.x + o.width * o.anchor.x,
          py = o.y + o.height * o.anchor.y;
        const sprite = this.add
          .image(px, py, assetFor(scene, o.assetId).id)
          .setOrigin(o.anchor.x, o.anchor.y)
          .setDisplaySize(o.width * o.scale, o.height * o.scale)
          .setAngle(o.rotation)
          .setDepth(o.zIndex)
          .setAlpha(o.opacity)
          .setScrollFactor(o.parallax);
        const { kind, amplitude, period } = o.behaviour;
        const tween = {
          targets: sprite,
          duration: period * 500,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        };
        if (kind === "sway")
          this.tweens.add({
            ...tween,
            angle: { from: o.rotation - amplitude, to: o.rotation + amplitude },
          });
        if (kind === "float")
          this.tweens.add({
            ...tween,
            y: { from: py - amplitude, to: py + amplitude },
          });
        if (kind === "pulse")
          this.tweens.add({
            ...tween,
            scaleX: sprite.scaleX * (1 + amplitude / 100),
            scaleY: sprite.scaleY * (1 + amplitude / 100),
          });
        if (kind === "interactive" || kind === "collectible")
          this.targets.push({ object: o, sprite });
        const c = worldCollider(o);
        if (kind === "player") {
          this.player = o;
          const feet = transformPoint(o, { x: o.width / 2, y: o.height });
          const offsetX = scene.spawn.x - feet.x,
            offsetY = scene.spawn.y - feet.y;
          const bodyRect = o.collision.enabled
            ? c
            : { x: feet.x - 5, y: feet.y - 6, width: 10, height: 6 };
          const actor = this.physics.add.image(
            bodyRect.x + bodyRect.width / 2 + offsetX,
            bodyRect.y + bodyRect.height / 2 + offsetY,
            "__WHITE",
          );
          actor
            .setVisible(false)
            .setDisplaySize(bodyRect.width, bodyRect.height)
            .setCollideWorldBounds(true);
          this.actor = actor;
          this.avatar = sprite;
          this.avatarOffset = {
            x: px + offsetX - actor.x,
            y: py + offsetY - actor.y,
          };
          sprite.setPosition(
            actor.x + this.avatarOffset.x,
            actor.y + this.avatarOffset.y,
          );
          continue;
        }
        if (o.collision.enabled) {
          const body = this.physics.add.staticImage(
            c.x + c.width / 2,
            c.y + c.height / 2,
            "__WHITE",
          );
          body
            .setDisplaySize(c.width, c.height)
            .refreshBody()
            .setVisible(false);
          obstacles.push(body);
        }
      }
      if (this.actor) {
        const actor = this.actor;
        if (this.player!.collision.enabled)
          for (const body of obstacles) this.physics.add.collider(actor, body);
        this.cameras.main
          .setZoom(scene.settings.cameraZoom)
          .startFollow(actor, true, 0.18, 0.18);
      }
      const keyboard = this.input.keyboard!;
      this.controls = keyboard.addKeys(
        "W,A,S,D,UP,DOWN,LEFT,RIGHT,E",
        false,
      ) as Record<string, Phaser.Input.Keyboard.Key>;
      this.controls.E.on("down", () => {
        this.interactPressed = true;
      });
      this.input.on("pointerdown", () => this.game.canvas.focus());
      this.game.canvas.tabIndex = 0;
      this.game.canvas.setAttribute("aria-label", "Playable world");
      this.state.ready = true;
      if (!this.player)
        this.state.message = "Assign Player to a visible object to explore.";
      this.publish();
    }
    publish() {
      if (this.actor) {
        this.state.x = Math.round(this.actor.x);
        this.state.y = Math.round(this.actor.y);
      }
      report({ ...this.state });
    }
    update(time: number) {
      if (!this.actor || !this.avatar || !this.player) return;
      const k = this.controls;
      const dx =
        Number(k.D.isDown || k.RIGHT.isDown) -
        Number(k.A.isDown || k.LEFT.isDown);
      const dy =
        Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown);
      const velocity = new Phaser.Math.Vector2(dx, dy)
        .normalize()
        .scale(this.player.behaviour.speed);
      this.actor.setVelocity(velocity.x, velocity.y);
      const bob = dx || dy ? Math.sin(time / 85) * 1.7 : 0;
      this.avatar.setPosition(
        this.actor.x + this.avatarOffset.x,
        this.actor.y + this.avatarOffset.y + bob,
      );
      let closest: SceneObject | undefined,
        nearest = Infinity;
      for (const { object: o, sprite } of this.targets) {
        if (!sprite.active) continue;
        const p = transformPoint(o, { x: o.width / 2, y: o.height * 0.8 });
        const dist = Phaser.Math.Distance.Between(
          this.actor.x,
          this.actor.y,
          p.x,
          p.y,
        );
        if (
          o.behaviour.kind === "collectible" &&
          dist < Math.max(18, Math.min(o.width, o.height) * o.scale * 0.45)
        ) {
          sprite.destroy();
          this.state.inventory++;
          this.state.message = "Collected " + o.name;
          this.messageUntil = time + 2500;
        }
        if (
          o.behaviour.kind === "interactive" &&
          dist < o.interaction.radius &&
          dist < nearest
        ) {
          closest = o;
          nearest = dist;
        }
      }
      this.state.nearby = closest?.name ?? "";
      if (this.interactPressed && closest) {
        this.state.message = closest.interaction.text || closest.name;
        this.messageUntil = time + 4500;
      }
      this.interactPressed = false;
      if (time > this.messageUntil) this.state.message = "";
      if (time - this.lastReport >= 75) {
        this.publish();
        this.lastReport = time;
      }
    }
  }
  return new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: scene.width,
    height: scene.height,
    backgroundColor: "#1b2022",
    pixelArt: scene.settings.pixelArt,
    antialias: !scene.settings.pixelArt,
    audio: { noAudio: true },
    banner: false,
    physics: { default: "arcade", arcade: { gravity: { x: 0, y: 0 } } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: World,
  });
}
