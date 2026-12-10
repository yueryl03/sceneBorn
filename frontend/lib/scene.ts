import { z } from "zod";

export const behaviours = [
  "static",
  "sway",
  "float",
  "pulse",
  "collectible",
  "interactive",
  "player",
] as const;
export type Behaviour = (typeof behaviours)[number];
const number = z.number().finite();
const coord = number.min(-32768).max(32768);
const size = number.positive().max(8192);
const unit = number.min(0).max(1);
const id = z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/);
const name = z.string().trim().min(1).max(90);
const point = z.object({ x: coord, y: coord });
export const rect = z.object({ x: coord, y: coord, width: size, height: size });
const asset = z.object({
  id,
  name,
  url: z
    .string()
    .regex(
      /^\/world\/[a-z0-9_-]+\.png$|^\/api\/assets\/a-[a-f0-9]{64}$|^data:image\/png;base64,[A-Za-z0-9+/]+=*$/,
    ),
  width: size,
  height: size,
});
const objectSchema = z.object({
  id,
  name,
  assetId: id,
  type: z.enum(["structure", "vegetation", "prop", "character", "item"]),
  x: coord,
  y: coord,
  width: size,
  height: size,
  rotation: number.min(-360).max(360),
  scale: number.min(0.05).max(10),
  zIndex: z.number().int().min(1).max(1000),
  visible: z.boolean(),
  opacity: unit,
  anchor: z.object({ x: unit, y: unit }),
  parallax: number.min(0).max(2),
  collision: rect.extend({ enabled: z.boolean() }),
  behaviour: z.object({
    kind: z.enum(behaviours),
    amplitude: number.min(0).max(60),
    period: number.min(0.2).max(30),
    speed: number.min(10).max(600),
  }),
  interaction: z.object({
    text: z.string().max(300),
    radius: number.min(1).max(1000),
  }),
});
export const sceneSchema = z
  .object({
    id,
    version: z.literal(1),
    name,
    width: size,
    height: size,
    backgroundAsset: id,
    backgroundVisible: z.boolean(),
    assets: z.array(asset).min(1).max(100),
    spawn: point,
    walkable: rect,
    objects: z.array(objectSchema).max(100),
    settings: z.object({
      cameraZoom: number.min(1).max(3),
      pixelArt: z.boolean(),
    }),
    source: z.object({
      assetId: id,
      name,
      origin: z.enum(["sample", "upload", "nano-banana-3"]),
      width: size,
      height: size,
    }),
  })
  .superRefine((s, ctx) => {
    const ids = new Set(s.assets.map((a) => a.id));
    const problem = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      ids.size !== s.assets.length ||
      new Set(s.objects.map((o) => o.id)).size !== s.objects.length
    )
      problem("Duplicate identifiers");
    if (
      ![
        s.backgroundAsset,
        s.source.assetId,
        ...s.objects.map((o) => o.assetId),
      ].every((a) => ids.has(a))
    )
      problem("Missing asset reference");
    if (s.objects.filter((o) => o.behaviour.kind === "player").length > 1)
      problem("A scene supports one player");
    if (
      s.walkable.x < 0 ||
      s.walkable.y < 0 ||
      s.walkable.x + s.walkable.width > s.width ||
      s.walkable.y + s.walkable.height > s.height
    )
      problem("Walkable region must fit the canvas");
  });
export type Scene = z.infer<typeof sceneSchema>;
export type SceneObject = Scene["objects"][number];
export type Asset = Scene["assets"][number];
export type Rect = z.infer<typeof rect>;
export type Point = z.infer<typeof point>;
export type Art = {
  title: string;
  width: number;
  height: number;
  background: string;
  original: string;
  walkable: Rect;
  spawn: Point;
  objects: {
    id: string;
    name: string;
    asset: string;
    x: number;
    y: number;
    width: number;
    height: number;
    zIndex: number;
    collider?: Rect | null;
  }[];
};
export const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const sorted = (s: Scene) =>
  [...s.objects].sort((a, b) => a.zIndex - b.zIndex);
export const assetFor = (s: Scene, id: string) =>
  s.assets.find((a) => a.id === id)!;
