package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/historian"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/store"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/ws"
)

func newTestServer() *httptest.Server {
	sim := simulator.New()
	hist := historian.NewRingBuffer(120, 0)
	hist.Record(sim.Step(1.0, time.Now().UTC().Add(-2*time.Second)))
	hist.Record(sim.Step(1.0, time.Now().UTC()))
	srv := &Server{
		Store:     store.NewMemoryStore(),
		Simulator: sim,
		Hub:       ws.NewHub([]string{"localhost:*", "127.0.0.1:*"}),
		Historian: hist,
		AllowedOrigins: map[string]bool{
			"http://localhost:5173": true,
		},
	}
	return httptest.NewServer(NewRouter(srv))
}

func TestHealthAndAssetsEndpoints(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	res, err := http.Get(ts.URL + "/healthz")
	if err != nil {
		t.Fatalf("GET /healthz failed: %v", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", res.StatusCode)
	}

	resAssets, err := http.Get(ts.URL + "/api/assets?zone=ZONA_4_HILIR")
	if err != nil {
		t.Fatalf("GET /api/assets failed: %v", err)
	}
	defer func() { _ = resAssets.Body.Close() }()
	if resAssets.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resAssets.StatusCode)
	}
	var payload struct {
		Total int               `json:"total"`
		Items []model.MillAsset `json:"items"`
	}
	if err := json.NewDecoder(resAssets.Body).Decode(&payload); err != nil {
		t.Fatalf("decode assets failed: %v", err)
	}
	if payload.Total != 3 {
		t.Fatalf("expected 3 CPO tanks in ZONA_4_HILIR, got %d", payload.Total)
	}

	// Invalid zone returns 400
	badZone, err := http.Get(ts.URL + "/api/assets?zone=UNKNOWN_ZONE")
	if err != nil {
		t.Fatalf("GET invalid zone failed: %v", err)
	}
	defer func() { _ = badZone.Body.Close() }()
	if badZone.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid zone, got %d", badZone.StatusCode)
	}
}

func TestSpatialQueryValidationAndCreateAnomalyBroadcastsWS(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	// Invalid severity must fail with 400
	badSev, err := http.Get(ts.URL + "/api/anomalies/spatial?min_severity=1.8")
	if err != nil {
		t.Fatalf("GET invalid severity failed: %v", err)
	}
	defer func() { _ = badSev.Body.Close() }()
	if badSev.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for min_severity=1.8, got %d", badSev.StatusCode)
	}

	// Open WebSocket subscriber before creating anomaly
	wsURL := "ws" + strings.TrimPrefix(ts.URL, "http") + "/ws/telemetry"
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	conn, _, err := websocket.Dial(ctx, wsURL, nil)
	if err != nil {
		t.Fatalf("ws dial failed: %v", err)
	}
	defer func() { _ = conn.CloseNow() }()

	// Drain initial handshake frames: TELEMETRY_TICK, CHAOS_STATE, TANK_OVERRIDES_STATE
	_, initMsg, err := conn.Read(ctx)
	if err != nil || !strings.Contains(string(initMsg), `"TELEMETRY_TICK"`) {
		t.Fatalf("expected initial TELEMETRY_TICK, got err=%v msg=%s", err, string(initMsg))
	}
	_, chaosInit, err := conn.Read(ctx)
	if err != nil || !strings.Contains(string(chaosInit), `"CHAOS_STATE"`) {
		t.Fatalf("expected initial CHAOS_STATE, got err=%v msg=%s", err, string(chaosInit))
	}
	_, overrideInit, err := conn.Read(ctx)
	if err != nil || !strings.Contains(string(overrideInit), `"TANK_OVERRIDES_STATE"`) {
		t.Fatalf("expected initial TANK_OVERRIDES_STATE, got err=%v msg=%s", err, string(overrideInit))
	}

	// POST new anomaly with exact 2D-to-3D backprojected position_3d
	body := `{"asset_id":"cpo_tank_02","source":"VISION_DRONE","anomaly_type":"TANK_CORROSION","severity":0.92,"position_3d":[39.6,10.6,-0.4],"message":"Korosi atap Tangki #2 terdeteksi drone"}`
	postRes, err := http.Post(ts.URL+"/api/anomalies", "application/json", bytes.NewBufferString(body))
	if err != nil {
		t.Fatalf("POST /api/anomalies failed: %v", err)
	}
	defer func() { _ = postRes.Body.Close() }()
	if postRes.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 Created, got %d", postRes.StatusCode)
	}

	// Verify WebSocket receives live ANOMALY_ALERT with exact position_3d
	_, alertBytes, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("expected ANOMALY_ALERT on WS, got err=%v", err)
	}
	var alert model.AnomalyAlert
	if err := json.Unmarshal(alertBytes, &alert); err != nil {
		t.Fatalf("decode alert failed: %v", err)
	}
	if alert.Type != "ANOMALY_ALERT" || alert.AssetID != "cpo_tank_02" || alert.Severity != 0.92 {
		t.Fatalf("unexpected alert payload: %+v", alert)
	}
	if alert.Position3D != [3]float64{39.6, 10.6, -0.4} {
		t.Fatalf("expected exact backprojected position_3d, got %v", alert.Position3D)
	}

	// Out-of-bounds position_3d must return 400
	badPos, err := http.Post(
		ts.URL+"/api/anomalies",
		"application/json",
		bytes.NewBufferString(`{"asset_id":"cpo_tank_02","source":"VISION_DRONE","anomaly_type":"TEST","severity":0.5,"position_3d":[999,10,0]}`),
	)
	if err != nil {
		t.Fatalf("POST bad position_3d failed: %v", err)
	}
	defer func() { _ = badPos.Body.Close() }()
	if badPos.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for out-of-bounds position_3d, got %d", badPos.StatusCode)
	}

	// Verify H3 summary endpoint returns aggregated bucket
	h3Res, err := http.Get(ts.URL + "/api/anomalies/h3-summary?zone=ZONA_4_HILIR")
	if err != nil {
		t.Fatalf("GET h3-summary failed: %v", err)
	}
	defer func() { _ = h3Res.Body.Close() }()
	var h3Body struct {
		Items []model.H3SummaryBucket `json:"items"`
	}
	if err := json.NewDecoder(h3Res.Body).Decode(&h3Body); err != nil {
		t.Fatalf("decode h3 summary failed: %v", err)
	}
	if len(h3Body.Items) != 1 || h3Body.Items[0].Count != 2 {
		t.Fatalf("expected 1 bucket with count=2 in ZONA_4_HILIR, got %+v", h3Body.Items)
	}
}

