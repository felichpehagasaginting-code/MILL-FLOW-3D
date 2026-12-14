package bus

import (
	"context"
	"testing"
)

func TestNoopBusAndInvalidRedisURLFallback(t *testing.T) {
	noop := NewNoopBus()
	if noop.Mode() != "local" {
		t.Fatalf("expected noop mode local, got %s", noop.Mode())
	}
	if err := noop.PublishEvent(context.Background(), []byte(`{"type":"PING"}`)); err != nil {
		t.Fatalf("noop publish failed: %v", err)
	}
	if err := noop.CacheLatestTick(context.Background(), []byte(`{}`)); err != nil {
		t.Fatalf("noop cache failed: %v", err)
	}

	if _, err := NewRedisBus(context.Background(), "not-a-valid-url://"); err == nil {
		t.Fatalf("expected error for malformed REDIS_URL")
	}
}
