"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Layers3 } from "lucide-react";
import { assetFor, type Asset, type Scene } from "../lib/scene";
import {
  api,
  ApiError,
  freshId,
  fromLayers,
  persist,
  thumbnail,
  type Job,
  type Layer,
  type Mode,
  type Options,
  type Quote,
  type Saved,
} from "../lib/workspace";
import { IconButton, Modal } from "./UI";

type Draft = {
  sceneId?: string;
  source?: Asset;
  name: string;
  objects: string;
  resolution: Options["resolution"];
  thinking: Options["thinking"];
  request?: string;
  jobId?: string;
};
const draftKey = "sceneborn.upload.v1";
const empty: Draft = {
  name: "",
  objects: "",
  resolution: "1K",
  thinking: "HIGH",
};
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The request failed.";
export function UploadScene({
  sample,
  close,
  mayLeave,
  open,
}: {
  sample: Scene;
  close: () => void;
  mayLeave: () => boolean;
  open: (s: Saved) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey) || "null") || empty;
    } catch {
      return empty;
    }
  });
  const [mode, setMode] = useState<Mode | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null),
    [job, setJob] = useState<Job | null>(null),
    [poll, setPoll] = useState(0);
  const [samplePlayer, setSamplePlayer] = useState(true);
  const file = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    api<Mode>("mode")
      .then((m) => {
        if (active.current) setMode(m);
      })
      .catch((e) => setError(errorText(e)));
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    sessionStorage.setItem(draftKey, JSON.stringify(draft));
  }, [draft]);
  useEffect(() => {
    if (!draft.request) return;
    let gone = false,
      timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const j = await api<Job>(
          draft.jobId ? "jobs/" + draft.jobId : "requests/" + draft.request,
        );
        if (gone) return;
        setJob(j);
        if (j.state === "queued" || j.state === "running")
          timer = setTimeout(check, 900);
      } catch (e) {
        if (!gone) setError(errorText(e));
      }
    }
    void check();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [draft.jobId, draft.request, poll]);
  function patch(value: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...value }));
    setError("");
    setQuote(null);
  }
  async function upload(image: File) {
    setError("");
    setBusy(true);
    try {
      if (image.size > 12 * 1024 * 1024)
        throw Error("Choose an image of 12 MB or less.");
      const form = new FormData();
      form.append("file", image);
      const source = await api<Asset>("assets/upload", "POST", form);
      patch({ source, name: source.name, sceneId: freshId() });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const source = draft.source;
  const objects = draft.objects
    .split(/[,，\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
  const options: Options = {
    sourceId: source?.id || "",
    objects,
    resolution: draft.resolution,
    thinking: draft.thinking,
  };
  async function pricing() {
    setBusy(true);
    setError("");
    try {
      setQuote(await api<Quote>("decompositions/quote", "POST", options));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!quote || busy) return;
    setBusy(true);
    setError("");
    const key = crypto.randomUUID();
    // Persist before dispatch so a lost response can be checked without another paid POST.
    const pending = { ...draft, request: key };
    sessionStorage.setItem(draftKey, JSON.stringify(pending));
    try {
      const j = await api<Job>("decompositions", "POST", {
        ...options,
        quoteKey: quote.key,
        idempotencyKey: key,
        confirmed: true,
      });
      const sent = { ...pending, jobId: j.id };
      sessionStorage.setItem(draftKey, JSON.stringify(sent));
      setJob(j);
      setDraft(sent);
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) {
        sessionStorage.setItem(draftKey, JSON.stringify(draft));
        setQuote(null);
      } else setDraft(pending);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function create(graph: Scene) {
    if (busy || !mayLeave()) return;
    setBusy(true);
    setError("");
    try {
      const sceneId = draft.sceneId ?? graph.id;
      if (!draft.sceneId) setDraft({ ...draft, sceneId });
      const record = await persist({ ...graph, id: sceneId }, null);
      sessionStorage.removeItem(draftKey);
      open(record);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function endDraft() {
    setJob(null);
    setDraft({ ...draft, request: undefined, jobId: undefined });
    setError("");
    setQuote(null);
  }
  const traveler = sample.objects.find((o) => o.behaviour.kind === "player")!;
  const sprite = assetFor(sample, traveler.assetId);
  const closeIfReady = () => {
    if (!busy) close();
  };
  return (
    <Modal
      title={
        job?.state === "completed"
          ? "Review generated layers"
          : "Create scene from image"
      }
      close={closeIfReady}
    >
      <div className="upload-flow">
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {!draft.request ? (
          <>
            <input
              ref={file}
              type="file"
              aria-label="Source image file"
              className="sr-only"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
            <button
              className={"upload-zone " + (source ? "has-image" : "")}
              disabled={busy}
              onClick={() => file.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy && e.dataTransfer.files[0])
                  void upload(e.dataTransfer.files[0]);
              }}
            >
              {source ? (
                <>
                  <img src={source.url} alt="Uploaded source" />
                  <span>
                    Replace image · {source.width} × {source.height}
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus size={30} />
                  <strong>Choose an illustration</strong>
                  <small>Drop a PNG, JPEG or WebP here · up to 12 MB</small>
                </>
              )}
            </button>
            {source && (
              <label className="field">
                <span>Scene name</span>
                <input
                  value={draft.name}
                  disabled={busy}
                  maxLength={90}
                  onChange={(e) => patch({ name: e.target.value })}
                />
              </label>
            )}
            {mode?.mode === "demo" ? (
              <>
                <p>
                  <b>Demo mode.</b> Use your image as the background of a new
                  scene. For AI layers, start the backend in Live mode with
                  Google Cloud credentials.
                </p>
                {source && (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={samplePlayer}
                      disabled={busy}
                      onChange={(e) => setSamplePlayer(e.target.checked)}
                    />
                    Add the sample traveler as a playable character
                  </label>
                )}
                <footer>
                  <button
                    className="btn accent"
                    disabled={!source || busy || !draft.name.trim()}
                    onClick={() =>
                      source &&
                      create(
                        fromLayers(
                          draft.name,
                          source,
                          source,
                          [],
                          "upload",
                          samplePlayer ? traveler : null,
                          sprite,
                        ),
                      )
                    }
                  >
                    Create background scene
                  </button>
                </footer>
              </>
            ) : mode?.mode === "live" ? (
              <>
                <p>Live mode · Nano Banana 3</p>
                {!mode.projectConfigured && (
                  <p className="form-error">
                    Set GOOGLE_CLOUD_PROJECT and configure Application Default
                    Credentials on the backend to enable generation.
                  </p>
                )}
                <label className="field">
                  <span>Foreground objects · 1–5, separated by commas</span>
                  <textarea
                    placeholder="Cottage, pine tree, traveler"
                    value={draft.objects}
                    disabled={busy}
                    maxLength={450}
                    onChange={(e) => patch({ objects: e.target.value })}
                  />
                </label>
                <div className="field-grid">
                  <label className="field">
                    <span>Resolution</span>
                    <select
                      value={draft.resolution}
                      disabled={busy}
                      onChange={(e) =>
                        patch({
                          resolution: e.target.value as Options["resolution"],
                        })
                      }
                    >
                      <option>1K</option>
                      <option>2K</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Thinking</span>
                    <select
                      value={draft.thinking}
                      disabled={busy}
                      onChange={(e) =>
                        patch({
                          thinking: e.target.value as Options["thinking"],
                        })
                      }
                    >
                      <option value="HIGH">High · alignment</option>
                      <option value="MEDIUM">Medium · economy</option>
                    </select>
                  </label>
                </div>
                {quote && (
                  <div className="quote-panel">
                    {quote.cached ? (
                      <strong>Cached result available · USD 0</strong>
                    ) : (
                      <>
                        <strong>
                          Estimated image output · USD{" "}
                          {quote.outputUsd.toFixed(3)}
                        </strong>
                        <p>
                          Reserve USD {quote.reserveUsd.toFixed(3)} against the
                          USD {mode.budget.toFixed(2)} development limit. Final
                          billing depends on actual layers, input and reasoning
                          tokens.
                        </p>
                      </>
                    )}
                  </div>
                )}
                <footer>
                  {quote ? (
                    <button
                      className="btn accent"
                      disabled={busy}
                      onClick={submit}
                    >
                      {quote.cached
                        ? "Load cached layers"
                        : "Confirm paid decomposition"}
                    </button>
                  ) : (
                    <button
                      className="btn accent"
                      disabled={
                        !source ||
                        busy ||
                        !draft.name.trim() ||
                        !objects.length ||
                        objects.length > 5 ||
                        !mode.projectConfigured
                      }
                      onClick={pricing}
                    >
                      Review estimate
                    </button>
                  )}
                </footer>
              </>
            ) : (
              <p role="status">
                {error
                  ? "Backend connection required."
                  : "Connecting to SceneBorn…"}
              </p>
            )}
          </>
        ) : job?.state === "completed" && job.result && source ? (
          <GeneratedReview
            job={job}
            source={source}
            name={draft.name}
            requested={objects}
            busy={busy}
            onCreate={create}
            traveler={traveler}
            sprite={sprite}
            back={endDraft}
          />
        ) : (
          <>
            <div className="job-summary">
              <Layers3 />
              <strong>
                {job?.state === "failed" || job?.state === "interrupted"
                  ? "Decomposition stopped"
                  : job?.state === "running"
                    ? "Decomposing your illustration"
                    : job?.state === "queued"
                      ? "Decomposition queued"
                      : "Checking submitted request"}
              </strong>
              <p>
                {job?.error ||
                  "You can close this window and reopen Upload image in this tab to check the result."}
              </p>
            </div>
            {error && (
              <button
                className="btn ghost"
                onClick={() => {
                  setError("");
                  setPoll((v) => v + 1);
                }}
              >
                Check status
              </button>
            )}
            {(job?.state === "failed" ||
              job?.state === "interrupted" ||
              (!job && error)) && (
              <button className="btn ghost" onClick={endDraft}>
                Return to request settings
              </button>
            )}
          </>
        )}
        {busy && <small role="status">Working…</small>}
      </div>
    </Modal>
  );
}

function GeneratedReview({
  job,
  source,
  name,
  requested,
  busy,
  onCreate,
  traveler,
  sprite,
  back,
}: {
  job: Job;
  source: Asset;
  name: string;
  requested: string[];
  busy: boolean;
  onCreate: (s: Scene) => void;
  traveler: Scene["objects"][number];
  sprite: Asset;
  back: () => void;
}) {
  const layers = job.result!.layers,
    backgrounds = layers.filter((l) => l.opaque);
  const [bgIndex, setBgIndex] = useState(0),
    [player, setPlayer] = useState(""),
    [original, setOriginal] = useState(false);
  const [rows, setRows] = useState(() =>
    layers
      .filter((l) => !l.opaque)
      .map((l, i) => ({
        ...l,
        key: "object-" + i,
        name: "Object " + (i + 1),
        include: true,
        placed: false,
      })),
  );
  const bg = backgrounds[bgIndex].asset;
  type Row = (typeof rows)[number];
  function update(key: string, changes: Partial<Row>) {
    setRows((v) => v.map((l) => (l.key === key ? { ...l, ...changes } : l)));
  }
  function reorder(i: number, d: number) {
    setRows((v) => {
      const next = [...v];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
  }
  const misaligned = (l: Layer) =>
    l.canvasWidth !== bg.width || l.canvasHeight !== bg.height;
  const selected = rows.filter((l) => l.include);
  return (
    <>
      <p>
        {job.count} returned images · {job.latency?.toFixed(1)} s · estimated
        output{" "}
        {job.estimatedOutputUsd === null
          ? "unknown"
          : "USD " + job.estimatedOutputUsd.toFixed(3)}
        . Requested objects: {requested.join(", ")}.
      </p>
      {job.result!.warnings.map((v) => (
        <p key={v} className="form-error">
          {v}
        </p>
      ))}
      <div
        className="generated-preview"
        style={{ aspectRatio: bg.width + "/" + bg.height }}
      >
        <img
          className="plate"
          src={original ? source.url : bg.url}
          alt={original ? "Original upload" : "Selected background"}
        />
        {!original &&
          selected.map((l) => (
            <img
              key={l.key}
              alt={l.name}
              src={l.asset.url}
              style={{
                left: (l.x / bg.width) * 100 + "%",
                top: (l.y / bg.height) * 100 + "%",
                width: (l.asset.width / bg.width) * 100 + "%",
                height: (l.asset.height / bg.height) * 100 + "%",
              }}
            />
          ))}
      </div>
      <label className="check-field">
        <input
          type="checkbox"
          checked={original}
          onChange={(e) => setOriginal(e.target.checked)}
        />
        Compare original image
      </label>
      <label className="field">
        <span>Opaque background</span>
        <select
          value={bgIndex}
          onChange={(e) => {
            setBgIndex(Number(e.target.value));
            setRows(rows.map((l) => ({ ...l, placed: false })));
          }}
        >
          {backgrounds.map((l, i) => (
            <option key={i} value={i}>
              {l.asset.name} · {l.asset.width} × {l.asset.height}
            </option>
          ))}
        </select>
      </label>
      {rows.map((l, i) => (
        <div className="generated-row" key={l.key}>
          <div className="review-row">
            <input
              aria-label={"Keep " + l.name}
              type="checkbox"
              checked={l.include}
              onChange={(e) => update(l.key, { include: e.target.checked })}
            />
            <img src={thumbnail(l.asset)} alt={l.name} />
            <input
              type="text"
              aria-label={"Generated layer " + (i + 1) + " name"}
              maxLength={90}
              value={l.name}
              onChange={(e) => update(l.key, { name: e.target.value })}
            />
            <IconButton
              label="Move layer back"
              icon={ArrowUp}
              disabled={!i}
              onClick={() => reorder(i, -1)}
            />
            <IconButton
              label="Move layer forward"
              icon={ArrowDown}
              disabled={i === rows.length - 1}
              onClick={() => reorder(i, 1)}
            />
          </div>
          {l.include && (
            <div className="placement">
              {(["x", "y"] as const).map((axis) => (
                <label key={axis}>
                  {axis.toUpperCase()}{" "}
                  <input
                    type="number"
                    min={-32768}
                    max={32768}
                    value={l[axis]}
                    onChange={(e) =>
                      update(l.key, {
                        [axis]: Math.max(
                          -32768,
                          Math.min(32768, Number(e.target.value)),
                        ),
                        placed: false,
                      })
                    }
                  />
                </label>
              ))}
              {misaligned(l) && (
                <label>
                  <input
                    type="checkbox"
                    checked={l.placed}
                    onChange={(e) =>
                      update(l.key, { placed: e.target.checked })
                    }
                  />
                  Different canvas size · confirm position
                </label>
              )}
            </div>
          )}
        </div>
      ))}
      <label className="field">
        <span>Playable character</span>
        <select value={player} onChange={(e) => setPlayer(e.target.value)}>
          <option value="">Assign later in the editor</option>
          {selected.map((l) => (
            <option key={l.key} value={l.key}>
              {l.name}
            </option>
          ))}
          <option value="sample">Add sample traveler</option>
        </select>
      </label>
      <footer>
        <button className="btn ghost" onClick={back}>
          Back
        </button>
        <button
          className="btn accent"
          disabled={
            busy ||
            selected.some((l) => !l.name.trim() || (misaligned(l) && !l.placed))
          }
          onClick={() =>
            onCreate(
              fromLayers(
                name,
                source,
                bg,
                selected.map((l) => ({
                  ...l,
                  name: l.name.trim(),
                  player: l.key === player,
                })),
                "nano-banana-3",
                player === "sample" ? traveler : null,
                sprite,
              ),
            )
          }
        >
          Create scene
        </button>
      </footer>
    </>
  );
}