func TestTankOverrideEndpoint(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	res, err := http.Post(
		ts.URL+"/api/tanks/cpo_tank_02/override",
		"application/json",
		bytes.NewBufferString(`{"temp_c":69.5,"level_pct":0.88}`),
	)
	if err != nil {
		t.Fatalf("POST tank override failed: %v", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", res.StatusCode)
	}

	badRes, err := http.Post(
		ts.URL+"/api/tanks/cpo_tank_99/override",
		"application/json",
		bytes.NewBufferString(`{"temp_c":60}`),
	)
	if err != nil {
		t.Fatalf("POST unknown tank failed: %v", err)
	}
	defer func() { _ = badRes.Body.Close() }()
	if badRes.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 Not Found for unknown tank, got %d", badRes.StatusCode)
	}
}

func TestChaosTriggerAndResetEndpoints(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	// Invalid scenario -> 400
	bad, err := http.Post(ts.URL+"/api/chaos/trigger", "application/json", bytes.NewBufferString(`{"scenario":"EXPLODE"}`))
	if err != nil {
		t.Fatalf("POST invalid chaos failed: %v", err)
	}
	defer func() { _ = bad.Body.Close() }()
	if bad.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid chaos scenario, got %d", bad.StatusCode)
	}

	// Trigger ALL_THREE -> 200 with 3 active scenarios and 3 created alerts
	res, err := http.Post(ts.URL+"/api/chaos/trigger", "application/json", bytes.NewBufferString(`{"scenario":"ALL_THREE"}`))
	if err != nil {
		t.Fatalf("POST ALL_THREE failed: %v", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", res.StatusCode)
	}
	var statusBody model.ChaosStatusResponse
	if err := json.NewDecoder(res.Body).Decode(&statusBody); err != nil {
		t.Fatalf("decode chaos response failed: %v", err)
	}
	if len(statusBody.ActiveScenarios) != 3 || len(statusBody.TriggeredAlerts) != 3 {
		t.Fatalf("expected 3 scenarios and 3 alerts, got %+v", statusBody)
	}

	// Reset -> 200 with 0 active scenarios AND 3 CHAOS alerts auto-resolved
	resetRes, err := http.Post(ts.URL+"/api/chaos/reset", "application/json", nil)
	if err != nil {
		t.Fatalf("POST chaos reset failed: %v", err)
	}
	defer func() { _ = resetRes.Body.Close() }()
	if resetRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK on reset, got %d", resetRes.StatusCode)
	}
	var resetBody model.ChaosStatusResponse
	if err := json.NewDecoder(resetRes.Body).Decode(&resetBody); err != nil {
		t.Fatalf("decode reset response failed: %v", err)
	}
	if len(resetBody.ActiveScenarios) != 0 || len(resetBody.ResolvedIDs) != 3 {
		t.Fatalf("expected 0 active scenarios and 3 auto-resolved CHAOS alerts, got %+v", resetBody)
	}
}

