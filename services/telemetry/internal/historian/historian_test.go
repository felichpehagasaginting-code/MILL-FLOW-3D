package historian

import (
	"testing"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
)

func TestRingBufferRecordsDownsamplesAndDecimates(t *testing.T) {
	sim := simulator.New()
	buf := NewRingBuffer(50, time.Second)
	base := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)

	// Record 60 ticks spaced 500ms apart -> only 30 should be retained due to 1s minInterval
	for i := 0; i < 60; i++ {
		tick := sim.Step(0.5, base.Add(time.Duration(i)*500*time.Millisecond))
		buf.Record(tick)
	}
	if buf.Len() != 30 {
		t.Fatalf("expected 30 downsampled samples, got %d", buf.Len())
	}

	// Decimate down to 10 points and verify chronological order + endpoints preserved
	decimated := buf.Query(30, 10)
	if len(decimated) != 10 {
		t.Fatalf("expected 10 decimated samples, got %d", len(decimated))
	}
	for i := 1; i < len(decimated); i++ {
		if decimated[i].Timestamp <= decimated[i-1].Timestamp {
			t.Fatalf("timestamps not strictly increasing at %d", i)
		}
	}
	if decimated[0].Tank2TempC <= 0 || decimated[len(decimated)-1].GlobalMetrics.EstimatedOERPct <= 0 {
		t.Fatalf("expected populated KPI fields, got %+v", decimated[0])
	}
}
