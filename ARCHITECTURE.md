# SceneBorn architecture

## Phase 1 data flow

A deterministic art generator produces a background, tightly cropped transparent PNGs, an original composite and an asset manifest. The sample scene compiler maps source bounds to the scene graph. The editor and player consume the same versioned graph. All sample files are served from the Next.js origin.

The editor records immutable graph snapshots in Zustand. A gesture commits one undo step. Scene coordinates use logical pixels with the origin at the top left. Object x/y describe the unrotated top-left corner. Normalized anchors define the pivot for both renderers. Bounds and offsets for Arcade colliders are object-local. Changing modes mounts a new Phaser game with a copy of the editor graph. Session-only player coordinates, dialogue and inventory are discarded when leaving Play.

Behaviours are enumerated data interpreted by local code. Assets never contain scripts. Browser persistence stores explicitly saved scenes. The sample remains available after edits. No provider client is linked into the frontend.

## Backend boundary for subsequent phases

FastAPI owns secrets, job execution, budget accounting, asset decoding and persistence. SQLite stores jobs, cache entries, reservations, usage, asset metadata and versioned graphs. Local files hold originals, raw provider outputs, cropped PNGs and thumbnails. Only server-generated asset identifiers address files. Scene schema versions are validated on both sides.

The compiler should treat model output as untrusted raster data. Preserve the source rectangle of each alpha crop, flag opaque/empty or differently sized layers for review, and never stretch uncertain outputs to fit. The user confirms layer identity, ordering and position before compilation.

The live adapter will use the official Google Gen AI SDK. Nano Banana 3 supplies visual assets. SceneBorn supplies the compiler, behaviours, editor and runtime. A unique idempotency key and SHA-256 settings/content cache are checked before atomically reserving budget and enqueuing paid work. Ambiguous interrupted jobs retain their reservations pending reconciliation. No automatic paid retries or demo fallback. Costs without a verified price or usage record remain unknown.

## Verification boundaries

Vitest checks graph invariants and editing. Playwright drives the local Next.js app and Phaser runtime. Future pytest suites cover the Python compiler, storage, ZIP importer and mocked provider boundary. Automated tests run without paid credentials.

## Implemented modules

- `scripts/illustrate_world.py` paints the original scene, writes full-size RGBA layers and crops, and records source bounds. `frontend/public/world/art.json` is the input to the sample compiler.
- `frontend/lib/scene.ts` defines the TypeScript and runtime-validated Zod contract, behaviour allowlist, transforms and sample compiler. Layers and assets have independent identifiers.
- `frontend/lib/store.ts` owns up to 60 undo snapshots, redo and explicit local persistence. `frontend/components/Stage.tsx` keeps pointer previews transient until release.
- `frontend/lib/game.ts` implements the Phaser scene. Rendered sprites use pivot-based transforms. An invisible player physics body drives the avatar. Static bodies use the enclosing rectangle of each transformed collider. Interaction key presses are buffered until the next simulation frame.
- `frontend/lib/archive.ts` exports local PNGs into a portable archive. Import checks the archive budget, asset references, PNG headers, decoded dimensions and graph before replacing editor state.
- `frontend/components/ModeGate.tsx` evaluates the server-side mode before rendering. The only supported runtime mode in Phase 1 is demo.

The browser performs sample-layer confirmation and ZIP exchange in this release. Future HTTP endpoints can reuse the versioned graph and archive contract while moving storage and untrusted upload processing to the backend.
