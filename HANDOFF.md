# Handoff
Task: Fase 3 — Computer Vision & 2D-to-3D Anomaly Bridge (MILL-FLOW 3D)
Branch: feat/phase-3-vision-anomaly-bridge
Selesai dan sudah diverifikasi:
- Backend Go (`services/telemetry`): dukungan koordinat tepat `position_3d` (tervalidasi) di `POST /api/anomalies` & broadcast `ANOMALY_ALERT`.
- Python Vision Worker (`services/vision/`): FastAPI + OpenCV + NumPy + ONNX Runtime di `.venv` terisolasi (`pyproject.toml`).
- 2D-to-3D Backprojection (`backprojection.py`) dengan rumus `d_world = R^T K^-1 p` + ray-AABB/cylinder intersection pada 3 kamera terkalibrasi (akurasi < 0.5m).
- Swappable `VisionDetector` (`OnnxYoloDetector` + `OpenCvDefectDetector` default) dengan evaluation suite positif & negatif/ambigu (`test_eval_vision.py`, 0 false alarm).
- Go Event Bridge (`bridge.py`) dengan timeout 3s & max 1 retry.
- Frontend PiP Vision Feed (`VisionPipPanel.tsx`, shortcut `V`) + Exact 3D Spatial Pin (`SpatialAnomalyBeacons.tsx`) + fallback offline canvas aman.
- Pembaruan `scripts/check.py` & `.github/workflows/ci.yml` untuk menjalankan `ruff` & `pytest` di `services/vision`.
- Verifikasi: `python scripts/check.py --all` (Frontend lint/typecheck/15 tests/build + Go vet/test/build + Python ruff/8 tests) + 3-Service Live E2E (Python Vision + Go WS + Frontend di headless Chrome `1440px` & `375px`).
Gagal / sudah dicoba:
- Bobot model YOLOv8 `.onnx` produksi belum dilatih (interface `OnnxYoloDetector` siap dipasang lewat `VISION_MODEL_PATH`).
Langkah berikutnya:
- Merge `feat/phase-3-vision-anomaly-bridge` ke `main` dan push ke GitHub jika disetujui.
- Mulai Fase 4: Chaos / Fault Injection Panel (`Ctrl+Shift+C`), H3 Hexagonal 3D Heatmap Overlay, Hybrid 3DGS Layer & Performance Profiling.
