"use client";
import { useState } from "react";
import {
  ChevronRight,
  CircleHelp,
  Expand,
  FileImage,
  Gamepad2,
  Image as ImageIcon,
  Layers3,
  MousePointer2,
  Play,
  SlidersHorizontal,
} from "lucide-react";
import {
  assetFor,
  compileSample,
  sorted,
  titleCase,
  type SceneObject,
} from "../lib/scene";
import art from "../public/world/art.json";
import { Brand, DemoTag, LayerIcon, Modal } from "./UI";
const scene = compileSample(art);
const objects = sorted(scene);
const cards = [
  { id: "background", label: "Landscape", role: "Background" },
  ...objects.map((o) => ({
    id: o.assetId,
    label: o.name,
    role: titleCase(o.behaviour.kind),
  })),
];
const guide = [
  {
    title: "Static image",
    icon: FileImage,
    text: "Start with the original woodland illustration.",
  },
  {
    title: "Visual layers",
    icon: Layers3,
    text: "Review the background and transparent foreground assets.",
  },
  {
    title: "Interactive objects",
    icon: MousePointer2,
    text: "Set a position, collider and behaviour for each object.",
  },
  {
    title: "Playable world",
    icon: Gamepad2,
    text: "Move the traveler, read the trail sign and collect the crystal.",
  },
];
function ArtPlanes({
  spread,
  selected,
}: {
  spread: number;
  selected: string | null;
}) {
  const t = spread / 100;
  function depth(i: number) {
    return {
      transform: `translate3d(${(i - 2) * t * 2.1}%,${(2 - i) * t * 6.2}%,${i * t * 10}px)`,
      zIndex: i + 1,
    };
  }
  function objectStyle(o: SceneObject) {
    return {
      left: (o.x / scene.width) * 100 + "%",
      top: (o.y / scene.height) * 100 + "%",
      width: (o.width / scene.width) * 100 + "%",
      height: (o.height / scene.height) * 100 + "%",
    };
  }
  return (
    <div
      className={"art-planes " + (spread ? "exploded" : "")}
      style={{
        transform: `perspective(1100px) rotateX(${t * 39}deg) rotateZ(${-t * 13}deg) scale(${1 - t * 0.22})`,
      }}
    >
      <div className="art-plane first" style={depth(0)}>
        <img
          className="background-plane"
          src={art.background}
          alt="Mountain landscape at sunset"
        />
      </div>
      {objects.map((o, i) => (
        <div
          key={o.id}
          className={"art-plane " + (selected === o.id ? "highlighted" : "")}
          style={depth(i + 1)}
        >
          <img
            className="object-plane"
            src={assetFor(scene, o.assetId).url}
            style={objectStyle(o)}
            alt={o.name}
          />
          {selected === o.id && (
            <span className="art-selection" style={objectStyle(o)} />
          )}
        </div>
      ))}
    </div>
  );
}
export function Landing() {
  const [spread, setSpread] = useState(0),
    [selected, setSelected] = useState<string | null>(null),
    [dialog, setDialog] = useState<"guide" | "preview" | null>(null);
  const active = cards.find((c) => c.id === selected);
  const stage = (
    <div className={"preview-picture " + (spread ? "separated" : "")}>
      <ArtPlanes spread={spread} selected={selected} />
    </div>
  );
  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-header-inner">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="/" aria-current="page">
              Overview
            </a>
            <a href="/studio">Scene editor</a>
            <button onClick={() => setDialog("guide")}>How it works</button>
          </nav>
          <div className="landing-header-end">
            <DemoTag />
            <span className="nav-divider" />
            <button
              className="guide-btn"
              onClick={() => setDialog("guide")}
              aria-label="Quick guide"
            >
              <CircleHelp size={19} />
            </button>
          </div>
        </div>
      </header>
      <main className="landing-content">
        <section className="hero">
          <div className="hero-copy">
            <div className="product-label">
              <Layers3 size={14} />
              Image to playable world
            </div>
            <h1>
              One image.
              <br />
              An entire world
              <br />
              <em>to explore.</em>
            </h1>
            <p>
              Turn an illustration into layered assets, give objects behaviours,
              and step inside a playable world.
            </p>
            <div className="hero-actions">
              <a className="btn enter-btn" href="/studio">
                <SlidersHorizontal size={16} />
                Open scene editor
              </a>
              <a href="/studio?sample=1&play=1" className="btn play-btn">
                <Play size={15} />
                Play sample
              </a>
            </div>
          </div>
          <div className="showcase">
            <div className="preview-bar">
              <span>
                <i className="preview-led" />
                World preview
              </span>
              <div>
                <span className="preview-meta">960 × 540</span>
                <button
                  aria-label="Expand world preview"
                  onClick={() => setDialog("preview")}
                >
                  <Expand size={14} />
                </button>
              </div>
            </div>
            {stage}
            <div className="preview-footer">
              <div className="preview-title">
                <span className="world-glyph">
                  <MountainIcon />
                </span>
                <span>
                  <strong>Mosslight Hollow</strong>
                  <small>Playable sample world</small>
                </span>
              </div>
              <div className="view-switch">
                <button
                  className={!spread ? "chosen" : ""}
                  onClick={() => setSpread(0)}
                  aria-pressed={!spread}
                >
                  <ImageIcon size={13} />
                  Scene
                </button>
                <button
                  className={spread ? "chosen" : ""}
                  onClick={() => setSpread(100)}
                  aria-pressed={!!spread}
                >
                  <Layers3 size={13} />
                  Layers
                </button>
              </div>
            </div>
          </div>
        </section>
        <section className="explorer" aria-labelledby="explorer-title">
          <div className="section-title">
            <div>
              <div className="section-kicker">
                <Layers3 size={14} />
                Sample assets
              </div>
              <h2 id="explorer-title">Inside the world</h2>
            </div>
            <div className="asset-count">
              <span />6 layers
            </div>
          </div>
          <div className="landing-assets">
            {cards.map((c) => (
              <button
                key={c.id}
                aria-pressed={selected === c.id}
                className={
                  "landing-asset " + (selected === c.id ? "selected" : "")
                }
                onClick={() => {
                  setSelected(selected === c.id ? null : c.id);
                  setSpread(0);
                }}
              >
                <span className={"landing-art " + c.id}>
                  <img src={assetFor(scene, c.id).url} alt="" />
                </span>
                <span className="landing-asset-label">
                  <strong>{c.label}</strong>
                  <small>
                    <LayerIcon id={c.id} size={12} />
                    {c.role}
                  </small>
                </span>
              </button>
            ))}
          </div>
          {active && (
            <div className="asset-detail">
              <span>
                <LayerIcon id={active.id} />
                <b>{active.label}</b> · {assetFor(scene, active.id).width} ×{" "}
                {assetFor(scene, active.id).height} px ·{" "}
                {active.id === "background" ? "Opaque PNG" : "Transparent PNG"}
              </span>
              <a href={"/studio?sample=1&layer=" + active.id}>
                Inspect in editor <ChevronRight size={13} />
              </a>
            </div>
          )}
        </section>
      </main>
      <footer className="landing-foot">
        <span>SceneBorn</span>
        <span>Original programmatic artwork · Local demo</span>
      </footer>
      {dialog === "guide" && (
        <Modal
          title="From image to playable world"
          close={() => setDialog(null)}
        >
          <div className="workflow">
            {guide.map(({ title, icon: Icon, text }) => (
              <div key={title}>
                <i>
                  <Icon size={19} />
                </i>
                <span>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </span>
              </div>
            ))}
          </div>
          <a className="btn accent" href="/studio?sample=1&review=1">
            Review sample layers
          </a>
        </Modal>
      )}
      {dialog === "preview" && (
        <Modal title="Mosslight Hollow" close={() => setDialog(null)}>
          {stage}
          <label className="explosion-slider">
            Layer separation{" "}
            <input
              type="range"
              min="0"
              max="100"
              value={spread}
              onChange={(e) => setSpread(Number(e.target.value))}
            />
          </label>
        </Modal>
      )}
    </div>
  );
}
function MountainIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M2 19 9 6l5 8 3-5 5 10H2Z" />
      <path d="m6.5 10.7 2.5 1.6 2.3-2.6" />
    </svg>
  );
}
