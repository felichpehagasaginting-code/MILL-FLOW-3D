"""kit-ai Evaluation Suite: realistic positive defects AND negative/ambiguous cases."""

from app.cameras import CALIBRATED_CAMERAS
from app.detector import OpenCvDefectDetector
from app.main import project_detections_to_3d
from app.schemas import CameraId
from app.synth_frames import render_camera_frame


def test_eval_realistic_positive_cases_detect_and_backproject_accurately() -> None:
    detector = OpenCvDefectDetector()
    cases: list[tuple[CameraId, str, str]] = [
        ("cam_loading_ramp_cctv", "UNRIPE_TBS", "loading_ramp_01"),
        ("cam_sterilizer_cctv", "STEAM_LEAK", "sterilizer_01"),
        ("cam_drone_tankfarm", "TANK_CORROSION", "cpo_tank_02"),
    ]

    for cam_id, expected_label, expected_asset in cases:
        camera = CALIBRATED_CAMERAS[cam_id]
        frame = render_camera_frame(camera, scenario="anomaly", tick_seed=7)
        raw_dets = detector.detect(frame, cam_id)
        assert len(raw_dets) >= 1, f"Expected detection for {cam_id}"
        assert raw_dets[0].label == expected_label
        assert raw_dets[0].confidence >= 0.62

        projected = project_detections_to_3d(camera, raw_dets)
        assert projected[0].asset_id == expected_asset
        assert projected[0].h3_index.startswith("8b652a48")


def test_eval_negative_and_ambiguous_low_light_cases_produce_zero_false_alarms() -> None:
    detector = OpenCvDefectDetector()

    for cam_id, camera in CALIBRATED_CAMERAS.items():
        normal_frame = render_camera_frame(camera, scenario="normal", tick_seed=11)
        assert detector.detect(normal_frame, cam_id) == [], f"False positive on normal {cam_id}"

        noisy_frame = render_camera_frame(camera, scenario="low_light_noise", tick_seed=19)
        assert detector.detect(noisy_frame, cam_id) == [], (
            f"False positive on low_light_noise {cam_id}"
        )
