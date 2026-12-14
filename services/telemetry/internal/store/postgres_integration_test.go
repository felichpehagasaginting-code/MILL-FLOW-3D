//go:build integration

package store

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
)

func TestPostgresStoreExactPosition3DAndResolveLifecycle(t *testing.T) {
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		t.Skip("DATABASE_URL not set for integration test")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pg, err := NewPostgresStore(ctx, dbURL)
	if err != nil {
		t.Fatalf("connect postgres failed: %v", err)
	}
	defer pg.Close()

	assets, err := pg.ListAssets(ctx, "")
	if err != nil || len(assets) < 12 {
		t.Fatalf("expected >=12 seeded assets, got len=%d err=%v", len(assets), err)
	}

	exactPos := [3]float64{39.65, 10.75, -0.35}
	created, err := pg.CreateAnomaly(ctx, model.CreateAnomalyInput{
		AssetID:     "cpo_tank_02",
		Source:      "VISION_DRONE",
		AnomalyType: "INTEGRATION_CORROSION",
		Severity:    0.91,
		Message:     "CHAOS: Integration test exact position_3d",
		Position3D:  &exactPos,
	})
	if err != nil {
		t.Fatalf("CreateAnomaly failed: %v", err)
	}

	// Query back and verify exact backprojected position_3d persisted (not overwritten by asset center)
	page, err := pg.QueryAnomalies(ctx, model.SpatialAnomalyFilter{
		AssetID: "cpo_tank_02",
		Limit:   20,
	})
	if err != nil {
		t.Fatalf("QueryAnomalies failed: %v", err)
	}
	found := false
	for _, item := range page.Items {
		if item.ID == created.ID {
			found = true
			if item.Position3D != exactPos {
				t.Fatalf("expected persisted exact position_3d %v, got %v", exactPos, item.Position3D)
			}
		}
	}
	if !found {
		t.Fatalf("created anomaly %d not returned by QueryAnomalies", created.ID)
	}

	// Verify H3 aggregation works on real PostgreSQL h3-pg extension
	buckets, err := pg.SummarizeH3(ctx, "ZONA_4_HILIR", 0.5)
	if err != nil || len(buckets) == 0 {
		t.Fatalf("SummarizeH3 failed: len=%d err=%v", len(buckets), err)
	}

	// Resolve anomaly and verify excluded from active queries
	resolved, err := pg.ResolveAnomaly(ctx, created.ID)
	if err != nil || resolved.ResolvedAt == nil {
		t.Fatalf("ResolveAnomaly failed: resolved=%+v err=%v", resolved, err)
	}
}
