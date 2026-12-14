package api

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/bus"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/historian"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/provider"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/store"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/ws"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

const maxRequestBodyBytes = 64 * 1024

type Server struct {
	Store          store.Repository
	Simulator      *simulator.Simulator
	Provider       provider.TelemetryProvider
	Hub            *ws.Hub
	Bus            bus.EventBus
	Historian      *historian.RingBuffer
	AllowedOrigins map[string]bool
	APIKey         string
	limiter        *ipRateLimiter
}

type apiErrorBody struct {
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func NewRouter(s *Server) http.Handler {
	if s.limiter == nil {
		s.limiter = newIPRateLimiter(30, time.Minute)
	}

	r := chi.NewRouter()
	r.Use(middleware.Recoverer)
	r.Use(middleware.RealIP)
	r.Use(securityHeadersMiddleware)
	r.Use(s.corsMiddleware)

	r.Get("/healthz", s.handleHealth)
	r.Get("/ws/telemetry", s.handleTelemetryWS)

	r.Route("/api", func(apiRouter chi.Router) {
		apiRouter.Get("/assets", s.handleListAssets)
		apiRouter.Get("/telemetry/history", s.handleTelemetryHistory)
		apiRouter.Get("/anomalies/spatial", s.handleQuerySpatialAnomalies)
		apiRouter.Get("/anomalies/h3-summary", s.handleH3Summary)
		apiRouter.Get("/chaos/status", s.handleChaosStatus)

		apiRouter.Group(func(writeRouter chi.Router) {
			writeRouter.Use(s.apiKeyAuthMiddleware)
			writeRouter.Use(s.rateLimitMiddleware)
			writeRouter.Post("/anomalies", s.handleCreateAnomaly)
			writeRouter.Patch("/anomalies/{id}/resolve", s.handleResolveAnomaly)
			writeRouter.Post("/tanks/{assetId}/override", s.handleSetTankOverride)
			writeRouter.Delete("/tanks/{assetId}/override", s.handleClearTankOverride)
			writeRouter.Post("/chaos/trigger", s.handleChaosTrigger)
			writeRouter.Post("/chaos/reset", s.handleChaosReset)
		})
	})

	return r
}

func securityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}

func (s *Server) apiKeyAuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		expected := strings.TrimSpace(s.APIKey)
		if expected == "" {
			next.ServeHTTP(w, r)
			return
		}
		provided := strings.TrimSpace(r.Header.Get("X-API-Key"))
		if provided == "" {
			auth := strings.TrimSpace(r.Header.Get("Authorization"))
			if strings.HasPrefix(strings.ToLower(auth), "bearer ") {
				provided = strings.TrimSpace(auth[7:])
			}
		}
		if len(provided) != len(expected) || subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) != 1 {
			writeError(w, http.StatusUnauthorized, "UNAUTHORIZED", "API key tidak valid atau tidak disertakan pada header X-API-Key.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && s.isOriginAllowed(origin) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-API-Key, Authorization")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) isOriginAllowed(origin string) bool {
	if len(s.AllowedOrigins) == 0 {
		return false
	}
	return s.AllowedOrigins[origin]
}

func (s *Server) rateLimitMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil {
			host = r.RemoteAddr
		}
		if !s.limiter.allow(host) {
			writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "Terlalu banyak permintaan dalam 1 menit; coba lagi sebentar.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	provMode := "simulator"
	if s.Provider != nil {
		provMode = s.Provider.Mode()
	}
	busMode := "local"
	if s.Bus != nil {
		busMode = s.Bus.Mode()
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"status":             "ok",
		"service":            "mill-flow-telemetry",
		"storage_mode":       s.Store.Mode(),
		"telemetry_provider": provMode,
		"event_bus":          busMode,
		"ws_clients":         s.Hub.ClientCount(),
		"timestamp":          time.Now().UTC().Format(time.RFC3339),
	})
}

func (s *Server) broadcastEvent(r *http.Request, event any) {
	payload, err := json.Marshal(event)
	if err != nil {
		return
	}
	s.Hub.BroadcastBytes(payload)
	if s.Bus != nil {
		_ = s.Bus.PublishEvent(r.Context(), payload)
	}
}

