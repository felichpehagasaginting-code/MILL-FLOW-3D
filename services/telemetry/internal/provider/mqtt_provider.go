package provider

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"strings"
	"sync"
	"time"

	mqtt "github.com/eclipse/paho.mqtt.golang"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
)

// SensorPatch represents a validated PLC/SCADA sensor telemetry payload arriving over MQTT.
type SensorPatch struct {
	PressureBar   *float64 `json:"pressure_bar,omitempty"`
	TempC         *float64 `json:"temp_c,omitempty"`
	RPM           *float64 `json:"rpm,omitempty"`
	LevelPct      *float64 `json:"level_pct,omitempty"`
	FFAPct        *float64 `json:"ffa_pct,omitempty"`
	MoisturePct   *float64 `json:"moisture_pct,omitempty"`
	FlowRate      *float64 `json:"flow_rate,omitempty"`
	ThroughputTPH *float64 `json:"throughput_tph,omitempty"`
	QueueTrucks   *int     `json:"queue_trucks,omitempty"`
	UnripePct     *float64 `json:"unripe_pct,omitempty"`
	OERLossPct    *float64 `json:"oer_loss_pct,omitempty"`
	CyclePhase    string   `json:"cycle_phase,omitempty"`
}

type liveReading struct {
	patch      SensorPatch
	receivedAt time.Time
}

type MqttConfig struct {
	BrokerURL string
	MillID    string
	Username  string
	Password  string
	StaleTTL  time.Duration
}

// MqttScadaProvider overlays live PLC/SCADA readings from MQTT onto the physics baseline,
// automatically expiring stale readings back to the simulator if a field sensor drops offline.
type MqttScadaProvider struct {
	sim      *simulator.Simulator
	client   mqtt.Client
	millID   string
	staleTTL time.Duration

	mu       sync.RWMutex
	readings map[string]liveReading
}

func NewMqttScadaProvider(sim *simulator.Simulator, cfg MqttConfig) (*MqttScadaProvider, error) {
	millID := strings.TrimSpace(cfg.MillID)
	if millID == "" {
		millID = "pks-01"
	}
	staleTTL := cfg.StaleTTL
	if staleTTL <= 0 {
		staleTTL = 60 * time.Second
	}

	p := &MqttScadaProvider{
		sim:      sim,
		millID:   millID,
		staleTTL: staleTTL,
		readings: make(map[string]liveReading),
	}

	if strings.TrimSpace(cfg.BrokerURL) != "" {
		opts := mqtt.NewClientOptions().
			AddBroker(cfg.BrokerURL).
			SetClientID(fmt.Sprintf("millflow-telemetry-%d", time.Now().UnixNano()%100000)).
			SetAutoReconnect(true).
			SetConnectTimeout(3 * time.Second)
		if cfg.Username != "" {
			opts.SetUsername(cfg.Username)
			opts.SetPassword(cfg.Password)
		}

		topicFilter := fmt.Sprintf("millflow/%s/telemetry/+", millID)
		opts.OnConnect = func(c mqtt.Client) {
			tok := c.Subscribe(topicFilter, 0, func(_ mqtt.Client, msg mqtt.Message) {
				parts := strings.Split(msg.Topic(), "/")
				if len(parts) < 4 {
					return
				}
				assetID := parts[len(parts)-1]
				if err := p.ApplySensorPayload(assetID, msg.Payload(), time.Now().UTC()); err != nil {
					log.Printf("mqtt sensor payload ignored (%s): %v", assetID, err)
				}
			})
			tok.WaitTimeout(2 * time.Second)
		}

		client := mqtt.NewClient(opts)
		token := client.Connect()
		if !token.WaitTimeout(3*time.Second) || token.Error() != nil {
			return nil, fmt.Errorf("connect mqtt broker %s: %w", cfg.BrokerURL, token.Error())
		}
		p.client = client
	}

	return p, nil
}

func (*MqttScadaProvider) Mode() string { return "mqtt-scada" }

func (p *MqttScadaProvider) ApplySensorPayload(assetID string, rawJSON []byte, now time.Time) error {
	assetID = strings.TrimSpace(assetID)
	if assetID == "" || len(assetID) > 64 {
		return errors.New("asset_id tidak valid")
	}

	var patch SensorPatch
	if err := json.Unmarshal(rawJSON, &patch); err != nil {
		return fmt.Errorf("invalid sensor json: %w", err)
	}

	if err := validateSensorPatch(patch); err != nil {
		return err
	}

	p.mu.Lock()
	p.readings[assetID] = liveReading{patch: patch, receivedAt: now}
	p.mu.Unlock()
	return nil
}

