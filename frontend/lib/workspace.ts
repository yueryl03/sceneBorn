import { sceneSchema, type Scene, type SceneObject, type Asset } from "./scene";
export type Mode = {
  mode: "demo" | "live";
  projectConfigured: boolean;
  model: string;
  budget: number;
};
export type Summary = {
  id: string;
  name: string;
  preview: string;
  origin: string;
  updated: number;
  layers: number;
  revision: number;
};
export type Saved = { scene: Scene; revision: number };
export type Layer = {
  asset: Asset;
  rawId: string;
  x: number;
  y: number;
  opaque: boolean;
  canvasWidth: number;
  canvasHeight: number;
};
export type Job = {
  id: string;
  state: "queued" | "running" | "completed" | "failed" | "interrupted";
  result: { layers: Layer[]; warnings: string[] } | null;
  error: string | null;
  latency: number | null;
  count: number;
  estimatedOutputUsd: number | null;
};
export type Options = {
  sourceId: string;
  objects: string[];
  resolution: "1K" | "2K";
  thinking: "HIGH" | "MEDIUM";
};
export type Quote = {
  key: string;
  cached: boolean;
  outputUsd: number;
  reserveUsd: number;
  model: string;
};
export type ChosenLayer = {
  asset: Asset;
  name: string;
  x: number;
  y: number;
  player: boolean;
};
export const activeKey = "sceneborn.active.v2";
export const freshId = () => "s-" + crypto.randomUUID();
export const thumbnail = (asset: Asset) =>
  asset.url.startsWith("/api/assets/")
    ? asset.url + "?thumbnail=true"
    : asset.url;
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { "x-sceneborn-request": "studio" };
  let body: BodyInit | undefined;
  if (data instanceof FormData) body = data;
  else if (data !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(data);
  }
  const response = await fetch("/api/" + path, {
    method,
    headers,
    body,
    cache: "no-store",
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const detail = error?.detail;
    throw new ApiError(
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((v: { msg: string }) => v.msg).join(". ")
          : "Request failed (" + response.status + ").",
      response.status,
    );
  }
  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}
export async function persist(scene: Scene, revision: number | null) {
  const result = await (revision === null
    ? api<Saved>("scenes", "POST", scene)
    : api<Saved>("scenes/" + scene.id, "PATCH", { scene, revision }));
  return { ...result, scene: sceneSchema.parse(result.scene) };
}
export function fromLayers(
  name: string,
  source: Asset,
  background: Asset,
  layers: ChosenLayer[],
  origin: "upload" | "nano-banana-3",
  traveler: SceneObject | null,
  travelerAsset: Asset,
) {
  const width = background.width,
    height = background.height;
  const assets: Asset[] = [
    { ...source, id: "source" },
    { ...background, id: "backdrop", name: "Background" },
  ];
  const objects: SceneObject[] = layers.map((l, i) => {
    const id = "layer-" + (i + 1),
      w = l.asset.width,
      h = l.asset.height;
    assets.push({ ...l.asset, id, name: l.name });
    return {
      id,
      assetId: id,
      name: l.name,
      type: l.player ? "character" : "prop",
      x: l.x,
      y: l.y,
      width: w,
      height: h,
      scale: 1,
      rotation: 0,
      zIndex: i + 1,
      visible: true,
      opacity: 1,
      anchor: { x: 0.5, y: 1 },
      parallax: 1,
      collision: {
        enabled: l.player,
        x: w * 0.25,
        y: h * 0.8,
        width: w * 0.5,
        height: h * 0.2,
      },
      behaviour: {
        kind: l.player ? "player" : "static",
        speed: 145,
        amplitude: 3,
        period: 3,
      },
      interaction: { radius: 100, text: "" },
    };
  });
  if (traveler) {
    const scale = Math.max(
      0.05,
      Math.min(
        1,
        (height * 0.15) / traveler.height,
        (width * 0.12) / traveler.width,
      ),
    );
    assets.push({ ...travelerAsset, id: "demo-traveler" });
    objects.push({
      ...traveler,
      id: "demo-traveler",
      assetId: "demo-traveler",
      name: "Demo traveler",
      x: width * 0.5 - traveler.width / 2,
      y: height * 0.75 - traveler.height,
      scale,
      zIndex: objects.length + 1,
    });
  }
  const player = objects.find((o) => o.behaviour.kind === "player");
  return sceneSchema.parse({
    id: freshId(),
    version: 1,
    name,
    width,
    height,
    backgroundAsset: "backdrop",
    backgroundVisible: true,
    assets,
    objects,
    spawn: player
      ? { x: player.x + player.width / 2, y: player.y + player.height }
      : { x: width / 2, y: height * 0.75 },
    walkable: { x: 0, y: 0, width, height },
    settings: { cameraZoom: 1, pixelArt: false },
    source: {
      assetId: "source",
      name: source.name,
      origin,
      width: source.width,
      height: source.height,
    },
  });
}