func (s *Server) handleTelemetryWS(w http.ResponseWriter, r *http.Request) {
	var snap model.TelemetryTick
	if s.Provider != nil {
		snap = s.Provider.Snapshot(time.Now().UTC())
	} else {
		snap = s.Simulator.Snapshot(time.Now().UTC())
	}
	tickPayload, _ := json.Marshal(snap)

	chaosPayload, _ := json.Marshal(model.ChaosStateEvent{
		Type:            "CHAOS_STATE",
		ActiveScenarios: s.Simulator.ActiveChaos(),
	})

	overridePayload, _ := json.Marshal(model.TankOverridesStateEvent{
		Type:      "TANK_OVERRIDES_STATE",
		Overrides: s.Simulator.TankOverrides(),
	})

	s.Hub.ServeWS(w, r, tickPayload, chaosPayload, overridePayload)
}

func (s *Server) handleTelemetryHistory(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	minutes := 30
	maxPoints := 120

	if rawMin := strings.TrimSpace(q.Get("minutes")); rawMin != "" {
		v, err := strconv.Atoi(rawMin)
		if err != nil || v < 1 || v > 60 {
			writeError(w, http.StatusBadRequest, "INVALID_MINUTES", "Parameter minutes harus bilangan bulat 1 sampai 60.")
			return
		}
		minutes = v
	}
	if rawMax := strings.TrimSpace(q.Get("max_points")); rawMax != "" {
		v, err := strconv.Atoi(rawMax)
		if err != nil || v < 10 || v > 360 {
			writeError(w, http.StatusBadRequest, "INVALID_MAX_POINTS", "Parameter max_points harus 10 sampai 360.")
			return
		}
		maxPoints = v
	}

	var items []historian.HistorySample
	if s.Historian != nil {
		items = s.Historian.Query(minutes, maxPoints)
	} else {
		items = []historian.HistorySample{}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"items":   items,
		"total":   len(items),
		"minutes": minutes,
	})
}

func (s *Server) handleListAssets(w http.ResponseWriter, r *http.Request) {
	zone := strings.TrimSpace(r.URL.Query().Get("zone"))
	if zone != "" && !model.ValidZones[zone] {
		writeError(w, http.StatusBadRequest, "INVALID_ZONE", "Parameter zone tidak valid.")
		return
	}

	assets, err := s.Store.ListAssets(r.Context(), zone)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "STORE_ERROR", "Gagal mengambil daftar aset pabrik.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": assets, "total": len(assets)})
}

