# SceneBorn

*One image. An entire world to explore.*

SceneBorn turns layers of an illustration into an editable, playable 2D world. This repository contains the Phase 1 local demo, **Mosslight Hollow**. Its six layers are original programmatic pixel art. A seeded Python generator draws the same assets used by the editor and the Phaser runtime.

## Run on macOS

Use Node.js 22.12 or later and npm. The checked-in PNGs let you run the application without Python, cloud credentials or a GPU. Run these commands from the repository root.

```sh
cd frontend
npm ci
cp ../.env.example .env.local
npm run dev -- --hostname 127.0.0.1 --port 3216
```

Open the [overview](http://127.0.0.1:3216/) or go directly to the [scene editor](http://127.0.0.1:3216/studio). Dependency installation requires internet access. Assets, fonts and runtime code are served locally. A production build uses `npm run build` followed by `npm run start -- --hostname 127.0.0.1 --port 3216`.

## What works

- Separate and recombine the actual sample layers on the overview. Select a thumbnail to inspect its dimensions and open its object in the editor.
- Open **Review sample layers** to inspect the simulated decomposition. Rename, reorder or omit foreground objects before loading the scene.
- Select an object on the canvas or in the hierarchy. Drag it to move, drag a corner to scale, or use the circular rotation control. The inspector supports numeric transforms, normalized anchors, opacity, draw depth, parallax, behaviour parameters, collider bounds and interaction text.
- Toggle visibility, drag hierarchy rows to reorder objects, filter the asset library, compare against the original illustration, and inspect grid or collider overlays. Scene settings include the walkable rectangle, player spawn and camera zoom.
- Play with WASD or arrow keys. Read the nearby trail sign with **E** and walk over the purple crystal to collect it. The player uses single-frame bobbing. Play Mode includes camera follow, rectangular Arcade Physics collisions, inventory, restart and fullscreen.
- Undo and redo edits. **Save** writes one scene to this browser origin. Reloading `/studio` restores it. An explicit sample link opens the original sample. Returning from Play preserves the editor graph.
- **Export** downloads a ZIP with the graph, original illustration, background, foreground PNGs, asset metadata and behaviour configuration. Open the scene-name menu and choose **Import scene ZIP** to restore it. Import embeds the PNGs so the result remains portable. Large imports can exceed the browser's local storage quota. Export remains available in that case.

## Verification

Run the frontend checks from `frontend/`. The Playwright suite starts its own production server on port 3217, forces demo mode and rejects external HTTP requests.

```sh
npm run test
npm run build
npm run typecheck
npx playwright install chromium
npm run test:e2e
```

An existing Chromium executable can be supplied with `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. Change the test server port with `SCENEBORN_TEST_PORT`.

Run the art checks from the repository root with Python 3.12. The optional generator rewrites only the sample artwork and its manifest.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/python -m pytest -q backend/tests
.venv/bin/python scripts/illustrate_world.py
```

Vitest covers serialization, validation, source bounds, transforms, behaviour assignment, layer ordering, history and mode separation. Pytest checks each full-canvas alpha layer against its crop and compares the reconstructed illustration pixel-for-pixel. Playwright drives the editor, physics runtime, save/reload, portable archive and narrow-screen UI.

## Record the demo

1. At the overview, select **Layers**, then **Scene** to show the original illustration separating and recombining.
2. Open the editor. Select **Review sample layers**, then **Load sample world**. Keep the sign, traveler and crystal for the play sequence.
3. Drag the cottage and use **Compare original** to show the edit. Select the pine, choose **Sway**, and adjust its amplitude.
4. Enter **Play**. Press **E** at the sign, then walk left to collect the crystal. Show the inventory counter and use **Restart scene** to reset it.
5. Return to **Editor**, save, reload and export a ZIP. Capture the **Demo mode** indicator when recording the sample decomposition.

## Live integration and cost

The Phase 1 demo makes zero model requests. `SCENEBORN_MODE=live` displays an explicit setup state. The backend provider adapter, credentials, job processing, caching and spending ledger belong to later phases.

For the planned live setup, Google requires a billed Cloud project, the Vertex AI API and sufficient project access. Application Default Credentials can be established with `gcloud auth application-default login`. The future backend will use model ID `gemini-nano-banana-3` at the global endpoint. Keep credentials outside the frontend and repository. [Google model guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-nano-banana-3)

Raster decomposition uses a prompt, PNG output and an automatic or omitted background setting. Google recommends 2K with HIGH thinking for alignment. SceneBorn's planned 1K option will allow lower-cost experiments. The adapter must inspect individual image parts and support reviewing partial output. [Transparent image and layer guide](https://docs.cloud.google.com/gemini/platform/models/capabilities/transparent-images) · [SVG workflow reference](https://docs.cloud.google.com/gemini/platform/models/capabilities/svg-layering)

As reviewed on 9 December 2026, the official standard global rates imply approximately USD 0.034 per 1K output layer or USD 0.05 per 2K output layer. Six outputs therefore estimate to USD 0.204 or USD 0.30 before input, text and reasoning charges. The live adapter will need configurable rates, explicit confirmation and a USD 5 development budget with reservations. Application estimates cannot guarantee a provider billing cap. [Google Cloud pricing](https://cloud.google.com/model-garden/pricing)

## Scope and limitations

The first version includes one hand-authored sample, a rectangular walkable region and a single controlled player. Rotated colliders use the axis-aligned enclosing rectangle. Scene saves are local to one browser and port. Keyboard movement is intended for desktop play. ZIPs open in SceneBorn. A standalone HTML player is a later deliverable.

General illustration upload, cloud image generation and decomposition, FastAPI endpoints, SQLite persistence, provider error handling and live cost controls are pending. In the planned live workflow Nano Banana 3 supplies raster assets. SceneBorn owns the compiler, scene logic, behaviour engine, editor and runtime. [Architecture](ARCHITECTURE.md) · [Phased implementation plan](IMPLEMENTATION_PLAN.md)
