import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { sceneSchema, type Scene } from "./scene";
export async function exportWorld(scene: Scene) {
  const files: Record<string, Uint8Array> = {};
  const assets = await Promise.all(
    scene.assets.map(async (a) => {
      const response = await fetch(a.url);
      if (!response.ok) throw Error("Could not read " + a.name);
      const url = "assets/" + a.id + ".png";
      files[url] = new Uint8Array(await response.arrayBuffer());
      return { ...a, url };
    }),
  );
  files["scene.json"] = strToU8(JSON.stringify({ ...scene, assets }, null, 2));
  files["assets.json"] = strToU8(JSON.stringify(assets, null, 2));
  files["behaviours.json"] = strToU8(
    JSON.stringify(
      scene.objects.map(({ id, behaviour, interaction }) => ({
        id,
        behaviour,
        interaction,
      })),
      null,
      2,
    ),
  );
  return new Blob([new Uint8Array(zipSync(files, { level: 1 })).buffer], {
    type: "application/zip",
  });
}
export async function importWorld(file: File): Promise<Scene> {
  if (file.size > 12 * 1024 * 1024) throw Error("The archive exceeds 12 MB.");
  let total = 0,
    count = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(f) {
      total += f.originalSize;
      if (
        ++count > 104 ||
        total > 24 * 1024 * 1024 ||
        f.originalSize > 8 * 1024 * 1024
      )
        throw Error("Archive contents exceed the size limit.");
      return (
        f.name === "scene.json" ||
        /^assets\/[a-z][a-z0-9_-]{0,79}\.png$/.test(f.name)
      );
    },
  });
  if (!files["scene.json"]) throw Error("Missing scene.json.");
  const raw = JSON.parse(strFromU8(files["scene.json"]));
  if (!Array.isArray(raw.assets) || raw.assets.length > 100)
    throw Error("Invalid asset list.");
  for (const a of raw.assets) {
    const data = files["assets/" + a.id + ".png"];
    if (
      a.url !== "assets/" + a.id + ".png" ||
      !data ||
      data.length < 24 ||
      data[0] !== 137 ||
      strFromU8(data.slice(1, 4)) !== "PNG"
    )
      throw Error("Missing or invalid PNG asset.");
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (
      view.getUint32(16) !== a.width ||
      view.getUint32(20) !== a.height ||
      a.width * a.height > 16777216
    )
      throw Error("Invalid PNG dimensions.");
    const blob = new Blob([new Uint8Array(data).buffer], { type: "image/png" });
    const bitmap = await createImageBitmap(blob);
    bitmap.close();
    a.url = await new Promise<string>((yes, no) => {
      const reader = new FileReader();
      reader.onload = () => yes(String(reader.result));
      reader.onerror = no;
      reader.readAsDataURL(blob);
    });
  }
  return sceneSchema.parse(raw);
}
