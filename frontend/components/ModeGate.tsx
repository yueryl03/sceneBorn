import { Brand } from "./UI";
export function ModeGate({ children }: { children: React.ReactNode }) {
  const mode = process.env.SCENEBORN_MODE ?? "demo";
  if (mode === "demo" || mode === "live") return children;
  return (
    <main className="mode-error">
      <Brand />
      <h1>Unknown SceneBorn mode</h1>
      <p>
        Choose SCENEBORN_MODE=demo or SCENEBORN_MODE=live in the server
        environment.
      </p>
    </main>
  );
}
