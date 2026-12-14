package store

import (
	"context"
	"math"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
)

type MemoryStore struct {
	mu        sync.RWMutex
	assets    []model.MillAsset
	assetMap  map[string]model.MillAsset
	anomalies []model.SpatialAnomaly
	nextID    int64
}

func NewMemoryStore() *MemoryStore {
	assets := SeedAssets()
	assetMap := make(map[string]model.MillAsset, len(assets))
	for _, a := range assets {
		assetMap[a.AssetID] = a
	}

	now := time.Now().UTC()
	m := &MemoryStore{
		assets:   assets,
		assetMap: assetMap,
		nextID:   1,
	}

	// Seed baseline anomalies mirroring migrations/0002_seed_mill_assets.up.sql
	seedEntries := []struct {
		assetID string
		source  string
		kind    string
		sev     float64
		msg     string
		age     time.Duration
	}{
		{"loading_ramp_01", "VISION_CCTV", "UNRIPE_TBS", 0.48, "Fraksi buah mentah di bay #4 meningkat 4.2% (ambang pantau: 4.0%)", 42 * time.Minute},
		{"sterilizer_01", "TELEMETRY_SENSOR", "PRESSURE_FLUCTUATION", 0.62, "Fluktuasi minor katup buang Peak 2 pada Sterilizer #1 (-0.18 bar)", 26 * time.Minute},
		{"cst_01", "TELEMETRY_SENSOR", "OIL_LOSS_DRIFT", 0.55, "Indikasi kenaikan oil losses di jalur sludge CST (1.44%)", 14 * time.Minute},
		{"cpo_tank_02", "VISION_DRONE", "ROOF_CORROSION_EARLY", 0.78, "Inspeksi drone mendeteksi bercak korosi ringan pada tepi atap Tangki CPO #2", 7 * time.Minute},
	}

	for _, entry := range seedEntries {
		asset := assetMap[entry.assetID]
		m.anomalies = append(m.anomalies, model.SpatialAnomaly{
			ID:          m.nextID,
			AssetID:     asset.AssetID,
			AssetName:   asset.Name,
			Zone:        asset.Zone,
			Source:      entry.source,
			AnomalyType: entry.kind,
			Severity:    entry.sev,
			Message:     entry.msg,
			Position3D:  asset.Position3D,
			Lat:         asset.Lat,
			Lon:         asset.Lon,
			Alt:         asset.Alt,
			H3Index:     asset.H3Index,
			DetectedAt:  now.Add(-entry.age),
		})
		m.nextID++
	}

	return m
}

func (m *MemoryStore) Mode() string { return "memory" }

func (m *MemoryStore) ListAssets(_ context.Context, zone string) ([]model.MillAsset, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	out := make([]model.MillAsset, 0, len(m.assets))
	for _, a := range m.assets {
		if zone != "" && a.Zone != zone {
			continue
		}
		out = append(out, a)
	}
	return out, nil
}

func (m *MemoryStore) GetAsset(_ context.Context, assetID string) (model.MillAsset, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	asset, ok := m.assetMap[assetID]
	if !ok {
		return model.MillAsset{}, ErrAssetNotFound
	}
	return asset, nil
}

func (m *MemoryStore) QueryAnomalies(_ context.Context, filter model.SpatialAnomalyFilter) (model.SpatialAnomalyPage, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	matched := make([]model.SpatialAnomaly, 0, len(m.anomalies))
	for _, a := range m.anomalies {
		if !filter.IncludeResolve && a.ResolvedAt != nil {
			continue
		}
		if filter.Zone != "" && a.Zone != filter.Zone {
			continue
		}
		if filter.AssetID != "" && a.AssetID != filter.AssetID {
			continue
		}
		if a.Severity < filter.MinSeverity {
			continue
		}
		if filter.Lat != nil && filter.Lon != nil && filter.RadiusMeters != nil {
			dist := HaversineMeters(*filter.Lat, *filter.Lon, a.Lat, a.Lon)
			if dist > *filter.RadiusMeters {
				continue
			}
		}
		matched = append(matched, a)
	}

	sort.Slice(matched, func(i, j int) bool {
		if matched[i].DetectedAt.Equal(matched[j].DetectedAt) {
			return matched[i].ID > matched[j].ID
		}
		return matched[i].DetectedAt.After(matched[j].DetectedAt)
	})

	total := len(matched)
	limit := filter.Limit
	if limit <= 0 {
		limit = 25
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}
	if offset >= total {
		return model.SpatialAnomalyPage{
			Items:  []model.SpatialAnomaly{},
			Total:  total,
			Limit:  limit,
			Offset: offset,
		}, nil
	}

	end := offset + limit
	if end > total {
		end = total
	}

	items := make([]model.SpatialAnomaly, end-offset)
	copy(items, matched[offset:end])
	return model.SpatialAnomalyPage{
		Items:  items,
		Total:  total,
		Limit:  limit,
		Offset: offset,
	}, nil
}

