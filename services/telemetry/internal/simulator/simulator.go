package simulator

import (
	"math"
	"sort"
	"sync"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
)

const (
	tankCapacityTons   = 2000.0
	oilLossesRatio     = 0.018
	sterilizerCycleSec = 90.0
	demoRateMultiplier = 20.0
)

type SterilizerSample struct {
	PressureBar float64
	TempC       float64
	Phase       string
}

type Simulator struct {
	mu            sync.RWMutex
	elapsedSec    float64
	tankTons      map[string]float64
	tankOverrides map[string]model.TankOverride
	activeChaos   map[string]bool
}

func New() *Simulator {
	return &Simulator{
		elapsedSec: 0,
		tankTons: map[string]float64{
			"cpo_tank_01": 1240.0,
			"cpo_tank_02": 1480.0,
			"cpo_tank_03": 700.5,
		},
		tankOverrides: make(map[string]model.TankOverride),
		activeChaos:   make(map[string]bool),
	}
}

func IsValidTankID(assetID string) bool {
	return assetID == "cpo_tank_01" || assetID == "cpo_tank_02" || assetID == "cpo_tank_03"
}

// EvaluateTriplePeakSterilizer models the 3-peak palm oil sterilization steam pressure curve.
func EvaluateTriplePeakSterilizer(elapsedSec, phaseOffsetSec float64) SterilizerSample {
	t := math.Mod(math.Mod(elapsedSec+phaseOffsetSec, sterilizerCycleSec)+sterilizerCycleSec, sterilizerCycleSec)

	var pressureBar float64
	var phase string

	switch {
	case t < 10:
		pressureBar = 0.3 + (t/10.0)*1.25
		phase = "Peak 1 — Pressurizing"
	case t < 16:
		pressureBar = 1.55 - ((t-10.0)/6.0)*0.95
		phase = "Peak 1 — Blowdown"
	case t < 30:
		pressureBar = 0.6 + ((t-16.0)/14.0)*1.9
		phase = "Peak 2 — Pressurizing"
	case t < 36:
		pressureBar = 2.5 - ((t-30.0)/6.0)*1.1
		phase = "Peak 2 — Blowdown"
	case t < 46:
		pressureBar = 1.4 + ((t-36.0)/10.0)*1.55
		phase = "Peak 3 — Ramp to 3.0 bar"
	case t < 78:
		pressureBar = 2.92 + math.Sin((t-46.0)*0.45)*0.06
		phase = "Peak 3 — Sterilization Hold"
	default:
		pressureBar = math.Max(0.3, 2.92-((t-78.0)/12.0)*2.62)
		phase = "Exhaust & Discharge"
	}

	tempC := 104.0 + pressureBar*12.6
	return SterilizerSample{
		PressureBar: roundTo(pressureBar, 2),
		TempC:       roundTo(tempC, 1),
		Phase:       phase,
	}
}

// ComputeCPOMassDeltaTons applies upstream-to-downstream mass balance:
// deltaM_CPO = (M_TBS_tph * dtHours) * OER * (1 - OilLosses).
func ComputeCPOMassDeltaTons(tbsIntakeTPH, oerPct, dtSeconds, losses float64) float64 {
	if dtSeconds <= 0 || tbsIntakeTPH <= 0 || oerPct <= 0 {
		return 0
	}
	dtHours := dtSeconds / 3600.0
	return tbsIntakeTPH * dtHours * (oerPct / 100.0) * (1.0 - losses)
}

func EvaluateTankStatus(tempC, levelPct float64) model.OperationalStatus {
	if tempC >= 65.0 || levelPct >= 0.94 {
		return model.StatusCritical
	}
	if tempC >= 58.0 || tempC < 42.0 || levelPct >= 0.86 {
		return model.StatusWarning
	}
	return model.StatusOptimal
}

