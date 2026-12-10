# SceneBorn

*One image. An entire world to explore.*

SceneBorn turns layers of an illustration into an editable, playable 2D world. Upload your own image, review its layers and save as many scenes as you need in the local library. The bundled example, **Mosslight Hollow**, uses six layers of original programmatic pixel art.

![Mosslight Hollow in the scene editor, with the woodland cottage selected on the canvas and its position, scale and rotation in the inspector.](docs/images/scene-editor.png)

## Run on macOS

Use Python 3.12 and Node.js 22.12 or later. From the repository root, start the local API in one terminal.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
cp .env.example .env
.venv/bin/python -m uvicorn sceneborn.api:create_app --factory --app-dir backend --host 127.0.0.1 --port 8216 --env-file .env
```

Start the frontend in a second terminal.

```sh
cd frontend
npm ci
npm run dev -- --hostname 127.0.0.1 --port 3216
```

Open the [overview](http://127.0.0.1:3216/), [upload an image](http://127.0.0.1:3216/studio?upload=1) or [open the scene library](http://127.0.0.1:3216/studio?library=1). Demo is the default. After dependency installation it runs entirely on loopback. A production preview uses `npm run build` followed by `npm run start -- --hostname 127.0.0.1 --port 3216` from `frontend/`. The frontend server's `SCENEBORN_API_URL` can override the default backend address of `http://127.0.0.1:8216`.

## Upload and manage scenes

### Create a scene from an image

Choose **Upload image** on the overview or inside the editor. Drop a single PNG, JPEG or WebP, up to 12 MB and 16 megapixels. Give the scene a name. In Demo mode, **Create background scene** uses your image as the backdrop and optionally adds the sample traveler. Use **3D layers** or **Play** immediately.

![The Demo upload dialog previews a valley illustration, names the scene The quiet valley and offers a playable traveler.](docs/images/image-upload.png)

In Live mode, describe one to five foreground subjects. Review the estimate and explicitly confirm the request to send the image to Google. When it finishes, compare the returned background and objects to the original, keep or rename individual layers, set their order and position, and optionally designate a character. **Create scene** saves the result and opens the editor. Reopen **Upload image** in the same tab to resume a submitted job.

### Manage saved scenes

Open **Scene library** to switch scenes, save the current edits as an independent copy, import a ZIP or delete a saved scene. To rename the current scene, edit **Scene settings → Scene name**, then **Save**. You can reopen a saved scene using its URL. Revisions detect conflicting edits from another tab.

![The scene library lists The quiet valley as a two-layer upload and Mosslight Hollow as a six-layer sample.](docs/images/scene-library.png)

The API keeps scenes, PNG assets and jobs under `backend/data/`. The browser remembers which scene you opened. On first use, the studio imports a valid save from the earlier browser-only version. Export a scene as a ZIP to take it to another machine.

## What works

- Separate and recombine the actual sample layers on the overview. Select a thumbnail to inspect its dimensions and open its object in the editor.
- Switch **Scene viewport → 3D layers** to inspect the current scene as transparent image planes. Drag or use arrow keys to orbit, click an object or layer label to select it, and adjust **Separation** to reassemble the scene. At 0%, select a foreground asset and drag it on the canvas to move it. Undo restores its previous position. Hierarchy and inspector edits appear immediately. The view works locally and opens directly at `/studio?view=layers`.

  ![At 85% separation, six labeled planes show the landscape, cottage, pine, sign, crystal and traveler in draw order.](docs/images/layer-stack.png)

- Open **Review sample layers** to inspect the simulated decomposition. Rename, reorder or omit foreground objects before loading the scene.
- Select an object on the canvas or in the hierarchy. Drag it to move, drag a corner to scale, or use the circular rotation control. The inspector supports numeric transforms, normalized anchors, opacity, draw depth, parallax, behaviour parameters, collider bounds and interaction text.
- Toggle visibility, drag hierarchy rows to reorder objects, filter the asset library, compare against the original illustration, and inspect grid or collider overlays. Scene settings include the walkable rectangle, player spawn and camera zoom.
- Play with WASD or arrow keys. Read the nearby trail sign with **E** and walk over the purple crystal to collect it. The player uses single-frame bobbing. Play Mode includes camera follow, rectangular Arcade Physics collisions, inventory, restart and fullscreen.
- Undo and redo edits. **Save** updates the current scene in the local library. Reloading `/studio` restores the last scene opened in this browser. An explicit sample link opens the original sample. Returning from Play preserves the editor graph.
- **Export** downloads a ZIP with the graph, original illustration, background, foreground PNGs, asset metadata and behaviour configuration. Open **Scene library → Import ZIP** to restore it. Saving the imported scene writes its embedded PNGs to local asset storage.

