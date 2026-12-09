"use client";
import { useEffect, useState } from "react";
import {
  Activity,
  Box,
  ChevronDown,
  Crosshair,
  SlidersHorizontal,
  SquareDashed,
  Waypoints,
} from "lucide-react";
import {
  behaviours,
  changeObject,
  titleCase,
  type Rect,
  type Scene,
  type SceneObject,
} from "../lib/scene";
import { useStudio } from "../lib/store";
import { CategoryMark } from "./UI";

function Value({
  label,
  value,
  onChange,
  numeric = false,
  min,
  max,
  step = 1,
  unit = "",
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  numeric?: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  function apply() {
    const n = Number(text),
      invalid =
        !text.trim() ||
        (numeric &&
          (!Number.isFinite(n) ||
            (min !== undefined && n < min) ||
            (max !== undefined && n > max)));
    if (invalid) {
      setText(String(value));
      return;
    }
    if (text !== String(value)) onChange(text.trim());
  }
  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-wrap">
        <input
          type={numeric ? "number" : "text"}
          aria-label={label}
          value={text}
          min={min}
          max={max}
          step={step}
          maxLength={numeric ? undefined : 90}
          onChange={(e) => setText(e.target.value)}
          onBlur={apply}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {unit && <em>{unit}</em>}
      </div>
    </label>
  );
}
function Num({
  label,
  v,
  change,
  min = -32768,
  max = 32768,
  step = 1,
  unit,
}: {
  label: string;
  v: number;
  change: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  return (
    <Value
      label={label}
      numeric
      value={Math.round(v * 100) / 100}
      onChange={(s) => change(Number(s))}
      min={min}
      max={max}
      step={step}
      unit={unit}
    />
  );
}
function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Box;
  children: React.ReactNode;
}) {
  return (
    <details open className="inspect-section">
      <summary>
        <Icon size={14} />
        {title}
        <ChevronDown size={13} />
      </summary>
      {children}
    </details>
  );
}
export function Inspector({
  scene,
  disabled,
}: {
  scene: Scene;
  disabled: boolean;
}) {
  const { selected, commit } = useStudio();
  const o = scene.objects.find((v) => v.id === selected);
  const update = (p: Partial<SceneObject>) => {
    if (o) commit(changeObject(scene, o.id, p));
  };
  const changeWalk = (key: keyof Rect, n: number) => {
    const r = { ...scene.walkable, [key]: n };
    r.x = Math.min(scene.width - 1, Math.max(0, r.x));
    r.y = Math.min(scene.height - 1, Math.max(0, r.y));
    r.width = Math.min(scene.width - r.x, Math.max(1, r.width));
    r.height = Math.min(scene.height - r.y, Math.max(1, r.height));
    commit({ ...scene, walkable: r });
  };
  return (
    <aside className="inspector panel">
      <div className="panel-heading">
        <span>
          <SlidersHorizontal size={15} />
          Inspector
        </span>
      </div>
      <fieldset disabled={disabled} className="inspector-scroll">
        {o ? (
          <>
            <div className="inspector-identity">
              <CategoryMark id={o.assetId} />
              <div>
                <strong>{o.name}</strong>
                <small>{titleCase(o.type)}</small>
              </div>
            </div>
            <section className="inspect-section identity-fields">
              <Value
                label="Object name"
                value={o.name}
                onChange={(name) => update({ name })}
              />
              <label className="field">
                <span>Object type</span>
                <select
                  value={o.type}
                  onChange={(e) =>
                    update({ type: e.target.value as SceneObject["type"] })
                  }
                >
                  {["structure", "vegetation", "prop", "character", "item"].map(
                    (t) => (
                      <option key={t} value={t}>
                        {titleCase(t)}
                      </option>
                    ),
                  )}
                </select>
              </label>
            </section>
            <Section title="Transform" icon={Crosshair}>
              <div className="field-grid">
                <Num label="Position X" v={o.x} change={(x) => update({ x })} />
                <Num label="Position Y" v={o.y} change={(y) => update({ y })} />
                <Num
                  label="Scale"
                  v={o.scale}
                  change={(scale) => update({ scale })}
                  min={0.05}
                  max={10}
                  step={0.05}
                  unit="×"
                />
                <Num
                  label="Rotation"
                  v={o.rotation}
                  change={(rotation) => update({ rotation })}
                  min={-360}
                  max={360}
                  unit="°"
                />
                <Num
                  label="Anchor X"
                  v={o.anchor.x}
                  change={(x) => update({ anchor: { ...o.anchor, x } })}
                  min={0}
                  max={1}
                  step={0.1}
                />
                <Num
                  label="Anchor Y"
                  v={o.anchor.y}
                  change={(y) => update({ anchor: { ...o.anchor, y } })}
                  min={0}
                  max={1}
                  step={0.1}
                />
              </div>
              <label className="field slider-field">
                <span>
                  Opacity <b>{Math.round(o.opacity * 100)}%</b>
                </span>
                <input
                  type="range"
                  aria-label="Opacity"
                  min="0"
                  max="100"
                  value={Math.round(o.opacity * 100)}
                  onChange={(e) =>
                    update({ opacity: Number(e.target.value) / 100 })
                  }
                />
              </label>
              <div className="field-grid">
                <Num
                  label="Depth"
                  v={o.zIndex}
                  change={(zIndex) => update({ zIndex: Math.round(zIndex) })}
                  min={1}
                  max={1000}
                />
                <Num
                  label="Parallax"
                  v={o.parallax}
                  change={(parallax) => update({ parallax })}
                  min={0}
                  max={2}
                  step={0.05}
                />
              </div>
            </Section>
            <Section title="Behaviour" icon={Activity}>
              <label className="field">
                <span>Behaviour type</span>
                <select
                  aria-label="Behaviour type"
                  value={o.behaviour.kind}
                  onChange={(e) =>
                    update({
                      behaviour: {
                        ...o.behaviour,
                        kind: e.target
                          .value as SceneObject["behaviour"]["kind"],
                      },
                    })
                  }
                >
                  {behaviours.map((b) => (
                    <option key={b} value={b}>
                      {titleCase(b)}
                    </option>
                  ))}
                </select>
              </label>
              {["float", "sway", "pulse"].includes(o.behaviour.kind) && (
                <div className="field-grid">
                  <Num
                    label="Amplitude"
                    v={o.behaviour.amplitude}
                    min={0}
                    max={60}
                    change={(amplitude) =>
                      update({ behaviour: { ...o.behaviour, amplitude } })
                    }
                  />
                  <Num
                    label="Period"
                    unit="s"
                    v={o.behaviour.period}
                    min={0.2}
                    max={30}
                    step={0.1}
                    change={(period) =>
                      update({ behaviour: { ...o.behaviour, period } })
                    }
                  />
                </div>
              )}
              {o.behaviour.kind === "player" && (
                <Num
                  label="Movement speed"
                  unit="px/s"
                  v={o.behaviour.speed}
                  min={10}
                  max={600}
                  change={(speed) =>
                    update({ behaviour: { ...o.behaviour, speed } })
                  }
                />
              )}
              {o.behaviour.kind === "interactive" && (
                <>
                  <label className="field">
                    <span>Interaction text</span>
                    <textarea
                      value={o.interaction.text}
                      maxLength={300}
                      onChange={(e) =>
                        update({
                          interaction: {
                            ...o.interaction,
                            text: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                  <Num
                    label="Interaction radius"
                    unit="px"
                    v={o.interaction.radius}
                    min={1}
                    max={1000}
                    change={(radius) =>
                      update({ interaction: { ...o.interaction, radius } })
                    }
                  />
                </>
              )}
            </Section>
            <Section title="Collision" icon={SquareDashed}>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={o.collision.enabled}
                  onChange={(e) =>
                    update({
                      collision: { ...o.collision, enabled: e.target.checked },
                    })
                  }
                />
                Rectangular collider
              </label>
              {o.collision.enabled && (
                <div className="field-grid">
                  {(["x", "y", "width", "height"] as const).map((k) => (
                    <Num
                      label={"Collider " + k}
                      key={k}
                      v={o.collision[k]}
                      min={k === "width" || k === "height" ? 1 : -8192}
                      max={8192}
                      change={(v) =>
                        update({ collision: { ...o.collision, [k]: v } })
                      }
                    />
                  ))}
                </div>
              )}
            </Section>
          </>
        ) : (
          <>
            <div className="inspector-identity">
              <CategoryMark id="background" />
              <div>
                <strong>
                  {selected === "@background" ? "Landscape" : scene.name}
                </strong>
                <small>
                  {scene.width} × {scene.height} px
                </small>
              </div>
            </div>
            <Section title="Scene settings" icon={SlidersHorizontal}>
              <Value
                label="Scene name"
                value={scene.name}
                onChange={(name) => commit({ ...scene, name })}
              />
              <Num
                label="Play camera zoom"
                v={scene.settings.cameraZoom}
                min={1}
                max={3}
                step={0.05}
                change={(cameraZoom) =>
                  commit({
                    ...scene,
                    settings: { ...scene.settings, cameraZoom },
                  })
                }
              />
            </Section>
            <Section title="Walkable region" icon={SquareDashed}>
              <div className="field-grid">
                {(["x", "y", "width", "height"] as const).map((k) => (
                  <Num
                    key={k}
                    label={"Region " + k}
                    v={scene.walkable[k]}
                    min={k === "width" || k === "height" ? 1 : 0}
                    max={
                      k === "x" || k === "width" ? scene.width : scene.height
                    }
                    change={(v) => changeWalk(k, v)}
                  />
                ))}
              </div>
            </Section>
            <Section title="Player spawn" icon={Waypoints}>
              <div className="field-grid">
                {(["x", "y"] as const).map((k) => (
                  <Num
                    key={k}
                    label={"Spawn " + k.toUpperCase()}
                    v={scene.spawn[k]}
                    min={0}
                    max={k === "x" ? scene.width : scene.height}
                    change={(v) =>
                      commit({ ...scene, spawn: { ...scene.spawn, [k]: v } })
                    }
                  />
                ))}
              </div>
            </Section>
          </>
        )}
      </fieldset>
    </aside>
  );
}
