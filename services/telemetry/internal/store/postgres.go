package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PostgresStore struct {
	pool *pgxpool.Pool
}

func NewPostgresStore(ctx context.Context, databaseURL string) (*PostgresStore, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("connect postgres: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	return &PostgresStore{pool: pool}, nil
}

func (p *PostgresStore) Mode() string { return "postgres" }

func (p *PostgresStore) ListAssets(ctx context.Context, zone string) ([]model.MillAsset, error) {
	query := `
		SELECT
			asset_id, name, zone, asset_type,
			position_3d[1], position_3d[2], position_3d[3],
			ST_Y(geom), ST_X(geom), COALESCE(ST_Z(geom), 0),
			h3_index::text, metadata
		FROM mill_assets
	`
	args := []any{}
	if zone != "" {
		query += " WHERE zone = $1"
		args = append(args, zone)
	}
	query += " ORDER BY zone, asset_id"

	rows, err := p.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	assets := make([]model.MillAsset, 0, 12)
	for rows.Next() {
		var a model.MillAsset
		var rawMeta []byte
		if err := rows.Scan(
			&a.AssetID, &a.Name, &a.Zone, &a.AssetType,
			&a.Position3D[0], &a.Position3D[1], &a.Position3D[2],
			&a.Lat, &a.Lon, &a.Alt, &a.H3Index, &rawMeta,
		); err != nil {
			return nil, err
		}
		if len(rawMeta) > 0 {
			_ = json.Unmarshal(rawMeta, &a.Metadata)
		}
		assets = append(assets, a)
	}
	return assets, rows.Err()
}

func (p *PostgresStore) GetAsset(ctx context.Context, assetID string) (model.MillAsset, error) {
	const query = `
		SELECT
			asset_id, name, zone, asset_type,
			position_3d[1], position_3d[2], position_3d[3],
			ST_Y(geom), ST_X(geom), COALESCE(ST_Z(geom), 0),
			h3_index::text, metadata
		FROM mill_assets
		WHERE asset_id = $1
	`
	var a model.MillAsset
	var rawMeta []byte
	err := p.pool.QueryRow(ctx, query, assetID).Scan(
		&a.AssetID, &a.Name, &a.Zone, &a.AssetType,
		&a.Position3D[0], &a.Position3D[1], &a.Position3D[2],
		&a.Lat, &a.Lon, &a.Alt, &a.H3Index, &rawMeta,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return model.MillAsset{}, ErrAssetNotFound
	}
	if err != nil {
		return model.MillAsset{}, err
	}
	if len(rawMeta) > 0 {
		_ = json.Unmarshal(rawMeta, &a.Metadata)
	}
	return a, nil
}

func (p *PostgresStore) QueryAnomalies(ctx context.Context, filter model.SpatialAnomalyFilter) (model.SpatialAnomalyPage, error) {
	where := make([]string, 0, 6)
	args := make([]any, 0, 8)
	argIdx := 1

	if !filter.IncludeResolve {
		where = append(where, "sa.resolved_at IS NULL")
	}
	if filter.Zone != "" {
		where = append(where, fmt.Sprintf("ma.zone = $%d", argIdx))
		args = append(args, filter.Zone)
		argIdx++
	}
	if filter.AssetID != "" {
		where = append(where, fmt.Sprintf("sa.asset_id = $%d", argIdx))
		args = append(args, filter.AssetID)
		argIdx++
	}
	if filter.MinSeverity > 0 {
		where = append(where, fmt.Sprintf("sa.severity >= $%d", argIdx))
		args = append(args, filter.MinSeverity)
		argIdx++
	}
	if filter.Lat != nil && filter.Lon != nil && filter.RadiusMeters != nil {
		where = append(where, fmt.Sprintf(
			"ST_DWithin(sa.geom::geography, ST_SetSRID(ST_MakePoint($%d, $%d), 4326)::geography, $%d)",
			argIdx, argIdx+1, argIdx+2,
		))
		args = append(args, *filter.Lon, *filter.Lat, *filter.RadiusMeters)
		argIdx += 3
	}

	whereSQL := ""
	if len(where) > 0 {
		whereSQL = " WHERE " + strings.Join(where, " AND ")
	}

	countSQL := `
		SELECT COUNT(*)
		FROM spatial_anomalies sa
		JOIN mill_assets ma ON ma.asset_id = sa.asset_id
	` + whereSQL

	var total int
	if err := p.pool.QueryRow(ctx, countSQL, args...).Scan(&total); err != nil {
		return model.SpatialAnomalyPage{}, err
	}

	limit := filter.Limit
	if limit <= 0 {
		limit = 25
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}

	listSQL := fmt.Sprintf(`
		SELECT
			sa.id, sa.asset_id, ma.name, ma.zone, sa.source, sa.anomaly_type,
			sa.severity, sa.message,
			COALESCE(sa.position_3d[1], ma.position_3d[1]),
			COALESCE(sa.position_3d[2], ma.position_3d[2]),
			COALESCE(sa.position_3d[3], ma.position_3d[3]),
			ST_Y(sa.geom), ST_X(sa.geom), COALESCE(ST_Z(sa.geom), 0),
			sa.h3_index::text, COALESCE(sa.snapshot_url, ''),
			sa.detected_at, sa.resolved_at
		FROM spatial_anomalies sa
		JOIN mill_assets ma ON ma.asset_id = sa.asset_id
		%s
		ORDER BY sa.detected_at DESC, sa.id DESC
		LIMIT $%d OFFSET $%d
	`, whereSQL, argIdx, argIdx+1)

	listArgs := append(args, limit, offset)
	rows, err := p.pool.Query(ctx, listSQL, listArgs...)
	if err != nil {
		return model.SpatialAnomalyPage{}, err
	}
	defer rows.Close()

	items := make([]model.SpatialAnomaly, 0, limit)
	for rows.Next() {
		var a model.SpatialAnomaly
		if err := rows.Scan(
			&a.ID, &a.AssetID, &a.AssetName, &a.Zone, &a.Source, &a.AnomalyType,
			&a.Severity, &a.Message,
			&a.Position3D[0], &a.Position3D[1], &a.Position3D[2],
			&a.Lat, &a.Lon, &a.Alt,
			&a.H3Index, &a.SnapshotURL, &a.DetectedAt, &a.ResolvedAt,
		); err != nil {
			return model.SpatialAnomalyPage{}, err
		}
		items = append(items, a)
	}
	if err := rows.Err(); err != nil {
		return model.SpatialAnomalyPage{}, err
	}

	return model.SpatialAnomalyPage{
		Items:  items,
		Total:  total,
		Limit:  limit,
		Offset: offset,
	}, nil
}

func (p *PostgresStore) SummarizeH3(ctx context.Context, zone string, minSeverity float64) ([]model.H3SummaryBucket, error) {
	where := []string{"sa.resolved_at IS NULL"}
	args := make([]any, 0, 2)
	argIdx := 1

	if zone != "" {
		where = append(where, fmt.Sprintf("ma.zone = $%d", argIdx))
		args = append(args, zone)
		argIdx++
	}
	if minSeverity > 0 {
		where = append(where, fmt.Sprintf("sa.severity >= $%d", argIdx))
		args = append(args, minSeverity)
		argIdx++
	}

	query := fmt.Sprintf(`
		SELECT
			sa.h3_index::text,
			MIN(ma.zone) AS zone,
			COUNT(*)::int AS cnt,
			MAX(sa.severity) AS max_sev,
			ROUND(AVG(sa.severity)::numeric, 2)::double precision AS avg_sev,
			AVG(ST_Y(sa.geom)) AS lat,
			AVG(ST_X(sa.geom)) AS lon
		FROM spatial_anomalies sa
		JOIN mill_assets ma ON ma.asset_id = sa.asset_id
		WHERE %s
		GROUP BY sa.h3_index
		ORDER BY cnt DESC, max_sev DESC
	`, strings.Join(where, " AND "))

	rows, err := p.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]model.H3SummaryBucket, 0)
	for rows.Next() {
		var b model.H3SummaryBucket
		if err := rows.Scan(&b.H3Index, &b.Zone, &b.Count, &b.MaxSeverity, &b.AvgSeverity, &b.Lat, &b.Lon); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (p *PostgresStore) CreateAnomaly(ctx context.Context, input model.CreateAnomalyInput) (model.SpatialAnomaly, error) {
	asset, err := p.GetAsset(ctx, input.AssetID)
	if err != nil {
		return model.SpatialAnomaly{}, err
	}

	lat := asset.Lat
	lon := asset.Lon
	alt := asset.Alt
	if input.Lat != nil {
		lat = *input.Lat
	}
	if input.Lon != nil {
		lon = *input.Lon
	}
	if input.Alt != nil {
		alt = *input.Alt
	}

	pos3D := asset.Position3D
	if input.Position3D != nil {
		pos3D = *input.Position3D
	}

	const insertSQL = `
		INSERT INTO spatial_anomalies (
			asset_id, source, anomaly_type, severity, message, position_3d, geom, h3_index, snapshot_url
		)
		VALUES (
			$1, $2, $3, $4, $5,
			ARRAY[$10::double precision, $11::double precision, $12::double precision],
			ST_SetSRID(ST_MakePoint($6, $7, $8), 4326),
			h3_lat_lng_to_cell(POINT($6, $7), 11),
			NULLIF($9, '')
		)
		RETURNING id, h3_index::text, detected_at
	`

	var created model.SpatialAnomaly
	err = p.pool.QueryRow(
		ctx, insertSQL,
		input.AssetID, input.Source, input.AnomalyType, input.Severity, input.Message,
		lon, lat, alt, input.SnapshotURL,
		pos3D[0], pos3D[1], pos3D[2],
	).Scan(&created.ID, &created.H3Index, &created.DetectedAt)
	if err != nil {
		return model.SpatialAnomaly{}, err
	}

	created.AssetID = asset.AssetID
	created.AssetName = asset.Name
	created.Zone = asset.Zone
	created.Source = input.Source
	created.AnomalyType = input.AnomalyType
	created.Severity = input.Severity
	created.Message = input.Message
	created.Position3D = pos3D
	created.Lat = lat
	created.Lon = lon
	created.Alt = alt
	created.SnapshotURL = input.SnapshotURL
	return created, nil
}

func (p *PostgresStore) ResolveAnomaly(ctx context.Context, id int64) (model.SpatialAnomaly, error) {
	const query = `
		UPDATE spatial_anomalies sa
		SET resolved_at = COALESCE(resolved_at, NOW())
		FROM mill_assets ma
		WHERE sa.id = $1 AND ma.asset_id = sa.asset_id
		RETURNING
			sa.id, sa.asset_id, ma.name, ma.zone, sa.source, sa.anomaly_type,
			sa.severity, sa.message,
			COALESCE(sa.position_3d[1], ma.position_3d[1]),
			COALESCE(sa.position_3d[2], ma.position_3d[2]),
			COALESCE(sa.position_3d[3], ma.position_3d[3]),
			ST_Y(sa.geom), ST_X(sa.geom), COALESCE(ST_Z(sa.geom), 0),
			sa.h3_index::text, COALESCE(sa.snapshot_url, ''),
			sa.detected_at, sa.resolved_at
	`
	var a model.SpatialAnomaly
	err := p.pool.QueryRow(ctx, query, id).Scan(
		&a.ID, &a.AssetID, &a.AssetName, &a.Zone, &a.Source, &a.AnomalyType,
		&a.Severity, &a.Message,
		&a.Position3D[0], &a.Position3D[1], &a.Position3D[2],
		&a.Lat, &a.Lon, &a.Alt,
		&a.H3Index, &a.SnapshotURL, &a.DetectedAt, &a.ResolvedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return model.SpatialAnomaly{}, ErrAnomalyNotFound
	}
	if err != nil {
		return model.SpatialAnomaly{}, err
	}
	return a, nil
}

func (p *PostgresStore) ResolveAnomaliesByPrefix(ctx context.Context, messagePrefix string) ([]int64, error) {
	const query = `
		UPDATE spatial_anomalies
		SET resolved_at = NOW()
		WHERE resolved_at IS NULL
		  AND message LIKE $1
		RETURNING id
	`
	rows, err := p.pool.Query(ctx, query, messagePrefix+"%")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ids := make([]int64, 0)
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func (p *PostgresStore) Close() {
	if p.pool != nil {
		p.pool.Close()
	}
}
