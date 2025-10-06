package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestLimiter_AllowsWithinBurst(t *testing.T) {
	lim := NewLimiter(2) // 2 rps, capacity = 4 tokens
	h := lim.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	req := httptest.NewRequest("GET", "/x", nil)
	req.Header.Set("X-User-Id", "userX")

	// First 4 should pass (burst capacity)
	for i := 0; i < 4; i++ {
		rr := httptest.NewRecorder()
		h.ServeHTTP(rr, req)
		if rr.Code != 200 {
			t.Fatalf("expected 200, got %d at i=%d", rr.Code, i)
		}
	}

	// 5th immediately should be 429
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, req)
	if rr.Code != 429 {
		t.Fatalf("expected 429, got %d", rr.Code)
	}

	// Wait for refill and try again
	time.Sleep(600 * time.Millisecond)
	rr2 := httptest.NewRecorder()
	h.ServeHTTP(rr2, req)
	if rr2.Code != 200 {
		t.Fatalf("expected 200 after refill, got %d", rr2.Code)
	}
}