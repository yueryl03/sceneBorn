import base64
import hashlib
import io
import os
import re
import sqlite3
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

from fastapi import HTTPException
from PIL import Image, ImageOps

from .models import Asset, Layer, Result, SavedScene, Scene, Summary

MB = 1024 * 1024
MAX_BYTES = 12 * MB
MAX_PIXELS = 16 * 1024 * 1024
FORMATS = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}


def decode(data: bytes, mime: str) -> Image.Image:
    if len(data) > MAX_BYTES:
        raise ValueError("Image exceeds 12 MB")
    try:
        with Image.open(io.BytesIO(data)) as src:
            if FORMATS.get(mime) != src.format or src.format not in FORMATS.values():
                raise ValueError("Content does not match the image type")
            if (
                max(src.size) > 8192
                or src.width * src.height > MAX_PIXELS
                or getattr(src, "n_frames", 1) != 1
            ):
                raise ValueError(
                    "Use one image of at most 16 megapixels and 8192 px per side"
                )
            return ImageOps.exif_transpose(src).convert("RGBA")
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Cannot decode this image") from exc


class Storage:
    def __init__(self, root: Path):
        self.root = root
        self.files = root / "assets"
        self.files.mkdir(parents=True, exist_ok=True)
        self.thumbs = root / "thumbnails"
        self.thumbs.mkdir(parents=True, exist_ok=True)
        with self.db() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript("""
                CREATE TABLE IF NOT EXISTS scenes(
                    id TEXT PRIMARY KEY, name TEXT NOT NULL, preview TEXT NOT NULL, origin TEXT NOT NULL,
                    layers INTEGER NOT NULL, graph TEXT NOT NULL, revision INTEGER NOT NULL, updated REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS jobs(
                    id TEXT PRIMARY KEY, cache_key TEXT NOT NULL, state TEXT NOT NULL, source TEXT NOT NULL,
                    result TEXT, error TEXT, latency REAL, count INTEGER DEFAULT 0, usage TEXT, estimate REAL,
                    reserved REAL NOT NULL, spent REAL NOT NULL DEFAULT 0, created REAL NOT NULL);
                CREATE INDEX IF NOT EXISTS jobs_by_key ON jobs(cache_key,state);
                CREATE TABLE IF NOT EXISTS requests(key TEXT PRIMARY KEY, job TEXT NOT NULL);
            """)
            db.execute("""UPDATE jobs SET state='interrupted', error='Server restarted before completion.'
                          WHERE state IN ('queued','running')""")

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.root / "studio.sqlite", timeout=10)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def path(self, asset_id: str):
        if not re.fullmatch(r"a-[0-9a-f]{64}", asset_id):
            raise HTTPException(404, "Unknown asset")
        path = self.files / (asset_id + ".png")
        if not path.is_file():
            raise HTTPException(404, "Asset is missing")
        return path

    def thumbnail(self, asset_id: str):
        source = self.path(asset_id)
        target = self.thumbs / source.name
        if not target.exists():
            with Image.open(source) as image:
                image.thumbnail((256, 192), Image.Resampling.LANCZOS)
                with tempfile.NamedTemporaryFile(dir=self.thumbs, delete=False) as tmp:
                    image.save(tmp, format="PNG")
            os.replace(tmp.name, target)
        return target

    def put(self, image: Image.Image, name: str) -> Asset:
        buf = io.BytesIO()
        image.save(buf, format="PNG")
        data = buf.getvalue()
        if len(data) > MAX_BYTES:
            raise ValueError(
                "Decoded PNG exceeds 12 MB. Choose a smaller illustration."
            )
        key = "a-" + hashlib.sha256(data).hexdigest()
        file = self.files / (key + ".png")
        if not file.exists():
            with tempfile.NamedTemporaryFile(dir=self.files, delete=False) as tmp:
                tmp.write(data)
            os.replace(tmp.name, file)
        return Asset(
            id=key,
            name=name[:90] or "Image",
            url="/api/assets/" + key,
            width=image.width,
            height=image.height,
        )

    def process(self, images: list[bytes], expected: int, threshold: int) -> Result:
        layers, warnings = [], []
        for i, data in enumerate(images, 1):
            try:
                image = decode(data, "image/png")
            except ValueError as exc:
                warnings.append(f"Output {i}: {exc}.")
                continue
            raw = self.put(image, f"Output {i}")
            alpha = image.getchannel("A")
            opaque = alpha.getextrema() == (255, 255)
            bounds = alpha.point(lambda a: 255 if a > threshold else 0).getbbox()
            if not bounds:
                warnings.append(f"Output {i} is empty.")
                continue
            asset = raw if opaque else self.put(image.crop(bounds), f"Layer {i}")
            layers.append(
                Layer(
                    asset=asset,
                    rawId=raw.id,
                    opaque=opaque,
                    x=bounds[0],
                    y=bounds[1],
                    canvasWidth=image.width,
                    canvasHeight=image.height,
                )
            )
        if not any(layer.opaque for layer in layers):
            raise ValueError("The response contains no opaque background plate.")
        if len(layers) != expected:
            warnings.append(
                f"Requested {expected} layers and received {len(layers)} usable layers."
            )
        if sum(layer.opaque for layer in layers) > 1:
            warnings.append("Several images are opaque. Choose the background to keep.")
        return Result(layers=layers, warnings=warnings)

    def save(self, scene: Scene, revision: int | None):
        for asset in scene.assets:
            if asset.url.startswith("data:"):
                image = decode(
                    base64.b64decode(asset.url.split(",", 1)[1], validate=True),
                    "image/png",
                )
                if image.size != (asset.width, asset.height):
                    raise ValueError(
                        "Embedded PNG dimensions do not match its asset metadata"
                    )
                asset.url = self.put(image, asset.name).url
            else:
                if asset.url.startswith("/api/assets/"):
                    path = self.path(asset.url.rsplit("/", 1)[1])
                else:
                    path = (
                        Path(__file__).resolve().parents[2]
                        / "frontend/public"
                        / asset.url.lstrip("/")
                    )
                    if not path.is_file():
                        raise ValueError("Bundled asset is missing")
                with Image.open(path) as img:
                    if img.size != (asset.width, asset.height):
                        raise ValueError("Asset dimensions do not match its image")
        preview = next(a.url for a in scene.assets if a.id == scene.source.assetId)
        if preview.startswith("/api/assets/"):
            preview += "?thumbnail=true"
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            graph = scene.model_dump_json()
            row = db.execute(
                "SELECT revision,graph FROM scenes WHERE id=?", (scene.id,)
            ).fetchone()
            if row and revision is None and row["graph"] == graph:
                return SavedScene(scene=scene, revision=row["revision"])
            if row is None and revision is not None:
                raise HTTPException(404, "Scene no longer exists")
            if row and row["revision"] != revision:
                raise HTTPException(
                    409,
                    "Another save already exists. Reopen this scene or save a copy.",
                )
            rev = (revision or 0) + 1
            db.execute(
                "INSERT OR REPLACE INTO scenes VALUES(?,?,?,?,?,?,?,?)",
                (
                    scene.id,
                    scene.name,
                    preview,
                    scene.source.origin,
                    len(scene.objects) + 1,
                    graph,
                    rev,
                    time.time(),
                ),
            )
        return SavedScene(scene=scene, revision=rev)

    def scenes(self):
        with self.db() as db:
            return [
                Summary(**dict(row))
                for row in db.execute(
                    "SELECT id,name,preview,origin,layers,revision,updated FROM scenes ORDER BY updated DESC"
                )
            ]

    def scene(self, scene_id):
        with self.db() as db:
            row = db.execute(
                "SELECT graph,revision FROM scenes WHERE id=?", (scene_id,)
            ).fetchone()
        if not row:
            raise HTTPException(404, "Scene not found")
        return SavedScene(
            scene=Scene.model_validate_json(row["graph"]), revision=row["revision"]
        )
