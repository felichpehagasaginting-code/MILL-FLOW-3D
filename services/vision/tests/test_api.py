import cv2
from fastapi.testclient import TestClient

from app.cameras import CALIBRATED_CAMERAS
from app.main import create_app
from app.schemas import ProjectedDetection
from app.synth_frames import render_camera_frame


class StubForwarder:
    def __init__(self) -> None:
        self.received: list[ProjectedDetection] = []

    async def forward(self, detections: list[ProjectedDetection]) -> tuple[bool, int]:
        self.received.extend(detections)
        return True, len(detections)


def test_health_cameras_and_jpeg_frame_endpoint() -> None:
    client = TestClient(create_app(forwarder=StubForwarder()))

    health = client.get("/healthz")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    cams = client.get("/api/vision/cameras")
    assert cams.status_code == 200
    assert len(cams.json()) == 3

    frame_res = client.get("/api/vision/frame/cam_drone_tankfarm?scenario=anomaly")
    assert frame_res.status_code == 200
    assert frame_res.headers["content-type"] == "image/jpeg"
    assert frame_res.content.startswith(b"\xff\xd8\xff")
    assert "x-vision-inference-ms" in frame_res.headers


def test_scan_endpoint_projects_3d_and_forwards_to_go_bridge() -> None:
    forwarder = StubForwarder()
    client = TestClient(create_app(forwarder=forwarder))

    res = client.post("/api/vision/scan/cam_drone_tankfarm?scenario=anomaly&forward=true")
    assert res.status_code == 200
    body = res.json()
    assert body["forwarded_to_go"] is True
    assert body["forwarded_count"] == 1
    assert len(body["detections"]) == 1
    assert body["detections"][0]["asset_id"] == "cpo_tank_02"
    assert body["detections"][0]["label"] == "TANK_CORROSION"
    assert len(forwarder.received) == 1

    # Normal scenario yields 0 detections and does not flood Go backend
    normal_res = client.post("/api/vision/scan/cam_loading_ramp_cctv?scenario=normal&forward=true")
    assert normal_res.status_code == 200
    assert normal_res.json()["detections"] == []
    assert len(forwarder.received) == 1


def test_upload_detect_validates_image_magic_bytes_and_runs_detection() -> None:
    client = TestClient(create_app(forwarder=StubForwarder()))

    # Reject non-image upload
    bad = client.post(
        "/api/vision/detect",
        data={"camera_id": "cam_drone_tankfarm"},
        files={"file": ("malware.txt", b"not-an-image-payload", "text/plain")},
    )
    assert bad.status_code == 400

    # Accept real JPEG frame and detect anomaly
    cam = CALIBRATED_CAMERAS["cam_loading_ramp_cctv"]
    raw = render_camera_frame(cam, scenario="anomaly", tick_seed=3)
    ok, buf = cv2.imencode(".jpg", raw)
    assert ok
    good = client.post(
        "/api/vision/detect",
        data={"camera_id": "cam_loading_ramp_cctv", "forward": "false"},
        files={"file": ("ramp.jpg", buf.tobytes(), "image/jpeg")},
    )
    assert good.status_code == 200
    dets = good.json()["detections"]
    assert len(dets) == 1
    assert dets[0]["label"] == "UNRIPE_TBS"
    assert dets[0]["asset_id"] == "loading_ramp_01"


def test_optional_api_key_auth_and_security_headers() -> None:
    client = TestClient(create_app(forwarder=StubForwarder(), api_key="vision-secret-key"))

    health = client.get("/healthz")
    assert health.status_code == 200
    assert health.headers.get("x-content-type-options") == "nosniff"
    assert health.headers.get("x-frame-options") == "DENY"

    unauth = client.post("/api/vision/scan/cam_drone_tankfarm?scenario=normal&forward=false")
    assert unauth.status_code == 401

    auth = client.post(
        "/api/vision/scan/cam_drone_tankfarm?scenario=normal&forward=false",
        headers={"X-API-Key": "vision-secret-key"},
    )
    assert auth.status_code == 200
