from __future__ import annotations

import hmac
import os
import time
from typing import Annotated

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.backprojection import backproject_2d_to_3d, world_3d_to_geo
from app.bridge import AnomalyForwarder, GoTelemetryForwarder
from app.cameras import CALIBRATED_CAMERAS, PRIMITIVE_BY_ASSET, CalibratedCamera
from app.detector import VisionDetector, create_detector
from app.schemas import (
    CameraId,
    CameraInfo,
    Detection2D,
    ProjectedDetection,
    ScenarioName,
    VisionScanResponse,
)
from app.synth_frames import annotate_frame_with_detections, render_camera_frame

MAX_UPLOAD_BYTES = 5 * 1024 * 1024


def _parse_allowed_origins() -> list[str]:
    raw = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    )
    return [o.strip() for o in raw.split(",") if o.strip()]


def _has_valid_image_magic(data: bytes) -> bool:
    return data.startswith(b"\xff\xd8\xff") or data.startswith(b"\x89PNG\r\n\x1a\n")


def project_detections_to_3d(
    camera: CalibratedCamera, detections: list[Detection2D]
) -> list[ProjectedDetection]:
    projected: list[ProjectedDetection] = []
    fallback_prim = PRIMITIVE_BY_ASSET[camera.target_asset_id]

    for det in detections:
        u, v, bw, bh = det.bbox_2d
        center_u = u + bw / 2.0
        center_v = v + bh / 2.0

        hit = backproject_2d_to_3d(camera, center_u, center_v)
        if hit is not None:
            asset_id = hit.asset_id
            zone = hit.zone
            h3_index = hit.h3_index
            pos_3d = hit.position_3d
        else:
            asset_id = fallback_prim.asset_id
            zone = fallback_prim.zone
            h3_index = fallback_prim.h3_index
            pos_3d = fallback_prim.center

        lat, lon, alt = world_3d_to_geo(pos_3d)
        severity = round(min(1.0, max(0.35, det.confidence)), 2)

        projected.append(
            ProjectedDetection(
                bbox_2d=det.bbox_2d,
                label=det.label,
                confidence=det.confidence,
                severity=severity,
                asset_id=asset_id,
                zone=zone,
                source=camera.source,
                position_3d=pos_3d,
                lat=lat,
                lon=lon,
                alt=alt,
                h3_index=h3_index,
                message=det.message,
            )
        )

    return projected


