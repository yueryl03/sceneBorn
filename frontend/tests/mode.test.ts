import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ModeGate } from "../components/ModeGate";
afterEach(() => vi.unstubAllEnvs());
const render = () =>
  renderToStaticMarkup(
    createElement(ModeGate, { children: "Playable sample" }),
  );
it("renders demo without credentials", () => {
  vi.stubEnv("SCENEBORN_MODE", "demo");
  expect(render()).toContain("Playable sample");
});
it.each(["live", "unknown"])(
  "does not load demo assets for mode %s",
  (mode) => {
    vi.stubEnv("SCENEBORN_MODE", mode);
    const output = render();
    expect(output).not.toContain("Playable sample");
    expect(output).toContain("SCENEBORN_MODE=demo");
  },
);
