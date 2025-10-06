#!/usr/bin/env bash
set -euo pipefail

URL=${1:-http://localhost:8080/query}
USER=${2:-user1}
N=${3:-120}      # total requests
C=${4:-40}       # concurrency

echo "URL: $URL"
echo "User: $USER"
echo "Requests: $N  Concurrency: $C"

# Fire N requests in parallel (C at a time).
# Expect a mix of 200 and 429 once we exceed the token bucket + fill rate.
run() {
  seq "$N" | xargs -P "$C" -I{} \
  curl -s -o /dev/null -w "%{http_code}\n" \
    -H "X-User-Id: $USER" \
    -H "Content-Type: application/json" \
    -d '{"query":"query{health}"}' \
    "$URL"
}

# Collect status codes and summarize.
RESULTS=$(run)
echo "---- Sample (first 20) ----"
echo "$RESULTS" | head -20
echo "---------------------------"

OK=$(echo "$RESULTS" | grep -c '^200$' || true)
RL=$(echo "$RESULTS" | grep -c '^429$' || true)
OTH=$(echo "$RESULTS" | egrep -vc '^(200|429)$' || true)

echo "200 OK:   $OK"
echo "429 RL:   $RL"
echo "Other:    $OTH"

if [[ "$RL" -gt 0 ]]; then
  echo "✅ Rate limiting observed."
else
  echo "ℹ️  No 429s yet. Try increasing N or C, or lower RATE_LIMIT_RPS."
fi
