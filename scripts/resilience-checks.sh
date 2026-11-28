#!/usr/bin/env bash
# The brief's failure behaviours, checked against the running stack (`docker compose up --build` first).
# Uses real Gemini, so GEMINI_API_KEY must be set in the root .env. Takes a couple of minutes:
# the worker is recreated with a 20 s lease so crash recovery is quick, then restored at the end.
#
#   ./scripts/resilience-checks.sh
set -uo pipefail
cd "$(dirname "$0")/.."

API=${API:-http://localhost:3000/api}
FIX=fixtures/documents
PASS=0
FAIL=0

json() { python3 -c "import sys,json; d=json.load(sys.stdin); print(eval(sys.argv[1], {'d': d}))" "$1"; }
ok() { echo "  PASS  $1"; PASS=$((PASS + 1)); }
bad() { echo "  FAIL  $1"; FAIL=$((FAIL + 1)); }
upload() { curl -s -F "type=$1" -F "file=@$FIX/$2" "$API/documents" | json "d['id']"; }
# Empty while the stack restarts: callers keep waiting instead of reading it as a status.
status() { curl -sf "$API/documents/$1" 2>/dev/null | json "d['status']" 2>/dev/null || true; }
psql_q() { docker compose exec -T postgres psql -U postgres -d lomi-pdf-extractor -tAc "$1"; }
# Polls until the document's shown version leaves queued/extracting, or the timeout (s) passes.
settle() {
    local id=$1 limit=${2:-120} s
    for _ in $(seq 1 "$limit"); do
        s=$(status "$id")
        [[ -n $s && $s != queued && $s != extracting ]] && { echo "$s"; return; }
        sleep 1
    done
    echo "$s"
}
worker() { docker compose up -d --no-deps "$@" worker >/dev/null 2>&1; }

echo "Worker with a 20 s lease for these checks"
LEASE_SECONDS=20 worker

echo
echo "1. Killed mid-extraction: comes back and completes (or is visibly retryable), never stuck"
id=$(upload lease lease-excerpt-001.pdf)
for _ in $(seq 1 200); do [[ $(status "$id") == extracting ]] && break; sleep 0.05; done
if [[ $(status "$id") == extracting ]]; then
    docker compose kill worker >/dev/null 2>&1
    echo "  killed the worker while v1 was extracting"
    LEASE_SECONDS=20 worker
    final=$(settle "$id" 120)
    [[ $final == extracted || $final == failed ]] && ok "ended $final after the lease expired" || bad "still $final"
else
    bad "couldn't catch it mid-extraction (status: $(status "$id"))"
fi

echo
echo "2. FLUSHALL + restart: nothing lost, queued work completes"
docker compose stop worker >/dev/null 2>&1
reviews_before=$(psql_q "select count(*) from review")
values_before=$(psql_q "select count(*) from extracted_value")
id=$(upload invoice invoice-001.pdf)
docker compose exec -T redis redis-cli FLUSHALL >/dev/null
echo "  uploaded with the worker down, then flushed Redis"
docker compose restart >/dev/null 2>&1
LEASE_SECONDS=20 worker
final=$(settle "$id" 120)
[[ $final == extracted ]] && ok "the upload made while Redis was flushed got extracted" || bad "ended $final"
[[ $(psql_q "select count(*) from review") -ge $reviews_before ]] && ok "no reviews lost" || bad "reviews lost"
[[ $(psql_q "select count(*) from extracted_value") -ge $values_before ]] && ok "no values lost" || bad "values lost"

echo
echo "3. Failure is a state; double retry; two workers never duplicate values"
GEMINI_API_KEY=invalid LEASE_SECONDS=20 worker
id=$(upload market_report market-report-excerpt-001.pdf)
final=$(settle "$id" 60)
[[ $final == failed ]] && ok "bad API key -> failed: $(curl -s "$API/documents/$id" | json "d['error'][:60]")" || bad "ended $final"
LEASE_SECONDS=20 worker --scale worker=2
codes=$( (curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/documents/$id/retry" &
    curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/documents/$id/retry" &
    wait) | sort | tr '\n' ' ')
[[ $codes == "202 409 " ]] && ok "two retries at once: $codes" || bad "two retries at once: $codes"
final=$(settle "$id" 120)
values=$(psql_q "select count(*) from extracted_value v join document_version dv on dv.id = v.version_id where dv.document_id = '$id'")
[[ $final == extracted && $values == 6 ]] && ok "two workers: extracted once, $values values" || bad "ended $final with $values values"
LEASE_SECONDS=20 worker --scale worker=1

echo
echo "4. Two new versions within a second: the first is superseded, the second extracted against v1"
id=$(upload invoice invoice-001.pdf)
settle "$id" 90 >/dev/null
curl -s -F "file=@$FIX/invoice-001.v2.pdf" "$API/documents/$id/versions" >/dev/null
second=$(curl -s -F "file=@$FIX/invoice-001.v2.pdf" "$API/documents/$id/versions")
[[ $(echo "$second" | json "d['supersededVersions']") == "[2]" ]] && ok "v2 superseded by v3" || bad "response: $second"
for _ in $(seq 1 90); do [[ $(curl -s "$API/documents/$id" | json "d['version']") == 3 ]] && break; sleep 1; done
view=$(curl -s "$API/documents/$id")
changed=$(echo "$view" | json "sorted(v['field'] for v in d['values'] if v['changeStatus'] == 'changed')")
[[ $(echo "$view" | json "d['version']") == 3 && $changed == "['due_date', 'total_amount']" ]] &&
    ok "v3 extracted, compared to v1: changed $changed" || bad "version $(echo "$view" | json "d['version']"), changed $changed"
v2=$(curl -s "$API/documents/$id/versions" | json "[v['status'] for v in d if v['version'] == 2][0]")
[[ $v2 == superseded ]] && ok "v2 stays in history as superseded, with no values" || bad "v2 is $v2"

echo
echo "Restoring the worker (default lease)"
worker
echo
echo "$PASS passed, $FAIL failed"
[[ $FAIL -eq 0 ]]
