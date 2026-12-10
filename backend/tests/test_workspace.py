import io
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from google.genai import types
from PIL import Image, ImageDraw

from backend.sceneborn.api import create_app
from backend.sceneborn.models import Options
from backend.sceneborn.provider import Config, Reply, decompose, read_response
from backend.sceneborn.storage import Storage

HEADERS = {"x-sceneborn-request": "studio"}


def png(img):
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def sample():
    bg = Image.new("RGB", (96, 64), "#668877")
    fg = Image.new("RGBA", bg.size)
    ImageDraw.Draw(fg).rectangle((16, 20, 29, 48), fill="gold")
    fg.putpixel((0, 0), (255, 0, 0, 2))
    return [png(fg), png(bg)]


def upload(c):
    r = c.post(
        "/api/assets/upload", files={"file": ("new.png", sample()[1], "image/png")}
    )
    assert r.status_code == 201, r.text
    return r.json()


def options(c):
    return {
        "sourceId": upload(c)["id"],
        "objects": ["lantern"],
        "resolution": "1K",
        "thinking": "HIGH",
    }


def payload(c, opts, key="key-first-request"):
    quote = c.post("/api/decompositions/quote", json=opts).json()
    return {**opts, "confirmed": True, "quoteKey": quote["key"], "idempotencyKey": key}


def wait(c, job):
    for _ in range(100):
        data = c.get("/api/jobs/" + job).json()
        if data["state"] not in ["queued", "running"]:
            return data
        time.sleep(0.02)
    raise AssertionError("Job did not finish")


def test_upload_graph_crud_and_demo_isolation(tmp_path):
    def forbidden(*args):
        pytest.fail("Demo dispatched an AI request")

    with TestClient(
        create_app(Config("demo", ""), tmp_path, forbidden), headers=HEADERS
    ) as c:
        assert (
            c.post(
                "/api/assets/upload", files={"file": ("wrong.png", b"bad", "image/png")}
            ).status_code
            == 422
        )
        assert (
            c.post(
                "/api/assets/upload",
                files={"file": ("wrong.jpg", sample()[1], "image/jpeg")},
            ).status_code
            == 422
        )
        a = upload(c)
        assert c.get(a["url"]).headers["content-type"] == "image/png"
        scene = {
            "name": "My world",
            "id": "s-first",
            "version": 1,
            "width": 96,
            "height": 64,
            "assets": [a],
            "objects": [],
            "source": {
                "assetId": a["id"],
                "name": "new",
                "origin": "upload",
                "width": 96,
                "height": 64,
            },
            "settings": {"pixelArt": False, "cameraZoom": 1},
            "backgroundAsset": a["id"],
            "backgroundVisible": True,
            "spawn": {"x": 4, "y": 10},
            "walkable": {"x": 0, "y": 0, "width": 96, "height": 64},
        }
        first = c.post("/api/scenes", json=scene)
        assert first.status_code == 201, first.text
        assert c.post("/api/scenes", json=scene).json() == first.json()
        assert (
            c.post("/api/scenes", json={**scene, "name": "Different scene"}).status_code
            == 409
        )
        thumbnail_url = c.get("/api/scenes").json()[0]["preview"]
        assert thumbnail_url.endswith("?thumbnail=true")
        assert Image.open(io.BytesIO(c.get(thumbnail_url).content)).width <= 256
        assert (
            c.post("/api/scenes", json={**scene, "id": "s-second"}).status_code == 201
        )
        assert len(c.get("/api/scenes").json()) == 2
        scene["name"] = "Renamed"
        assert (
            c.patch("/api/scenes/s-first", json={"scene": scene, "revision": 1}).json()[
                "revision"
            ]
            == 2
        )
        assert (
            c.patch(
                "/api/scenes/s-first", json={"scene": scene, "revision": 1}
            ).status_code
            == 409
        )
        assert c.delete("/api/scenes/s-first?revision=1").status_code == 409
        assert c.delete("/api/scenes/s-first?revision=2").status_code == 204
        denied = c.post(
            "/api/decompositions",
            json={
                "sourceId": a["id"],
                "objects": ["cat"],
                "confirmed": True,
                "quoteKey": "x" * 64,
                "idempotencyKey": "key-unauthorized",
            },
        )
        assert denied.status_code == 409
    with TestClient(
        create_app(Config("demo", ""), tmp_path, forbidden), headers=HEADERS
    ) as c:
        assert c.get("/api/scenes/s-second").json()["scene"]["name"] == "My world"


