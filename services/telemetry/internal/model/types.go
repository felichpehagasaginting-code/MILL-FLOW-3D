package model

import "time"

type OperationalStatus string

const (
	StatusOptimal  OperationalStatus = "OPTIMAL"
	StatusWarning  OperationalStatus = "WARNING"
	StatusCritical OperationalStatus = "CRITICAL"
)

var ValidZones = map[string]bool{
	"ZONA_1_HULU":      true,
	"ZONA_2_PROSES":    true,
	"ZONA_3_PEMURNIAN": true,
	"ZONA_4_HILIR":     true,
}

var ValidAnomalySources = map[string]bool{
	"VISION_DRONE":     true,
	"VISION_CCTV":      true,
	"TELEMETRY_SENSOR": true,
	"MANUAL_TEST":      true,
}

type MillAsset struct {
	AssetID    string         `json:"asset_id"`
	Name       string         `json:"name"`
	Zone       string         `json:"zone"`
	AssetType  string         `json:"asset_type"`
	Position3D [3]float64     `json:"position_3d"`
	Lat        float64        `json:"lat"`
	Lon        float64        `json:"lon"`
	Alt        float64        `json:"alt"`
	H3Index    string         `json:"h3_index"`
	Metadata   map[string]any `json:"metadata,omitempty"`
}

type AssetTelemetry struct {
	Status        OperationalStatus `json:"status"`
	PressureBar   *float64          `json:"pressure_bar,omitempty"`
	TempC         *float64          `json:"temp_c,omitempty"`
	RPM           *float64          `json:"rpm,omitempty"`
	LevelPct      *float64          `json:"level_pct,omitempty"`
	FFAPct        *float64          `json:"ffa_pct,omitempty"`
	MoisturePct   *float64          `json:"moisture_pct,omitempty"`
	Tons          *float64          `json:"tons,omitempty"`
	FlowRate      *float64          `json:"flow_rate,omitempty"`
	ThroughputTPH *float64          `json:"throughput_tph,omitempty"`
	QueueTrucks   *int              `json:"queue_trucks,omitempty"`
	UnripePct     *float64          `json:"unripe_pct,omitempty"`
	OERLossPct    *float64          `json:"oer_loss_pct,omitempty"`
	CyclePhase    string            `json:"cycle_phase,omitempty"`
}

type GlobalMetrics struct {
	TBSIntakeTPH      float64 `json:"tbs_intake_tph"`
	EstimatedOERPct   float64 `json:"estimated_oer_pct"`
	TotalCPOStockTons float64 `json:"total_cpo_stock_tons"`
}

type TelemetryTick struct {
	Type          string                    `json:"type"`
	Timestamp     int64                     `json:"timestamp"`
	GlobalMetrics GlobalMetrics             `json:"global_metrics"`
	Assets        map[string]AssetTelemetry `json:"assets"`
}

type TankOverride struct {
	LevelPct *float64 `json:"level_pct,omitempty"`
	TempC    *float64 `json:"temp_c,omitempty"`
}

type SpatialAnomaly struct {
	ID          int64      `json:"id"`
	AssetID     string     `json:"asset_id"`
	AssetName   string     `json:"asset_name"`
	Zone        string     `json:"zone"`
	Source      string     `json:"source"`
	AnomalyType string     `json:"anomaly_type"`
	Severity    float64    `json:"severity"`
	Message     string     `json:"message"`
	Position3D  [3]float64 `json:"position_3d"`
	Lat         float64    `json:"lat"`
	Lon         float64    `json:"lon"`
	Alt         float64    `json:"alt"`
	H3Index     string     `json:"h3_index"`
	SnapshotURL string     `json:"snapshot_url,omitempty"`
	DetectedAt  time.Time  `json:"detected_at"`
	ResolvedAt  *time.Time `json:"resolved_at,omitempty"`
}

type AnomalyAlert struct {
	Type        string     `json:"type"`
	ID          string     `json:"id"`
	NumericID   int64      `json:"numeric_id"`
	AssetID     string     `json:"asset_id"`
	AssetName   string     `json:"asset_name"`
	Zone        string     `json:"zone"`
	Source      string     `json:"source"`
	AnomalyType string     `json:"anomaly_type"`
	Severity    float64    `json:"severity"`
	Position3D  [3]float64 `json:"position_3d"`
	H3Index     string     `json:"h3_index"`
	Message     string     `json:"message"`
	DetectedAt  time.Time  `json:"detected_at"`
}

type CreateAnomalyInput struct {
	AssetID     string      `json:"asset_id"`
	Source      string      `json:"source"`
	AnomalyType string      `json:"anomaly_type"`
	Severity    float64     `json:"severity"`
	Message     string      `json:"message"`
	Position3D  *[3]float64 `json:"position_3d,omitempty"`
	Lat         *float64    `json:"lat,omitempty"`
	Lon         *float64    `json:"lon,omitempty"`
	Alt         *float64    `json:"alt,omitempty"`
	SnapshotURL string      `json:"snapshot_url,omitempty"`
}

type SpatialAnomalyFilter struct {
	Zone           string
	AssetID        string
	MinSeverity    float64
	IncludeResolve bool
	Lat            *float64
	Lon            *float64
	RadiusMeters   *float64
	Limit          int
	Offset         int
}

type SpatialAnomalyPage struct {
	Items  []SpatialAnomaly `json:"items"`
	Total  int              `json:"total"`
	Limit  int              `json:"limit"`
	Offset int              `json:"offset"`
}

type H3SummaryBucket struct {
	H3Index     string  `json:"h3_index"`
	Zone        string  `json:"zone"`
	Count       int     `json:"count"`
	MaxSeverity float64 `json:"max_severity"`
	AvgSeverity float64 `json:"avg_severity"`
	Lat         float64 `json:"lat"`
	Lon         float64 `json:"lon"`
}

const (
	ChaosLowGradeTBS    = "LOW_GRADE_TBS"
	ChaosSterilizerDrop = "STERILIZER_DROP"
	ChaosTankOverheat   = "TANK_OVERHEAT"
	ChaosAllThree       = "ALL_THREE"
)

var ValidChaosScenarios = map[string]bool{
	ChaosLowGradeTBS:    true,
	ChaosSterilizerDrop: true,
	ChaosTankOverheat:   true,
	ChaosAllThree:       true,
}

type ChaosTriggerRequest struct {
	Scenario string `json:"scenario"`
}

type ChaosStatusResponse struct {
	ActiveScenarios []string         `json:"active_scenarios"`
	TriggeredAlerts []SpatialAnomaly `json:"triggered_alerts,omitempty"`
	ResolvedIDs     []int64          `json:"resolved_ids,omitempty"`
}

type AnomalyResolvedEvent struct {
	Type       string    `json:"type"`
	IDs        []int64   `json:"ids"`
	ResolvedAt time.Time `json:"resolved_at"`
}

type ChaosStateEvent struct {
	Type            string   `json:"type"`
	ActiveScenarios []string `json:"active_scenarios"`
}

type TankOverridesStateEvent struct {
	Type      string                  `json:"type"`
	Overrides map[string]TankOverride `json:"overrides"`
}
