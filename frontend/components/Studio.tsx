"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  Boxes,
  ImagePlus,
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
import { UploadScene } from "./UploadScene";
import { SceneLibrary } from "./SceneLibrary";
import {
  activeKey,
  api,
  ApiError,
  freshId,
  persist,
  thumbnail,
  type Mode,
  type Saved,
} from "../lib/workspace";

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
    markSaved,
    undo,
    redo,
  } = useStudio();
  const [playing, setPlaying] = useState(false),
    [dialog, setDialog] = useState<
      "world" | "keys" | "review" | "upload" | null
    >(null);
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState("");
  const [mobilePanel, setMobilePanel] = useState<
    "viewport" | "layers" | "inspector"
  >("viewport");
  const zipInput = useRef<HTMLInputElement>(null);
  const revision = useRef<number | null>(null),
    saving = useRef(false);
  const [mode, setMode] = useState<Mode | null>(null),
    [startupError, setStartupError] = useState("");
  function remember(id: string) {
    localStorage.setItem(activeKey, id);
    window.history.replaceState(
      window.history.state,
      "",
      "/studio?scene=" + encodeURIComponent(id),
    );
  }
  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      const params = new URLSearchParams(window.location.search);
      try {
        const connection = await api<Mode>("mode");
        if (cancelled) return;
        setMode(connection);
        const legacy = localStorage.getItem(saveKey);
        let old: Scene | undefined;
        if (legacy) {
          try {
            old = sceneSchema.parse(JSON.parse(legacy));
          } catch {
            setNotice(
              "Could not import the previous browser save. It is still stored in this browser.",
            );
          }
        }
        if (legacy && old) {
          const digest = await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(legacy),
          );
          old.id =
            "s-legacy-" +
            Array.from(new Uint8Array(digest), (b) =>
              b.toString(16).padStart(2, "0"),
            ).join("");
          try {
            await persist(old, null);
          } catch (e) {
            if (!(e instanceof ApiError && e.status === 409)) throw e;
          }
          if (cancelled) return;
          if (!localStorage.getItem(activeKey))
            localStorage.setItem(activeKey, old.id);
          localStorage.removeItem(saveKey);
        }
        const id = params.get("scene") || localStorage.getItem(activeKey);
        if (id && !params.has("sample")) {
          const record = await api<Saved>("scenes/" + encodeURIComponent(id));
          if (cancelled) return;
          revision.current = record.revision;
          load(record.scene, true);
        } else {
          revision.current = null;
          load({ ...sample, id: freshId() });
        }
        const layer = params.get("layer");
        if (layer && sample.assets.some((a) => a.id === layer))
          select(layer === "background" ? "@background" : layer);
        setPlaying(params.get("play") === "1");
        if (params.has("upload")) setDialog("upload");
        else if (params.has("library")) setDialog("world");
        else if (params.has("review")) setDialog("review");
      } catch (e) {
        if (!cancelled)
          setStartupError(
            e instanceof Error ? e.message : "Cannot open workspace.",
          );
      }
    }
    void initialize();
    return () => {
      cancelled = true;
    };
  }, [load, select]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 4500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const saveScene = useCallback(async () => {
    const snapshot = useStudio.getState().scene;
    if (!snapshot || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const record = await persist(snapshot, revision.current);
      if (useStudio.getState().scene?.id === snapshot.id) {
        revision.current = record.revision;
        markSaved(snapshot);
        remember(snapshot.id);
        setNotice("Saved to the scene library.");
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Save failed.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, [markSaved]);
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
  if (startupError)
    return (
      <main className="loading-screen">
        <div>
          <h2>Could not open workspace</h2>
          <p role="alert">{startupError}</p>
          <button className="btn ghost" onClick={() => location.reload()}>
            Retry
          </button>{" "}
          <a className="btn ghost" href="/studio?sample=1&library=1">
            Open library with sample
          </a>
        </div>
      </main>
    );
  if (!scene)
    return (
      <main className="loading-screen">
        <Boxes /> Opening SceneBorn…
      </main>
    );
  const dirty = JSON.stringify(scene) !== saved;
  function mayLeave() {
    return (
      !dirty ||
      (!saved && !past.length) ||
      window.confirm("Leave the current scene and discard its unsaved edits?")
    );
  }
  function openSaved(record: Saved, check = true) {
    if (check && !mayLeave()) return;
    revision.current = record.revision;
    load(record.scene, true);
    remember(record.scene.id);
    setPlaying(false);
    setDialog(null);
    setMobilePanel("viewport");
  }
  function openWorld(graph: Scene) {
    if (!mayLeave()) return;
    revision.current = null;
    load({ ...graph, id: freshId() });
    setPlaying(false);
    setDialog(null);
    setMobilePanel("viewport");
    window.history.replaceState(window.history.state, "", "/studio");
  }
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
      name: assetFor(scene, scene.backgroundAsset).name,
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
          <button
            className="btn ghost workspace-nav"
            disabled={busy}
            onClick={() => setDialog("world")}
          >
            <FolderOpen size={14} />
            Scene library
          </button>
          <button
            className="btn accent workspace-nav"
            disabled={busy}
            onClick={() => setDialog("upload")}
          >
            <ImagePlus size={14} />
            Upload image
          </button>
          <DemoTag label={mode?.mode === "live" ? "Live mode" : "Demo mode"} />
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
          <button
            className="btn ghost"
            disabled={playing || busy}
            onClick={saveScene}
          >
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
                    <img src={thumbnail(assetFor(scene, l.assetId))} alt="" />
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
              src={thumbnail(assetFor(scene, scene.source.assetId))}
              alt="Source illustration thumbnail"
            />
            <strong>{scene.source.name}</strong>
            <small>
              {scene.source.width} × {scene.source.height} ·{" "}
              {scene.source.origin === "sample"
                ? "Original sample"
                : scene.source.origin === "upload"
                  ? "Uploaded image"
                  : "Nano Banana 3"}
            </small>
            {scene.source.origin === "sample" && (
              <button
                className="text-btn"
                disabled={playing}
                onClick={() => setDialog("review")}
              >
                <Layers3 size={14} />
                Review sample layers
              </button>
            )}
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
                      <img src={thumbnail(a)} alt="" />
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
          ) : scene.source.origin === "sample" ? (
            "Original sample"
          ) : (
            "Unsaved scene"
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
        <SceneLibrary
          current={scene}
          close={() => setDialog(null)}
          open={openSaved}
          upload={() => setDialog("upload")}
          review={() => setDialog("review")}
          importZip={() => zipInput.current?.click()}
          removed={(id) => {
            if (id === localStorage.getItem(activeKey))
              localStorage.removeItem(activeKey);
            if (id === scene.id) {
              revision.current = null;
              load({ ...sample, id: freshId() });
              setPlaying(false);
              window.history.replaceState(window.history.state, "", "/studio");
            }
          }}
        />
      )}
      {dialog === "upload" && (
        <UploadScene
          sample={sample}
          close={() => setDialog(null)}
          mayLeave={mayLeave}
          open={(record) => {
            openSaved(record, false);
            setNotice("Scene created in your library.");
          }}
        />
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
