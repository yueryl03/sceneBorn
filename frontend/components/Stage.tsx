"use client";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointer,
} from "react";
import {
  BoxSelect,
  Expand,
  Grid2X2,
  Hand,
  Image as ImageIcon,
  Layers3,
  Minus,
  MousePointer2,
  Plus,
  RotateCw,
  Scan,
} from "lucide-react";
import {
  assetFor,
  changeObject,
  sorted,
  worldCollider,
  type Point,
  type Scene,
  type SceneObject,
} from "../lib/scene";
import { useStudio } from "../lib/store";
import { ControlHint, IconButton } from "./UI";
import { Player } from "./Player";
import { StudioLayerStack } from "./LayerStack";

type Gesture = {
  pointerId: number;
  kind: "move" | "resize" | "rotate" | "pan";
  start: Point;
  object?: SceneObject;
  pan: Point;
  pivot: Point;
};
export function Stage({ scene, playing }: { scene: Scene; playing: boolean }) {
  const { selected, select, commit } = useStudio();
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const stage = useRef<HTMLDivElement>(null),
    frame = useRef<HTMLElement>(null);
  const [fit, setFit] = useState(0.6),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 });
  const [editorTool, setTool] = useState<"move" | "pan">("move"),
    [grid, setGrid] = useState(false),
    [colliders, setColliders] = useState(false);
  const [stackOpen, setStackOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("view") === "layers",
  );
  const [source, setSource] = useState(false),
    [draft, setDraft] = useState<SceneObject | null>(null),
    [notice, setNotice] = useState("");
  const tool = stackOpen ? "move" : editorTool;
  const gesture = useRef<Gesture | null>(null),
    latest = useRef<SceneObject | null>(null);
  useEffect(() => {
    if (!area) return;
    const observer = new ResizeObserver(([{ contentRect: r }]) => {
      const pad = stackOpen ? 0 : r.width < 500 ? 24 : 56;
      setFit(
        Math.max(
          0.05,
          Math.min(
            (r.width - pad) / scene.width,
            (r.height - (stackOpen ? 0 : 54)) / scene.height,
          ),
        ),
      );
    });
    observer.observe(area);
    return () => {
      observer.disconnect();
      gesture.current = null;
      latest.current = null;
      setDraft(null);
    };
  }, [area, scene.width, scene.height, stackOpen]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        playing ||
        stackOpen ||
        (e.target instanceof HTMLElement &&
          ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName))
      )
        return;
      if (e.key.toLowerCase() === "v") setTool("move");
      if (e.key.toLowerCase() === "h") setTool("pan");
      if (e.key.toLowerCase() === "f") {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [playing, stackOpen]);
  const ratio = stackOpen ? fit : fit * zoom;
  const limitZoom = (v: number) => setZoom(Math.min(3, Math.max(0.4, v)));
  function begin(e: ReactPointer, kind: Gesture["kind"], o?: SceneObject) {
    if (
      !e.isPrimary ||
      (e.button !== 0 && e.button !== 1) ||
      (stackOpen && e.button !== 0)
    )
      return;
    e.stopPropagation();
    e.preventDefault();
    if (o && tool === "move" && e.button === 0) select(o.id);
    const r = stage.current!.getBoundingClientRect();
    gesture.current = {
      pointerId: e.pointerId,
      kind: tool === "pan" || e.button === 1 ? "pan" : kind,
      start: { x: e.clientX, y: e.clientY },
      pan,
      object: o,
      pivot: o
        ? {
            x: r.left + (o.x + o.width * o.anchor.x) * ratio,
            y: r.top + (o.y + o.height * o.anchor.y) * ratio,
          }
        : { x: 0, y: 0 },
    };
    latest.current = null;
    area?.setPointerCapture(e.pointerId);
  }
  function move(e: ReactPointer) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.start.x,
      dy = e.clientY - g.start.y;
    if (g.kind === "pan") {
      setPan({ x: g.pan.x + dx, y: g.pan.y + dy });
      return;
    }
    const o = g.object;
    if (!o) return;
    let patch: Partial<SceneObject>;
    if (g.kind === "rotate") {
      const a = Math.atan2(g.start.y - g.pivot.y, g.start.x - g.pivot.x),
        b = Math.atan2(e.clientY - g.pivot.y, e.clientX - g.pivot.x);
      patch = {
        rotation: Math.round(
          ((o.rotation + ((b - a) * 180) / Math.PI + 540) % 360) - 180,
        ),
      };
    } else if (g.kind === "resize") {
      const old = Math.hypot(g.start.x - g.pivot.x, g.start.y - g.pivot.y),
        next = Math.hypot(e.clientX - g.pivot.x, e.clientY - g.pivot.y);
      patch = {
        scale: Math.min(
          10,
          Math.max(
            0.05,
            Math.round(((o.scale * next) / Math.max(1, old)) * 100) / 100,
          ),
        ),
      };
    } else {
      patch = {
        x: Math.round(o.x + dx / ratio),
        y: Math.round(o.y + dy / ratio),
      };
    }
    latest.current = { ...o, ...patch };
    setDraft(latest.current);
  }
  function finish(e: ReactPointer, cancel = false) {
    if (gesture.current?.pointerId !== e.pointerId) return;
    if (!cancel && latest.current)
      commit(changeObject(scene, latest.current.id, latest.current));
    latest.current = null;
    gesture.current = null;
    setDraft(null);
  }
  const objects = sorted(scene).map((o) => (draft?.id === o.id ? draft : o));
  const editSurface = (
    <div
      className={"stage-area " + (tool === "pan" ? "panning" : "")}
      ref={setArea}
      onPointerMove={move}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, true)}
      onPointerDown={(e) => {
        if (!e.isPrimary || (stackOpen && e.button !== 0)) return;
        if (tool === "pan" || (!stackOpen && e.button === 1)) begin(e, "pan");
        else select("@scene");
      }}
    >
      <div
        className="stage-scaler"
        style={{
          width: scene.width,
          height: scene.height,
          transform: stackOpen
            ? `translate(-50%, -50%) scale(${ratio})`
            : `translate(calc(-50% + ${pan.x}px),calc(-50% + ${pan.y}px)) scale(${ratio})`,
        }}
        ref={stage}
      >
        {source ? (
          <img
            className="bg-art"
            src={assetFor(scene, scene.source.assetId).url}
            alt="Original sample illustration"
            draggable={false}
          />
        ) : (
          <>
            {scene.backgroundVisible && (
              <img
                className="bg-art"
                src={assetFor(scene, scene.backgroundAsset).url}
                alt="Landscape background"
                draggable={false}
              />
            )}
            {objects
              .filter((o) => o.visible)
              .map((o) => (
                <div
                  key={o.id}
                  data-object={o.id}
                  className={
                    "stage-object " + (selected === o.id ? "selected" : "")
                  }
                  style={{
                    left: o.x,
                    top: o.y,
                    width: o.width,
                    height: o.height,
                    zIndex: o.zIndex,
                    opacity: o.opacity,
                    transformOrigin: `${o.anchor.x * 100}% ${o.anchor.y * 100}%`,
                    transform: `rotate(${o.rotation}deg) scale(${o.scale})`,
                  }}
                  onPointerDown={(e) => begin(e, "move", o)}
                >
                  <img
                    src={assetFor(scene, o.assetId).url}
                    alt={o.name}
                    draggable={false}
                  />
                  {selected === o.id && tool === "move" && (
                    <div
                      className="bounds"
                      style={{ borderWidth: 1.5 / (ratio * o.scale) }}
                    >
                      <small
                        style={{
                          transform: `scale(${1 / (ratio * o.scale)})`,
                        }}
                      >
                        {o.name}
                      </small>
                      {["tl", "tr", "bl", "br"].map((c) => (
                        <button
                          key={c}
                          className={"handle " + c}
                          aria-label={"Resize " + o.name + " " + c}
                          onPointerDown={(e) => begin(e, "resize", o)}
                          style={{
                            width: 7 / (ratio * o.scale),
                            height: 7 / (ratio * o.scale),
                          }}
                        />
                      ))}
                      <button
                        className="rotate-handle"
                        aria-label={"Rotate " + o.name}
                        onPointerDown={(e) => begin(e, "rotate", o)}
                      >
                        <RotateCw size={16} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            {grid && <div className="scene-grid" />}
            {colliders && (
              <>
                <div
                  className="walkable-overlay"
                  style={{
                    left: scene.walkable.x,
                    top: scene.walkable.y,
                    width: scene.walkable.width,
                    height: scene.walkable.height,
                  }}
                />
                {objects
                  .filter((o) => o.visible && o.collision.enabled)
                  .map((o) => {
                    const c = worldCollider(o);
                    return (
                      <div
                        key={o.id}
                        className="collision-overlay"
                        style={{
                          left: c.x,
                          top: c.y,
                          width: c.width,
                          height: c.height,
                        }}
                      />
                    );
                  })}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
  return (
    <section className="viewport panel" ref={frame}>
      <div className="panel-heading viewport-heading">
        <span>
          <Scan size={16} />
          {playing ? "Play preview" : "Scene viewport"}
        </span>
        {!playing && (
          <div className="viewport-actions">
            <button
              className={"original-btn " + (stackOpen ? "on" : "")}
              aria-pressed={stackOpen}
              onClick={() => {
                setStackOpen(!stackOpen);
                setSource(false);
              }}
            >
              <Layers3 size={14} />
              3D layers
            </button>
            <button
              className={"original-btn " + (source ? "on" : "")}
              aria-pressed={source}
              onClick={() => {
                setStackOpen(false);
                setSource(!source);
              }}
            >
              <ImageIcon size={14} />
              {source ? "Show scene" : "Compare original"}
            </button>
          </div>
        )}
      </div>
      {playing ? (
        <>
          <div className="play-area">
            <Player scene={scene} />
          </div>
          <div className="stage-foot">
            <ControlHint />
          </div>
        </>
      ) : stackOpen ? (
        <StudioLayerStack
          scene={scene}
          selected={selected}
          onSelect={select}
          flatEditor={editSurface}
        />
      ) : (
        <>
          {editSurface}
          <div className="stage-foot">
            <div className="tool-group">
              <IconButton
                label="Select and move (V)"
                icon={MousePointer2}
                active={tool === "move"}
                onClick={() => setTool("move")}
              />
              <IconButton
                label="Pan (H)"
                icon={Hand}
                active={tool === "pan"}
                onClick={() => setTool("pan")}
              />
              <i />
              <IconButton
                label="Toggle grid"
                icon={Grid2X2}
                active={grid}
                onClick={() => setGrid(!grid)}
              />
              <IconButton
                label="Show collision boundaries"
                icon={BoxSelect}
                active={colliders}
                onClick={() => setColliders(!colliders)}
              />
            </div>
            <div className="tool-group">
              <IconButton
                label="Zoom out"
                icon={Minus}
                onClick={() => limitZoom(zoom - 0.1)}
              />
              <button
                className="zoom-value"
                title="Fit to view (F)"
                onClick={() => {
                  limitZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                {Math.round(zoom * 100)}%
              </button>
              <IconButton
                label="Zoom in"
                icon={Plus}
                onClick={() => limitZoom(zoom + 0.1)}
              />
              <i />
              <IconButton
                label="Fullscreen viewport"
                icon={Expand}
                onClick={() => {
                  (document.fullscreenElement
                    ? document.exitFullscreen()
                    : frame.current?.requestFullscreen()
                  )?.catch(() => setNotice("Fullscreen unavailable"));
                }}
              />
            </div>
          </div>
          {notice && <small role="alert">{notice}</small>}
        </>
      )}
    </section>
  );
}