func (s *Server) handleQuerySpatialAnomalies(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	filter := model.SpatialAnomalyFilter{
		Zone:           strings.TrimSpace(q.Get("zone")),
		AssetID:        strings.TrimSpace(q.Get("asset_id")),
		IncludeResolve: q.Get("include_resolved") == "true",
		Limit:          25,
		Offset:         0,
	}

	if filter.Zone != "" && !model.ValidZones[filter.Zone] {
		writeError(w, http.StatusBadRequest, "INVALID_ZONE", "Parameter zone tidak valid.")
		return
	}

	if rawSev := strings.TrimSpace(q.Get("min_severity")); rawSev != "" {
		sev, err := strconv.ParseFloat(rawSev, 64)
		if err != nil || math.IsNaN(sev) || sev < 0 || sev > 1 {
			writeError(w, http.StatusBadRequest, "INVALID_SEVERITY", "Parameter min_severity harus berada di rentang 0.0 sampai 1.0.")
			return
		}
		filter.MinSeverity = sev
	}

	if rawLimit := strings.TrimSpace(q.Get("limit")); rawLimit != "" {
		limit, err := strconv.Atoi(rawLimit)
		if err != nil || limit < 1 || limit > 200 {
			writeError(w, http.StatusBadRequest, "INVALID_LIMIT", "Parameter limit harus bilangan bulat 1 sampai 200.")
			return
		}
		filter.Limit = limit
	}

	if rawOffset := strings.TrimSpace(q.Get("offset")); rawOffset != "" {
		offset, err := strconv.Atoi(rawOffset)
		if err != nil || offset < 0 {
			writeError(w, http.StatusBadRequest, "INVALID_OFFSET", "Parameter offset harus >= 0.")
			return
		}
		filter.Offset = offset
	}

	rawLat := strings.TrimSpace(q.Get("lat"))
	rawLon := strings.TrimSpace(q.Get("lon"))
	rawRad := strings.TrimSpace(q.Get("radius_m"))
	if rawLat != "" || rawLon != "" || rawRad != "" {
		if rawLat == "" || rawLon == "" || rawRad == "" {
			writeError(w, http.StatusBadRequest, "INVALID_RADIUS_FILTER", "Filter spasial membutuhkan lat, lon, dan radius_m secara bersamaan.")
			return
		}
		lat, errLat := strconv.ParseFloat(rawLat, 64)
		lon, errLon := strconv.ParseFloat(rawLon, 64)
		rad, errRad := strconv.ParseFloat(rawRad, 64)
		if errLat != nil || errLon != nil || errRad != nil ||
			lat < -90 || lat > 90 || lon < -180 || lon > 180 || rad <= 0 || rad > 50000 {
			writeError(w, http.StatusBadRequest, "INVALID_COORDINATES", "Koordinat lat/lon atau radius_m di luar batas valid.")
			return
		}
		filter.Lat = &lat
		filter.Lon = &lon
		filter.RadiusMeters = &rad
	}

	page, err := s.Store.QueryAnomalies(r.Context(), filter)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "STORE_ERROR", "Gagal mengeksekusi query anomali spasial.")
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (s *Server) handleH3Summary(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	zone := strings.TrimSpace(q.Get("zone"))
	if zone != "" && !model.ValidZones[zone] {
		writeError(w, http.StatusBadRequest, "INVALID_ZONE", "Parameter zone tidak valid.")
		return
	}

	minSev := 0.0
	if rawSev := strings.TrimSpace(q.Get("min_severity")); rawSev != "" {
		sev, err := strconv.ParseFloat(rawSev, 64)
		if err != nil || math.IsNaN(sev) || sev < 0 || sev > 1 {
			writeError(w, http.StatusBadRequest, "INVALID_SEVERITY", "Parameter min_severity harus 0.0 sampai 1.0.")
			return
		}
		minSev = sev
	}

	buckets, err := s.Store.SummarizeH3(r.Context(), zone, minSev)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "STORE_ERROR", "Gagal menghitung ringkasan H3.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": buckets})
}

