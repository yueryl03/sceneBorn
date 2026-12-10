import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, JSONResponse

from .jobs import Jobs
from .models import Asset, Job, Options, SavedScene, Scene, StartJob, Summary
from .provider import MODEL, Config, decompose
from .storage import MAX_BYTES, MB, Storage, decode


def create_app(config=None, data_dir=None, provider=decompose):
    cfg = config or Config.environment()

    @asynccontextmanager
    async def lifespan(app):
        app.state.store = Storage(
            Path(
                data_dir
                or os.getenv("SCENEBORN_DATA_DIR")
                or Path(__file__).resolve().parents[1] / "data"
            )
        )
        app.state.jobs = Jobs(app.state.store, cfg, provider)
        yield
        app.state.jobs.pool.shutdown(wait=True)

    app = FastAPI(title="SceneBorn Studio", lifespan=lifespan)

    @app.middleware("http")
    async def local_writes(request, call_next):
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            if request.headers.get("x-sceneborn-request") != "studio":
                return JSONResponse(
                    {"detail": "Missing studio request header"}, status_code=403
                )
            if int(request.headers.get("content-length", "0")) > 36 * MB:
                return JSONResponse({"detail": "Request too large"}, status_code=413)
        return await call_next(request)

    @app.exception_handler(ValueError)
    async def invalid_input(request, error):
        return JSONResponse({"detail": str(error)[:300]}, status_code=422)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.get("/api/mode")
    def mode():
        return {
            "mode": cfg.mode,
            "model": MODEL,
            "projectConfigured": bool(cfg.project),
            "budget": cfg.budget,
        }

    @app.post("/api/assets/upload", response_model=Asset, status_code=201)
    async def upload(file: UploadFile):
        data = await file.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "Choose an image of 12 MB or less.")
        image = decode(data, file.content_type or "")
        return app.state.store.put(
            image, Path(file.filename or "Image").stem.strip() or "Image"
        )

    @app.get("/api/assets/{asset_id}")
    def asset(asset_id: str, thumbnail: bool = False):
        path = (
            app.state.store.thumbnail(asset_id)
            if thumbnail
            else app.state.store.path(asset_id)
        )
        return FileResponse(
            path,
            media_type="image/png",
            headers={
                "Cache-Control": "private, max-age=31536000, immutable",
                "X-Content-Type-Options": "nosniff",
            },
        )

    @app.post("/api/decompositions/quote")
    def quote(options: Options):
        if cfg.mode != "live":
            raise HTTPException(409, "Google decomposition is disabled in demo mode.")
        return app.state.jobs.quote(options)[0]

    @app.post("/api/decompositions", response_model=Job, status_code=202)
    def start(options: StartJob):
        return app.state.jobs.get(app.state.jobs.start(options))

    @app.get("/api/jobs/{job_id}", response_model=Job)
    def job(job_id: str):
        return app.state.jobs.get(job_id)

    @app.get("/api/requests/{key}", response_model=Job)
    def lookup_request(key: str):
        with app.state.store.db() as db:
            row = db.execute("SELECT job FROM requests WHERE key=?", (key,)).fetchone()
        if not row:
            raise HTTPException(404, "No submitted job was found for this request.")
        return app.state.jobs.get(row["job"])

    @app.get("/api/usage")
    def usage():
        with app.state.store.db() as db:
            return app.state.jobs.usage(db)

    @app.post("/api/scenes", response_model=SavedScene, status_code=201)
    def create(scene: Scene):
        return app.state.store.save(scene, None)

    @app.get("/api/scenes", response_model=list[Summary])
    def scenes():
        return app.state.store.scenes()

    @app.get("/api/scenes/{scene_id}", response_model=SavedScene)
    def scene(scene_id: str):
        return app.state.store.scene(scene_id)

    @app.patch("/api/scenes/{scene_id}", response_model=SavedScene)
    def update(scene_id: str, data: SavedScene):
        if scene_id != data.scene.id:
            raise HTTPException(422, "Scene IDs must match.")
        return app.state.store.save(data.scene, data.revision)

    @app.delete("/api/scenes/{scene_id}", status_code=204)
    def delete(scene_id: str, revision: int = Query(ge=1)):
        with app.state.store.db() as db:
            if not db.execute(
                "DELETE FROM scenes WHERE id=? AND revision=?", (scene_id, revision)
            ).rowcount:
                raise HTTPException(
                    409,
                    "The scene changed or was already removed. Refresh the library.",
                )

    return app
