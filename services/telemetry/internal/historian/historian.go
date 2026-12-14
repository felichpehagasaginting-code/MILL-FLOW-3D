package historian

import (
	"sync"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
)

// HistorySample captures condensed KPI metrics alongside the full TelemetryTick for 3D time-replay.
type HistorySample struct {
	Timestamp      int64               `json:"timestamp"`
	GlobalMetrics  model.GlobalMetrics `json:"global_metrics"`
	Sterilizer1Bar float64             `json:"sterilizer_1_bar"`
	Tank2TempC     float64             `json:"tank_2_temp_c"`
	Tank2LevelPct  float64             `json:"tank_2_level_pct"`
	Tank2FFAPct    float64             `json:"tank_2_ffa_pct"`
	CSTOilLossPct  float64             `json:"cst_oil_loss_pct"`
	RampUnripePct  float64             `json:"ramp_unripe_pct"`
	Tick           model.TelemetryTick `json:"tick"`
}

// RingBuffer stores bounded chronological telemetry samples in memory without allocations growth.
type RingBuffer struct {
	mu           sync.RWMutex
	capacity     int
	minInterval  time.Duration
	lastRecorded int64
	items        []HistorySample
	head         int
	count        int
}

func NewRingBuffer(capacity int, minInterval time.Duration) *RingBuffer {
	if capacity < 10 {
		capacity = 10
	}
	return &RingBuffer{
		capacity:    capacity,
		minInterval: minInterval,
		items:       make([]HistorySample, capacity),
	}
}

func (r *RingBuffer) Record(tick model.TelemetryTick) bool {
	r.mu.Lock()
	defer r.mu.Unlock()

	if r.minInterval > 0 && r.lastRecorded > 0 {
		if tick.Timestamp-r.lastRecorded < r.minInterval.Milliseconds() {
			return false
		}
	}

	sample := extractSample(tick)
	r.items[r.head] = sample
	r.head = (r.head + 1) % r.capacity
	if r.count < r.capacity {
		r.count++
	}
	r.lastRecorded = tick.Timestamp
	return true
}

func (r *RingBuffer) Query(minutes int, maxPoints int) []HistorySample {
	r.mu.RLock()
	defer r.mu.RUnlock()

	if r.count == 0 {
		return []HistorySample{}
	}
	if minutes <= 0 {
		minutes = 30
	}
	if maxPoints <= 0 {
		maxPoints = 120
	}

	startIdx := (r.head - r.count + r.capacity) % r.capacity
	latestTs := r.items[(r.head-1+r.capacity)%r.capacity].Timestamp
	cutoffTs := latestTs - int64(minutes)*60*1000

	filtered := make([]HistorySample, 0, r.count)
	for i := 0; i < r.count; i++ {
		item := r.items[(startIdx+i)%r.capacity]
		if item.Timestamp >= cutoffTs {
			filtered = append(filtered, item)
		}
	}

	if len(filtered) <= maxPoints {
		return filtered
	}

	// Uniform decimation preserving first and last points
	out := make([]HistorySample, 0, maxPoints)
	step := float64(len(filtered)-1) / float64(maxPoints-1)
	for i := 0; i < maxPoints; i++ {
		idx := int(float64(i)*step + 0.5)
		if idx >= len(filtered) {
			idx = len(filtered) - 1
		}
		out = append(out, filtered[idx])
	}
	return out
}

func (r *RingBuffer) Len() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.count
}

func extractSample(tick model.TelemetryTick) HistorySample {
	getVal := func(assetID string, pick func(model.AssetTelemetry) *float64) float64 {
		a, ok := tick.Assets[assetID]
		if !ok {
			return 0
		}
		p := pick(a)
		if p == nil {
			return 0
		}
		return *p
	}

	return HistorySample{
		Timestamp:      tick.Timestamp,
		GlobalMetrics:  tick.GlobalMetrics,
		Sterilizer1Bar: getVal("sterilizer_01", func(a model.AssetTelemetry) *float64 { return a.PressureBar }),
		Tank2TempC:     getVal("cpo_tank_02", func(a model.AssetTelemetry) *float64 { return a.TempC }),
		Tank2LevelPct:  getVal("cpo_tank_02", func(a model.AssetTelemetry) *float64 { return a.LevelPct }),
		Tank2FFAPct:    getVal("cpo_tank_02", func(a model.AssetTelemetry) *float64 { return a.FFAPct }),
		CSTOilLossPct:  getVal("cst_01", func(a model.AssetTelemetry) *float64 { return a.OERLossPct }),
		RampUnripePct:  getVal("loading_ramp_01", func(a model.AssetTelemetry) *float64 { return a.UnripePct }),
		Tick:           tick,
	}
}
