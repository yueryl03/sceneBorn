"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Layers3 } from "lucide-react";
import { assetFor, sorted, type Scene } from "../lib/scene";
import { IconButton, Modal } from "./UI";
export function LayerReview({
  sample,
  close,
  apply,
}: {
  sample: Scene;
  close: () => void;
  apply: (s: Scene) => void;
}) {
  const [rows, setRows] = useState(() =>
    sorted(sample).map((o) => ({ ...o, include: true })),
  );
  const move = (i: number, d: number) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setRows(next);
  };
  return (
    <Modal title="Review sample layers" close={close}>
      <p>
        Simulated decomposition uses the original Mosslight Hollow artwork.
        Choose the foreground layers to load, back to front.
      </p>
      <img
        className="review-original pixel"
        src={assetFor(sample, sample.source.assetId).url}
        alt="Original Mosslight Hollow artwork"
      />
      <div className="review-row fixed">
        <Layers3 size={15} /> Landscape <small>Opaque background</small>
      </div>
      {rows.map((o, i) => (
        <div className="review-row" key={o.id}>
          <input
            type="checkbox"
            checked={o.include}
            aria-label={"Include " + o.name}
            onChange={(e) =>
              setRows(
                rows.map((r) =>
                  r.id === o.id ? { ...r, include: e.target.checked } : r,
                ),
              )
            }
          />
          <img src={assetFor(sample, o.assetId).url} alt="" />
          <input
            type="text"
            aria-label={"Layer name " + (i + 1)}
            value={o.name}
            maxLength={90}
            onChange={(e) =>
              setRows(
                rows.map((r) =>
                  r.id === o.id ? { ...r, name: e.target.value } : r,
                ),
              )
            }
          />
          <IconButton
            label={"Move " + o.name + " back"}
            icon={ArrowUp}
            disabled={i === 0}
            onClick={() => move(i, -1)}
          />
          <IconButton
            label={"Move " + o.name + " forward"}
            icon={ArrowDown}
            disabled={i === rows.length - 1}
            onClick={() => move(i, 1)}
          />
        </div>
      ))}
      <footer>
        <button className="btn ghost" onClick={close}>
          Cancel
        </button>
        <button
          className="btn accent"
          disabled={rows.some((r) => r.include && !r.name.trim())}
          onClick={() =>
            apply({
              ...sample,
              objects: rows
                .filter((r) => r.include)
                .map(({ include, ...r }, i) => ({
                  ...r,
                  name: r.name.trim(),
                  zIndex: i + 1,
                })),
            })
          }
        >
          Load sample world
        </button>
      </footer>
    </Modal>
  );
}
