package main

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/api"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/bus"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/historian"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/provider"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/simulator"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/store"
	"github.com/felichpehagasaginting-code/mill-flow-3d/services/telemetry/internal/ws"
)

func main() {
	port := envOrDefault("PORT", "8080")
	tickHz := envFloatOrDefault("TICK_HZ", 5.0)
	if tickHz < 1 || tickHz > 20 {
		tickHz = 5.0
	}

	allowedOriginsList := parseOrigins(envOrDefault(
		"ALLOWED_ORIGINS",
		"http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
	))
	allowedOriginSet := make(map[string]bool, len(allowedOriginsList))
	wsOriginPatterns := make([]string, 0, len(allowedOriginsList)+2)
	for _, orig := range allowedOriginsList {
		allowedOriginSet[orig] = true
		if u, err := url.Parse(orig); err == nil && u.Host != "" {
			wsOriginPatterns = append(wsOriginPatterns, u.Host)
		}
	}
	wsOriginPatterns = append(wsOriginPatterns, "localhost:*", "127.0.0.1:*")

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	repo := initRepository(ctx)
	defer repo.Close()

	sim := simulator.New()
	telProvider := initTelemetryProvider(sim)
	defer telProvider.Close()

	eventBus := initEventBus(ctx)
	defer eventBus.Close()

	hub := ws.NewHub(wsOriginPatterns)
	eventBus.StartSubscriber(ctx, func(payload []byte) {
		hub.BroadcastBytes(payload)
	})

	hist := historian.NewRingBuffer(1800, time.Second)

	// Seed 20 initial 1-second historical points so trend charts render immediately on boot
	seedNow := time.Now().UTC().Add(-20 * time.Second)
	for i := 0; i < 20; i++ {
		hist.Record(telProvider.Step(1.0, seedNow.Add(time.Duration(i)*time.Second)))
	}

	srv := &api.Server{
		Store:          repo,
		Simulator:      sim,
		Provider:       telProvider,
		Hub:            hub,
		Bus:            eventBus,
		Historian:      hist,
		AllowedOrigins: allowedOriginSet,
		APIKey:         strings.TrimSpace(os.Getenv("MILLFLOW_API_KEY")),
	}

	httpServer := &http.Server{
		Addr:              ":" + port,
		Handler:           api.NewRouter(srv),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	// Start real-time Physics-Informed Telemetry broadcaster (default 5 Hz / 200ms)
	tickInterval := time.Duration(float64(time.Second) / tickHz)
	go func() {
		ticker := time.NewTicker(tickInterval)
		defer ticker.Stop()
		dtSec := tickInterval.Seconds()
		for {
			select {
			case <-ctx.Done():
				return
			case now := <-ticker.C:
				tick := telProvider.Step(dtSec, now.UTC())
				recorded := hist.Record(tick)
				if hub.ClientCount() > 0 {
					_ = hub.BroadcastJSON(tick)
				}
				if recorded && eventBus.Mode() == "redis" {
					if raw, err := json.Marshal(tick); err == nil {
						_ = eventBus.CacheLatestTick(ctx, raw)
					}
				}
			}
		}
	}()

	go func() {
		log.Printf(
			"MILL-FLOW 3D Telemetry Backbone listening on :%s (storage=%s, provider=%s, bus=%s, tick=%.1fHz)",
			port, repo.Mode(), telProvider.Mode(), eventBus.Mode(), tickHz,
		)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server failed: %v", err)
		}
	}()

	<-ctx.Done()
	log.Println("Shutting down MILL-FLOW 3D Telemetry Backbone...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
}

func initRepository(ctx context.Context) store.Repository {
	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	mode := strings.ToLower(strings.TrimSpace(os.Getenv("STORAGE_MODE")))

	if dbURL != "" && mode != "memory" {
		connectCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		pgStore, err := store.NewPostgresStore(connectCtx, dbURL)
		if err == nil {
			return pgStore
		}
		log.Printf("PostgreSQL tidak dapat dijangkau (%v); beralih ke MemoryStore lokal.", err)
	}
	return store.NewMemoryStore()
}

func initEventBus(ctx context.Context) bus.EventBus {
	redisURL := strings.TrimSpace(os.Getenv("REDIS_URL"))
	if redisURL == "" {
		return bus.NewNoopBus()
	}
	rb, err := bus.NewRedisBus(ctx, redisURL)
	if err != nil {
		log.Printf("Redis tidak dapat dijangkau (%v); beralih ke in-process event bus lokal.", err)
		return bus.NewNoopBus()
	}
	return rb
}

func initTelemetryProvider(sim *simulator.Simulator) provider.TelemetryProvider {
	brokerURL := strings.TrimSpace(os.Getenv("MQTT_BROKER_URL"))
	if brokerURL == "" {
		return provider.NewSimulatorProvider(sim)
	}
	mp, err := provider.NewMqttScadaProvider(sim, provider.MqttConfig{
		BrokerURL: brokerURL,
		MillID:    envOrDefault("MQTT_MILL_ID", "pks-01"),
		Username:  strings.TrimSpace(os.Getenv("MQTT_USERNAME")),
		Password:  strings.TrimSpace(os.Getenv("MQTT_PASSWORD")),
	})
	if err != nil {
		log.Printf("MQTT broker tidak dapat dijangkau (%v); beralih ke physics simulator lokal.", err)
		return provider.NewSimulatorProvider(sim)
	}
	return mp
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func envFloatOrDefault(key string, fallback float64) float64 {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback
	}
	val, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return fallback
	}
	return val
}

func parseOrigins(csv string) []string {
	parts := strings.Split(csv, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
