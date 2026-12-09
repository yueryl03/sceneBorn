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

**Remaining.** This phase supports the bundled sample and its scene archives. Storage currently holds one explicit browser save. The next implementation target is Phase 2's Python upload/asset compiler and SQLite persistence. Live model jobs, cost controls and standalone HTML export remain pending.
