-- Migration 0003 DOWN: Revert exact anomaly position_3d column & active partial index

DROP INDEX IF EXISTS idx_anomalies_active_detected;

ALTER TABLE spatial_anomalies
    DROP COLUMN IF EXISTS position_3d;