func (s *Simulator) SetTankOverride(assetID string, override model.TankOverride) bool {
	if !IsValidTankID(assetID) {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	existing := s.tankOverrides[assetID]
	if override.LevelPct != nil {
		clamped := clamp(*override.LevelPct, 0.02, 0.99)
		existing.LevelPct = &clamped
	}
	if override.TempC != nil {
		clamped := roundTo(clamp(*override.TempC, 30.0, 80.0), 1)
		existing.TempC = &clamped
	}
	s.tankOverrides[assetID] = existing
	return true
}

func (s *Simulator) ClearTankOverride(assetID string) bool {
	if !IsValidTankID(assetID) {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.tankOverrides, assetID)
	return true
}

func (s *Simulator) TankOverrides() map[string]model.TankOverride {
	s.mu.RLock()
	defer s.mu.RUnlock()

	out := make(map[string]model.TankOverride, len(s.tankOverrides))
	for k, v := range s.tankOverrides {
		copied := model.TankOverride{}
		if v.LevelPct != nil {
			lv := *v.LevelPct
			copied.LevelPct = &lv
		}
		if v.TempC != nil {
			tc := *v.TempC
			copied.TempC = &tc
		}
		out[k] = copied
	}
	return out
}

func (s *Simulator) TriggerChaos(scenario string) []string {
	s.mu.Lock()
	defer s.mu.Unlock()

	if scenario == model.ChaosAllThree {
		s.activeChaos[model.ChaosLowGradeTBS] = true
		s.activeChaos[model.ChaosSterilizerDrop] = true
		s.activeChaos[model.ChaosTankOverheat] = true
	} else if model.ValidChaosScenarios[scenario] {
		s.activeChaos[scenario] = true
	}
	return s.activeChaosSortedLocked()
}

func (s *Simulator) ResetChaos() {
	s.mu.Lock()
	defer s.mu.Unlock()
	clear(s.activeChaos)
}

func (s *Simulator) ActiveChaos() []string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.activeChaosSortedLocked()
}

func (s *Simulator) activeChaosSortedLocked() []string {
	out := make([]string, 0, len(s.activeChaos))
	for k, v := range s.activeChaos {
		if v {
			out = append(out, k)
		}
	}
	sort.Strings(out)
	return out
}

func (s *Simulator) Step(dtSeconds float64, now time.Time) model.TelemetryTick {
	s.mu.Lock()
	defer s.mu.Unlock()

	safeDt := clamp(dtSeconds, 0, 5.0)
	s.elapsedSec += safeDt

	tbsIntake := roundTo(45.2+math.Sin(s.elapsedSec*0.12)*2.4, 1)
	oerPct := roundTo(21.8+math.Cos(s.elapsedSec*0.09)*0.45, 2)
	if s.activeChaos[model.ChaosLowGradeTBS] {
		oerPct = roundTo(math.Max(14.5, oerPct-3.4), 2)
	}

	cpoDelta := ComputeCPOMassDeltaTons(tbsIntake, oerPct, safeDt*demoRateMultiplier, oilLossesRatio)
	s.tankTons["cpo_tank_01"] = clamp(s.tankTons["cpo_tank_01"]+cpoDelta*0.30, 200, tankCapacityTons*0.95)
	s.tankTons["cpo_tank_02"] = clamp(s.tankTons["cpo_tank_02"]+cpoDelta*0.45, 200, tankCapacityTons*0.95)
	s.tankTons["cpo_tank_03"] = clamp(s.tankTons["cpo_tank_03"]+cpoDelta*0.25, 200, tankCapacityTons*0.95)

	return s.buildTickLocked(tbsIntake, oerPct, now)
}

func (s *Simulator) Snapshot(now time.Time) model.TelemetryTick {
	s.mu.RLock()
	defer s.mu.RUnlock()

	tbsIntake := roundTo(45.2+math.Sin(s.elapsedSec*0.12)*2.4, 1)
	oerPct := roundTo(21.8+math.Cos(s.elapsedSec*0.09)*0.45, 2)
	if s.activeChaos[model.ChaosLowGradeTBS] {
		oerPct = roundTo(math.Max(14.5, oerPct-3.4), 2)
	}
	return s.buildTickLocked(tbsIntake, oerPct, now)
}