export function compileSample(art: Art): Scene {
  const roles: Record<string, [SceneObject["type"], Behaviour]> = {
    pine: ["vegetation", "sway"],
    cottage: ["structure", "static"],
    player: ["character", "player"],
    sign: ["prop", "interactive"],
    crystal: ["item", "collectible"],
  };
  const assets: Asset[] = [
    {
      id: "background",
      name: "Landscape",
      url: art.background,
      width: art.width,
      height: art.height,
    },
    {
      id: "original",
      name: "Original illustration",
      url: art.original,
      width: art.width,
      height: art.height,
    },
  ];
  const objects = art.objects.map((o) => {
    const [type, kind] = roles[o.id];
    assets.push({
      id: o.id,
      name: o.name,
      url: o.asset,
      width: o.width,
      height: o.height,
    });
    return {
      id: o.id,
      name: o.name,
      assetId: o.id,
      type,
      x: o.x,
      y: o.y,
      width: o.width,
      height: o.height,
      rotation: 0,
      scale: 1,
      zIndex: Math.max(1, o.zIndex),
      visible: true,
      opacity: 1,
      anchor: { x: 0.5, y: 1 },
      parallax: 1,
      collision: {
        ...(o.collider ?? {
          x: o.width * 0.25,
          y: o.height * 0.8,
          width: o.width * 0.5,
          height: o.height * 0.2,
        }),
        enabled: kind === "player" || (!!o.collider && kind !== "collectible"),
      },
      behaviour: {
        kind,
        period: 3.5,
        amplitude: kind === "sway" ? 2 : 4,
        speed: 145,
      },
      interaction: {
        text:
          kind === "interactive"
            ? "Mosslight Hollow · Follow the trail to the old cottage."
            : "",
        radius: 100,
      },
    };
  });
  return sceneSchema.parse({
    id: "mosslight-hollow",
    name: art.title,
    version: 1,
    width: art.width,
    height: art.height,
    backgroundAsset: "background",
    backgroundVisible: true,
    assets,
    objects,
    spawn: art.spawn,
    walkable: art.walkable,
    settings: { cameraZoom: 1.15, pixelArt: true },
    source: {
      assetId: "original",
      name: art.title,
      origin: "sample",
      width: art.width,
      height: art.height,
    },
  });
}
// x/y locate the untransformed top left. Rotation and scale use the same pivot in CSS and Phaser.
export function transformPoint(o: SceneObject, p: Point): Point {
  const px = o.width * o.anchor.x,
    py = o.height * o.anchor.y;
  const dx = (p.x - px) * o.scale,
    dy = (p.y - py) * o.scale,
    r = (o.rotation * Math.PI) / 180;
  return {
    x: o.x + px + dx * Math.cos(r) - dy * Math.sin(r),
    y: o.y + py + dx * Math.sin(r) + dy * Math.cos(r),
  };
}
export function worldCollider(o: SceneObject): Rect {
  const c = o.collision;
  const corners = [
    { x: c.x, y: c.y },
    { x: c.x + c.width, y: c.y },
    { x: c.x, y: c.y + c.height },
    { x: c.x + c.width, y: c.y + c.height },
  ].map((p) => transformPoint(o, p));
  const xs = corners.map((p) => p.x),
    ys = corners.map((p) => p.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}
export function changeObject(
  scene: Scene,
  id: string,
  patch: Partial<SceneObject>,
): Scene {
  let objects = scene.objects.map((o) =>
    o.id === id ? { ...o, ...patch } : o,
  );
  if (patch.behaviour?.kind === "player")
    objects = objects.map((o) =>
      o.id !== id && o.behaviour.kind === "player"
        ? { ...o, behaviour: { ...o.behaviour, kind: "static" } }
        : o,
    );
  const player = objects.find(
    (o) => o.id === id && o.behaviour.kind === "player",
  );
  const before = scene.objects.find((o) => o.id === id);
  const pivotChanged =
    before &&
    player &&
    (before.behaviour.kind !== "player" ||
      before.x !== player.x ||
      before.y !== player.y ||
      before.width !== player.width ||
      before.height !== player.height ||
      before.rotation !== player.rotation ||
      before.scale !== player.scale ||
      before.anchor.x !== player.anchor.x ||
      before.anchor.y !== player.anchor.y);
  const spawn =
    player && pivotChanged
      ? transformPoint(player, { x: player.width / 2, y: player.height })
      : scene.spawn;
  return sceneSchema.parse({ ...scene, objects, spawn });
}
export function moveLayer(scene: Scene, id: string, target: string): Scene {
  const order = sorted(scene);
  const from = order.findIndex((o) => o.id === id),
    to = order.findIndex((o) => o.id === target);
  if (from < 0 || to < 0 || from === to) return scene;
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  return { ...scene, objects: order.map((o, i) => ({ ...o, zIndex: i + 1 })) };
}
