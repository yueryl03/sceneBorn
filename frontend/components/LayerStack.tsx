"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Layers3, MousePointer2, Rotate3D, RotateCcw } from "lucide-react";
import { assetFor, sorted, type Scene } from "../lib/scene";
import { IconButton } from "./UI";

const initialOrbit = { yaw: 47, pitch: 19 };
type Orbit = typeof initialOrbit;
const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

// Fit the eight projected corners of the stack, using the same rotation order
// and centered perspective as the CSS camera. This also handles portrait scenes.
function fitStack(
  width: number,
  height: number,
  depth: number,
  orbit: Orbit,
  spread: number,
  size: { width: number; height: number },
) {
  const distance = 4 * Math.max(width, height);
  const yaw = (orbit.yaw * spread * Math.PI) / 180;
  const pitch = (orbit.pitch * spread * Math.PI) / 180;
  const xs: number[] = [],
    ys: number[] = [];
  for (const x of [-width / 2, width / 2]) {
    for (const y of [-height / 2, height / 2]) {
      for (const z of [-depth / 2, depth / 2]) {
        const rotatedZ = z * Math.cos(yaw) - x * Math.sin(yaw);
        const perspective =
          distance /
          (distance - (y * Math.sin(pitch) + rotatedZ * Math.cos(pitch)));
        xs.push((x * Math.cos(yaw) + z * Math.sin(yaw)) * perspective);
        ys.push(
          (y * Math.cos(pitch) - rotatedZ * Math.sin(pitch)) * perspective,
        );
      }
    }
  }
  const left = Math.min(...xs),
    right = Math.max(...xs);
  const top = Math.min(...ys),
    bottom = Math.max(...ys);
  const scale =
    (1 - 0.09 * spread) *
    Math.min(size.width / (right - left), size.height / (bottom - top));
  return {
    distance,
    scale,
    x: (-(left + right) * scale) / 2,
    y: (-(top + bottom) * scale) / 2,
  };
}

