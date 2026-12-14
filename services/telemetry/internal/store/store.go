package store

import (
	"context"
	"errors"
	"math"
	"os"
	"strconv"
	"strings"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
)

const (
	defaultOriginLat = 3.595200
	defaultOriginLon = 98.672200
	defaultOriginAlt = 12.0
	degPerMeter      = 0.0000090
)

func envGeoFloat(key string, fallback float64) float64 {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil || math.IsNaN(v) {
		return fallback
	}
	return v
}

// MillGeoOrigin returns the configurable WGS84 reference coordinate of the mill.
func MillGeoOrigin() (lat, lon, alt float64) {
	return envGeoFloat("MILL_ORIGIN_LAT", defaultOriginLat),
		envGeoFloat("MILL_ORIGIN_LON", defaultOriginLon),
		envGeoFloat("MILL_ORIGIN_ALT", defaultOriginAlt)
}

var (
	ErrAssetNotFound   = errors.New("asset_id tidak ditemukan")
	ErrAnomalyNotFound = errors.New("anomali tidak ditemukan")
)

type Repository interface {
	Mode() string
	ListAssets(ctx context.Context, zone string) ([]model.MillAsset, error)
	GetAsset(ctx context.Context, assetID string) (model.MillAsset, error)
	QueryAnomalies(ctx context.Context, filter model.SpatialAnomalyFilter) (model.SpatialAnomalyPage, error)
	SummarizeH3(ctx context.Context, zone string, minSeverity float64) ([]model.H3SummaryBucket, error)
	CreateAnomaly(ctx context.Context, input model.CreateAnomalyInput) (model.SpatialAnomaly, error)
	ResolveAnomaly(ctx context.Context, id int64) (model.SpatialAnomaly, error)
	ResolveAnomaliesByPrefix(ctx context.Context, messagePrefix string) ([]int64, error)
	Close()
}