## Verification

Run the frontend checks from `frontend/`. Playwright starts its own production previews and disposable API workspaces. Its Live-mode tests inject a local provider that returns PNG fixtures. The browser suite rejects external HTTP requests.

```sh
npm run test
npm run build
npm run typecheck
npx playwright install chromium
npm run test:e2e
```

An existing Chromium executable can be supplied with `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. Change the base port with `SCENEBORN_TEST_PORT`. The suite uses the base port, base+1, base+100 and base+101.

Run the backend checks from the repository root after installing the Python dependencies above. The optional generator rewrites only the sample artwork and its manifest.

```sh
.venv/bin/python -m pytest -q backend/tests
.venv/bin/python scripts/illustrate_world.py
```

Vitest covers serialization, validation, source bounds, transforms, behaviour assignment, layer ordering, history and mode separation. Pytest checks sample reconstruction, crop coordinates, upload decoding, scene storage, caching, idempotency, concurrent reservations and partial or failed jobs. Playwright drives the editor, physics runtime, archive exchange, image upload, library management and generated-layer review.

## Record the demo

1. At the overview, select **Layers**, then **Scene** to show the original illustration separating and recombining.
2. Open the editor. Select **Review sample layers**, then **Load sample world**. Keep the sign, traveler and crystal for the play sequence.
3. Drag the cottage and use **Compare original** to show the edit. Select the pine, choose **Sway**, and adjust its amplitude.
4. Enter **Play**. Press **E** at the sign, then walk left to collect the crystal. Show the inventory counter and use **Restart scene** to reset it.
5. Return to **Editor**, save, reload and export a ZIP. Capture the **Demo mode** indicator when recording the sample decomposition.

## Live integration and cost

Demo uses local assets and uploads. To enable Live on your own machine, use a billed Cloud project with access to the model, the Vertex AI API enabled, and permission to invoke the model. Set up Application Default Credentials on the machine running FastAPI.

```sh
gcloud auth application-default login
gcloud services enable aiplatform.googleapis.com --project=YOUR_PROJECT_ID
```

Set `SCENEBORN_MODE=live` and `GOOGLE_CLOUD_PROJECT=YOUR_PROJECT_ID` in the root `.env`, then restart the API. Keep credentials on the backend. The official SDK calls `gemini-nano-banana-3` on the global endpoint. For larger responses you can configure `SCENEBORN_GCS_PREFIX=gs://your-bucket/sceneborn` and grant the project and calling identity the required bucket access for output and retrieval. Inline PNG is the default. [Google model guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-nano-banana-3) · [Raster layer guide](https://docs.cloud.google.com/gemini/platform/models/capabilities/transparent-images)

For example, one background and two foreground images at 1K estimate to USD 0.102 in image output. The defaults are USD 0.034 per 1K output image and USD 0.05 per 2K output image. Input, text and reasoning may add charges. Rates are configurable. The UI shows the estimate before submission. Reusing a cached result makes no model call. [Google Cloud pricing](https://cloud.google.com/model-garden/pricing)

The local development budget defaults to USD 5. Before dispatch, SQLite reserves the expected image cost plus USD 0.10 of headroom per request. After success it accounts for the larger of reserved and observed output estimates, including headroom. Ambiguous failures and interrupted jobs retain reservations for reconciliation. Failed jobs require a new explicit confirmation to try again. Google determines the actual bill, which can exceed local estimates. Run one API worker per data directory.

## Scope and limitations

The adapter and UI are tested with offline model responses. A paid live request and the quality of layers from a real image require verification with an authorized Google Cloud project. The model can return missing objects or misaligned layers. The review screen supports manual selection and placement. A generated scene uses one rectangular walkable region and at most one controlled player. Keyboard movement is intended for desktop play. Rotated colliders use their axis-aligned enclosing rectangle.

SceneBorn supplies the compiler, behaviours, editor and Phaser runtime. Nano Banana 3 supplies raster images in Live mode. Prompt-only image generation, per-layer appearance editing and standalone HTML export are planned. [Architecture](ARCHITECTURE.md) · [Implementation plan](IMPLEMENTATION_PLAN.md)
