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
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/model"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/store"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/ws"
)

func newTestServer() *httptest.Server {
	srv := &Server{
		Store:     store.NewMemoryStore(),
		Simulator: simulator.New(),
		Hub:       ws.NewHub([]string{"localhost:*", "127.0.0.1:*"}),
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

	// Drain initial TELEMETRY_TICK
	_, initMsg, err := conn.Read(ctx)
	if err != nil || !strings.Contains(string(initMsg), `"TELEMETRY_TICK"`) {
		t.Fatalf("expected initial TELEMETRY_TICK, got err=%v msg=%s", err, string(initMsg))
	}

	// POST new anomaly
	body := `{"asset_id":"cpo_tank_02","source":"TELEMETRY_SENSOR","anomaly_type":"TANK_OVERHEAT","severity":0.92,"message":"Suhu heating coil Tangki #2 mencapai 68.5 C"}`
	postRes, err := http.Post(ts.URL+"/api/anomalies", "application/json", bytes.NewBufferString(body))
	if err != nil {
		t.Fatalf("POST /api/anomalies failed: %v", err)
	}
	defer func() { _ = postRes.Body.Close() }()
	if postRes.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 Created, got %d", postRes.StatusCode)
	}

	// Verify WebSocket receives live ANOMALY_ALERT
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
