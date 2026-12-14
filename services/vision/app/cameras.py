from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Literal

import numpy as np

from app.schemas import AnomalyLabel, CameraId, CameraInfo, VisionSource


def _env_float(key: str, default: float) -> float:
    raw = os.getenv(key, "").strip()
    if not raw:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


# Reference geo origin matching services/telemetry/internal/store/store.go (configurable via env)
ORIGIN_LAT = _env_float("MILL_ORIGIN_LAT", 3.595200)
ORIGIN_LON = _env_float("MILL_ORIGIN_LON", 98.672200)
DEG_PER_METER = 0.0000090
BASE_ALT_M = _env_float("MILL_ORIGIN_ALT", 12.0)


@dataclass(frozen=True)
class MillMeshPrimitive:
    """Simplified 3D collision mesh matching apps/web/src/components/scene/* dimensions."""

    asset_id: str
    zone: str
    h3_index: str
    kind: Literal["box", "cylinder_y", "cylinder_x"]
    center: tuple[float, float, float]
    # box: (half_x, half_y, half_z)
    # cylinder_y / cylinder_x: (radius, half_length, 0)
    dims: tuple[float, float, float]


@dataclass(frozen=True)
class CalibratedCamera:
    camera_id: CameraId
    name: str
    source: VisionSource
    zone: str
    target_asset_id: str
    default_anomaly_label: AnomalyLabel
    width: int
    height: int
    fx: float
    fy: float
    cx: float
    cy: float
    position_3d: tuple[float, float, float]
    look_at_3d: tuple[float, float, float]

    def intrinsic_matrix(self) -> np.ndarray:
        return np.array(
            [
                [self.fx, 0.0, self.cx],
                [0.0, self.fy, self.cy],
                [0.0, 0.0, 1.0],
            ],
            dtype=np.float64,
        )

    def rotation_matrix(self) -> np.ndarray:
        """World-to-camera rotation R (OpenCV convention: +X right, +Y down, +Z forward)."""
        cam_pos = np.array(self.position_3d, dtype=np.float64)
        target = np.array(self.look_at_3d, dtype=np.float64)
        forward = target - cam_pos
        forward = forward / np.linalg.norm(forward)

        world_up = np.array([0.0, 1.0, 0.0], dtype=np.float64)
        if abs(float(np.dot(forward, world_up))) > 0.99:
            world_up = np.array([0.0, 0.0, -1.0], dtype=np.float64)

        right = np.cross(forward, world_up)
        right = right / np.linalg.norm(right)
        down = np.cross(forward, right)
        down = down / np.linalg.norm(down)

        return np.vstack([right, down, forward])

    def to_info(self) -> CameraInfo:
        return CameraInfo(
            camera_id=self.camera_id,
            name=self.name,
            source=self.source,
            zone=self.zone,
            target_asset_id=self.target_asset_id,
            width=self.width,
            height=self.height,
            position_3d=self.position_3d,
            look_at_3d=self.look_at_3d,
            default_anomaly_label=self.default_anomaly_label,
        )


MILL_MESH_PRIMITIVES: tuple[MillMeshPrimitive, ...] = (
    MillMeshPrimitive(
        asset_id="weighbridge_01",
        zone="ZONA_1_HULU",
        h3_index="8b652a48a011fff",
        kind="box",
        center=(-39.0, 1.4, 8.0),
        dims=(4.4, 1.4, 2.0),
    ),
    MillMeshPrimitive(
        asset_id="loading_ramp_01",
        zone="ZONA_1_HULU",
        h3_index="8b652a48a013fff",
        kind="box",
        center=(-27.5, 2.6, -2.0),
        dims=(3.6, 1.4, 4.4),
    ),
    MillMeshPrimitive(
        asset_id="sterilizer_01",
        zone="ZONA_2_PROSES",
        h3_index="8b652a48a015fff",
        kind="cylinder_x",
        center=(-14.0, 2.2, -5.5),
        dims=(1.6, 4.4, 0.0),
    ),
    MillMeshPrimitive(
        asset_id="sterilizer_02",
        zone="ZONA_2_PROSES",
        h3_index="8b652a48a016fff",
        kind="cylinder_x",
        center=(-14.0, 2.2, 5.5),
        dims=(1.6, 4.4, 0.0),
    ),
    MillMeshPrimitive(
        asset_id="cst_01",
        zone="ZONA_3_PEMURNIAN",
        h3_index="8b652a48a01afff",
        kind="cylinder_y",
        center=(15.5, 3.8, 2.0),
        dims=(2.6, 3.5, 0.0),
    ),
    MillMeshPrimitive(
        asset_id="cpo_tank_01",
        zone="ZONA_4_HILIR",
        h3_index="8b652a48a01cfff",
        kind="cylinder_y",
        center=(31.5, 5.2, -7.5),
        dims=(3.55, 5.1, 0.0),
    ),
    MillMeshPrimitive(
        asset_id="cpo_tank_02",
        zone="ZONA_4_HILIR",
        h3_index="8b652a48a01dfff",
        kind="cylinder_y",
        center=(39.5, 5.6, -0.5),
        dims=(3.85, 5.5, 0.0),
    ),
    MillMeshPrimitive(
        asset_id="cpo_tank_03",
        zone="ZONA_4_HILIR",
        h3_index="8b652a48a01efff",
        kind="cylinder_y",
        center=(31.5, 5.2, 7.5),
        dims=(3.55, 5.1, 0.0),
    ),
)

PRIMITIVE_BY_ASSET: dict[str, MillMeshPrimitive] = {
    p.asset_id: p for p in MILL_MESH_PRIMITIVES
}


CALIBRATED_CAMERAS: dict[CameraId, CalibratedCamera] = {
    "cam_loading_ramp_cctv": CalibratedCamera(
        camera_id="cam_loading_ramp_cctv",
        name="CCTV Loading Ramp (Zona 1)",
        source="VISION_CCTV",
        zone="ZONA_1_HULU",
        target_asset_id="loading_ramp_01",
        default_anomaly_label="UNRIPE_TBS",
        width=640,
        height=360,
        fx=520.0,
        fy=520.0,
        cx=320.0,
        cy=180.0,
        position_3d=(-35.5, 8.2, 5.0),
        look_at_3d=(-27.5, 2.8, -2.0),
    ),
    "cam_sterilizer_cctv": CalibratedCamera(
        camera_id="cam_sterilizer_cctv",
        name="Thermal CCTV Sterilizer (Zona 2)",
        source="VISION_CCTV",
        zone="ZONA_2_PROSES",
        target_asset_id="sterilizer_01",
        default_anomaly_label="STEAM_LEAK",
        width=640,
        height=360,
        fx=540.0,
        fy=540.0,
        cx=320.0,
        cy=180.0,
        position_3d=(-20.0, 7.2, 2.5),
        look_at_3d=(-14.0, 2.4, -5.5),
    ),
    "cam_drone_tankfarm": CalibratedCamera(
        camera_id="cam_drone_tankfarm",
        name="Aerial Drone Tank Farm (Zona 4)",
        source="VISION_DRONE",
        zone="ZONA_4_HILIR",
        target_asset_id="cpo_tank_02",
        default_anomaly_label="TANK_CORROSION",
        width=640,
        height=360,
        fx=560.0,
        fy=560.0,
        cx=320.0,
        cy=180.0,
        position_3d=(47.5, 16.5, 8.5),
        look_at_3d=(39.5, 9.2, -0.5),
    ),
}
