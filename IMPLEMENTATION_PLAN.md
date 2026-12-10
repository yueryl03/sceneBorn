# SceneBorn implementation plan

The starting workspace was empty. Phase 1 is the requested first delivery. Each phase has an offline acceptance gate before the next integration is added.

1. **Playable vertical slice.** Ship an original layered woodland scene, versioned scene graph, validated behaviour registry, undoable Zustand editor, local save/reload and a Phaser Arcade runtime. Run unit tests, production build and browser tests from layer selection through play and save.
2. **Compiler and storage.** Add FastAPI/Pydantic, SQLite migrations, file-backed assets, decoded upload validation, alpha threshold cropping, thumbnails, source bounds, alignment warnings and manual layer confirmation. Verify exact reconstruction, rejection cases and interrupted-job recovery with pytest.
3. **Cloud generation.** Recheck the official model, transparency and pricing guides. Add the Google Gen AI SDK backend adapter for the global endpoint, persistent jobs, explicit paid confirmation, no retries, deterministic cache keys, idempotency and transactional budget reservations. Test with recorded or synthetic provider *fixtures only*. A live smoke test requires separate user confirmation.
4. **Complete the workflows.** Connect upload, optional image generation, review, compilation, persistence, portable ZIP import/export, usage and errors. Verify live failures stay visible. Add the ivory introduction and full asset decomposition walkthrough.
5. **Release verification.** Exercise an offline clean install, Chromium workflows, invalid inputs and concurrent budget reservations. Document the demo recording sequence, limitations, setup and separately verified live functionality. Consider standalone HTML export after the core workflow passes.

## Phase 1 delivery report

**Implemented.** The sample compiles into a validated graph and opens in an editable canvas. Play Mode runs all seven registered behaviours locally. The six-layer review, original-image comparison, exploded preview, local save/reload and portable ZIP exchange are functional.

**Files.** The Next.js routes and styles are in `frontend/app/`. Editor, inspector, layer review and player components are in `frontend/components/`. The graph, editor history, runtime and ZIP implementation are in `frontend/lib/`. The sample PNGs and manifest are in `frontend/public/world/`, with their generator in `scripts/illustrate_world.py`. Test sources are in `frontend/tests/`, `frontend/e2e/` and `backend/tests/`. The root README, architecture, plan and environment example describe this release.

**Acceptance run.** On Apple Silicon, 15 Vitest tests, 6 pytest cases and 4 Chromium Playwright tests passed. The production build and strict TypeScript check passed. The browser suite exercised moving a layer, editing behaviour, entering Play, moving the traveler, reading the sign, collecting the crystal, restarting, saving and reloading. It also verified ZIP round-trip, mobile navigation and an actual collision with networking disabled. Desktop and mobile layouts received a visual check. Paid provider calls during implementation and testing totaled zero.

**Status at the Phase 1 milestone.** This milestone shipped the bundled sample and scene archives with one browser save. The upload and library release below supersedes that storage design.

## Layer inspection and appearance editing

**Available locally.** The studio and overview render the same scene graph as a stack of raster planes. The viewer uses the confirmed draw order and object transforms. Orbit and separation belong to the preview camera. The editor keeps the same object data for gameplay, history and export. [Google's interactive layer example](https://storage.googleapis.com/deepmind-media/DeepMind.com/Models/nano-banana/layers/index.html)

**Proposed first live editing feature.** Select the cottage, paint the roof region and enter “Give the tiles a weathered copper finish. Keep their shape, pixel scale and afternoon shadows.” Offer an optional rectangular swatch from the source illustration or another scene asset. For example, sample the cottage door's wood grain and apply it to the trail sign. Natural-language edits and HEX recolouring are documented, and a crop can supply a style reference. The generated grain and palette need visual review. [Official editing examples](https://blog.google/innovation-and-ai/models-and-research/gemini-models/nano-banana-3/) · [Mask and reference-image requirements](https://docs.cloud.google.com/gemini/platform/models/capabilities/mask-edit-images)

For same-silhouette variants, place the isolated asset on an opaque working plate large enough for the API. Rasterize the brush selection intersected with the original alpha as a same-size black-and-white mask. Tag the base and mask explicitly when sending a reference swatch. Map the candidate back into asset coordinates, apply only approved pixels, retain the original alpha and preview both the crop and the full scene. On acceptance, allocate a new asset ID for that object. Its collider, behaviour and other instances can then keep their existing settings. Reuse Phase 3's confirmation, budget reservation and request cache. This workflow still requires implementation and live quality evaluation.

**Local companion.** A palette replacement could keep the existing pixel pattern and shade ramps for exact art direction. A subsequent gameplay feature could switch between approved variants when a predefined event fires, such as lighting the cottage windows after collecting a crystal. Runtime switching would reuse those assets without any model call.


## Upload and scene library delivery

Users can upload their own illustrations, compile a background scene in Demo mode, and save or switch between independently editable scenes. The migration carries forward the previous browser save. The FastAPI backend handles PNG asset storage, thumbnail generation, SQLite revisions and explicit confirmed Live-mode decomposition with the Google SDK. The studio supports cost review, progress, result comparison, partial-layer review and player assignment.

The new code lives in `backend/sceneborn/`, `frontend/app/api/`, `frontend/lib/workspace.ts`, and the upload and scene library components. Tests cover completed and failed jobs, concurrent reservations, offline fixture decomposition through Play, independent scene copies, renaming and deletion. A paid Google smoke test is pending an authorized project and confirmation. Prompt-only source generation, per-layer colour and texture editing, and standalone HTML export remain future work.