// SeedAssets mirrors migrations/0002_seed_mill_assets.up.sql and apps/web/src/domain/millAssets.ts.
func SeedAssets() []model.MillAsset {
	assets := []model.MillAsset{
		{
			AssetID: "weighbridge_01", Name: "Weighbridge #1", Zone: "ZONA_1_HULU", AssetType: "WEIGHBRIDGE",
			Position3D: [3]float64{-39, 0, 8}, Lat: 3.595128, Lon: 98.671849, Alt: 12.0, H3Index: "8b652a48a011fff",
			Metadata: map[string]any{"capacity_tons": 60},
		},
		{
			AssetID: "loading_ramp_01", Name: "Loading Ramp Station", Zone: "ZONA_1_HULU", AssetType: "LOADING_RAMP",
			Position3D: [3]float64{-27.5, 0, -2}, Lat: 3.595218, Lon: 98.671952, Alt: 14.5, H3Index: "8b652a48a013fff",
			Metadata: map[string]any{"bays": 12},
		},
		{
			AssetID: "sterilizer_01", Name: "Horizontal Sterilizer #1", Zone: "ZONA_2_PROSES", AssetType: "STERILIZER",
			Position3D: [3]float64{-14, 0, -5.5}, Lat: 3.595250, Lon: 98.672074, Alt: 14.2, H3Index: "8b652a48a015fff",
			Metadata: map[string]any{"target_pressure_bar": 2.95},
		},
		{
			AssetID: "sterilizer_02", Name: "Horizontal Sterilizer #2", Zone: "ZONA_2_PROSES", AssetType: "STERILIZER",
			Position3D: [3]float64{-14, 0, 5.5}, Lat: 3.595150, Lon: 98.672074, Alt: 14.2, H3Index: "8b652a48a016fff",
			Metadata: map[string]any{"target_pressure_bar": 2.95},
		},
		{
			AssetID: "thresher_01", Name: "Rotary Drum Thresher", Zone: "ZONA_2_PROSES", AssetType: "THRESHER",
			Position3D: [3]float64{-3.5, 0, -4.5}, Lat: 3.595240, Lon: 98.672168, Alt: 16.1, H3Index: "8b652a48a017fff",
			Metadata: map[string]any{"nominal_rpm": 23.5},
		},
		{
			AssetID: "digester_01", Name: "Digester & Twin Screw Press", Zone: "ZONA_2_PROSES", AssetType: "DIGESTER_PRESS",
			Position3D: [3]float64{-2.5, 0, 5}, Lat: 3.595155, Lon: 98.672178, Alt: 16.9, H3Index: "8b652a48a018fff",
			Metadata: map[string]any{"target_temp_c": 93.0},
		},
		{
			AssetID: "sand_trap_01", Name: "Sand Trap Tank", Zone: "ZONA_3_PEMURNIAN", AssetType: "SAND_TRAP",
			Position3D: [3]float64{9.5, 0, -5}, Lat: 3.595245, Lon: 98.672286, Alt: 14.8, H3Index: "8b652a48a019fff",
			Metadata: map[string]any{"stage": "primary_desanding"},
		},
		{
			AssetID: "cst_01", Name: "Continuous Settling Tank (CST)", Zone: "ZONA_3_PEMURNIAN", AssetType: "CST",
			Position3D: [3]float64{15.5, 0, 2}, Lat: 3.595182, Lon: 98.672340, Alt: 18.2, H3Index: "8b652a48a01afff",
			Metadata: map[string]any{"target_temp_c": 90.0},
		},
		{
			AssetID: "vacuum_dryer_01", Name: "Vacuum Oil Dryer", Zone: "ZONA_3_PEMURNIAN", AssetType: "VACUUM_DRYER",
			Position3D: [3]float64{21, 0, -4.5}, Lat: 3.595240, Lon: 98.672389, Alt: 17.5, H3Index: "8b652a48a01bfff",
			Metadata: map[string]any{"max_moisture_pct": 0.15},
		},
		{
			AssetID: "cpo_tank_01", Name: "CPO Storage Tank #1", Zone: "ZONA_4_HILIR", AssetType: "CPO_TANK",
			Position3D: [3]float64{31.5, 0, -7.5}, Lat: 3.595268, Lon: 98.672484, Alt: 21.2, H3Index: "8b652a48a01cfff",
			Metadata: map[string]any{"capacity_tons": 2000, "supports_xray": true},
		},
		{
			AssetID: "cpo_tank_02", Name: "CPO Storage Tank #2", Zone: "ZONA_4_HILIR", AssetType: "CPO_TANK",
			Position3D: [3]float64{39.5, 0, -0.5}, Lat: 3.595205, Lon: 98.672556, Alt: 22.0, H3Index: "8b652a48a01dfff",
			Metadata: map[string]any{"capacity_tons": 2000, "supports_xray": true},
		},
		{
			AssetID: "cpo_tank_03", Name: "CPO Storage Tank #3", Zone: "ZONA_4_HILIR", AssetType: "CPO_TANK",
			Position3D: [3]float64{31.5, 0, 7.5}, Lat: 3.595132, Lon: 98.672484, Alt: 21.2, H3Index: "8b652a48a01efff",
			Metadata: map[string]any{"capacity_tons": 2000, "supports_xray": true},
		},
	}

	// Apply configurable mill origin offset when MILL_ORIGIN_LAT/LON/ALT are overridden
	origLat, origLon, origAlt := MillGeoOrigin()
	dLat := origLat - defaultOriginLat
	dLon := origLon - defaultOriginLon
	dAlt := origAlt - defaultOriginAlt
	if dLat != 0 || dLon != 0 || dAlt != 0 {
		for i := range assets {
			assets[i].Lat = math.Round((origLat-assets[i].Position3D[2]*degPerMeter)*1e6) / 1e6
			assets[i].Lon = math.Round((origLon+assets[i].Position3D[0]*degPerMeter)*1e6) / 1e6
			assets[i].Alt = math.Round((assets[i].Alt+dAlt)*100) / 100
		}
	}
	return assets
}

// HaversineMeters computes great-circle distance in meters between two WGS84 points.
func HaversineMeters(lat1, lon1, lat2, lon2 float64) float64 {
	const earthRadiusM = 6371000.0
	dLat := (lat2 - lat1) * math.Pi / 180.0
	dLon := (lon2 - lon1) * math.Pi / 180.0
	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1*math.Pi/180.0)*math.Cos(lat2*math.Pi/180.0)*
			math.Sin(dLon/2)*math.Sin(dLon/2)
	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
	return earthRadiusM * c
}
