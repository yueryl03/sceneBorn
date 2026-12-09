import { create } from "zustand";
import { sceneSchema, type Scene } from "./scene";

export const saveKey = "sceneborn.scene.v1";
type Studio = {
  scene: Scene | null;
  selected: string;
  past: Scene[];
  future: Scene[];
  saved: string;
  load: (scene: Scene, saved?: boolean) => void;
  select: (id: string) => void;
  commit: (scene: Scene) => void;
  undo: () => void;
  redo: () => void;
  save: () => void;
};
export const useStudio = create<Studio>((set, get) => ({
  scene: null,
  selected: "cottage",
  past: [],
  future: [],
  saved: "",
  load: (scene, saved = false) =>
    set({
      scene: sceneSchema.parse(scene),
      selected:
        scene.objects.find((o) => o.id === "cottage")?.id ??
        scene.objects[0]?.id ??
        "@scene",
      past: [],
      future: [],
      saved: saved ? JSON.stringify(scene) : "",
    }),
  select: (selected) => set({ selected }),
  commit: (next) => {
    const { scene, past } = get();
    const valid = sceneSchema.parse(next);
    if (scene && JSON.stringify(scene) !== JSON.stringify(valid))
      set({ scene: valid, past: [...past.slice(-59), scene], future: [] });
  },
  undo: () => {
    const { past, scene, future } = get();
    if (scene && past.length)
      set({
        scene: past.at(-1),
        past: past.slice(0, -1),
        future: [scene, ...future],
      });
  },
  redo: () => {
    const { past, scene, future } = get();
    if (scene && future.length)
      set({
        scene: future[0],
        past: [...past, scene],
        future: future.slice(1),
      });
  },
  save: () => {
    const { scene } = get();
    if (scene) {
      const saved = JSON.stringify(scene);
      localStorage.setItem(saveKey, saved);
      set({ saved });
    }
  },
}));
