from __future__ import annotations

import os
from abc import ABC, abstractmethod
from pathlib import Path

import cv2
import numpy as np

from app.schemas import AnomalyLabel, CameraId, Detection2D

CONFIDENCE_THRESHOLD = 0.55


class VisionDetector(ABC):
    """Swappable Computer Vision detector interface (kit-ai: keep model behind one interface)."""

    @property
    @abstractmethod
    def backend_name(self) -> str:
        """Human-readable identifier of the active inference backend."""

    @abstractmethod
    def detect(self, frame_bgr: np.ndarray, camera_id: CameraId) -> list[Detection2D]:
        """Runs 2D object/defect detection on a BGR OpenCV frame."""


class OpenCvDefectDetector(VisionDetector):
    """
    Lightweight OpenCV/HSV industrial defect detector for local CPU execution without
    large external weights. Detects:
    - UNRIPE_TBS (greenish-black unripe bunches on Loading Ramp)
    - STEAM_LEAK (dense high-luminance white steam plume on Sterilizer)
    - TANK_CORROSION (orange-rust oxidation patches on CPO Tank roof)
    """

    @property
    def backend_name(self) -> str:
        return "opencv-heuristic"

    def detect(self, frame_bgr: np.ndarray, camera_id: CameraId) -> list[Detection2D]:
        hsv = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2HSV)

        if camera_id == "cam_loading_ramp_cctv":
            # Unripe green/dark-green palm fruit clusters
            mask = cv2.inRange(hsv, np.array([36, 70, 55]), np.array([86, 255, 235]))
            return self._extract_detections(
                mask,
                label="UNRIPE_TBS",
                min_area=900,
                area_for_max_conf=4200,
                message_template=(
                    "AI CCTV mendeteksi fraksi TBS mentah pada hopper Loading Ramp (area {} px)"
                ),
            )

        if camera_id == "cam_sterilizer_cctv":
            # Dense pressurized bright white steam plume (very low saturation, very high value)
            mask = cv2.inRange(hsv, np.array([0, 0, 225]), np.array([180, 38, 255]))
            return self._extract_detections(
                mask,
                label="STEAM_LEAK",
                min_area=850,
                area_for_max_conf=3800,
                message_template=(
                    "AI Thermal CCTV mendeteksi kebocoran uap bertekanan di Sterilizer"
                    " (area {} px)"
                ),
            )

        # cam_drone_tankfarm: rust-orange oxidation patches on steel tank roof
        mask_low = cv2.inRange(hsv, np.array([5, 115, 110]), np.array([22, 255, 245]))
        return self._extract_detections(
            mask_low,
            label="TANK_CORROSION",
            min_area=750,
            area_for_max_conf=3200,
            message_template=(
                "AI Drone mendeteksi korosi oksidasi pada permukaan atap Tangki CPO (area {} px)"
            ),
        )

    def _extract_detections(
        self,
        mask: np.ndarray,
        label: AnomalyLabel,
        min_area: int,
        area_for_max_conf: int,
        message_template: str,
    ) -> list[Detection2D]:
        kernel = np.ones((5, 5), dtype=np.uint8)
        cleaned = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_CLOSE, kernel)

        contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        detections: list[Detection2D] = []

        for contour in contours:
            area = float(cv2.contourArea(contour))
            if area < min_area:
                continue
            x, y, w, h = cv2.boundingRect(contour)
            ratio = min(1.0, (area - min_area) / max(1.0, float(area_for_max_conf - min_area)))
            confidence = round(0.62 + ratio * 0.34, 2)
            if confidence < CONFIDENCE_THRESHOLD:
                continue
            detections.append(
                Detection2D(
                    bbox_2d=(int(x), int(y), int(w), int(h)),
                    label=label,
                    confidence=confidence,
                    message=message_template.format(int(area)),
                )
            )

        detections.sort(key=lambda d: d.confidence, reverse=True)
        return detections[:3]


class OnnxYoloDetector(VisionDetector):
    """
    Production ONNX Runtime detector ready for YOLOv8/ONNX exported weights via VISION_MODEL_PATH.
    Falls back cleanly if the model file is not present when using create_detector().
    """

    CLASS_MAP: dict[int, tuple[AnomalyLabel, str]] = {
        0: ("UNRIPE_TBS", "YOLOv8 ONNX mendeteksi TBS mentah di Loading Ramp"),
        1: ("STEAM_LEAK", "YOLOv8 ONNX mendeteksi kebocoran uap pada Sterilizer"),
        2: ("TANK_CORROSION", "YOLOv8 ONNX mendeteksi korosi pada atap Tangki CPO"),
    }

    def __init__(self, model_path: str) -> None:
        import onnxruntime as ort  # Lazy import keeps startup light

        self._session = ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])
        self._input_name = self._session.get_inputs()[0].name
        self._input_size = 640

    @property
    def backend_name(self) -> str:
        return "onnxruntime"

    def detect(self, frame_bgr: np.ndarray, camera_id: CameraId) -> list[Detection2D]:
        del camera_id
        orig_h, orig_w = frame_bgr.shape[:2]
        resized = cv2.resize(frame_bgr, (self._input_size, self._input_size))
        rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        blob = np.transpose(rgb, (2, 0, 1))[None, ...]

        outputs = self._session.run(None, {self._input_name: blob})
        preds = np.squeeze(outputs[0])
        if preds.ndim != 2:
            return []
        if preds.shape[0] < preds.shape[1]:
            preds = preds.T

        detections: list[Detection2D] = []
        scale_x = orig_w / float(self._input_size)
        scale_y = orig_h / float(self._input_size)

        for row in preds:
            if len(row) < 5:
                continue
            class_scores = row[4:]
            cls_id = int(np.argmax(class_scores))
            conf = float(class_scores[cls_id])
            if conf < CONFIDENCE_THRESHOLD or cls_id not in self.CLASS_MAP:
                continue
            cx, cy, bw, bh = row[:4]
            x = max(0, int((cx - bw / 2.0) * scale_x))
            y = max(0, int((cy - bh / 2.0) * scale_y))
            w = max(1, int(bw * scale_x))
            h = max(1, int(bh * scale_y))
            label, msg = self.CLASS_MAP[cls_id]
            detections.append(
                Detection2D(
                    bbox_2d=(x, y, w, h),
                    label=label,
                    confidence=round(min(1.0, conf), 2),
                    message=msg,
                )
            )

        detections.sort(key=lambda d: d.confidence, reverse=True)
        return detections[:5]


def create_detector() -> VisionDetector:
    model_path = os.getenv("VISION_MODEL_PATH", "").strip()
    if model_path and Path(model_path).is_file():
        return OnnxYoloDetector(model_path)
    return OpenCvDefectDetector()
