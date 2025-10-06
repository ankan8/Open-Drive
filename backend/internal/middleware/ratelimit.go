package middleware

import (
	"net"
	"net/http"
	"sync"
	"time"
)

type bucket struct {
	tokens     float64  
	lastRefill time.Time
}


type Limiter struct {
	mu       sync.Mutex
	buckets  map[string]*bucket
	rps      float64  
	capacity float64  
}

//newLimiter constructs a per-user limiter.rps <= 0 defaults to 2 rps
//burst is 2 seconds worth of tokens
func NewLimiter(rps float64) *Limiter {
	if rps <= 0 {
		rps = 2
	}
	return &Limiter{
		buckets:  make(map[string]*bucket),
		rps:      rps,
		capacity: rps * 2,
	}
}

func NewPerUserLimiter(rps float64) *Limiter { return NewLimiter(rps) }

func (l *Limiter) keyFrom(r *http.Request) string {
	if u := r.Header.Get("X-User-Id"); u != "" {
		return "user:" + u
	}
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		host := xff
		if comma := indexByte(xff, ','); comma >= 0 {
			host = xff[:comma]
		}
		host = trimSpace(host)
		if host != "" {
			return "ip:" + host
		}
	}
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	if host == "" {
		host = r.RemoteAddr
	}
	return "ip:" + host
}

func (l *Limiter) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := l.keyFrom(r)

		now := time.Now()
		l.mu.Lock()
		b, ok := l.buckets[key]
		if !ok {
			b = &bucket{tokens: l.capacity, lastRefill: now}
			l.buckets[key] = b
		}
		elapsed := now.Sub(b.lastRefill).Seconds()
		if elapsed > 0 {
			b.tokens += elapsed * l.rps
			if b.tokens > l.capacity {
				b.tokens = l.capacity
			}
			b.lastRefill = now
		}
		allowed := b.tokens >= 1
		if allowed {
			b.tokens -= 1
		}
		l.mu.Unlock()

		if !allowed {
			http.Error(w, "rate limit exceeded", http.StatusTooManyRequests)
			return
		}
		next.ServeHTTP(w, r)
	})
}


func indexByte(s string, c byte) int {
	for i := 0; i < len(s); i++ {
		if s[i] == c {
			return i
		}
	}
	return -1
}

func trimSpace(s string) string {
	i, j := 0, len(s)
	for i < j && (s[i] == ' ' || s[i] == '\t') {
		i++
	}
	for i < j && (s[j-1] == ' ' || s[j-1] == '\t') {
		j--
	}
	return s[i:j]
}
