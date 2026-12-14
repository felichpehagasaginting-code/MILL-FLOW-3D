-- Migration 0001 DOWN: Rollback spatial tables
-- WARNING: Destructive rollback. Back up spatial_anomalies before executing in shared environments.

DROP TABLE IF EXISTS spatial_anomalies;
DROP TABLE IF EXISTS mill_assets;
