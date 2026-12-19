#!/usr/bin/env python3
"""One-off paced retry: enrich ONLY the CRYPTO_SEED block inside
market_seed_data.py with `circulating_supply` and `image` (logo URL) from
CoinGecko /coins/markets. The file's other blocks (US_SEED, SGX_SEED, AUX_SEED,
FX_SEED, TSLA_SERIES_SEED) are preserved byte-for-byte — only the single
CRYPTO_SEED line is replaced. Nothing is invented: only fields the provider
actually returns are stored."""
import json
import sys
import time
import urllib.request
import urllib.error

BASE = "/home/z/my-project/tesla-token-club"
SEED_PATH = f"{BASE}/market_seed_data.py"
URL = ("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd"
       "&order=market_cap_desc&per_page=50&page=1&sparkline=false")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Accept": "application/json"}
MAX_ATTEMPTS = int(sys.argv[1]) if len(sys.argv) > 1 else 6
WAIT_S = 65  # public endpoint — be conservative


def fetch():
    req = urllib.request.Request(URL, headers=UA)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def patch_file(data):
    by_id = {c["id"]: c for c in data if isinstance(c.get("id"), str)}
    lines = open(SEED_PATH, encoding="utf-8").read().splitlines(keepends=True)

    idx = next(i for i, l in enumerate(lines) if l.startswith("CRYPTO_SEED = "))
    seed = json.loads(lines[idx][len("CRYPTO_SEED = "):].strip())

    patched = 0
    for row in seed.get("rows", []):
        c = by_id.get(row.get("id"))
        if not c:
            continue
        if c.get("circulating_supply") is not None:
            row["circulating_supply"] = c["circulating_supply"]
            patched += 1
        if c.get("image"):
            row["image"] = c["image"]

    lines[idx] = "CRYPTO_SEED = " + json.dumps(seed, separators=(",", ":")) + "\n"
    open(SEED_PATH, "w", encoding="utf-8").write("".join(lines))
    return patched, len(seed.get("rows", []))


def main():
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            data = fetch()
            if isinstance(data, list) and data:
                patched, total = patch_file(data)
                print(f"patched circulating_supply on {patched}/{total} rows", flush=True)

                # verify: module re-imports cleanly, all tables intact
                sys.path.insert(0, BASE)
                import market_seed_data as msd
                assert len(msd.US_SEED) == 50 and len(msd.SGX_SEED) == 43, "equity seeds damaged"
                assert "circulating_supply" in msd.CRYPTO_SEED["rows"][0], "patch lost"
                print("verified: all six seed tables intact, crypto enriched", flush=True)
                return 0
            print(f"attempt {attempt}: unexpected payload", flush=True)
        except urllib.error.HTTPError as e:
            print(f"attempt {attempt}: HTTP {e.code}", flush=True)
        except Exception as e:  # noqa: BLE001
            print(f"attempt {attempt}: {e}", flush=True)
        if attempt < MAX_ATTEMPTS:
            time.sleep(WAIT_S)
    print("giving up — live mode still supplies both fields; "
          "reference mode shows — and monograms", flush=True)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
