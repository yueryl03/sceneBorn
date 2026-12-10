import json
import math
import os
from dataclasses import dataclass
from importlib.metadata import version
from urllib.parse import urlsplit

from google import genai
from google.cloud import storage as gcs
from google.genai import types

from .models import Options
from .storage import MAX_BYTES

MODEL = "gemini-nano-banana-3"
SDK_VERSION = version("google-genai")


@dataclass(frozen=True)
class Config:
    mode: str
    project: str
    gcs_prefix: str = ""
    timeout: int = 180
    budget: float = 5.0
    price_1k: float = 0.034
    price_2k: float = 0.05
    alpha_threshold: int = 8

    @classmethod
    def environment(cls):
        cfg = cls(
            os.getenv("SCENEBORN_MODE", "demo"),
            os.getenv("GOOGLE_CLOUD_PROJECT", ""),
            os.getenv("SCENEBORN_GCS_PREFIX", "").rstrip("/"),
            int(os.getenv("SCENEBORN_TIMEOUT_SECONDS", "180")),
            float(os.getenv("SCENEBORN_BUDGET_USD", "5")),
            float(os.getenv("SCENEBORN_1K_USD", ".034")),
            float(os.getenv("SCENEBORN_2K_USD", ".05")),
            int(os.getenv("SCENEBORN_ALPHA_THRESHOLD", "8")),
        )
        if (
            cfg.mode not in {"demo", "live"}
            or not all(
                math.isfinite(n) and n > 0
                for n in [cfg.budget, cfg.price_1k, cfg.price_2k]
            )
            or not 0 <= cfg.alpha_threshold < 255
            or cfg.timeout <= 0
        ):
            raise ValueError("Invalid SceneBorn configuration")
        output = urlsplit(cfg.gcs_prefix)
        if cfg.gcs_prefix and (
            output.scheme != "gs"
            or not output.netloc
            or output.query
            or output.fragment
        ):
            raise ValueError("SCENEBORN_GCS_PREFIX must be a gs://bucket/path location")
        return cfg


def prompt(options: Options):
    return (
        "Separate the supplied illustration into aligned, back-to-front raster PNG layers on the same canvas. "
        "Return an opaque inpainted background that fills the areas behind the removed foreground objects, "
        "then a separate transparent RGBA image for each of these subjects: "
        + json.dumps(options.objects, ensure_ascii=False)
        + ". Keep the original framing, object positions, dimensions, lighting and composition. "
        "Do not add captions, labels, borders, or new decorative elements."
    )


@dataclass
class Reply:
    images: list[bytes]
    count: int
    usage: dict | None
    warnings: list[str]


def read_response(response, prefix, project):
    candidate = next(iter(response.candidates or []), None)
    if not candidate or candidate.finish_reason != types.FinishReason.STOP:
        reason = candidate.finish_reason if candidate else "blocked or empty response"
        raise ValueError(f"Google did not complete the decomposition ({reason}).")
    images, warnings, count = [], [], 0
    client = None
    for part in (candidate.content.parts if candidate.content else []) or []:
        if part.thought:
            continue
        blob = part.inline_data or part.file_data
        if not blob:
            continue
        count += 1
        if count > 16:
            raise ValueError("Google returned too many images to process.")
        if blob.mime_type != "image/png":
            warnings.append(f"Output {count} was not PNG and was skipped.")
            continue
        if part.inline_data:
            data = part.inline_data.data
        else:
            uri = part.file_data.file_uri or ""
            if not prefix or not uri.startswith(prefix):
                raise ValueError(
                    "Google returned an unexpected Cloud Storage location."
                )
            location = urlsplit(uri)
            client = client or gcs.Client(project=project)
            obj = client.bucket(location.netloc).get_blob(location.path.lstrip("/"))
            if obj is None or obj.size is None or obj.size > MAX_BYTES:
                raise ValueError("A Cloud Storage image is missing or too large.")
            data = obj.download_as_bytes(if_generation_match=obj.generation, timeout=60)
        if not data or len(data) > MAX_BYTES:
            warnings.append(
                f"Output {count} was empty or exceeded the asset size limit."
            )
            continue
        images.append(data)
    if not images:
        raise ValueError("Google returned no usable PNG images.")
    usage = (
        response.usage_metadata.model_dump(mode="json", exclude_none=True)
        if response.usage_metadata
        else None
    )
    return Reply(images, count, usage, warnings)


def decompose(cfg: Config, options: Options, image: bytes, job_id: str):
    if cfg.mode != "live" or not cfg.project:
        raise ValueError("Live mode requires a configured Google Cloud project.")
    prefix = f"{cfg.gcs_prefix}/{job_id}/" if cfg.gcs_prefix else ""
    config = types.GenerateContentConfig(
        response_modalities=["TEXT", "IMAGE"],
        thinking_config=types.ThinkingConfig(
            thinking_level=options.thinking, include_thoughts=False
        ),
        image_config=types.ImageConfig(
            image_size=options.resolution,
            image_output_options=types.ImageConfigImageOutputOptions(
                mime_type="image/png"
            ),
        ),
        generation_output_config=types.GenerationOutputConfig(output_uri_prefix=prefix)
        if prefix
        else None,
    )
    with genai.Client(
        enterprise=True,
        project=cfg.project,
        location="global",
        http_options=types.HttpOptions(
            api_version="v1",
            timeout=cfg.timeout * 1000,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    ) as client:
        response = client.models.generate_content(
            model=MODEL,
            contents=[
                types.Part.from_bytes(data=image, mime_type="image/png"),
                prompt(options),
            ],
            config=config,
        )
    return read_response(response, prefix, cfg.project)
