package ws

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func TestHubBroadcastsInitialAndLiveMessages(t *testing.T) {
	hub := NewHub([]string{"localhost:*", "127.0.0.1:*"})
	initial, _ := json.Marshal(map[string]string{"type": "TELEMETRY_TICK", "state": "init"})

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hub.ServeWS(w, r, initial)
	}))
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	conn, _, err := websocket.Dial(ctx, wsURL, nil)
	if err != nil {
		t.Fatalf("failed to dial websocket: %v", err)
	}
	defer func() { _ = conn.CloseNow() }()

	// 1. Expect immediate initial snapshot
	_, msg, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("failed reading initial payload: %v", err)
	}
	if !strings.Contains(string(msg), `"init"`) {
		t.Fatalf("unexpected initial payload: %s", string(msg))
	}

	// 2. Broadcast live anomaly event
	if err := hub.BroadcastJSON(map[string]string{"type": "ANOMALY_ALERT", "id": "anom-42"}); err != nil {
		t.Fatalf("broadcast json failed: %v", err)
	}

	_, alertMsg, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("failed reading broadcast payload: %v", err)
	}
	if !strings.Contains(string(alertMsg), `"anom-42"`) {
		t.Fatalf("unexpected broadcast payload: %s", string(alertMsg))
	}
}
