import { beforeEach, describe, expect, it } from "vitest";
import art from "../public/world/art.json";
import {
  changeObject,
  compileSample,
  moveLayer,
  sceneSchema,
  sorted,
  worldCollider,
  type Scene,
} from "../lib/scene";
import { useStudio } from "../lib/store";

const get = useStudio.getState;
let scene: Scene;
beforeEach(() => {
  scene = compileSample(art);
  get().load(scene);
});
describe("versioned scene compiler", () => {
  it("preserves each crop's top-left coordinates and source size", () => {
    for (const o of scene.objects) {
      const original = art.objects.find((a) => a.id === o.id)!;
      expect([o.x, o.y, o.width, o.height]).toEqual([
        original.x,
        original.y,
        original.width,
        original.height,
      ]);
    }
  });
  it("round trips every field through JSON", () =>
    expect(sceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(
      scene,
    ));
  it.each(["script", "constructor", "unknown"])(
    "rejects unregistered behaviour %s",
    (kind) => {
      expect(
        sceneSchema.safeParse({
          ...scene,
          objects: [
            {
              ...scene.objects[0],
              behaviour: { ...scene.objects[0].behaviour, kind },
            },
          ],
        }).success,
      ).toBe(false);
    },
  );
  it("rejects a missing reference, external URL or duplicate ID", () => {
    expect(
      sceneSchema.safeParse({ ...scene, backgroundAsset: "lost" }).success,
    ).toBe(false);
    expect(
      sceneSchema.safeParse({
        ...scene,
        assets: scene.assets.map((a) => ({
          ...a,
          url: "https://invalid.example/image.png",
        })),
      }).success,
    ).toBe(false);
    expect(
      sceneSchema.safeParse({
        ...scene,
        objects: [...scene.objects, scene.objects[0]],
      }).success,
    ).toBe(false);
  });
  it("rotates and scales a collider around the object anchor", () => {
    const o = {
      ...scene.objects[0],
      x: 100,
      y: 50,
      width: 40,
      height: 20,
      scale: 2,
      rotation: 90,
      anchor: { x: 0, y: 0 },
      collision: { enabled: true, x: 0, y: 0, width: 10, height: 5 },
    };
    expect(worldCollider(o)).toEqual({ x: 90, y: 50, width: 10, height: 20 });
  });
  it("keeps one player and positions its spawn at its feet", () => {
    const cottage = scene.objects[0];
    const next = changeObject(scene, cottage.id, {
      behaviour: { ...cottage.behaviour, kind: "player" },
    });
    expect(
      next.objects
        .filter((o) => o.behaviour.kind === "player")
        .map((o) => o.id),
    ).toEqual(["cottage"]);
    expect(next.spawn).toEqual({
      x: cottage.x + cottage.width / 2,
      y: cottage.y + cottage.height,
    });
    expect(scene.objects.find((o) => o.id === "player")!.behaviour.kind).toBe(
      "player",
    );
  });
  it("reorders layers with unique back-to-front depths", () => {
    const next = moveLayer(scene, "cottage", "player");
    expect(sorted(next).at(-1)?.id).toBe("cottage");
    expect(new Set(next.objects.map((o) => o.zIndex)).size).toBe(
      scene.objects.length,
    );
  });
  it("rejects walkable areas outside the canvas", () =>
    expect(
      sceneSchema.safeParse({
        ...scene,
        walkable: { ...scene.walkable, width: 2000 },
      }).success,
    ).toBe(false));
});
describe("undoable editing", () => {
  it("restores an object and discards the redo branch after another edit", () => {
    get().commit(changeObject(scene, "cottage", { x: 62 }));
    get().undo();
    expect(get().scene).toEqual(scene);
    get().redo();
    expect(get().scene?.objects[0].x).toBe(62);
    get().undo();
    get().commit(changeObject(scene, "cottage", { x: 44 }));
    expect(get().future).toHaveLength(0);
  });
  it("ignores unchanged commits", () => {
    get().commit(scene);
    expect(get().past).toHaveLength(0);
  });
});
