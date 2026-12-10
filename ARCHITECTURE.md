# SceneBorn architecture

## Editor and runtime

A deterministic art generator produces a background, tightly cropped transparent PNGs, an original composite and an asset manifest. The sample scene compiler maps source bounds to the scene graph. The editor and player consume the same versioned graph. All sample files are served from the Next.js origin.

The editor records immutable graph snapshots in Zustand. A gesture commits one undo step. Scene coordinates use logical pixels with the origin at the top left. Object x/y describe the unrotated top-left corner. Normalized anchors define the pivot for both renderers. Bounds and offsets for Arcade colliders are object-local. Changing modes mounts a new Phaser game with a copy of the editor graph. Session-only player coordinates, dialogue and inventory are discarded when leaving Play.

Behaviours are enumerated data interpreted by local code. Assets never contain scripts. The local API stores explicitly saved scenes. The browser stores the last-open scene ID and a same-tab upload draft. The sample remains available after edits. No provider client is linked into the frontend.

## Upload, decomposition and storage

The Next.js server proxies same-origin `/api/` requests to a loopback FastAPI service. Uploaded PNG, JPEG and WebP files are decoded, orientation-normalized, size-checked and stored as content-addressed PNGs. On-demand thumbnails use a separate file cache. SQLite in the same data directory holds scene graphs, revision numbers, job results, idempotency mappings and the budget ledger. Create, update and delete operations use transactions. A saved scene has a stable ID and a revision for conflict detection. Copies and new imports receive their own IDs.

In Demo mode, the scene compiler uses the upload as the background and optionally adds the bundled traveler. In Live mode, a foreground-object list and resolution produce a local quote. An explicit confirmation submits a background job. A hash of the image, prompt, model, SDK version and settings identifies reusable results. SQLite checks for duplicate requests and reserves the estimated cost before dispatch. The official Google Gen AI SDK calls the global endpoint once. Ambiguous failures and interrupted jobs keep their reservations. The app runs one API process per data directory.

The backend filters thought parts and decodes each final PNG. It keeps the full frame, extracts visible alpha bounds, crops the sprite and records its original coordinates. Review lets the user select the opaque background, compare against the upload, inspect warnings, choose objects and confirm the placement of differently sized layers. The browser compiles accepted layers and a designated player into the same graph as the bundled sample. Model output contains no executable behaviour.

## Verification

Vitest checks graph invariants and editing. Pytest covers PNG reconstruction, asset normalization, layer extraction, scene CRUD and revisions, job lifecycle, the SDK request, cache and budget transactions. Playwright drives a real Next.js server, API and Phaser runtime, including a second disposable workspace with an injected offline provider. See the README for setup and limits.

## Implemented modules

- `scripts/illustrate_world.py` paints the original scene, writes full-size RGBA layers and crops, and records source bounds. `frontend/public/world/art.json` is the input to the sample compiler.
- `frontend/lib/scene.ts` defines the TypeScript and runtime-validated Zod contract, behaviour allowlist, transforms and sample compiler. Layers and assets have independent identifiers.
- `frontend/lib/store.ts` owns up to 60 undo snapshots, redo and the current saved baseline. `frontend/components/Stage.tsx` keeps pointer previews transient until release.
- `frontend/lib/game.ts` implements the Phaser scene. Rendered sprites use pivot-based transforms. An invisible player physics body drives the avatar. Static bodies use the enclosing rectangle of each transformed collider. Interaction key presses are buffered until the next simulation frame.
- `frontend/lib/archive.ts` exports local PNGs into a portable archive. Import checks the archive budget, asset references, PNG headers, decoded dimensions and graph before replacing editor state.
- `frontend/components/ModeGate.tsx` evaluates the server-side mode before rendering. The backend reports the operational mode and enforces the paid request boundary.
- `backend/sceneborn/` implements the typed HTTP API, asset store, job executor and Google adapter. `frontend/lib/workspace.ts` provides the API client and compiles reviewed uploads.
- `frontend/components/UploadScene.tsx` handles upload, price confirmation, job recovery and layer review. `SceneLibrary.tsx` manages stored scenes. The browser also performs sample-layer confirmation and ZIP exchange.
