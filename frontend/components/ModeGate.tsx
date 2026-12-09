import { Brand } from "./UI";
export function ModeGate({ children }: { children: React.ReactNode }) {
  const mode = process.env.SCENEBORN_MODE ?? "demo";
  if (mode === "demo") return children;
  return (
    <main className="mode-error">
      <Brand />
      <h1>
        {mode === "live"
          ? "Live mode is not configured"
          : "Unknown SceneBorn mode"}
      </h1>
      <p>
        This Phase 1 build runs the local demo. Set SCENEBORN_MODE=demo and
        restart the development server to open it.
      </p>
    </main>
  );
}
