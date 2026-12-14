import numpy as np

from app.detector import OnnxYoloDetector, decode_yolo_predictions, letterbox_resize


def test_letterbox_preserves_16_9_aspect_ratio_and_inverts_accurately() -> None:
    frame = np.zeros((360, 640, 3), dtype=np.uint8)
    padded, ratio, pad_x, pad_y = letterbox_resize(frame, target_size=640)

    assert padded.shape == (640, 640, 3)
    assert ratio == 1.0
    assert pad_x == 0.0
    assert pad_y == 140.0

    # Synthetic YOLOv8 detection at original box (100, 80, 60, 40) -> center (130, 100)
    cx = 130.0 * ratio + pad_x
    cy = 100.0 * ratio + pad_y
    raw = np.array([[[cx], [cy], [60.0], [40.0], [0.91], [0.05], [0.02]]], dtype=np.float32)

    dets = decode_yolo_predictions(
        raw_output=raw,
        orig_w=640,
        orig_h=360,
        ratio=ratio,
        pad_x=pad_x,
        pad_y=pad_y,
        class_map=OnnxYoloDetector.CLASS_MAP,
    )
    assert len(dets) == 1
    assert dets[0].label == "UNRIPE_TBS"
    bx, by, bw, bh = dets[0].bbox_2d
    assert abs(bx - 100) <= 1
    assert abs(by - 80) <= 1
    assert abs(bw - 60) <= 1
    assert abs(bh - 40) <= 1


def test_nms_suppresses_overlapping_same_class_and_keeps_distinct_defects() -> None:
    frame = np.zeros((720, 1280, 3), dtype=np.uint8)
    _, ratio, pad_x, pad_y = letterbox_resize(frame, target_size=640)

    # 3 overlapping TANK_CORROSION boxes around (300, 300) + 1 STEAM_LEAK at (500, 300)
    rows = np.array(
        [
            [300.0, 300.0, 80.0, 80.0, 0.05, 0.05, 0.94],  # best corrosion box
            [304.0, 302.0, 78.0, 78.0, 0.05, 0.05, 0.82],  # high IoU duplicate
            [297.0, 299.0, 82.0, 81.0, 0.05, 0.05, 0.71],  # high IoU duplicate
            [500.0, 300.0, 64.0, 64.0, 0.04, 0.88, 0.03],  # separate class & position
            [120.0, 280.0, 50.0, 50.0, 0.20, 0.10, 0.15],  # below threshold
        ],
        dtype=np.float32,
    )
    # Transpose to standard YOLOv8 (1, 7, 5) layout
    raw = rows.T[None, ...]

    dets = decode_yolo_predictions(
        raw_output=raw,
        orig_w=1280,
        orig_h=720,
        ratio=ratio,
        pad_x=pad_x,
        pad_y=pad_y,
        class_map=OnnxYoloDetector.CLASS_MAP,
    )
    assert len(dets) == 2
    assert dets[0].label == "TANK_CORROSION"
    assert dets[0].confidence == 0.94
    assert dets[1].label == "STEAM_LEAK"
    assert dets[1].confidence == 0.88