func (s *Server) handleCreateAnomaly(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	defer func() { _ = r.Body.Close() }()

	var input model.CreateAnomalyInput
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", "Format JSON request anomali tidak valid.")
		return
	}

	input.AssetID = strings.TrimSpace(input.AssetID)
	input.Source = strings.TrimSpace(input.Source)
	input.AnomalyType = strings.TrimSpace(input.AnomalyType)
	input.Message = strings.TrimSpace(input.Message)
	input.SnapshotURL = strings.TrimSpace(input.SnapshotURL)

	if input.AssetID == "" || len(input.AssetID) > 64 {
		writeError(w, http.StatusBadRequest, "INVALID_ASSET_ID", "asset_id wajib diisi (maks 64 karakter).")
		return
	}
	if !model.ValidAnomalySources[input.Source] {
		writeError(w, http.StatusBadRequest, "INVALID_SOURCE", "source harus salah satu dari VISION_DRONE, VISION_CCTV, TELEMETRY_SENSOR, MANUAL_TEST.")
		return
	}
	if input.AnomalyType == "" || len(input.AnomalyType) > 64 {
		writeError(w, http.StatusBadRequest, "INVALID_ANOMALY_TYPE", "anomaly_type wajib diisi (maks 64 karakter).")
		return
	}
	if math.IsNaN(input.Severity) || input.Severity < 0 || input.Severity > 1 {
		writeError(w, http.StatusBadRequest, "INVALID_SEVERITY", "severity harus di rentang 0.0 sampai 1.0.")
		return
	}
	if len(input.Message) > 500 {
		writeError(w, http.StatusBadRequest, "MESSAGE_TOO_LONG", "message maksimal 500 karakter.")
		return
	}
	if input.SnapshotURL != "" {
		parsed, err := url.ParseRequestURI(input.SnapshotURL)
		if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
			writeError(w, http.StatusBadRequest, "INVALID_SNAPSHOT_URL", "snapshot_url harus berupa URL http/https valid.")
			return
		}
	}
	if input.Position3D != nil {
		px, py, pz := input.Position3D[0], input.Position3D[1], input.Position3D[2]
		if math.IsNaN(px) || math.IsNaN(py) || math.IsNaN(pz) ||
			px < -80 || px > 80 || py < 0 || py > 40 || pz < -60 || pz > 60 {
			writeError(w, http.StatusBadRequest, "INVALID_POSITION_3D", "position_3d di luar batas spasial kompleks pabrik.")
			return
		}
	}

	created, err := s.Store.CreateAnomaly(r.Context(), input)
	if errors.Is(err, store.ErrAssetNotFound) {
		writeError(w, http.StatusNotFound, "ASSET_NOT_FOUND", "asset_id tidak ditemukan di master aset pabrik.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "STORE_ERROR", "Gagal menyimpan anomali spasial.")
		return
	}

	// Immediately broadcast ANOMALY_ALERT over WebSocket Hub
	alert := model.AnomalyAlert{
		Type:        "ANOMALY_ALERT",
		ID:          fmt.Sprintf("anom-%d", created.ID),
		NumericID:   created.ID,
		AssetID:     created.AssetID,
		AssetName:   created.AssetName,
		Zone:        created.Zone,
		Source:      created.Source,
		AnomalyType: created.AnomalyType,
		Severity:    created.Severity,
		Position3D:  created.Position3D,
		H3Index:     created.H3Index,
		Message:     created.Message,
		DetectedAt:  created.DetectedAt,
	}
	s.broadcastEvent(r, alert)

	writeJSON(w, http.StatusCreated, created)
}

func (s *Server) handleResolveAnomaly(w http.ResponseWriter, r *http.Request) {
	rawID := strings.TrimSpace(chi.URLParam(r, "id"))
	id, err := strconv.ParseInt(rawID, 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, "INVALID_ANOMALY_ID", "ID anomali harus berupa bilangan bulat positif.")
		return
	}

	resolved, err := s.Store.ResolveAnomaly(r.Context(), id)
	if errors.Is(err, store.ErrAnomalyNotFound) {
		writeError(w, http.StatusNotFound, "ANOMALY_NOT_FOUND", "Anomali dengan ID tersebut tidak ditemukan.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "STORE_ERROR", "Gagal memperbarui status resolusi anomali.")
		return
	}

	resolvedAt := time.Now().UTC()
	if resolved.ResolvedAt != nil {
		resolvedAt = *resolved.ResolvedAt
	}
	s.broadcastEvent(r, model.AnomalyResolvedEvent{
		Type:       "ANOMALY_RESOLVED",
		IDs:        []int64{resolved.ID},
		ResolvedAt: resolvedAt,
	})

	writeJSON(w, http.StatusOK, resolved)
}

