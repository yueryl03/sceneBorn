"""Validate the originals consumed by the demo scene compiler."""
import json
from pathlib import Path

import pytest
from PIL import Image, ImageChops

PUBLIC = Path(__file__).resolve().parents[2] / "frontend" / "public"
ART = json.loads((PUBLIC / "world" / "art.json").read_text())


def path(url):
    return PUBLIC / url.removeprefix("/")


@pytest.mark.parametrize("obj", ART["objects"], ids=lambda obj: obj["id"])
def test_cropped_sprite_matches_its_source_layer(obj):
    with Image.open(path(obj["layer"])) as layer, Image.open(path(obj["asset"])) as sprite:
        assert layer.mode == sprite.mode == "RGBA"
        assert layer.size == (ART["width"], ART["height"])
        box = layer.getchannel("A").getbbox()
        assert box == (obj["x"], obj["y"], obj["x"] + obj["width"], obj["y"] + obj["height"])
        assert sprite.size == (obj["width"], obj["height"])
        assert sprite.tobytes() == layer.crop(box).tobytes()


def test_reconstruction_is_pixel_exact():
    with Image.open(path(ART["background"])) as background:
        assert background.mode == "RGB"
        result = background.convert("RGBA")
    for obj in sorted(ART["objects"], key=lambda item: item["zIndex"]):
        with Image.open(path(obj["asset"])) as sprite:
            result.alpha_composite(sprite, (obj["x"], obj["y"]))
    with Image.open(path(ART["original"])) as original:
        assert ImageChops.difference(result.convert("RGB"), original).getbbox() is None
