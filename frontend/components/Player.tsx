"use client";
import { useEffect, useRef, useState } from "react";
import { Expand, Gem, RotateCcw } from "lucide-react";
import type { Scene } from "../lib/scene";
import type { PlayState } from "../lib/game";
const idle: PlayState = {
  ready: false,
  x: 0,
  y: 0,
  nearby: "",
  message: "",
  inventory: 0,
  error: "",
};
export function Player({ scene }: { scene: Scene }) {
  const host = useRef<HTMLDivElement>(null),
    wrapper = useRef<HTMLDivElement>(null);
  const [state, setState] = useState(idle),
    [run, setRun] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false,
      destroy: (() => void) | undefined;
    setState(idle);
    import("../lib/game")
      .then(({ startGame }) => {
        if (cancelled || !host.current) return;
        const game = startGame(host.current, scene, (s) => {
          if (!cancelled) setState(s);
        });
        destroy = () => game.destroy(true);
      })
      .catch(() =>
        setError("The game runtime could not start. Reload to try again."),
      );
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [scene, run]);
  return (
    <div className="game-frame" ref={wrapper}>
      <div ref={host} className="game-host" />
      <div className="game-hud">
        <span>
          <Gem size={15} />
          {state.inventory}
        </span>
        <div>
          <button
            aria-label="Restart scene"
            onClick={() => setRun((v) => v + 1)}
          >
            <RotateCcw size={16} />
          </button>
          <button
            aria-label="Fullscreen game"
            onClick={() => {
              (document.fullscreenElement
                ? document.exitFullscreen()
                : wrapper.current?.requestFullscreen()
              )?.catch(() =>
                setError("Fullscreen is unavailable in this browser."),
              );
            }}
          >
            <Expand size={16} />
          </button>
        </div>
      </div>
      {(error || state.error || !state.ready) && (
        <div className="game-message" role="status">
          {error || state.error || "Loading world…"}
        </div>
      )}
      {state.ready && (state.message || state.nearby) && (
        <div className="game-dialogue" role="status">
          {state.message || (
            <>
              <kbd>E</kbd> Read {state.nearby}
            </>
          )}
        </div>
      )}
      <output className="sr-only" aria-label="Player position">
        {state.x},{state.y}
      </output>
      <output className="sr-only" aria-label="Inventory">
        {state.inventory}
      </output>
    </div>
  );
}
