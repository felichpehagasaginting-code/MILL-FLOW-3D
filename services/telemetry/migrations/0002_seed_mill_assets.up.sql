-- Migration 0002 UP: Idempotent seed of all 12 MILL-FLOW 3D assets across 4 PKS zones
-- Reference origin: North Sumatra palm oil mill site (lat 3.595200, lon 98.672200)
-- Conversion: 1m east ~ 0.0000090 deg lon, 1m north (-Z) ~ 0.0000090 deg lat

WITH seed_assets(asset_id, name, zone, asset_type, px, py, pz, lon, lat, alt, metadata) AS (
    VALUES
        ('weighbridge_01', 'Weighbridge #1', 'ZONA_1_HULU', 'WEIGHBRIDGE', -39.0, 0.0, 8.0, 98.671849, 3.595128, 12.0, '{"capacity_tons":60}'::jsonb),
        ('loading_ramp_01', 'Loading Ramp Station', 'ZONA_1_HULU', 'LOADING_RAMP', -27.5, 0.0, -2.0, 98.671952, 3.595218, 14.5, '{"bays":12}'::jsonb),
        ('sterilizer_01', 'Horizontal Sterilizer #1', 'ZONA_2_PROSES', 'STERILIZER', -14.0, 0.0, -5.5, 98.672074, 3.595250, 14.2, '{"target_pressure_bar":2.95}'::jsonb),
        ('sterilizer_02', 'Horizontal Sterilizer #2', 'ZONA_2_PROSES', 'STERILIZER', -14.0, 0.0, 5.5, 98.672074, 3.595150, 14.2, '{"target_pressure_bar":2.95}'::jsonb),
        ('thresher_01', 'Rotary Drum Thresher', 'ZONA_2_PROSES', 'THRESHER', -3.5, 0.0, -4.5, 98.672168, 3.595240, 16.1, '{"nominal_rpm":23.5}'::jsonb),
        ('digester_01', 'Digester & Twin Screw Press', 'ZONA_2_PROSES', 'DIGESTER_PRESS', -2.5, 0.0, 5.0, 98.672178, 3.595155, 16.9, '{"target_temp_c":93.0}'::jsonb),
        ('sand_trap_01', 'Sand Trap Tank', 'ZONA_3_PEMURNIAN', 'SAND_TRAP', 9.5, 0.0, -5.0, 98.672286, 3.595245, 14.8, '{"stage":"primary_desanding"}'::jsonb),
        ('cst_01', 'Continuous Settling Tank (CST)', 'ZONA_3_PEMURNIAN', 'CST', 15.5, 0.0, 2.0, 98.672340, 3.595182, 18.2, '{"target_temp_c":90.0}'::jsonb),
        ('vacuum_dryer_01', 'Vacuum Oil Dryer', 'ZONA_3_PEMURNIAN', 'VACUUM_DRYER', 21.0, 0.0, -4.5, 98.672389, 3.595240, 17.5, '{"max_moisture_pct":0.15}'::jsonb),
        ('cpo_tank_01', 'CPO Storage Tank #1', 'ZONA_4_HILIR', 'CPO_TANK', 31.5, 0.0, -7.5, 98.672484, 3.595268, 21.2, '{"capacity_tons":2000,"supports_xray":true}'::jsonb),
        ('cpo_tank_02', 'CPO Storage Tank #2', 'ZONA_4_HILIR', 'CPO_TANK', 39.5, 0.0, -0.5, 98.672556, 3.595205, 22.0, '{"capacity_tons":2000,"supports_xray":true}'::jsonb),
        ('cpo_tank_03', 'CPO Storage Tank #3', 'ZONA_4_HILIR', 'CPO_TANK', 31.5, 0.0, 7.5, 98.672484, 3.595132, 21.2, '{"capacity_tons":2000,"supports_xray":true}'::jsonb)
)
INSERT INTO mill_assets (asset_id, name, zone, asset_type, position_3d, geom, h3_index, metadata)
SELECT
    asset_id,
    name,
    zone,
    asset_type,
    ARRAY[px, py, pz]::DOUBLE PRECISION[],
    ST_SetSRID(ST_MakePoint(lon, lat, alt), 4326),
    h3_lat_lng_to_cell(POINT(lon, lat), 11),
    metadata
FROM seed_assets
ON CONFLICT (asset_id) DO NOTHING;

-- Seed initial baseline anomalies only if spatial_anomalies is completely empty
INSERT INTO spatial_anomalies (asset_id, source, anomaly_type, severity, message, geom, h3_index, detected_at)
SELECT
    a.asset_id,
    v.source,
    v.anomaly_type,
    v.severity,
    v.message,
    a.geom,
    a.h3_index,
    NOW() - v.age_interval
FROM (
    VALUES
        ('loading_ramp_01', 'VISION_CCTV', 'UNRIPE_TBS', 0.48, 'Fraksi buah mentah di bay #4 meningkat 4.2% (ambang pantau: 4.0%)', INTERVAL '42 minutes'),
        ('sterilizer_01', 'TELEMETRY_SENSOR', 'PRESSURE_FLUCTUATION', 0.62, 'Fluktuasi minor katup buang Peak 2 pada Sterilizer #1 (-0.18 bar)', INTERVAL '26 minutes'),
        ('cst_01', 'TELEMETRY_SENSOR', 'OIL_LOSS_DRIFT', 0.55, 'Indikasi kenaikan oil losses di jalur sludge CST (1.44%)', INTERVAL '14 minutes'),
        ('cpo_tank_02', 'VISION_DRONE', 'ROOF_CORROSION_EARLY', 0.78, 'Inspeksi drone mendeteksi bercak korosi ringan pada tepi atap Tangki CPO #2', INTERVAL '7 minutes')
) AS v(asset_id, source, anomaly_type, severity, message, age_interval)
JOIN mill_assets a ON a.asset_id = v.asset_id
WHERE NOT EXISTS (SELECT 1 FROM spatial_anomalies LIMIT 1);
