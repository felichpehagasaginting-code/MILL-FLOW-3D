package bus

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/redis/go-redis/v9"
)

const (
	EventChannel   = "millflow:events"
	LatestTickKey  = "millflow:latest_tick"
	LatestTickTTL  = 30 * time.Second
)

type EventBus interface {
	Mode() string
	PublishEvent(ctx context.Context, payload []byte) error
	CacheLatestTick(ctx context.Context, payload []byte) error
	StartSubscriber(ctx context.Context, onRemoteEvent func(payload []byte))
	Close()
}

type NoopBus struct{}

func NewNoopBus() *NoopBus                                               { return &NoopBus{} }
func (*NoopBus) Mode() string                                            { return "local" }
func (*NoopBus) PublishEvent(context.Context, []byte) error              { return nil }
func (*NoopBus) CacheLatestTick(context.Context, []byte) error           { return nil }
func (*NoopBus) StartSubscriber(context.Context, func(payload []byte))   {}
func (*NoopBus) Close()                                                  {}

type envelope struct {
	OriginID string          `json:"origin_id"`
	Payload  json.RawMessage `json:"payload"`
}

// RedisBus fans out spatial anomaly & chaos events across replicas via Redis Pub/Sub
// and caches the latest telemetry tick for rapid health/read recovery.
type RedisBus struct {
	client     *redis.Client
	instanceID string
}

func NewRedisBus(ctx context.Context, redisURL string) (*RedisBus, error) {
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, fmt.Errorf("parse redis url: %w", err)
	}
	opts.DialTimeout = 2 * time.Second
	opts.ReadTimeout = 2 * time.Second
	opts.WriteTimeout = 2 * time.Second

	client := redis.NewClient(opts)
	pingCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	if err := client.Ping(pingCtx).Err(); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("ping redis: %w", err)
	}

	return &RedisBus{
		client:     client,
		instanceID: randomInstanceID(),
	}, nil
}

func (b *RedisBus) Mode() string { return "redis" }

func (b *RedisBus) PublishEvent(ctx context.Context, payload []byte) error {
	envBytes, err := json.Marshal(envelope{
		OriginID: b.instanceID,
		Payload:  json.RawMessage(payload),
	})
	if err != nil {
		return err
	}
	pubCtx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()
	return b.client.Publish(pubCtx, EventChannel, envBytes).Err()
}

func (b *RedisBus) CacheLatestTick(ctx context.Context, payload []byte) error {
	setCtx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()
	return b.client.Set(setCtx, LatestTickKey, payload, LatestTickTTL).Err()
}

func (b *RedisBus) StartSubscriber(ctx context.Context, onRemoteEvent func(payload []byte)) {
	pubsub := b.client.Subscribe(ctx, EventChannel)
	go func() {
		defer func() { _ = pubsub.Close() }()
		ch := pubsub.Channel()
		for {
			select {
			case <-ctx.Done():
				return
			case msg, ok := <-ch:
				if !ok {
					return
				}
				var env envelope
				if err := json.Unmarshal([]byte(msg.Payload), &env); err != nil {
					continue
				}
				if env.OriginID == b.instanceID || len(env.Payload) == 0 {
					continue
				}
				onRemoteEvent([]byte(env.Payload))
			}
		}
	}()
}

func (b *RedisBus) Close() {
	if b.client != nil {
		if err := b.client.Close(); err != nil {
			log.Printf("redis close error: %v", err)
		}
	}
}

func randomInstanceID() string {
	var raw [6]byte
	_, _ = rand.Read(raw[:])
	return hex.EncodeToString(raw[:])
}
