package simulator

import (
	"testing"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
)

func TestEvaluateTriplePeakSterilizer(t *testing.T) {
	p1 := EvaluateTriplePeakSterilizer(9.9, 0)
	b1 := EvaluateTriplePeakSterilizer(15.9, 0)
	p2 := EvaluateTriplePeakSterilizer(29.9, 0)
	p3 := EvaluateTriplePeakSterilizer(60.0, 0)

	if p1.PressureBar < 1.4 || p1.PressureBar > 1.6 {
		t.Fatalf("expected Peak 1 pressure around 1.5 bar, got %.2f", p1.PressureBar)
	}
	if b1.PressureBar >= 0.8 {
		t.Fatalf("expected Blowdown 1 below 0.8 bar, got %.2f", b1.PressureBar)
	}
	if p2.PressureBar < 2.3 {
		t.Fatalf("expected Peak 2 above 2.3 bar, got %.2f", p2.PressureBar)
	}
	if p3.PressureBar < 2.8 || p3.PressureBar > 3.05 {
		t.Fatalf("expected Peak 3 hold between 2.8-3.05 bar, got %.2f", p3.PressureBar)
	}
}

func TestMassBalanceAndStockIncrease(t *testing.T) {
	delta := ComputeCPOMassDeltaTons(50.0, 22.0, 3600.0, 0.02)
	if delta < 10.77 || delta > 10.79 {
		t.Fatalf("expected 10.78 tons/hr CPO delta, got %.4f", delta)
	}

	sim := New()
	now := time.Unix(1765688820, 0)
	t1 := sim.Step(0, now)
	t2 := sim.Step(2.5, now.Add(2500*time.Millisecond))

	if len(t1.Assets) != 12 {
		t.Fatalf("expected 12 assets in telemetry tick, got %d", len(t1.Assets))
	}
	if t2.GlobalMetrics.TotalCPOStockTons <= t1.GlobalMetrics.TotalCPOStockTons {
		t.Fatalf("expected CPO stock to increase: before=%.1f after=%.1f",
			t1.GlobalMetrics.TotalCPOStockTons, t2.GlobalMetrics.TotalCPOStockTons)
	}
}

func TestTankOverrideTriggersCriticalStatus(t *testing.T) {
	sim := New()
	level := 0.91
	temp := 68.5
	if ok := sim.SetTankOverride("cpo_tank_02", model.TankOverride{LevelPct: &level, TempC: &temp}); !ok {
		t.Fatal("expected valid tank override to succeed")
	}
	if ok := sim.SetTankOverride("unknown_tank", model.TankOverride{TempC: &temp}); ok {
		t.Fatal("expected unknown tank override to return false")
	}

	snap := sim.Snapshot(time.Now())
	tank2 := snap.Assets["cpo_tank_02"]
	if tank2.Status != model.StatusCritical {
		t.Fatalf("expected CRITICAL status at 68.5 C, got %s", tank2.Status)
	}
	if tank2.TempC == nil || *tank2.TempC != 68.5 {
		t.Fatalf("expected temp 68.5 C, got %v", tank2.TempC)
	}

	sim.ClearTankOverride("cpo_tank_02")
	cleared := sim.Snapshot(time.Now()).Assets["cpo_tank_02"]
	if cleared.Status != model.StatusOptimal {
		t.Fatalf("expected OPTIMAL after clearing override, got %s", cleared.Status)
	}
}

func TestChaosFaultInjectionPropagatesPhysicsAndResets(t *testing.T) {
	sim := New()
	now := time.Now()
	baseline := sim.Snapshot(now)

	active := sim.TriggerChaos(model.ChaosAllThree)
	if len(active) != 3 {
		t.Fatalf("expected 3 active chaos faults, got %v", active)
	}

	chaosSnap := sim.Snapshot(now)
	if chaosSnap.GlobalMetrics.EstimatedOERPct >= baseline.GlobalMetrics.EstimatedOERPct-2.5 {
		t.Fatalf("expected LOW_GRADE_TBS to reduce OER significantly: base=%.2f chaos=%.2f",
			baseline.GlobalMetrics.EstimatedOERPct, chaosSnap.GlobalMetrics.EstimatedOERPct)
	}
	if chaosSnap.Assets["sterilizer_01"].Status != model.StatusCritical {
		t.Fatalf("expected sterilizer_01 CRITICAL on STERILIZER_DROP")
	}
	if chaosSnap.Assets["cpo_tank_02"].Status != model.StatusCritical {
		t.Fatalf("expected cpo_tank_02 CRITICAL on TANK_OVERHEAT")
	}

	sim.ResetChaos()
	recovered := sim.Snapshot(now)
	if len(sim.ActiveChaos()) != 0 || recovered.Assets["sterilizer_01"].Status != model.StatusOptimal {
		t.Fatalf("expected full recovery after ResetChaos")
	}
}