def create_app(
    detector: VisionDetector | None = None,
    forwarder: AnomalyForwarder | None = None,
    api_key: str | None = None,
) -> FastAPI:
    active_detector = detector or create_detector()
    active_forwarder: AnomalyForwarder = forwarder or GoTelemetryForwarder()
    expected_api_key = (
        api_key if api_key is not None else os.getenv("MILLFLOW_API_KEY", "")
    ).strip()

    app = FastAPI(
        title="MILL-FLOW 3D Vision Worker",
        version="0.1.0",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_parse_allowed_origins(),
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-API-Key", "Authorization"],
    )

    @app.middleware("http")
    async def security_and_auth_middleware(request: Request, call_next):
        if expected_api_key and request.method in ("POST", "PATCH", "DELETE"):
            provided = request.headers.get("X-API-Key", "").strip()
            if not provided:
                auth = request.headers.get("Authorization", "").strip()
                if auth.lower().startswith("bearer "):
                    provided = auth[7:].strip()
            if not hmac.compare_digest(provided, expected_api_key):
                return Response(
                    content='{"detail":"API key tidak valid."}',
                    status_code=401,
                    media_type="application/json",
                )
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    stats = {"scans": 0, "last_inference_ms": 0.0}

    @app.get("/healthz")
    def healthz() -> dict[str, object]:
        return {
            "status": "ok",
            "service": "mill-flow-vision",
            "detector": active_detector.backend_name,
            "cameras": len(CALIBRATED_CAMERAS),
            "scans_completed": stats["scans"],
            "last_inference_ms": stats["last_inference_ms"],
        }

    @app.get("/api/vision/cameras", response_model=list[CameraInfo])
    def list_cameras() -> list[CameraInfo]:
        return [cam.to_info() for cam in CALIBRATED_CAMERAS.values()]

    @app.get("/api/vision/frame/{camera_id}")
    def get_annotated_frame(
        camera_id: CameraId,
        scenario: Annotated[ScenarioName, Query()] = "anomaly",
        tick: Annotated[int, Query(ge=0, le=100000)] = 0,
    ) -> Response:
        camera = CALIBRATED_CAMERAS[camera_id]
        raw = render_camera_frame(camera, scenario=scenario, tick_seed=tick)
        t0 = time.perf_counter()
        dets = active_detector.detect(raw, camera_id)
        inf_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        boxes = [(d.bbox_2d, d.label, d.confidence) for d in dets]
        annotated = annotate_frame_with_detections(raw, camera, boxes)
        ok, encoded = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
        if not ok:
            raise HTTPException(status_code=500, detail="Gagal mengkodekan frame JPEG.")

        return Response(
            content=encoded.tobytes(),
            media_type="image/jpeg",
            headers={
                "Cache-Control": "no-store",
                "X-Vision-Detector": active_detector.backend_name,
                "X-Vision-Inference-Ms": str(inf_ms),
            },
        )

    @app.post("/api/vision/scan/{camera_id}", response_model=VisionScanResponse)
    async def scan_camera_frame(
        camera_id: CameraId,
        scenario: Annotated[ScenarioName, Query()] = "anomaly",
        forward: Annotated[bool, Query()] = True,
        tick: Annotated[int, Query(ge=0, le=100000)] = 0,
    ) -> VisionScanResponse:
        t_start = time.perf_counter()
        camera = CALIBRATED_CAMERAS[camera_id]
        raw = render_camera_frame(camera, scenario=scenario, tick_seed=tick)

        t_inf = time.perf_counter()
        dets = active_detector.detect(raw, camera_id)
        inf_ms = round((time.perf_counter() - t_inf) * 1000.0, 2)

        projected = project_detections_to_3d(camera, dets)

        forwarded_ok = False
        forwarded_count = 0
        if forward and projected:
            forwarded_ok, forwarded_count = await active_forwarder.forward(projected)

        total_ms = round((time.perf_counter() - t_start) * 1000.0, 2)
        stats["scans"] += 1
        stats["last_inference_ms"] = inf_ms

        return VisionScanResponse(
            camera_id=camera_id,
            scenario=scenario,
            detector=active_detector.backend_name,
            inference_ms=inf_ms,
            total_ms=total_ms,
            forwarded_to_go=forwarded_ok,
            forwarded_count=forwarded_count,
            detections=projected,
        )

    @app.post("/api/vision/detect", response_model=VisionScanResponse)
    async def detect_uploaded_frame(
        camera_id: Annotated[CameraId, Form()],
        file: Annotated[UploadFile, File()],
        forward: Annotated[bool, Form()] = False,
    ) -> VisionScanResponse:
        t_start = time.perf_counter()
        payload = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(payload) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Ukuran gambar melebihi batas 5 MB.")
        if not payload or not _has_valid_image_magic(payload):
            raise HTTPException(
                status_code=400, detail="File harus berupa gambar JPEG atau PNG yang valid."
            )

        arr = np.frombuffer(payload, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            raise HTTPException(status_code=400, detail="Gambar tidak dapat didekode oleh OpenCV.")

        camera = CALIBRATED_CAMERAS[camera_id]
        if frame.shape[1] != camera.width or frame.shape[0] != camera.height:
            frame = cv2.resize(frame, (camera.width, camera.height))

        t_inf = time.perf_counter()
        dets = active_detector.detect(frame, camera_id)
        inf_ms = round((time.perf_counter() - t_inf) * 1000.0, 2)

        projected = project_detections_to_3d(camera, dets)
        forwarded_ok = False
        forwarded_count = 0
        if forward and projected:
            forwarded_ok, forwarded_count = await active_forwarder.forward(projected)

        total_ms = round((time.perf_counter() - t_start) * 1000.0, 2)
        return VisionScanResponse(
            camera_id=camera_id,
            scenario="upload",
            detector=active_detector.backend_name,
            inference_ms=inf_ms,
            total_ms=total_ms,
            forwarded_to_go=forwarded_ok,
            forwarded_count=forwarded_count,
            detections=projected,
        )

    return app


app = create_app()
