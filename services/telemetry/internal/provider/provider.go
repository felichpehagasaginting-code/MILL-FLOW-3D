package provider

import (
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
)

// TelemetryProvider abstracts the live source of mill telemetry (built-in physics simulator vs MQTT/SCADA).
type TelemetryProvider interface {
	Mode() string
	Step(dtSeconds float64, now time.Time) model.TelemetryTick
	Snapshot(now time.Time) model.TelemetryTick
	Close()
}

type SimulatorProvider struct {
	sim *simulator.Simulator
}

func NewSimulatorProvider(sim *simulator.Simulator) *SimulatorProvider {
	return &SimulatorProvider{sim: sim}
}

func (*SimulatorProvider) Mode() string { return "simulator" }

func (p *SimulatorProvider) Step(dtSeconds float64, now time.Time) model.TelemetryTick {
	return p.sim.Step(dtSeconds, now)
}

func (p *SimulatorProvider) Snapshot(now time.Time) model.TelemetryTick {
	return p.sim.Snapshot(now)
}

func (*SimulatorProvider) Close() {}
