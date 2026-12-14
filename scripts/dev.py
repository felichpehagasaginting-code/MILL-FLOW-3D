"""
MILL-FLOW 3D — 1-Command Cross-Platform Local Development Orchestrator (`pnpm run dev:all`).

Automatically probes free ports (handling Windows port 8080 conflicts cleanly),
wires matching WebSocket / REST / Vision URLs across Go, Python Vision, and Vite,
streams prefixed logs, and shuts down all services cleanly on Ctrl+C.

Usage:
  python scripts/dev.py              # Run all 3 services interactively
  python scripts/dev.py --self-test  # Boot all 3 services, verify health endpoints, and exit 0
"""

from __future__ import annotations

import argparse
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GO_DIR = ROOT / "services" / "telemetry"
VISION_DIR = ROOT / "services" / "vision"


def is_port_free(port: int, host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind((host, port))
            return True
        except OSError:
            return False


def find_free_port(preferred: int, max_tries: int = 30) -> int:
    for candidate in range(preferred, preferred + max_tries):
        if is_port_free(candidate):
            return candidate
    raise RuntimeError(f"Tidak menemukan port bebas mulai dari {preferred}")


def resolve_vision_python() -> str:
    candidates = [
        VISION_DIR / ".venv" / "Scripts" / "python.exe",
        VISION_DIR / ".venv" / "bin" / "python",
    ]
    for path in candidates:
        if path.exists():
            return str(path)
    return sys.executable


def resolve_pnpm() -> str:
    for name in ("pnpm.cmd", "pnpm"):
        found = shutil.which(name)
        if found:
            return found
    raise RuntimeError("pnpm tidak ditemukan di PATH.")


def stream_output(proc: subprocess.Popen[str], prefix: str) -> None:
    if proc.stdout is None:
        return
    for line in proc.stdout:
        text = line.rstrip()
        if text:
            print(f"[{prefix}] {text}", flush=True)


def wait_http_ok(url: str, timeout_sec: float = 35.0) -> bool:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.5) as resp:
                if 200 <= resp.status < 400:
                    return True
        except Exception:
            time.sleep(0.35)
    return False


def terminate_all(procs: list[subprocess.Popen[str]]) -> None:
    for proc in reversed(procs):
        if proc.poll() is None:
            proc.terminate()
    for proc in reversed(procs):
        if proc.poll() is None:
            try:
                proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.kill()


def main() -> int:
    parser = argparse.ArgumentParser(description="MILL-FLOW 3D local multi-service orchestrator")
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Start Go, Vision, and Web services, verify health endpoints, then exit cleanly.",
    )
    args = parser.parse_args()

    go_port = find_free_port(int(os.getenv("PORT", "8080")))
    vision_port = find_free_port(int(os.getenv("VISION_PORT", "8090")))
    web_port = find_free_port(int(os.getenv("WEB_PORT", "5173")))

    allowed_origins = (
        f"http://localhost:{web_port},http://127.0.0.1:{web_port},"
        f"http://localhost:4173,http://127.0.0.1:4173"
    )

    print("=" * 68)
    print("  MILL-FLOW 3D — Local Full-Stack Orchestrator")
    if go_port != 8080:
        print(f"  [INFO] Port 8080 terpakai -> Go Telemetry dialihkan ke :{go_port}")
    print(f"  Go Telemetry : http://127.0.0.1:{go_port}  (WS /ws/telemetry)")
    print(f"  Vision AI    : http://127.0.0.1:{vision_port}  (/healthz)")
    print(f"  Web 3D HUD   : http://localhost:{web_port}")
    print("=" * 68, flush=True)

    go_exe = shutil.which("go")
    if not go_exe:
        print("GAGAL: binary `go` tidak ditemukan di PATH.", file=sys.stderr)
        return 1
    vision_py = resolve_vision_python()
    pnpm_exe = resolve_pnpm()

    procs: list[subprocess.Popen[str]] = []

    def handle_signal(_sig: int, _frame: object) -> None:
        print("\n[DEV] Menghentikan seluruh service MILL-FLOW 3D...", flush=True)
        terminate_all(procs)
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_signal)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, handle_signal)

    try:
        # 1. Go Telemetry Backbone
        go_env = os.environ.copy()
        go_env["PORT"] = str(go_port)
        go_env.setdefault("STORAGE_MODE", "memory")
        go_env["ALLOWED_ORIGINS"] = allowed_origins
        go_proc = subprocess.Popen(
            [go_exe, "run", "./cmd/server"],
            cwd=str(GO_DIR),
            env=go_env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        procs.append(go_proc)
        threading.Thread(target=stream_output, args=(go_proc, "GO"), daemon=True).start()

        # 2. Python Computer Vision Worker
        vis_env = os.environ.copy()
        vis_env["GO_API_BASE_URL"] = f"http://127.0.0.1:{go_port}/api"
        vis_env["ALLOWED_ORIGINS"] = allowed_origins
        vis_proc = subprocess.Popen(
            [
                vision_py,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(vision_port),
            ],
            cwd=str(VISION_DIR),
            env=vis_env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        procs.append(vis_proc)
        threading.Thread(target=stream_output, args=(vis_proc, "VISION"), daemon=True).start()

        # 3. Vite 3D Spatial Command Center
        web_env = os.environ.copy()
        web_env["VITE_WS_TELEMETRY_URL"] = f"ws://127.0.0.1:{go_port}/ws/telemetry"
        web_env["VITE_API_BASE_URL"] = f"http://127.0.0.1:{go_port}/api"
        web_env["VITE_VISION_API_BASE_URL"] = f"http://127.0.0.1:{vision_port}"
        web_proc = subprocess.Popen(
            [
                pnpm_exe,
                "--filter",
                "@mill-flow/web",
                "exec",
                "vite",
                "--host",
                "127.0.0.1",
                "--port",
                str(web_port),
                "--strictPort",
            ],
            cwd=str(ROOT),
            env=web_env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        procs.append(web_proc)
        threading.Thread(target=stream_output, args=(web_proc, "WEB"), daemon=True).start()

        go_ok = wait_http_ok(f"http://127.0.0.1:{go_port}/healthz")
        vis_ok = wait_http_ok(f"http://127.0.0.1:{vision_port}/healthz")
        web_ok = wait_http_ok(f"http://127.0.0.1:{web_port}/")

        print(
            f"[DEV] HEALTH CHECK -> GO={go_ok} | VISION={vis_ok} | WEB={web_ok}",
            flush=True,
        )
        if not (go_ok and vis_ok and web_ok):
            print("[DEV] Salah satu service gagal menyala.", file=sys.stderr)
            return 1

        if args.self_test:
            print("[DEV] SELF-TEST PASS — seluruh 3 service sehat!", flush=True)
            return 0

        print(
            f"[DEV] Siap! Buka http://localhost:{web_port} di browser (Ctrl+C untuk berhenti).",
            flush=True,
        )
        while True:
            for proc in procs:
                code = proc.poll()
                if code is not None:
                    print(f"[DEV] Salah satu service berhenti (exit={code}).", file=sys.stderr)
                    return code
            time.sleep(0.5)
    finally:
        terminate_all(procs)


if __name__ == "__main__":
    raise SystemExit(main())