func (s *Simulator) buildTickLocked(tbsIntake, oerPct float64, now time.Time) model.TelemetryTick {
	ster1 := EvaluateTriplePeakSterilizer(s.elapsedSec, 52)
	ster1Status := model.StatusOptimal
	if s.activeChaos[model.ChaosSterilizerDrop] {
		ster1.PressureBar = 1.05
		ster1.TempC = 117.2
		ster1.Phase = "ALERT — Sudden Pressure Drop"
		ster1Status = model.StatusCritical
	}
	ster2 := EvaluateTriplePeakSterilizer(s.elapsedSec, 12)

	tank1, exact1 := s.buildTankLocked("cpo_tank_01", 50.8, 2.9, 0.2, tbsIntake, oerPct)
	tank2BaseTemp := 52.3
	tank2BaseFFA := 3.1
	if s.activeChaos[model.ChaosTankOverheat] {
		tank2BaseTemp = 69.2
		tank2BaseFFA = 3.25
	}
	tank2, exact2 := s.buildTankLocked("cpo_tank_02", tank2BaseTemp, tank2BaseFFA, 1.4, tbsIntake, oerPct)
	tank3, exact3 := s.buildTankLocked("cpo_tank_03", 49.4, 2.8, 2.7, tbsIntake, oerPct)

	totalStock := roundTo(exact1+exact2+exact3, 1)
	digesterTemp := roundTo(93.1+math.Sin(s.elapsedSec*0.21)*1.4, 1)
	cstTemp := roundTo(90.4+math.Cos(s.elapsedSec*0.18)*1.1, 1)
	crudeFlow := roundTo(tbsIntake*0.27, 2)
	pureFlow := roundTo(tbsIntake*(oerPct/100.0), 2)

	queueTrucks := int(math.Max(1, math.Round(3+math.Sin(s.elapsedSec*0.08)*1.5)))
	unripePct := roundTo(2.4+math.Sin(s.elapsedSec*0.14)*0.6, 1)
	rampStatus := model.StatusOptimal
	if s.activeChaos[model.ChaosLowGradeTBS] {
		unripePct = 18.5
		rampStatus = model.StatusCritical
	}
	rampLevel := roundTo(0.66+math.Sin(s.elapsedSec*0.07)*0.08, 2)
	thresherRPM := roundTo(23.5+math.Sin(s.elapsedSec*0.3)*0.4, 1)
	thresherTPH := roundTo(tbsIntake*0.94, 1)
	digesterRPM := roundTo(26.0+math.Cos(s.elapsedSec*0.25)*0.3, 1)
	sandTrapTemp := roundTo(digesterTemp-1.6, 1)
	cstLevel := roundTo(0.81+math.Sin(s.elapsedSec*0.11)*0.02, 2)
	oerLoss := roundTo(1.32+math.Sin(s.elapsedSec*0.16)*0.08, 2)
	dryerTemp := roundTo(86.5+math.Sin(s.elapsedSec*0.17)*0.9, 1)
	dryerVacuum := roundTo(-0.88+math.Cos(s.elapsedSec*0.2)*0.02, 2)
	dryerMoisture := 0.11

	digesterStatus := model.StatusOptimal
	if digesterTemp > 96 || digesterTemp < 88 {
		digesterStatus = model.StatusWarning
	}

	assets := map[string]model.AssetTelemetry{
		"weighbridge_01": {
			Status:        model.StatusOptimal,
			ThroughputTPH: ptr(tbsIntake),
			QueueTrucks:   &queueTrucks,
		},
		"loading_ramp_01": {
			Status:        rampStatus,
			ThroughputTPH: ptr(tbsIntake),
			UnripePct:     ptr(unripePct),
			LevelPct:      ptr(rampLevel),
		},
		"sterilizer_01": {
			Status:      ster1Status,
			PressureBar: ptr(ster1.PressureBar),
			TempC:       ptr(ster1.TempC),
			FlowRate:    ptr(roundTo(1.2+ster1.PressureBar*0.45, 2)),
			CyclePhase:  ster1.Phase,
		},
		"sterilizer_02": {
			Status:      model.StatusOptimal,
			PressureBar: ptr(ster2.PressureBar),
			TempC:       ptr(ster2.TempC),
			FlowRate:    ptr(roundTo(1.2+ster2.PressureBar*0.45, 2)),
			CyclePhase:  ster2.Phase,
		},
		"thresher_01": {
			Status:        model.StatusOptimal,
			RPM:           ptr(thresherRPM),
			ThroughputTPH: ptr(thresherTPH),
		},
		"digester_01": {
			Status:   digesterStatus,
			TempC:    ptr(digesterTemp),
			RPM:      ptr(digesterRPM),
			FlowRate: ptr(crudeFlow),
		},
		"sand_trap_01": {
			Status:   model.StatusOptimal,
			TempC:    ptr(sandTrapTemp),
			FlowRate: ptr(crudeFlow),
		},
		"cst_01": {
			Status:     model.StatusOptimal,
			TempC:      ptr(cstTemp),
			LevelPct:   ptr(cstLevel),
			FlowRate:   ptr(pureFlow),
			OERLossPct: ptr(oerLoss),
		},
		"vacuum_dryer_01": {
			Status:      model.StatusOptimal,
			TempC:       ptr(dryerTemp),
			PressureBar: ptr(dryerVacuum),
			MoisturePct: ptr(dryerMoisture),
			FlowRate:    ptr(pureFlow),
		},
		"cpo_tank_01": tank1,
		"cpo_tank_02": tank2,
		"cpo_tank_03": tank3,
	}

	return model.TelemetryTick{
		Type:      "TELEMETRY_TICK",
		Timestamp: now.UnixMilli(),
		GlobalMetrics: model.GlobalMetrics{
			TBSIntakeTPH:      tbsIntake,
			EstimatedOERPct:   oerPct,
			TotalCPOStockTons: totalStock,
		},
		Assets: assets,
	}
}

