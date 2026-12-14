package store

import (
	"context"
	"errors"
	"testing"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
)

func TestMemoryStoreAssetsAndSpatialQueries(t *testing.T) {
	ctx := context.Background()
	st := NewMemoryStore()
	defer st.Close()

	assets, err := st.ListAssets(ctx, "")
	if err != nil {
		t.Fatalf("unexpected error listing assets: %v", err)
	}
	if len(assets) != 12 {
		t.Fatalf("expected 12 seeded assets, got %d", len(assets))
	}

	z4Assets, err := st.ListAssets(ctx, "ZONA_4_HILIR")
	if err != nil || len(z4Assets) != 3 {
		t.Fatalf("expected 3 tanks in ZONA_4_HILIR, got %d (err=%v)", len(z4Assets), err)
	}

	// Filter by zone & min_severity
	page, err := st.QueryAnomalies(ctx, model.SpatialAnomalyFilter{
		Zone:        "ZONA_4_HILIR",
		MinSeverity: 0.7,
		Limit:       10,
	})
	if err != nil {
		t.Fatalf("query anomalies failed: %v", err)
	}
	if page.Total != 1 || page.Items[0].AssetID != "cpo_tank_02" {
		t.Fatalf("expected 1 high-severity anomaly on cpo_tank_02, got %+v", page)
	}

	// Filter by geographic radius (around CPO Tank #2, 15m radius)
	lat := 3.595205
	lon := 98.672556
	radius := 15.0
	nearPage, err := st.QueryAnomalies(ctx, model.SpatialAnomalyFilter{
		Lat:          &lat,
		Lon:          &lon,
		RadiusMeters: &radius,
		Limit:        10,
	})
	if err != nil || nearPage.Total != 1 {
		t.Fatalf("expected 1 anomaly within 15m of cpo_tank_02, got total=%d err=%v", nearPage.Total, err)
	}

	// Create new anomaly + verify H3 summary aggregation
	created, err := st.CreateAnomaly(ctx, model.CreateAnomalyInput{
		AssetID:     "cpo_tank_02",
		Source:      "TELEMETRY_SENSOR",
		AnomalyType: "TANK_OVERHEAT",
		Severity:    0.92,
		Message:     "Suhu heating coil Tangki CPO #2 mencapai 68.5 C",
	})
	if err != nil {
		t.Fatalf("create anomaly failed: %v", err)
	}
	if created.H3Index == "" || created.Zone != "ZONA_4_HILIR" {
		t.Fatalf("expected populated H3Index and zone, got %+v", created)
	}

	buckets, err := st.SummarizeH3(ctx, "ZONA_4_HILIR", 0.5)
	if err != nil || len(buckets) != 1 || buckets[0].Count != 2 {
		t.Fatalf("expected 1 H3 bucket with count=2 in ZONA_4_HILIR, got %+v (err=%v)", buckets, err)
	}

	// Unknown asset returns ErrAssetNotFound
	_, err = st.CreateAnomaly(ctx, model.CreateAnomalyInput{
		AssetID:     "nonexistent_machine",
		Source:      "MANUAL_TEST",
		AnomalyType: "TEST",
		Severity:    0.5,
	})
	if !errors.Is(err, ErrAssetNotFound) {
		t.Fatalf("expected ErrAssetNotFound, got %v", err)
	}
}