def test_live_job_cache_reservation_and_recovery(tmp_path):
    calls = []
    gate = threading.Event()

    def provider(*args):
        calls.append(1)
        gate.wait(3)
        return Reply(sample(), 2, {"total_token_count": 2000}, [])

    with TestClient(
        create_app(Config("live", "fixture", budget=0.2), tmp_path, provider),
        headers=HEADERS,
    ) as c:
        opts = options(c)
        req = payload(c, opts)
        assert (
            c.post("/api/decompositions", json={**req, "confirmed": False}).status_code
            == 422
        )
        with ThreadPoolExecutor(3) as pool:
            replies = list(
                pool.map(
                    lambda k: c.post(
                        "/api/decompositions", json={**req, "idempotencyKey": k}
                    ),
                    ["request-first-x", "request-second-x", "request-first-x"],
                )
            )
        assert all(r.status_code == 202 for r in replies)
        job = replies[0].json()["id"]
        assert all(r.json()["id"] == job for r in replies)
        assert c.get("/api/requests/request-first-x").json()["id"] == job
        other = payload(c, {**opts, "thinking": "MEDIUM"}, "new-second-request")
        assert c.post("/api/decompositions", json=other).status_code == 409
        assert c.get("/api/usage").json()["reserved"] > 0
        gate.set()
        result = wait(c, job)
        assert result["state"] == "completed" and result["count"] == 2
        fg, bg = result["result"]["layers"]
        assert not fg["opaque"] and bg["opaque"]
        assert (fg["x"], fg["y"], fg["asset"]["width"], fg["asset"]["height"]) == (
            16,
            20,
            14,
            29,
        )
        assert result["usage"]["total_token_count"] == 2000
        assert c.post("/api/decompositions/quote", json=opts).json()["cached"]
        assert (
            c.post("/api/decompositions", json=req).json()["id"] == job
            and len(calls) == 1
        )
        assert c.get("/api/usage").json()["reserved"] == 0


def test_partial_and_failed_jobs_never_use_sample_assets(tmp_path):
    results = [
        Reply([sample()[1], b"invalid"], 2, None, []),
        ValueError("Blocked response"),
    ]

    def provider(*args):
        value = results.pop(0)
        if isinstance(value, Exception):
            raise value
        return value

    with TestClient(
        create_app(Config("live", "fixture"), tmp_path, provider), headers=HEADERS
    ) as c:
        opts = options(c)
        partial = wait(
            c, c.post("/api/decompositions", json=payload(c, opts)).json()["id"]
        )
        assert partial["state"] == "completed" and partial["result"]["warnings"]
        assert len(partial["result"]["layers"]) == 1
        failed = wait(
            c,
            c.post(
                "/api/decompositions",
                json=payload(c, {**opts, "objects": ["tree"]}, "another-request-key"),
            ).json()["id"],
        )
        assert (
            failed["state"] == "failed"
            and failed["result"] is None
            and "Blocked" in failed["error"]
        )
        assert c.get("/api/usage").json()["reserved"] > 0
    store = Storage(tmp_path)
    with store.db() as db:
        db.execute("UPDATE jobs SET state='running' WHERE id=?", (failed["id"],))
    with TestClient(
        create_app(Config("live", "fixture"), tmp_path, provider), headers=HEADERS
    ) as c:
        assert c.get("/api/jobs/" + failed["id"]).json()["state"] == "interrupted"


def test_official_sdk_request_and_thought_filter(monkeypatch):
    fg, bg = sample()
    thought = types.Part.from_bytes(data=b"thought", mime_type="image/png")
    thought.thought = True
    response = types.GenerateContentResponse(
        candidates=[
            types.Candidate(
                finish_reason="STOP",
                content=types.Content(
                    parts=[
                        thought,
                        types.Part.from_bytes(data=fg, mime_type="image/png"),
                        types.Part.from_bytes(data=bg, mime_type="image/png"),
                    ]
                ),
            )
        ]
    )
    captured = {}

    class Client:
        def __init__(self, **kwargs):
            captured.update(kwargs)
            self.models = self

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def generate_content(self, **kwargs):
            captured.update(kwargs)
            return response

    monkeypatch.setattr("backend.sceneborn.provider.genai.Client", Client)
    reply = decompose(
        Config("live", "fixture"),
        Options(sourceId="a-source", objects=["cottage"]),
        bg,
        "j-test",
    )
    assert reply.images == [fg, bg]
    assert (
        captured["model"] == "gemini-nano-banana-3" and captured["location"] == "global"
    )
    assert captured["http_options"].retry_options.attempts == 1
    assert (
        captured["config"].image_config.task is None
        and captured["config"].image_config.background is None
    )
    with pytest.raises(ValueError):
        read_response(types.GenerateContentResponse(candidates=[]), "", "fixture")
