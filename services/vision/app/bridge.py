from __future__ import annotations

import os
from typing import Protocol

import httpx

from app.schemas import ProjectedDetection


class AnomalyForwarder(Protocol):
    async def forward(self, detections: list[ProjectedDetection]) -> tuple[bool, int]:
        """Forwards projected 3D detections to Go backend; returns (ok, forwarded_count)."""


class GoTelemetryForwarder:
    """Forwards validated 2D-to-3D detections to Go POST /api/anomalies with timeout & 1 retry."""

    def __init__(
        self,
        go_api_base: str | None = None,
        timeout_sec: float = 3.0,
        api_key: str | None = None,
    ) -> None:
        raw = go_api_base or os.getenv("GO_API_BASE_URL", "http://127.0.0.1:8080/api")
        self._endpoint = f"{raw.rstrip('/')}/anomalies"
        self._timeout = timeout_sec
        raw_key = api_key if api_key is not None else os.getenv("MILLFLOW_API_KEY", "")
        self._api_key = raw_key.strip()

    async def forward(self, detections: list[ProjectedDetection]) -> tuple[bool, int]:
        if not detections:
            return True, 0

        headers: dict[str, str] = {}
        if self._api_key:
            headers["X-API-Key"] = self._api_key

        forwarded = 0
        all_ok = True
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            for det in detections:
                payload = {
                    "asset_id": det.asset_id,
                    "source": det.source,
                    "anomaly_type": det.label,
                    "severity": det.severity,
                    "message": det.message,
                    "position_3d": list(det.position_3d),
                    "lat": det.lat,
                    "lon": det.lon,
                    "alt": det.alt,
                }
                sent = False
                for _attempt in range(2):  # Initial attempt + max 1 retry (kit-ai)
                    try:
                        res = await client.post(self._endpoint, json=payload, headers=headers)
                        if 200 <= res.status_code < 300:
                            sent = True
                            forwarded += 1
                            break
                    except httpx.HTTPError:
                        continue
                if not sent:
                    all_ok = False

        return all_ok, forwarded
