"""Loopback-only Playwright API. All files use a disposable workspace."""

import argparse
import io
import sys
import tempfile
from pathlib import Path

import uvicorn
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sceneborn.api import create_app
from sceneborn.provider import Config, Reply


def png(img):
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def fixture_provider(config, options, data, job_id):
    base = Image.open(io.BytesIO(data)).convert("RGB")
    layer = Image.new("RGBA", base.size)
    ImageDraw.Draw(layer).rectangle((15, 20, 31, 49), fill="#eeb788")
    # Deliberately return the character before the opaque background.
    return Reply([png(layer), png(base)], 2, {"prompt_token_count": 100}, [])


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("port", type=int)
    args.add_argument("mode", choices=("demo", "live"))
    opts = args.parse_args()
    with tempfile.TemporaryDirectory(prefix="sceneborn-test-") as tmp:
        app = create_app(Config(opts.mode, "offline-test"), Path(tmp), fixture_provider)
        uvicorn.run(app, host="127.0.0.1", port=opts.port, log_level="warning")
