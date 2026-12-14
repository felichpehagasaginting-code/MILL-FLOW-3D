# Project context (isi per project; AI wajib baca)
Tujuan: MILL-FLOW 3D — Real-Time 3D Spatial Digital Twin & Aerial Anomaly Engine berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) hulu-ke-hilir (4 zona: Weighbridge & Loading Ramp, Sterilizer/Thresher/Digester/Press, Clarification & Oil Room, CPO Storage Tank Farm & Aerial Perimeter).
Stack dan versi:
- Frontend (rencana): React + TypeScript + Vite + Three.js / React Three Fiber (R3F) + WebGPU/WebGL2 + Tailwind CSS + `@mkkellogg/gaussian-splats-3d` (opsional 3DGS) [tebakan: belum diinisialisasi]
- Backend (rencana): Go + WebSocket (`gorilla/websocket` atau `nhooyr.io/websocket`) + Chi/Fiber [tebakan: belum diinisialisasi]
- AI/Vision (rencana): Python 3.11+ + FastAPI + PyTorch + ONNX Runtime + OpenCV [tebakan: belum diinisialisasi]
- Database & Infra (rencana): PostgreSQL 16 + PostGIS + `h3-pg` + Redis (opsional) via Docker Compose [tebakan: belum diinisialisasi]
Command: install=TBA | dev=TBA | lint=python scripts/check.py | test=TBA | build=TBA (belum ada source code; baru dokumen spesifikasi & template)
Struktur folder penting:
- `product_requirements_document_prd.md` — PRD MILL-FLOW 3D v1.0.0
- `technical_specification_spec.md` — Arsitektur, shader X-Ray, 2D-to-3D backprojection, skema PostGIS+H3, protokol WebSocket, simulator fisika
- `engineering_roadmap_tasks.md` — Roadmap eksekusi 4 fase (Minggu 1–8)
- `docs/templates/` — Template `SPEC.md` dan `TASK.md`
- `scripts/check.py`, `.githooks/pre-commit`, `.github/workflows/ci.yml` — Secret scan & CI multi-stack (Node/Rust/Go/Python)
- `.agents/skills/` — Engineering skills (`kit-*`)
Keputusan penting (dan alasannya):
- Arsitektur Decoupled Hybrid Spatial (Frontend R3F/WebGPU + Go WebSocket/Simulator + Python Vision ONNX + PostGIS/H3) untuk target >=60 FPS, latensi telemetri <100 ms, dan query spasial <50 ms.
- Status repo saat ini: tahap pre-code (belum ada git init, belum ada `package.json`/`go.mod`/`pyproject.toml`/`docker-compose.yml`).
- Nama resmi produk dan workspace diselaraskan menjadi `MILL-FLOW 3D`.
Jangan disentuh:
- File `.env` / secrets (diblokir `scripts/check.py` dan `opencode.json`).
- `.githooks/pre-commit` dan `.github/workflows/ci.yml` kecuali ada perubahan struktur monorepo yang disetujui.