func (p *MqttScadaProvider) Step(dtSeconds float64, now time.Time) model.TelemetryTick {
	tick := p.sim.Step(dtSeconds, now)
	return p.overlayReadings(tick, now)
}

func (p *MqttScadaProvider) Snapshot(now time.Time) model.TelemetryTick {
	tick := p.sim.Snapshot(now)
	return p.overlayReadings(tick, now)
}

func (p *MqttScadaProvider) overlayReadings(tick model.TelemetryTick, now time.Time) model.TelemetryTick {
	p.mu.RLock()
	defer p.mu.RUnlock()

	if len(p.readings) == 0 {
		return tick
	}

	for assetID, rec := range p.readings {
		if now.Sub(rec.receivedAt) > p.staleTTL {
			continue
		}
		asset, ok := tick.Assets[assetID]
		if !ok {
			continue
		}
		patch := rec.patch
		if patch.PressureBar != nil {
			v := *patch.PressureBar
			asset.PressureBar = &v
		}
		if patch.TempC != nil {
			v := *patch.TempC
			asset.TempC = &v
		}
		if patch.RPM != nil {
			v := *patch.RPM
			asset.RPM = &v
		}
		if patch.LevelPct != nil {
			v := *patch.LevelPct
			asset.LevelPct = &v
			if simulator.IsValidTankID(assetID) {
				tons := math.Round(v*2000.0*10) / 10
				asset.Tons = &tons
			}
		}
		if patch.FFAPct != nil {
			v := *patch.FFAPct
			asset.FFAPct = &v
		}
		if patch.MoisturePct != nil {
			v := *patch.MoisturePct
			asset.MoisturePct = &v
		}
		if patch.FlowRate != nil {
			v := *patch.FlowRate
			asset.FlowRate = &v
		}
		if patch.ThroughputTPH != nil {
			v := *patch.ThroughputTPH
			asset.ThroughputTPH = &v
			if assetID == "weighbridge_01" {
				tick.GlobalMetrics.TBSIntakeTPH = v
			}
		}
		if patch.QueueTrucks != nil {
			v := *patch.QueueTrucks
			asset.QueueTrucks = &v
		}
		if patch.UnripePct != nil {
			v := *patch.UnripePct
			asset.UnripePct = &v
		}
		if patch.OERLossPct != nil {
			v := *patch.OERLossPct
			asset.OERLossPct = &v
		}
		if patch.CyclePhase != "" {
			asset.CyclePhase = patch.CyclePhase
		}

		if simulator.IsValidTankID(assetID) && asset.TempC != nil && asset.LevelPct != nil {
			asset.Status = simulator.EvaluateTankStatus(*asset.TempC, *asset.LevelPct)
		}
		tick.Assets[assetID] = asset
	}

	return tick
}

func (p *MqttScadaProvider) Close() {
	if p.client != nil && p.client.IsConnected() {
		p.client.Disconnect(250)
	}
}

func validateSensorPatch(p SensorPatch) error {
	if p.TempC != nil && (math.IsNaN(*p.TempC) || *p.TempC < -20 || *p.TempC > 300) {
		return errors.New("temp_c out of range (-20..300)")
	}
	if p.PressureBar != nil && (math.IsNaN(*p.PressureBar) || *p.PressureBar < -1.5 || *p.PressureBar > 20) {
		return errors.New("pressure_bar out of range (-1.5..20)")
	}
	if p.LevelPct != nil && (math.IsNaN(*p.LevelPct) || *p.LevelPct < 0 || *p.LevelPct > 1) {
		return errors.New("level_pct out of range (0..1)")
	}
	if p.ThroughputTPH != nil && (math.IsNaN(*p.ThroughputTPH) || *p.ThroughputTPH < 0 || *p.ThroughputTPH > 250) {
		return errors.New("throughput_tph out of range (0..250)")
	}
	if p.QueueTrucks != nil && (*p.QueueTrucks < 0 || *p.QueueTrucks > 100) {
		return errors.New("queue_trucks out of range (0..100)")
	}
	return nil
}
