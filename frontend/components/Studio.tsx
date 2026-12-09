"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  Boxes,
  Check,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  GripVertical,
  Image as ImageIcon,
  Keyboard,
  Layers3,
  Mountain,
  Play,
  Redo2,
  Save,
  Search,
  Settings2,
  SlidersHorizontal,
  Undo2,
  Upload,
} from "lucide-react";
import {
  assetFor,
  changeObject,
  compileSample,
  moveLayer,
  sceneSchema,
  sorted,
  titleCase,
  type Scene,
} from "../lib/scene";
import { saveKey, useStudio } from "../lib/store";
import { exportWorld, importWorld } from "../lib/archive";
import art from "../public/world/art.json";
import { Brand, DemoTag, IconButton, Modal } from "./UI";
import { Inspector } from "./Inspector";
import { Stage } from "./Stage";
import { LayerReview } from "./Review";

export const sample = compileSample(art);
export function Studio() {
  const {
    scene,
    selected,
    past,
    future,
    saved,
    load,
    select,
    commit,
    save,
    undo,
    redo,
  } = useStudio();
  const [playing, setPlaying] = useState(false),
    [dialog, setDialog] = useState<"world" | "keys" | "review" | null>(null);
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState("");
  const [mobilePanel, setMobilePanel] = useState<
    "viewport" | "layers" | "inspector"
  >("viewport");
  const zipInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    try {
      const stored = localStorage.getItem(saveKey);
      if (stored && !params.has("sample"))
        load(sceneSchema.parse(JSON.parse(stored)), true);
      else load(sample);
    } catch {
      load(sample);
      setNotice("Saved scene could not be read. The original sample is open.");
    }
    const layer = params.get("layer");
    if (layer && sample.assets.some((a) => a.id === layer))
      select(layer === "background" ? "@background" : layer);
    setPlaying(params.get("play") === "1");
    if (params.has("review")) setDialog("review");
  }, [load, select]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 4500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const saveScene = useCallback(() => {
    try {
      save();
      // Sample launch options apply only until the user explicitly saves.
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
      setNotice("Scene saved in this browser.");
    } catch {
      setNotice(
        "Browser storage is full or unavailable. Export a ZIP to keep your scene.",
      );
    }
  }, [save]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dialog) return;
      const input =
        e.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!playing) saveScene();
      }
      if (input) return;
      if (!playing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        (e.shiftKey ? redo : undo)();
      }
      if (e.key === "Escape" && playing) setPlaying(false);
      if (e.key === "?") setDialog("keys");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dialog, playing, redo, saveScene, undo]);
  if (!scene)
    return (
      <main className="loading-screen">
        <Boxes /> Opening SceneBorn…
      </main>
    );
  const dirty = JSON.stringify(scene) !== saved;
  const openWorld = (s: Scene) => {
    if (scene) {
      commit(s);
      select(s.objects[0]?.id ?? "@scene");
    } else load(s);
    setPlaying(false);
    setDialog(null);
  };
  async function exportZip() {
    if (!scene) return;
    setBusy(true);
    try {
      const zip = await exportWorld(scene);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(zip);
      a.download =
        (scene.name.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-") || "world") +
        ".sceneborn.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setNotice("Scene archive exported.");
    } catch {
      setNotice("Export failed. Check that all scene assets are available.");
    } finally {
      setBusy(false);
    }
  }
  async function importZip(file: File) {
    setBusy(true);
    try {
      openWorld(await importWorld(file));
      setNotice("Scene archive imported.");
    } catch (e) {
      setNotice(
        e instanceof Error ? e.message : "Could not import this scene.",
      );
    } finally {
      setBusy(false);
    }
  }
  const obj = sorted(scene).reverse();
  const allLayers = [
    ...obj.map((o) => ({
      id: o.id,
      assetId: o.assetId,
      name: o.name,
      kind: titleCase(o.behaviour.kind),
      visible: o.visible,
    })),
    {
      id: "@background",
      assetId: scene.backgroundAsset,
      name: "Landscape",
      kind: "Background",
      visible: scene.backgroundVisible,
    },
  ];
  const selectLayer = (id: string) => {
    select(id);
    if (window.innerWidth < 760) setMobilePanel("inspector");
  };
  return (
    <div className="studio-shell">
      <header className="studio-top">
        <div className="studio-brand">
          <Brand />
          <i />
          <span>Scene studio</span>
        </div>
        <div className="top-actions">
          <DemoTag />
          <IconButton
            label="Keyboard shortcuts"
            icon={Keyboard}
            onClick={() => setDialog("keys")}
          />
        </div>
      </header>
      <nav className="studio-toolbar">
        <button className="world-switch" onClick={() => setDialog("world")}>
          <span>
            <Mountain size={19} />
          </span>
          <strong>{scene.name}</strong>
          <ChevronDown size={14} />
        </button>
        <div className="mode-switch">
          <button
            className={!playing ? "chosen" : ""}
            onClick={() => setPlaying(false)}
          >
            <SlidersHorizontal size={14} />
            Editor
          </button>
          <button
            className={playing ? "chosen play" : ""}
            onClick={() => setPlaying(true)}
          >
            <Play size={14} />
            Play
          </button>
        </div>
        <div className="toolbar-actions">
          <IconButton
            label="Undo"
            icon={Undo2}
            disabled={playing || !past.length}
            onClick={undo}
          />
          <IconButton
            label="Redo"
            icon={Redo2}
            disabled={playing || !future.length}
            onClick={redo}
          />
          <i />
          <button className="btn ghost" disabled={playing} onClick={saveScene}>
            <Save size={14} />
            Save
          </button>
          <button className="btn accent" disabled={busy} onClick={exportZip}>
            <Download size={14} />
            Export
          </button>
        </div>
      </nav>
      <div className="mobile-tabs">
        {(["viewport", "layers", "inspector"] as const).map((v) => (
          <button
            key={v}
            className={mobilePanel === v ? "on" : ""}
            onClick={() => setMobilePanel(v)}
          >
            {titleCase(v)}
          </button>
        ))}
      </div>
      <main className={"workspace mobile-" + mobilePanel}>
        <aside className="hierarchy panel">
          <div className="panel-heading">
            <span>
              <Layers3 size={16} />
              Scene hierarchy
            </span>
            <b>{allLayers.length}</b>
          </div>
          <div className="root-row">
            <ChevronDown size={13} />
            <Box size={15} />
            <button onClick={() => select("@scene")}>{scene.name}</button>
          </div>
          <div className="hierarchy-list">
            {allLayers.map((l) => (
              <div
                key={l.id}
                className={
                  "layer-row " +
                  (selected === l.id ? "selected " : "") +
                  (l.visible ? "" : "hidden-layer")
                }
                draggable={!playing && l.id !== "@background"}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", l.id)}
                onDragOver={(e) => {
                  if (!playing && l.id !== "@background") e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!playing)
                    commit(
                      moveLayer(
                        scene,
                        e.dataTransfer.getData("text/plain"),
                        l.id,
                      ),
                    );
                }}
              >
                <GripVertical size={12} className="grip" />
                <button
                  className="layer-select"
                  aria-label={"Select " + l.name}
                  onClick={() => selectLayer(l.id)}
                >
                  <span className="layer-thumb">
                    <img src={assetFor(scene, l.assetId).url} alt="" />
                  </span>
                  <span>{l.name}</span>
                </button>
                <IconButton
                  label={(l.visible ? "Hide " : "Show ") + l.name}
                  icon={l.visible ? Eye : EyeOff}
                  disabled={playing}
                  onClick={() =>
                    commit(
                      l.id === "@background"
                        ? { ...scene, backgroundVisible: !l.visible }
                        : changeObject(scene, l.id, { visible: !l.visible }),
                    )
                  }
                />
              </div>
            ))}
          </div>
          <button
            className={"scene-settings " + (selected === "@scene" ? "on" : "")}
            onClick={() => selectLayer("@scene")}
          >
            <Settings2 size={15} />
            Scene settings
          </button>
          <div className="source-panel">
            <h3>
              <ImageIcon size={14} />
              Source image
            </h3>
            <img
              src={assetFor(scene, scene.source.assetId).url}
              alt="Source illustration thumbnail"
            />
            <strong>{scene.source.name}</strong>
            <small>
              {scene.width} × {scene.height} · Original sample
            </small>
            <button
              className="text-btn"
              disabled={playing}
              onClick={() => setDialog("review")}
            >
              <Layers3 size={14} />
              Review sample layers
            </button>
          </div>
        </aside>
        <div className="center-column">
          <Stage scene={scene} playing={playing} />
          <section className="asset-dock panel">
            <div className="panel-heading">
              <span>
                <FolderOpen size={16} />
                Asset library
              </span>
              <label className="asset-filter">
                <Search size={13} />
                <input
                  aria-label="Filter assets"
                  placeholder="Filter assets"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              </label>
            </div>
            <div className="asset-strip">
              {scene.assets
                .filter(
                  (a) =>
                    a.id !== scene.source.assetId &&
                    a.name.toLowerCase().includes(filter.toLowerCase()),
                )
                .map((a) => (
                  <button
                    key={a.id}
                    className={
                      "asset-tile " +
                      ((scene.objects.find((o) => o.id === selected)?.assetId ??
                        (selected === "@background"
                          ? scene.backgroundAsset
                          : "")) === a.id
                        ? "selected"
                        : "")
                    }
                    onClick={() => {
                      const match = scene.objects.find(
                        (o) => o.assetId === a.id,
                      );
                      if (match || a.id === scene.backgroundAsset)
                        selectLayer(match?.id ?? "@background");
                      else
                        setNotice(
                          a.name + " is available in the sample layer review.",
                        );
                    }}
                  >
                    <span className="tile-image">
                      <img src={a.url} alt="" />
                    </span>
                    <span>{a.name}</span>
                  </button>
                ))}
              {!scene.assets.some(
                (a) =>
                  a.id !== scene.source.assetId &&
                  a.name.toLowerCase().includes(filter.toLowerCase()),
              ) && <p>No matching assets.</p>}
            </div>
          </section>
        </div>
        <Inspector scene={scene} disabled={playing} />
      </main>
      <footer className="studio-status">
        <span>
          <i />
          {playing ? "Runtime active" : "Editor ready"}
        </span>
        <span>
          {scene.width} × {scene.height} px <b>·</b> {allLayers.length} layers
        </span>
        <span>
          {saved && !dirty ? (
            <>
              <Check size={12} />
              Saved locally
            </>
          ) : past.length || saved ? (
            "Unsaved changes"
          ) : (
            "Original sample"
          )}
        </span>
      </footer>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <input
        ref={zipInput}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label="Scene ZIP file"
        accept=".zip"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importZip(f);
          e.target.value = "";
        }}
      />
      {dialog === "world" && (
        <Modal title="Scene workspace" close={() => setDialog(null)}>
          <div className="world-preview">
            <img
              src={sample.assets.find((a) => a.id === "original")!.url}
              alt="Mosslight Hollow"
            />
            <h3>Mosslight Hollow</h3>
            <p>Original sample world · 6 layers</p>
          </div>
          <div className="dialog-actions">
            <button className="btn accent" onClick={() => setDialog("review")}>
              <Layers3 size={15} />
              Review sample layers
            </button>
            <button
              className="btn ghost"
              disabled={busy}
              onClick={() => zipInput.current?.click()}
            >
              <Upload size={15} />
              Import scene ZIP
            </button>
          </div>
        </Modal>
      )}
      {dialog === "review" && (
        <LayerReview
          sample={sample}
          close={() => setDialog(null)}
          apply={openWorld}
        />
      )}
      {dialog === "keys" && (
        <Modal title="Keyboard shortcuts" close={() => setDialog(null)}>
          <div className="shortcut-list">
            {[
              ["Move player", "W A S D / arrows"],
              ["Interact", "E"],
              ["Leave Play Mode", "Esc"],
              ["Select tool", "V"],
              ["Pan tool", "H"],
              ["Fit viewport", "F"],
              ["Save scene", "⌘ / Ctrl S"],
              ["Undo", "⌘ / Ctrl Z"],
              ["Redo", "⌘ / Ctrl ⇧ Z"],
            ].map(([t, k]) => (
              <div key={t}>
                <span>{t}</span>
                <kbd>{k}</kbd>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