func (s *Simulator) buildTankLocked(
	tankID string,
	baseTempC, baseFFAPct, phaseShift, tbsIntake, oerPct float64,
) (model.AssetTelemetry, float64) {
	override := s.tankOverrides[tankID]
	simLevel := clamp(s.tankTons[tankID]/tankCapacityTons, 0.05, 0.98)

	levelPct := roundTo(simLevel, 4)
	exactTons := s.tankTons[tankID]
	if override.LevelPct != nil {
		levelPct = clamp(*override.LevelPct, 0.02, 0.99)
		exactTons = levelPct * tankCapacityTons
	}

	tempC := roundTo(baseTempC+math.Sin(s.elapsedSec*0.15+phaseShift)*0.9, 1)
	if override.TempC != nil {
		tempC = roundTo(clamp(*override.TempC, 30.0, 80.0), 1)
	}

	ffaPct := roundTo(baseFFAPct+math.Max(0, tempC-58.0)*0.08, 2)
	moisture := 0.12
	flow := roundTo((tbsIntake*(oerPct/100.0))/3.0, 2)

	return model.AssetTelemetry{
		Status:      EvaluateTankStatus(tempC, levelPct),
		LevelPct:    ptr(levelPct),
		TempC:       ptr(tempC),
		FFAPct:      ptr(ffaPct),
		MoisturePct: ptr(moisture),
		Tons:        ptr(roundTo(exactTons, 1)),
		FlowRate:    ptr(flow),
	}, exactTons
}

func clamp(v, minVal, maxVal float64) float64 {
	return math.Min(maxVal, math.Max(minVal, v))
}

func roundTo(v float64, decimals int) float64 {
	factor := math.Pow10(decimals)
	return math.Round(v*factor) / factor
}

func ptr(v float64) *float64 {
	return &v
}
