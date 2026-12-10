from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

Id = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_-]{0,79}$")]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=90)
]
Coord = Annotated[float, Field(ge=-32768, le=32768)]
Size = Annotated[float, Field(gt=0, le=8192)]
Unit = Annotated[float, Field(ge=0, le=1)]


class Point(BaseModel):
    x: Coord
    y: Coord


class Anchor(BaseModel):
    x: Unit
    y: Unit


class Rect(Point):
    width: Size
    height: Size


class Collision(Rect):
    enabled: bool


class Behaviour(BaseModel):
    kind: Literal[
        "static", "sway", "float", "pulse", "interactive", "collectible", "player"
    ]
    amplitude: float = Field(ge=0, le=60)
    period: float = Field(ge=0.2, le=30)
    speed: float = Field(ge=10, le=600)


class Interaction(BaseModel):
    text: str = Field(max_length=300)
    radius: float = Field(ge=1, le=1000)


class Object(Rect):
    id: Id
    name: Name
    assetId: Id
    type: Literal["structure", "vegetation", "prop", "character", "item"]
    rotation: float = Field(ge=-360, le=360)
    scale: float = Field(ge=0.05, le=10)
    zIndex: int = Field(ge=1, le=1000)
    visible: bool
    opacity: Unit
    anchor: Anchor
    parallax: float = Field(ge=0, le=2)
    collision: Collision
    behaviour: Behaviour
    interaction: Interaction


class Asset(BaseModel):
    id: Id
    name: Name
    url: str = Field(
        pattern=r"^(/world/[a-z0-9_-]+\.png|/api/assets/a-[0-9a-f]{64}|data:image/png;base64,[A-Za-z0-9+/]+=*)$"
    )
    width: int = Field(gt=0, le=8192)
    height: int = Field(gt=0, le=8192)


class Source(BaseModel):
    assetId: Id
    name: Name
    origin: Literal["sample", "upload", "nano-banana-3"]
    width: Size
    height: Size


class Settings(BaseModel):
    cameraZoom: float = Field(ge=1, le=3)
    pixelArt: bool


class Scene(BaseModel):
    id: Id
    name: Name
    version: Literal[1]
    width: Size
    height: Size
    assets: list[Asset] = Field(min_length=1, max_length=100)
    objects: list[Object] = Field(max_length=100)
    backgroundAsset: Id
    backgroundVisible: bool
    walkable: Rect
    spawn: Point
    source: Source
    settings: Settings

    @model_validator(mode="after")
    def validate_graph(self):
        ids = {a.id for a in self.assets}
        refs = {
            self.backgroundAsset,
            self.source.assetId,
            *(o.assetId for o in self.objects),
        }
        if len(ids) != len(self.assets) or len({o.id for o in self.objects}) != len(
            self.objects
        ):
            raise ValueError("Duplicate scene identifiers")
        if (
            not refs <= ids
            or sum(o.behaviour.kind == "player" for o in self.objects) > 1
        ):
            raise ValueError("Invalid asset references or multiple players")
        r = self.walkable
        if (
            min(r.x, r.y) < 0
            or r.x + r.width > self.width
            or r.y + r.height > self.height
        ):
            raise ValueError("Walkable region exceeds the scene")
        return self


class SavedScene(BaseModel):
    scene: Scene
    revision: int


class Summary(BaseModel):
    id: Id
    name: Name
    preview: str
    layers: int
    revision: int
    updated: float
    origin: str


class Options(BaseModel):
    sourceId: Id
    objects: list[Name] = Field(min_length=1, max_length=5)
    resolution: Literal["1K", "2K"] = "1K"
    thinking: Literal["HIGH", "MEDIUM"] = "HIGH"

    @field_validator("objects")
    @classmethod
    def unique_objects(cls, values):
        if len({v.casefold() for v in values}) != len(values):
            raise ValueError("Use distinct object descriptions")
        return values


class StartJob(Options):
    confirmed: Literal[True]
    quoteKey: str = Field(min_length=64, max_length=64)
    idempotencyKey: str = Field(pattern=r"^[A-Za-z0-9_-]{12,80}$")


class Layer(BaseModel):
    asset: Asset
    rawId: Id
    x: int
    y: int
    opaque: bool
    canvasWidth: int
    canvasHeight: int


class Result(BaseModel):
    layers: list[Layer]
    warnings: list[str]


class Job(BaseModel):
    id: str
    state: Literal["queued", "running", "completed", "failed", "interrupted"]
    result: Result | None
    error: str | None
    latency: float | None
    count: int
    usage: dict | None
    estimatedOutputUsd: float | None