export function LayerStack({
  scene,
  separation,
  selected,
  onSelect,
  resetKey = 0,
  flatEditor,
}: {
  scene: Scene;
  separation: number;
  selected: string | null;
  onSelect: (id: string) => void;
  resetKey?: number;
  flatEditor?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [orbit, setOrbit] = useState(initialOrbit);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    orbit: Orbit;
    pick?: string;
    moved: boolean;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const editingFlat = separation === 0 && flatEditor != null;
  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      gesture.current = null;
    };
  }, [editingFlat]);
  useEffect(() => setOrbit(initialOrbit), [resetKey]);
  if (editingFlat) return flatEditor;
  const layers = [
    ...(scene.backgroundVisible
      ? [
          {
            id: "@background",
            name: assetFor(scene, scene.backgroundAsset).name,
            assetId: scene.backgroundAsset,
            style: { inset: 0, width: "100%", height: "100%" } as CSSProperties,
          },
        ]
      : []),
    ...sorted(scene)
      .filter((o) => o.visible)
      .map((o) => ({
        id: o.id,
        name: o.name,
        assetId: o.assetId,
        style: {
          left: o.x,
          top: o.y,
          width: o.width,
          height: o.height,
          opacity: o.opacity,
          transformOrigin: `${o.anchor.x * 100}% ${o.anchor.y * 100}%`,
          transform: `rotate(${o.rotation}deg) scale(${o.scale})`,
        },
      })),
  ];
  const spread = separation / 100;
  const depth =
    layers.length > 1
      ? 0.92 * Math.min(scene.width, scene.height * 1.8) * spread
      : 0;
  const { distance, scale, x, y } = fitStack(
    scene.width,
    scene.height,
    depth,
    orbit,
    spread,
    size,
  );
  function turn(yaw: number, pitch: number) {
    setOrbit({ yaw: clamp(yaw, -82, 82), pitch: clamp(pitch, -65, 65) });
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || !spread) return;
    const pick = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-pick-layer]",
    )?.dataset.pickLayer;
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      orbit,
      pick,
      moved: false,
    };
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    g.moved = true;
    setDragging(true);
    turn(g.orbit.yaw + dx * 0.35, g.orbit.pitch - dy * 0.32);
  }
  function stop(e: PointerEvent<HTMLDivElement>, commit: boolean) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (commit && !g.moved && g.pick) onSelect(g.pick);
    gesture.current = null;
    setDragging(false);
  }
  return (
    <div
      ref={host}
      className={
        "layer-stack" + (spread ? " open" : "") + (dragging ? " orbiting" : "")
      }
      role="group"
      aria-label="Layer stack, drag or use arrow keys to orbit"
      tabIndex={spread ? 0 : -1}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={(e) => stop(e, true)}
      onPointerCancel={(e) => stop(e, false)}
      onLostPointerCapture={(e) => stop(e, false)}
      onKeyDown={(e) => {
        if (!spread) return;
        const steps: Record<string, [number, number]> = {
          ArrowLeft: [-8, 0],
          ArrowRight: [8, 0],
          ArrowUp: [0, 8],
          ArrowDown: [0, -8],
        };
        if (e.key === "Home") {
          e.preventDefault();
          setOrbit(initialOrbit);
          return;
        }
        const step = steps[e.key];
        if (!step) return;
        e.preventDefault();
        turn(orbit.yaw + step[0], orbit.pitch + step[1]);
      }}
    >
      {layers.length === 0 && (
        <p className="stack-empty">
          Show a layer in the scene hierarchy to inspect it.
        </p>
      )}
      <div
        className="stack-camera"
        style={{
          width: scene.width,
          height: scene.height,
          perspective: distance,
          transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})`,
        }}
      >
        <div
          className={"art-planes" + (spread ? " exploded" : "")}
          style={{
            transform: `rotateX(${orbit.pitch * spread}deg) rotateY(${orbit.yaw * spread}deg)`,
          }}
        >
          {layers.map((layer, index) => {
            const selectedLayer = layer.id === selected;
            const z =
              layers.length > 1
                ? depth * (index / (layers.length - 1) - 0.5)
                : 0;
            return (
              <div
                key={layer.id}
                data-stack-layer={layer.id}
                className={"art-plane" + (selectedLayer ? " highlighted" : "")}
                style={{ zIndex: index + 1, transform: `translateZ(${z}px)` }}
              >
                <img
                  draggable={false}
                  data-pick-layer={layer.id}
                  className="stack-asset"
                  src={assetFor(scene, layer.assetId).url}
                  alt={layer.name}
                  style={{
                    ...layer.style,
                    imageRendering: scene.settings.pixelArt
                      ? "pixelated"
                      : "auto",
                  }}
                />
                {selectedLayer && (!spread || layer.id !== "@background") && (
                  <span
                    className="art-selection"
                    style={{ ...layer.style, opacity: 1 }}
                  />
                )}
                {spread > 0 && (layers.length <= 8 || selectedLayer) && (
                  <span
                    className="stack-label"
                    data-pick-layer={layer.id}
                    style={{
                      fontSize: Math.max(
                        12,
                        Math.min(32, 13 / Math.max(0.01, scale)),
                      ),
                    }}
                  >
                    {layer.name}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function StudioLayerStack({
  scene,
  selected,
  onSelect,
  flatEditor,
}: {
  scene: Scene;
  selected: string;
  onSelect: (id: string) => void;
  flatEditor: ReactNode;
}) {
  const [separation, setSeparation] = useState(85);
  const [resetKey, setResetKey] = useState(0);
  return (
    <>
      <div className="stage-area stack-area">
        <LayerStack
          scene={scene}
          selected={selected}
          separation={separation}
          onSelect={onSelect}
          resetKey={resetKey}
          flatEditor={flatEditor}
        />
      </div>
      <div className="stage-foot stack-controls">
        <span className="stack-hint">
          {separation === 0 ? (
            <>
              <MousePointer2 size={15} />
              Drag an object to move
            </>
          ) : (
            <>
              <Rotate3D size={15} />
              Drag to orbit
            </>
          )}
        </span>
        <label>
          <Layers3 size={14} />
          <span>Separation</span>
          <input
            type="range"
            min="0"
            max="100"
            value={separation}
            aria-label="Layer separation"
            onChange={(e) => setSeparation(Number(e.target.value))}
          />
          <output>{separation}%</output>
        </label>
        <IconButton
          label="Reset layer view"
          icon={RotateCcw}
          onClick={() => {
            setSeparation(85);
            setResetKey((k) => k + 1);
          }}
        />
      </div>
    </>
  );
}
