from __future__ import annotations

import cv2
import numpy as np

from app.backprojection import project_3d_to_2d
from app.cameras import CalibratedCamera
from app.schemas import ScenarioName

# Exact world 3D surface anchor points for each camera's synthetic inspection target
SYNTHETIC_DEFECT_WORLD_POINTS: dict[str, tuple[float, float, float]] = {
    "cam_loading_ramp_cctv": (-27.8, 4.0, -1.6),  # Top hopper bay #4 of loading_ramp_01
    "cam_sterilizer_cctv": (-14.2, 3.65, -4.9),   # Upper shell flange of sterilizer_01
    "cam_drone_tankfarm": (40.2, 11.1, -0.2),     # Conical roof edge of cpo_tank_02
}


def render_camera_frame(
    camera: CalibratedCamera,
    scenario: ScenarioName = "anomaly",
    tick_seed: int = 0,
) -> np.ndarray:
    """
    Renders a deterministic BGR OpenCV frame simulating each calibrated mill camera.
    When scenario == 'anomaly', places a physically projected defect at the exact 2D pixel
    corresponding to SYNTHETIC_DEFECT_WORLD_POINTS so OpenCV detection + 2D-to-3D backprojection
    validates end-to-end geometric accuracy.
    """
    w, h = camera.width, camera.height
    rng = np.random.default_rng(1000 + tick_seed)

    # Base industrial camera backdrop tailored per camera type
    frame = np.zeros((h, w, 3), dtype=np.uint8)
    if camera.camera_id == "cam_loading_ramp_cctv":
        # Concrete ramp & ripe reddish-orange TBS fruit bunches
        frame[:, :] = (34, 38, 44)
        cv2.rectangle(frame, (85, 75), (555, 310), (26, 46, 128), -1)
        # Draw ripe TBS clusters (orange-red in BGR: low B, mid G, high R)
        for _ in range(180):
            cx = int(rng.integers(100, 540))
            cy = int(rng.integers(90, 295))
            cv2.circle(
                frame,
                (cx, cy),
                int(rng.integers(6, 14)),
                (
                    int(rng.integers(15, 35)),
                    int(rng.integers(65, 115)),
                    int(rng.integers(165, 225)),
                ),
                -1,
            )
        # Steel hopper bay dividers
        for x in (195, 320, 445):
            cv2.line(frame, (x, 75), (x, 310), (70, 78, 88), 5)

    elif camera.camera_id == "cam_sterilizer_cctv":
        # Industrial dark process hall + horizontal steel sterilizer vessel
        frame[:, :] = (24, 28, 34)
        cv2.rectangle(frame, (90, 120), (550, 255), (92, 82, 72), -1)
        cv2.rectangle(frame, (90, 120), (550, 255), (130, 122, 110), 3)
        for bx in (200, 320, 440):
            cv2.rectangle(frame, (bx - 8, 118), (bx + 8, 257), (52, 145, 205), -1)

    else:
        # Aerial drone top-down view of CPO Tank Farm bundwall + circular steel tank roof
        frame[:, :] = (46, 52, 58)
        cv2.rectangle(frame, (45, 30), (595, 330), (62, 68, 76), 4)
        cv2.circle(frame, (320, 185), 118, (112, 102, 92), -1)
        cv2.circle(frame, (320, 185), 118, (40, 145, 210), 4)
        cv2.circle(frame, (320, 185), 14, (145, 140, 132), -1)

    # Project the exact 3D defect point into camera pixel coordinates (u, v)
    world_pt = SYNTHETIC_DEFECT_WORLD_POINTS[camera.camera_id]
    projected = project_3d_to_2d(camera, world_pt)
    pu, pv = (int(round(projected[0])), int(round(projected[1]))) if projected else (w // 2, h // 2)
    pu = max(55, min(w - 55, pu))
    pv = max(55, min(h - 55, pv))

    if scenario == "anomaly":
        if camera.camera_id == "cam_loading_ramp_cctv":
            # Unripe black-green TBS fruit cluster (distinct green hue in HSV)
            cv2.ellipse(frame, (pu, pv), (44, 34), 0, 0, 360, (32, 138, 42), -1)
            for _ in range(36):
                ox = int(rng.integers(-34, 34))
                oy = int(rng.integers(-24, 24))
                cv2.circle(
                    frame,
                    (pu + ox, pv + oy),
                    int(rng.integers(5, 10)),
                    (22, int(rng.integers(125, 178)), int(rng.integers(25, 58))),
                    -1,
                )
        elif camera.camera_id == "cam_sterilizer_cctv":
            # Bright pressurized white-cyan steam leak plume escaping from upper flange
            plume_layers = (
                (40, (238, 244, 248)),
                (28, (250, 252, 255)),
                (18, (255, 255, 255)),
            )
            for radius, col in plume_layers:
                cv2.circle(frame, (pu, pv), radius, col, -1)
                cv2.circle(frame, (pu + 16, pv - 14), max(10, radius - 10), col, -1)
        else:
            # Rust-orange / brown oxidation corrosion patch on CPO Tank #2 roof
            cv2.ellipse(frame, (pu, pv), (38, 26), 18, 0, 360, (20, 82, 198), -1)
            for _ in range(28):
                ox = int(rng.integers(-28, 28))
                oy = int(rng.integers(-18, 18))
                cv2.circle(
                    frame,
                    (pu + ox, pv + oy),
                    int(rng.integers(4, 11)),
                    (18, int(rng.integers(68, 108)), int(rng.integers(178, 232))),
                    -1,
                )

    elif scenario == "low_light_noise":
        # Dark noisy ambiguous frame with sub-threshold specks (must not trigger false alarm)
        frame = (frame * 0.42).astype(np.uint8)
        noise = rng.integers(0, 22, size=frame.shape, dtype=np.uint8)
        frame = cv2.add(frame, noise)
        # Tiny 4px speck well below minimum contour area threshold
        cv2.circle(frame, (pu, pv), 3, (22, 130, 36), -1)

    # Subtle realistic sensor noise
    grain = rng.integers(-4, 5, size=frame.shape, dtype=np.int16)
    frame = np.clip(frame.astype(np.int16) + grain, 0, 255).astype(np.uint8)
    return frame


def annotate_frame_with_detections(
    frame_bgr: np.ndarray,
    camera: CalibratedCamera,
    boxes: list[tuple[tuple[int, int, int, int], str, float]],
) -> np.ndarray:
    """Draws industrial dark HUD overlay & 2D AI bounding boxes onto a copy of the frame."""
    annotated = frame_bgr.copy()
    h, w = annotated.shape[:2]

    # Top camera HUD bar
    cv2.rectangle(annotated, (0, 0), (w, 28), (16, 20, 26), -1)
    cv2.putText(
        annotated,
        f"MILL-FLOW VISION | {camera.name}",
        (10, 19),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.48,
        (235, 240, 245),
        1,
        cv2.LINE_AA,
    )

    for (u, v, bw, bh), label, conf in boxes:
        color = (77, 72, 229) if conf >= 0.7 else (13, 160, 229)  # BGR red or amber
        cv2.rectangle(annotated, (u, v), (u + bw, v + bh), color, 2)
        tag = f"{label} {conf * 100:.0f}%"
        (tw, th), _ = cv2.getTextSize(tag, cv2.FONT_HERSHEY_SIMPLEX, 0.48, 1)
        tag_y = max(th + 8, v - 4)
        cv2.rectangle(annotated, (u, tag_y - th - 6), (u + tw + 10, tag_y + 2), color, -1)
        cv2.putText(
            annotated,
            tag,
            (u + 5, tag_y - 2),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.48,
            (250, 250, 250),
            1,
            cv2.LINE_AA,
        )
        # Crosshair at bbox center showing exact 2D-to-3D ray origin pixel
        cx, cy = u + bw // 2, v + bh // 2
        cv2.drawMarker(annotated, (cx, cy), (255, 255, 255), cv2.MARKER_CROSS, 10, 1)

    if not boxes:
        cv2.putText(
            annotated,
            "STATUS: AMAN (0 ANOMALI)",
            (10, h - 12),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.46,
            (115, 182, 43),
            1,
            cv2.LINE_AA,
        )

    return annotated
