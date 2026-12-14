from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

CameraId = Literal[
    "cam_loading_ramp_cctv",
    "cam_sterilizer_cctv",
    "cam_drone_tankfarm",
]

ScenarioName = Literal[
    "anomaly",
    "normal",
    "low_light_noise",
]

AnomalyLabel = Literal[
    "UNRIPE_TBS",
    "STEAM_LEAK",
    "TANK_CORROSION",
]

VisionSource = Literal["VISION_CCTV", "VISION_DRONE"]


class Detection2D(BaseModel):
    bbox_2d: tuple[int, int, int, int] = Field(
        description="Bounding box in pixels: (u, v, width, height)"
    )
    label: AnomalyLabel
    confidence: float = Field(ge=0.0, le=1.0)
    message: str = Field(max_length=400)


class ProjectedDetection(BaseModel):
    bbox_2d: tuple[int, int, int, int]
    label: AnomalyLabel
    confidence: float = Field(ge=0.0, le=1.0)
    severity: float = Field(ge=0.0, le=1.0)
    asset_id: str
    zone: str
    source: VisionSource
    position_3d: tuple[float, float, float]
    lat: float
    lon: float
    alt: float
    h3_index: str
    message: str


class CameraInfo(BaseModel):
    camera_id: CameraId
    name: str
    source: VisionSource
    zone: str
    target_asset_id: str
    width: int
    height: int
    position_3d: tuple[float, float, float]
    look_at_3d: tuple[float, float, float]
    default_anomaly_label: AnomalyLabel


class VisionScanResponse(BaseModel):
    camera_id: CameraId
    scenario: str
    detector: str
    inference_ms: float
    total_ms: float
    forwarded_to_go: bool
    forwarded_count: int
    detections: list[ProjectedDetection]
