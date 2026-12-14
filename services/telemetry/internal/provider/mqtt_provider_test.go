package provider

import (
	"testing"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
)

func TestMqttScadaProviderOverlaysAndExpiresStaleReadings(t *testing.T) {
	sim := simulator.New()
	prov, err := NewMqttScadaProvider(sim, MqttConfig{
		MillID:   "pks-test",
		StaleTTL: 10 * time.Second,
	})
	if err != nil {
		t.Fatalf("unexpected error constructing offline mqtt provider: %v", err)
	}
	defer prov.Close()

	now := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)

	// Reject out-of-range temperature
	if err := prov.ApplySensorPayload("cpo_tank_02", []byte(`{"temp_c":999}`), now); err == nil {
		t.Fatalf("expected validation error for temp_c=999")
	}

	// Accept valid PLC reading for CPO Tank #2 overheat
	if err := prov.ApplySensorPayload("cpo_tank_02", []byte(`{"temp_c":68.4,"level_pct":0.85}`), now); err != nil {
		t.Fatalf("valid PLC payload failed: %v", err)
	}

	tick := prov.Step(1.0, now.Add(2*time.Second))
	tank2 := tick.Assets["cpo_tank_02"]
	if tank2.TempC == nil || *tank2.TempC != 68.4 {
		t.Fatalf("expected overlaid temp_c=68.4, got %v", tank2.TempC)
	}
	if tank2.Status != model.StatusCritical {
		t.Fatalf("expected CRITICAL status on 68.4C tank reading, got %s", tank2.Status)
	}

	// After StaleTTL expires, seamlessly reverts to physics simulator baseline
	afterExpiry := prov.Step(1.0, now.Add(20*time.Second))
	if afterExpiry.Assets["cpo_tank_02"].Status != model.StatusOptimal {
		t.Fatalf("expected simulator fallback OPTIMAL after stale TTL, got %s", afterExpiry.Assets["cpo_tank_02"].Status)
	}
}