func (m *MemoryStore) SummarizeH3(_ context.Context, zone string, minSeverity float64) ([]model.H3SummaryBucket, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	type agg struct {
		bucket model.H3SummaryBucket
		sumSev float64
	}
	grouped := make(map[string]*agg)

	for _, a := range m.anomalies {
		if a.ResolvedAt != nil {
			continue
		}
		if zone != "" && a.Zone != zone {
			continue
		}
		if a.Severity < minSeverity {
			continue
		}
		entry, ok := grouped[a.H3Index]
		if !ok {
			grouped[a.H3Index] = &agg{
				bucket: model.H3SummaryBucket{
					H3Index:     a.H3Index,
					Zone:        a.Zone,
					Count:       1,
					MaxSeverity: a.Severity,
					Lat:         a.Lat,
					Lon:         a.Lon,
				},
				sumSev: a.Severity,
			}
			continue
		}
		entry.bucket.Count++
		entry.sumSev += a.Severity
		if a.Severity > entry.bucket.MaxSeverity {
			entry.bucket.MaxSeverity = a.Severity
		}
	}

	out := make([]model.H3SummaryBucket, 0, len(grouped))
	for _, g := range grouped {
		g.bucket.AvgSeverity = math.Round((g.sumSev/float64(g.bucket.Count))*100) / 100
		out = append(out, g.bucket)
	}

	sort.Slice(out, func(i, j int) bool {
		if out[i].Count == out[j].Count {
			return out[i].MaxSeverity > out[j].MaxSeverity
		}
		return out[i].Count > out[j].Count
	})
	return out, nil
}

func (m *MemoryStore) CreateAnomaly(_ context.Context, input model.CreateAnomalyInput) (model.SpatialAnomaly, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	asset, ok := m.assetMap[input.AssetID]
	if !ok {
		return model.SpatialAnomaly{}, ErrAssetNotFound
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

	created := model.SpatialAnomaly{
		ID:          m.nextID,
		AssetID:     asset.AssetID,
		AssetName:   asset.Name,
		Zone:        asset.Zone,
		Source:      input.Source,
		AnomalyType: input.AnomalyType,
		Severity:    math.Round(input.Severity*100) / 100,
		Message:     input.Message,
		Position3D:  pos3D,
		Lat:         lat,
		Lon:         lon,
		Alt:         alt,
		H3Index:     asset.H3Index,
		SnapshotURL: input.SnapshotURL,
		DetectedAt:  time.Now().UTC(),
	}
	m.nextID++
	m.anomalies = append(m.anomalies, created)
	return created, nil
}

func (m *MemoryStore) ResolveAnomaly(_ context.Context, id int64) (model.SpatialAnomaly, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	for i := range m.anomalies {
		if m.anomalies[i].ID == id {
			if m.anomalies[i].ResolvedAt == nil {
				now := time.Now().UTC()
				m.anomalies[i].ResolvedAt = &now
			}
			return m.anomalies[i], nil
		}
	}
	return model.SpatialAnomaly{}, ErrAnomalyNotFound
}

func (m *MemoryStore) ResolveAnomaliesByPrefix(_ context.Context, messagePrefix string) ([]int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	now := time.Now().UTC()
	resolvedIDs := make([]int64, 0)
	for i := range m.anomalies {
		if m.anomalies[i].ResolvedAt != nil {
			continue
		}
		if strings.HasPrefix(m.anomalies[i].Message, messagePrefix) {
			t := now
			m.anomalies[i].ResolvedAt = &t
			resolvedIDs = append(resolvedIDs, m.anomalies[i].ID)
		}
	}
	return resolvedIDs, nil
}

func (m *MemoryStore) Close() {}
