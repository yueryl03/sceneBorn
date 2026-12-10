"use client";
import { useEffect, useState } from "react";
import {
  Copy,
  FolderOpen,
  ImagePlus,
  Layers3,
  Trash2,
  Upload,
} from "lucide-react";
import {
  api,
  freshId,
  persist,
  type Saved,
  type Summary,
} from "../lib/workspace";
import type { Scene } from "../lib/scene";
import { IconButton, Modal } from "./UI";

export function SceneLibrary({
  current,
  close,
  open,
  removed,
  upload,
  review,
  importZip,
}: {
  current: Scene;
  close: () => void;
  open: (s: Saved, checkEdits?: boolean) => void;
  removed: (id: string) => void;
  upload: () => void;
  review: () => void;
  importZip: () => void;
}) {
  const [scenes, setScenes] = useState<Summary[]>([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<Summary[]>("scenes")
      .then((v) => {
        if (active) setScenes(v);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Library action failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Scene library"
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="library-actions">
        <button className="btn accent" disabled={busy} onClick={upload}>
          <ImagePlus size={15} />
          Upload image
        </button>
        <button className="btn ghost" disabled={busy} onClick={importZip}>
          <Upload size={15} />
          Import ZIP
        </button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <p>Loading scenes…</p>
      ) : !scenes.length && !error ? (
        <div className="library-empty">
          <FolderOpen size={26} />
          <strong>Your scene library is empty</strong>
          <p>
            Save the current scene, or upload an illustration to create one.
          </p>
        </div>
      ) : null}
      <div className="library-list">
        {scenes.map((s) => (
          <div className="library-row" key={s.id}>
            <button
              className="library-open"
              disabled={busy}
              aria-label={"Open " + s.name}
              onClick={() =>
                run(async () => open(await api<Saved>("scenes/" + s.id)))
              }
            >
              <img src={s.preview} alt="" />
              <span>
                <strong>{s.name}</strong>
                <small>
                  {s.layers} layers ·{" "}
                  {s.origin === "sample"
                    ? "Sample"
                    : s.origin === "upload"
                      ? "Uploaded image"
                      : "Nano Banana 3"}{" "}
                  · {new Date(s.updated * 1000).toLocaleDateString()}
                </small>
              </span>
            </button>
            <IconButton
              label={"Delete " + s.name}
              icon={Trash2}
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Delete “" +
                      s.name +
                      "” from your library?" +
                      (s.id === current.id
                        ? " Its open edits will also be closed."
                        : ""),
                  )
                )
                  void run(async () => {
                    await api(
                      "scenes/" + s.id + "?revision=" + s.revision,
                      "DELETE",
                    );
                    setScenes((v) => v.filter((row) => row.id !== s.id));
                    removed(s.id);
                  });
              }}
            />
          </div>
        ))}
      </div>
      <footer>
        <button className="btn ghost" disabled={busy} onClick={review}>
          <Layers3 size={14} />
          Use sample layers
        </button>
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() =>
            run(async () =>
              open(
                await persist(
                  {
                    ...current,
                    id: freshId(),
                    name: current.name.slice(0, 83) + " (copy)",
                  },
                  null,
                ),
                false,
              ),
            )
          }
        >
          <Copy size={14} />
          Save current as copy
        </button>
      </footer>
    </Modal>
  );
}