func (s *Server) handleSetTankOverride(w http.ResponseWriter, r *http.Request) {
	assetID := chi.URLParam(r, "assetId")
	if !simulator.IsValidTankID(assetID) {
		writeError(w, http.StatusNotFound, "TANK_NOT_FOUND", "Tangki CPO tidak ditemukan.")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	defer func() { _ = r.Body.Close() }()

	var input model.TankOverride
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", "Body override tangki tidak valid.")
		return
	}
	if input.LevelPct == nil && input.TempC == nil {
		writeError(w, http.StatusBadRequest, "EMPTY_OVERRIDE", "Setidaknya level_pct atau temp_c wajib diisi.")
		return
	}
	if input.LevelPct != nil && (*input.LevelPct < 0.02 || *input.LevelPct > 0.99) {
		writeError(w, http.StatusBadRequest, "INVALID_LEVEL", "level_pct harus di rentang 0.02 sampai 0.99.")
		return
	}
	if input.TempC != nil && (*input.TempC < 30 || *input.TempC > 80) {
		writeError(w, http.StatusBadRequest, "INVALID_TEMP", "temp_c harus di rentang 30 sampai 80 C.")
		return
	}

	s.Simulator.SetTankOverride(assetID, input)
	snap := s.Simulator.Snapshot(time.Now().UTC())
	_ = s.Hub.BroadcastJSON(model.TankOverridesStateEvent{
		Type:      "TANK_OVERRIDES_STATE",
		Overrides: s.Simulator.TankOverrides(),
	})
	_ = s.Hub.BroadcastJSON(snap)

	writeJSON(w, http.StatusOK, map[string]any{
		"asset_id": assetID,
		"asset":    snap.Assets[assetID],
	})
}

func (s *Server) handleClearTankOverride(w http.ResponseWriter, r *http.Request) {
	assetID := chi.URLParam(r, "assetId")
	if !simulator.IsValidTankID(assetID) {
		writeError(w, http.StatusNotFound, "TANK_NOT_FOUND", "Tangki CPO tidak ditemukan.")
		return
	}

	s.Simulator.ClearTankOverride(assetID)
	snap := s.Simulator.Snapshot(time.Now().UTC())
	_ = s.Hub.BroadcastJSON(model.TankOverridesStateEvent{
		Type:      "TANK_OVERRIDES_STATE",
		Overrides: s.Simulator.TankOverrides(),
	})
	_ = s.Hub.BroadcastJSON(snap)

	writeJSON(w, http.StatusOK, map[string]any{
		"asset_id": assetID,
		"asset":    snap.Assets[assetID],
	})
}

func (s *Server) handleChaosStatus(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, model.ChaosStatusResponse{
		ActiveScenarios: s.Simulator.ActiveChaos(),
	})
}

func (s *Server) handleChaosTrigger(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	defer func() { _ = r.Body.Close() }()

	var req model.ChaosTriggerRequest
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", "Payload chaos trigger tidak valid.")
		return
	}

	scenario := strings.ToUpper(strings.TrimSpace(req.Scenario))
	if !model.ValidChaosScenarios[scenario] {
		writeError(w, http.StatusBadRequest, "INVALID_SCENARIO", "scenario harus LOW_GRADE_TBS, STERILIZER_DROP, TANK_OVERHEAT, atau ALL_THREE.")
		return
	}

	active := s.Simulator.TriggerChaos(scenario)

	var scenariosToLog []string
	if scenario == model.ChaosAllThree {
		scenariosToLog = []string{model.ChaosLowGradeTBS, model.ChaosSterilizerDrop, model.ChaosTankOverheat}
	} else {
		scenariosToLog = []string{scenario}
	}

	triggered := make([]model.SpatialAnomaly, 0, len(scenariosToLog))
	for _, sc := range scenariosToLog {
		input := chaosAnomalySpec(sc)
		created, err := s.Store.CreateAnomaly(r.Context(), input)
		if err != nil {
			continue
		}
		triggered = append(triggered, created)
		s.broadcastEvent(r, model.AnomalyAlert{
			Type:        "ANOMALY_ALERT",
			ID:          fmt.Sprintf("anom-%d", created.ID),
			NumericID:   created.ID,
			AssetID:     created.AssetID,
			AssetName:   created.AssetName,
			Zone:        created.Zone,
			Source:      created.Source,
			AnomalyType: created.AnomalyType,
			Severity:    created.Severity,
			Position3D:  created.Position3D,
			H3Index:     created.H3Index,
			Message:     created.Message,
			DetectedAt:  created.DetectedAt,
		})
	}

	// Broadcast chaos state & updated physics snapshot immediately (<50ms)
	s.broadcastEvent(r, model.ChaosStateEvent{
		Type:            "CHAOS_STATE",
		ActiveScenarios: active,
	})
	_ = s.Hub.BroadcastJSON(s.Simulator.Snapshot(time.Now().UTC()))

	writeJSON(w, http.StatusOK, model.ChaosStatusResponse{
		ActiveScenarios: active,
		TriggeredAlerts: triggered,
	})
}

