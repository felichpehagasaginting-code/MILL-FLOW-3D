-- Migration 0001 UP: Spatial schema for MILL-FLOW 3D (PostGIS + H3)

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS h3;

CREATE TABLE IF NOT EXISTS mill_assets (
    asset_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    zone VARCHAR(32) NOT NULL CHECK (
        zone IN ('ZONA_1_HULU', 'ZONA_2_PROSES', 'ZONA_3_PEMURNIAN', 'ZONA_4_HILIR')
    ),
    asset_type VARCHAR(64) NOT NULL,
    position_3d DOUBLE PRECISION[3] NOT NULL,
    geom GEOMETRY(PointZ, 4326) NOT NULL,
    h3_index H3INDEX NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS spatial_anomalies (
    id BIGSERIAL PRIMARY KEY,
    asset_id VARCHAR(64) NOT NULL REFERENCES mill_assets(asset_id) ON DELETE RESTRICT,
    source VARCHAR(32) NOT NULL CHECK (
        source IN ('VISION_DRONE', 'VISION_CCTV', 'TELEMETRY_SENSOR', 'MANUAL_TEST')
    ),
    anomaly_type VARCHAR(64) NOT NULL,
    severity DOUBLE PRECISION NOT NULL CHECK (severity >= 0.0 AND severity <= 1.0),
    message TEXT NOT NULL DEFAULT '',
    geom GEOMETRY(PointZ, 4326) NOT NULL,
    h3_index H3INDEX NOT NULL,
    snapshot_url TEXT,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_mill_assets_zone ON mill_assets (zone);
CREATE INDEX IF NOT EXISTS idx_mill_assets_geom ON mill_assets USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_mill_assets_h3 ON mill_assets (h3_index);

CREATE INDEX IF NOT EXISTS idx_anomalies_geom ON spatial_anomalies USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_anomalies_h3 ON spatial_anomalies (h3_index);
CREATE INDEX IF NOT EXISTS idx_anomalies_asset_detected ON spatial_anomalies (asset_id, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_anomalies_severity_detected ON spatial_anomalies (severity DESC, detected_at DESC);
