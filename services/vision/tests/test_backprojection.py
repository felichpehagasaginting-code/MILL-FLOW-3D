import math

from app.backprojection import backproject_2d_to_3d, project_3d_to_2d, world_3d_to_geo
from app.cameras import CALIBRATED_CAMERAS
from app.synth_frames import SYNTHETIC_DEFECT_WORLD_POINTS


def _dist3(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b, strict=True)))


def test_2d_to_3d_backprojection_roundtrip_accuracy_under_half_meter() -> None:
    expected_assets = {
        "cam_loading_ramp_cctv": "loading_ramp_01",
        "cam_sterilizer_cctv": "sterilizer_01",
        "cam_drone_tankfarm": "cpo_tank_02",
    }

    for cam_id, world_pt in SYNTHETIC_DEFECT_WORLD_POINTS.items():
        camera = CALIBRATED_CAMERAS[cam_id]  # type: ignore[index]
        projected = project_3d_to_2d(camera, world_pt)
        assert projected is not None

        u, v = projected
        hit = backproject_2d_to_3d(camera, u, v)
        assert hit is not None, f"Ray missed expected target for {cam_id}"
        assert hit.asset_id == expected_assets[cam_id]
        assert _dist3(hit.position_3d, world_pt) < 0.5, (
            f"{cam_id}: error too large ({hit.position_3d} vs {world_pt})"
        )


def test_ray_into_empty_sky_returns_none() -> None:
    cam = CALIBRATED_CAMERAS["cam_loading_ramp_cctv"]
    # Far top-left corner ray aimed well above the mill geometry
    hit = backproject_2d_to_3d(cam, 5.0, 2.0)
    assert hit is None


def test_world_3d_to_geo_converts_within_north_sumatra_site() -> None:
    lat, lon, alt = world_3d_to_geo((39.5, 10.6, -0.5))
    assert 3.59 < lat < 3.60
    assert 98.67 < lon < 98.68
    assert alt == 22.6