func TestResolveAnomalyEndpoint(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	req, err := http.NewRequest(http.MethodPatch, ts.URL+"/api/anomalies/1/resolve", nil)
	if err != nil {
		t.Fatalf("build request failed: %v", err)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("PATCH resolve failed: %v", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK resolving anomaly #1, got %d", res.StatusCode)
	}
	var resolved model.SpatialAnomaly
	if err := json.NewDecoder(res.Body).Decode(&resolved); err != nil {
		t.Fatalf("decode resolved anomaly failed: %v", err)
	}
	if resolved.ResolvedAt == nil {
		t.Fatalf("expected resolved_at to be populated")
	}

	// Non-existent ID returns 404
	missingReq, _ := http.NewRequest(http.MethodPatch, ts.URL+"/api/anomalies/99999/resolve", nil)
	missingRes, err := http.DefaultClient.Do(missingReq)
	if err != nil {
		t.Fatalf("PATCH missing failed: %v", err)
	}
	defer func() { _ = missingRes.Body.Close() }()
	if missingRes.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown anomaly id, got %d", missingRes.StatusCode)
	}
}

func TestAPIKeyAuthAndSecurityHeaders(t *testing.T) {
	srv := &Server{
		Store:     store.NewMemoryStore(),
		Simulator: simulator.New(),
		Hub:       ws.NewHub([]string{"localhost:*"}),
		APIKey:    "test-secret-millflow-key",
	}
	ts := httptest.NewServer(NewRouter(srv))
	defer ts.Close()

	// GET healthz succeeds without key and includes security headers
	healthRes, err := http.Get(ts.URL + "/healthz")
	if err != nil {
		t.Fatalf("GET healthz failed: %v", err)
	}
	defer func() { _ = healthRes.Body.Close() }()
	if healthRes.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("expected X-Content-Type-Options: nosniff, got %q", healthRes.Header.Get("X-Content-Type-Options"))
	}

	// Write endpoint without key -> 401
	unauthRes, err := http.Post(ts.URL+"/api/chaos/reset", "application/json", nil)
	if err != nil {
		t.Fatalf("POST unauth failed: %v", err)
	}
	defer func() { _ = unauthRes.Body.Close() }()
	if unauthRes.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 without API key, got %d", unauthRes.StatusCode)
	}

	// Write endpoint with valid X-API-Key -> 200
	req, _ := http.NewRequest(http.MethodPost, ts.URL+"/api/chaos/reset", nil)
	req.Header.Set("X-API-Key", "test-secret-millflow-key")
	authRes, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("POST with X-API-Key failed: %v", err)
	}
	defer func() { _ = authRes.Body.Close() }()
	if authRes.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 with valid X-API-Key, got %d", authRes.StatusCode)
	}
}

func TestTelemetryHistoryEndpoint(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	res, err := http.Get(ts.URL + "/api/telemetry/history?minutes=15&max_points=60")
	if err != nil {
		t.Fatalf("GET history failed: %v", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", res.StatusCode)
	}
	var payload struct {
		Total int                       `json:"total"`
		Items []historian.HistorySample `json:"items"`
	}
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil {
		t.Fatalf("decode history failed: %v", err)
	}
	if payload.Total != 2 || len(payload.Items) != 2 {
		t.Fatalf("expected 2 seeded history items, got %d", payload.Total)
	}

	// Out-of-range minutes returns 400
	bad, err := http.Get(ts.URL + "/api/telemetry/history?minutes=999")
	if err != nil {
		t.Fatalf("GET bad minutes failed: %v", err)
	}
	defer func() { _ = bad.Body.Close() }()
	if bad.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for minutes=999, got %d", bad.StatusCode)
	}
}
