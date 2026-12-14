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


NMS_IOU_THRESHOLD = 0.45


def letterbox_resize(
    frame_bgr: np.ndarray,
    target_size: int = 640,
    pad_color: tuple[int, int, int] = (114, 114, 114),
) -> tuple[np.ndarray, float, float, float]:
    """Resizes an image preserving aspect ratio using Ultralytics-style symmetric letterbox."""
    orig_h, orig_w = frame_bgr.shape[:2]
    ratio = min(target_size / float(orig_w), target_size / float(orig_h))
    new_w = max(1, int(round(orig_w * ratio)))
    new_h = max(1, int(round(orig_h * ratio)))

    resized = cv2.resize(frame_bgr, (new_w, new_h), interpolation=cv2.INTER_LINEAR)
    pad_w = target_size - new_w
    pad_h = target_size - new_h
    pad_left = pad_w // 2
    pad_top = pad_h // 2
    pad_right = pad_w - pad_left
    pad_bottom = pad_h - pad_top

    padded = cv2.copyMakeBorder(
        resized,
        pad_top,
        pad_bottom,
        pad_left,
        pad_right,
        cv2.BORDER_CONSTANT,
        value=pad_color,
    )
    return padded, ratio, float(pad_left), float(pad_top)


def decode_yolo_predictions(
    raw_output: np.ndarray,
    orig_w: int,
    orig_h: int,
    ratio: float,
    pad_x: float,
    pad_y: float,
    class_map: dict[int, tuple[AnomalyLabel, str]],
    conf_threshold: float = CONFIDENCE_THRESHOLD,
    iou_threshold: float = NMS_IOU_THRESHOLD,
    max_detections: int = 5,
) -> list[Detection2D]:
    """Decodes raw YOLOv8 ONNX tensor, reverses letterbox padding, and applies class-aware NMS."""
    arr = np.asarray(raw_output)
    if arr.ndim == 3:
        preds = arr[0]
    elif arr.ndim == 2:
        preds = arr
    else:
        return []

    expected_channels = 4 + len(class_map)
    # YOLOv8 ONNX exports (4 + num_classes, num_anchors) -> transpose to (num_anchors, 4 + C)
    if preds.shape[0] == expected_channels and preds.shape[1] != expected_channels:
        preds = preds.T
    elif preds.shape[1] != expected_channels and preds.shape[0] < preds.shape[1]:
        preds = preds.T

    candidates_by_class: dict[int, list[tuple[list[int], float]]] = {}
    safe_ratio = max(1e-6, ratio)

    for row in preds:
        if len(row) < 5:
            continue
        class_scores = row[4:]
        cls_id = int(np.argmax(class_scores))
        conf = float(class_scores[cls_id])
        if conf < conf_threshold or cls_id not in class_map:
            continue

        cx, cy, bw, bh = float(row[0]), float(row[1]), float(row[2]), float(row[3])
        x1 = max(0.0, min(float(orig_w - 1), (cx - bw / 2.0 - pad_x) / safe_ratio))
        y1 = max(0.0, min(float(orig_h - 1), (cy - bh / 2.0 - pad_y) / safe_ratio))
        x2 = max(x1 + 1.0, min(float(orig_w), (cx + bw / 2.0 - pad_x) / safe_ratio))
        y2 = max(y1 + 1.0, min(float(orig_h), (cy + bh / 2.0 - pad_y) / safe_ratio))

        box = [
            int(round(x1)),
            int(round(y1)),
            max(1, int(round(x2 - x1))),
            max(1, int(round(y2 - y1))),
        ]
        candidates_by_class.setdefault(cls_id, []).append((box, min(1.0, conf)))

    detections: list[Detection2D] = []
    for cls_id, entries in candidates_by_class.items():
        boxes = [e[0] for e in entries]
        scores = [e[1] for e in entries]
        keep = cv2.dnn.NMSBoxes(boxes, scores, conf_threshold, iou_threshold)
        if len(keep) == 0:
            continue
        keep_indices = np.asarray(keep).reshape(-1).tolist()
        label, msg = class_map[cls_id]
        for idx in keep_indices:
            bx, by, bw, bh = boxes[idx]
            detections.append(
                Detection2D(
                    bbox_2d=(bx, by, bw, bh),
                    label=label,
                    confidence=round(scores[idx], 2),
                    message=msg,
                )
            )

    detections.sort(key=lambda d: d.confidence, reverse=True)
    return detections[:max_detections]


class OnnxYoloDetector(VisionDetector):
    """
    Production ONNX Runtime detector ready for YOLOv8/ONNX exported weights via VISION_MODEL_PATH.
    Applies aspect-ratio-preserving letterbox resize and class-aware NMS before backprojection.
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
        padded, ratio, pad_x, pad_y = letterbox_resize(frame_bgr, self._input_size)
        rgb = cv2.cvtColor(padded, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        blob = np.transpose(rgb, (2, 0, 1))[None, ...]

        outputs = self._session.run(None, {self._input_name: blob})
        return decode_yolo_predictions(
            raw_output=np.asarray(outputs[0]),
            orig_w=orig_w,
            orig_h=orig_h,
            ratio=ratio,
            pad_x=pad_x,
            pad_y=pad_y,
            class_map=self.CLASS_MAP,
        )


def create_detector() -> VisionDetector:
    model_path = os.getenv("VISION_MODEL_PATH", "").strip()
    if model_path and Path(model_path).is_file():
        return OnnxYoloDetector(model_path)
    return OpenCvDefectDetector()
