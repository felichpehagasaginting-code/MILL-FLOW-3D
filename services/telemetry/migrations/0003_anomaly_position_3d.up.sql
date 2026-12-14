-- Migration 0003 UP: Persist exact 2D-to-3D backprojected coordinates per anomaly & optimize active queries

ALTER TABLE spatial_anomalies
    ADD COLUMN IF NOT EXISTS position_3d DOUBLE PRECISION[3];

CREATE INDEX IF NOT EXISTS idx_anomalies_active_detected
    ON spatial_anomalies (detected_at DESC, id DESC)
    WHERE resolved_at IS NULL;