func (s *Server) handleChaosReset(w http.ResponseWriter, r *http.Request) {
	s.Simulator.ResetChaos()

	resolvedIDs, _ := s.Store.ResolveAnomaliesByPrefix(r.Context(), "CHAOS:")
	if len(resolvedIDs) > 0 {
		s.broadcastEvent(r, model.AnomalyResolvedEvent{
			Type:       "ANOMALY_RESOLVED",
			IDs:        resolvedIDs,
			ResolvedAt: time.Now().UTC(),
		})
	}

	s.broadcastEvent(r, model.ChaosStateEvent{
		Type:            "CHAOS_STATE",
		ActiveScenarios: []string{},
	})
	_ = s.Hub.BroadcastJSON(s.Simulator.Snapshot(time.Now().UTC()))
	writeJSON(w, http.StatusOK, model.ChaosStatusResponse{
		ActiveScenarios: []string{},
		ResolvedIDs:     resolvedIDs,
	})
}

func chaosAnomalySpec(scenario string) model.CreateAnomalyInput {
	switch scenario {
	case model.ChaosLowGradeTBS:
		pos := [3]float64{-27.5, 4.0, -2.0}
		return model.CreateAnomalyInput{
			AssetID:     "loading_ramp_01",
			Source:      "VISION_CCTV",
			AnomalyType: "LOW_GRADE_TBS",
			Severity:    0.86,
			Message:     "CHAOS: Batch TBS mentah 18.5% terdeteksi di Loading Ramp (proyeksi OER turun -3.4%)",
			Position3D:  &pos,
		}
	case model.ChaosSterilizerDrop:
		pos := [3]float64{-14.0, 3.8, -5.5}
		return model.CreateAnomalyInput{
			AssetID:     "sterilizer_01",
			Source:      "TELEMETRY_SENSOR",
			AnomalyType: "PRESSURE_DROP",
			Severity:    0.90,
			Message:     "CHAOS: Tekanan Sterilizer #1 anjlok mendadak ke 1.05 bar saat fase hold",
			Position3D:  &pos,
		}
	default:
		pos := [3]float64{39.5, 10.8, -0.5}
		return model.CreateAnomalyInput{
			AssetID:     "cpo_tank_02",
			Source:      "TELEMETRY_SENSOR",
			AnomalyType: "TANK_OVERHEAT",
			Severity:    0.94,
			Message:     "CHAOS: Suhu heating coil Tangki CPO #2 mencapai 69.2 C (Ambang batas: 60 C)",
			Position3D:  &pos,
		}
	}
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	var body apiErrorBody
	body.Error.Code = code
	body.Error.Message = message
	writeJSON(w, status, body)
}

type ipRateLimiter struct {
	mu          sync.Mutex
	maxReq      int
	window      time.Duration
	buckets     map[string][]time.Time
	lastCleanup time.Time
}

func newIPRateLimiter(maxReq int, window time.Duration) *ipRateLimiter {
	return &ipRateLimiter{
		maxReq:      maxReq,
		window:      window,
		buckets:     make(map[string][]time.Time),
		lastCleanup: time.Now(),
	}
}

func (l *ipRateLimiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	cutoff := now.Add(-l.window)

	// Periodically evict stale IP entries to prevent unbounded memory growth
	if now.Sub(l.lastCleanup) >= l.window*2 || len(l.buckets) > 1024 {
		for ip, stamps := range l.buckets {
			if len(stamps) == 0 || !stamps[len(stamps)-1].After(cutoff) {
				delete(l.buckets, ip)
			}
		}
		l.lastCleanup = now
	}

	prev := l.buckets[key]
	kept := prev[:0]
	for _, ts := range prev {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= l.maxReq {
		l.buckets[key] = kept
		return false
	}
	l.buckets[key] = append(kept, now)
	return true
}
