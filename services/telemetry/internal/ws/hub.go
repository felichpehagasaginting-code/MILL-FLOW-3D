package ws

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const (
	subscriberBufferSize = 32
	writeTimeout         = 4 * time.Second
)

type subscriber struct {
	msgs chan []byte
	done chan struct{}
}

type Hub struct {
	mu             sync.RWMutex
	subscribers    map[*subscriber]struct{}
	originPatterns []string
}

func NewHub(originPatterns []string) *Hub {
	return &Hub{
		subscribers:    make(map[*subscriber]struct{}),
		originPatterns: originPatterns,
	}
}

func (h *Hub) ClientCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.subscribers)
}

func (h *Hub) addSubscriber(sub *subscriber) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.subscribers[sub] = struct{}{}
}

func (h *Hub) removeSubscriber(sub *subscriber) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.subscribers, sub)
}

// BroadcastJSON marshals v once and fans out to every active subscriber without blocking.
func (h *Hub) BroadcastJSON(v any) error {
	payload, err := json.Marshal(v)
	if err != nil {
		return err
	}
	h.BroadcastBytes(payload)
	return nil
}

func (h *Hub) BroadcastBytes(payload []byte) {
	h.mu.RLock()
	defer h.mu.RUnlock()

	for sub := range h.subscribers {
		select {
		case sub.msgs <- payload:
		default:
			// Slow consumer: signal close so it never stalls the live broadcast loop
			select {
			case <-sub.done:
			default:
				close(sub.done)
			}
		}
	}
}

// ServeWS upgrades an HTTP connection to WebSocket, sends immediate snapshots, and pumps messages.
func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request, initialPayloads ...[]byte) {
	acceptOpts := &websocket.AcceptOptions{
		OriginPatterns: h.originPatterns,
	}
	conn, err := websocket.Accept(w, r, acceptOpts)
	if err != nil {
		return
	}
	defer func() {
		_ = conn.Close(websocket.StatusNormalClosure, "closing")
	}()

	// Discard incoming frames while honoring close/ping control frames
	ctx := conn.CloseRead(r.Context())

	sub := &subscriber{
		msgs: make(chan []byte, subscriberBufferSize),
		done: make(chan struct{}),
	}
	h.addSubscriber(sub)
	defer h.removeSubscriber(sub)

	for _, payload := range initialPayloads {
		if len(payload) == 0 {
			continue
		}
		wCtx, cancel := context.WithTimeout(ctx, writeTimeout)
		err := conn.Write(wCtx, websocket.MessageText, payload)
		cancel()
		if err != nil {
			return
		}
	}

	for {
		select {
		case <-ctx.Done():
			return
		case <-sub.done:
			_ = conn.Close(websocket.StatusPolicyViolation, "slow consumer")
			return
		case msg := <-sub.msgs:
			wCtx, cancel := context.WithTimeout(ctx, writeTimeout)
			err := conn.Write(wCtx, websocket.MessageText, msg)
			cancel()
			if err != nil {
				return
			}
		}
	}
}
