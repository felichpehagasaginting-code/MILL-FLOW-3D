-- Migration 0002 DOWN: Remove seeded rows safely

DELETE FROM spatial_anomalies
WHERE asset_id IN (
    'weighbridge_01', 'loading_ramp_01', 'sterilizer_01', 'sterilizer_02',
    'thresher_01', 'digester_01', 'sand_trap_01', 'cst_01',
    'vacuum_dryer_01', 'cpo_tank_01', 'cpo_tank_02', 'cpo_tank_03'
);

DELETE FROM mill_assets
WHERE asset_id IN (
    'weighbridge_01', 'loading_ramp_01', 'sterilizer_01', 'sterilizer_02',
    'thresher_01', 'digester_01', 'sand_trap_01', 'cst_01',
    'vacuum_dryer_01', 'cpo_tank_01', 'cpo_tank_02', 'cpo_tank_03'
);
