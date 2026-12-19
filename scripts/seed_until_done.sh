#!/bin/sh
# Re-runs the Yahoo seed collector until every universe symbol has a
# validated observation, pausing between runs so the shared egress IP's
# rate-limit quota can recover. Idempotent and resumable.
cd "$(dirname "$0")/.."
for round in $(seq 1 40); do
    echo "=== collector round $round $(date -u +%H:%M:%S) ==="
    python3 -u scripts/collect_seed.py yahoo
    # count what's still missing across the quote groups
    missing=$(python3 - <<'EOF'
import json, os
base = "data/_seed"
def load(g):
    try:
        with open(f"{base}/quotes_{g}.json") as f: return json.load(f)
    except Exception: return {}
us = load("us"); sgx = load("sgx"); aux = load("aux")
import sys
sys.path.insert(0, "scripts")
from collect_seed import US_TOP, SGX_TOP, YAHOO_AUX
missing = sum(1 for s,_,_ in US_TOP if s not in us) \
        + sum(1 for s,_,_ in SGX_TOP if s not in sgx) \
        + sum(1 for s in YAHOO_AUX if s not in aux)
try:
    with open(f"{base}/tsla_daily.json") as f: has_tsla = True
except Exception: has_tsla = False
print(missing + (0 if has_tsla else 1))
EOF
)
    echo "missing after round $round: $missing"
    if [ "$missing" = "0" ]; then
        echo "=== seed collection complete ==="
        python3 scripts/build_seed_module.py
        break
    fi
    sleep 420
done
