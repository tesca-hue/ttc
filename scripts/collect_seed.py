#!/usr/bin/env python3
"""
TTC market-seed collector — gathers REAL, timestamped observations from free
public endpoints and stores them as bundled reference snapshots.

Sources (all keyless / free):
  - CoinGecko public API   : crypto top-50 markets, global totals, BTC/ETH OHLC
  - ExchangeRate-API (open): USD reference rates
  - Yahoo Finance chart API : quotes for the US-50 / SGX-50 universes, indices,
                              TSLA daily series (used as bundled fallback data)

The collector is RESUMABLE: progress is stored in data/_seed/, so it can be
re-run until every symbol has a validated observation. Nothing is fabricated:
every stored value carries its observation timestamp and source.
"""
import json
import time
import urllib.request
import urllib.error
import http.cookiejar
import sys
import os
from datetime import datetime, timezone
from urllib.parse import quote

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED_DIR = os.path.join(BASE, "data", "_seed")
os.makedirs(SEED_DIR, exist_ok=True)

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Accept": "application/json"}

US_TOP = [
    ("AAPL", "Apple", 4913000000000), ("GOOGL", "Alphabet", 3409000000000),
    ("MSFT", "Microsoft", 3344000000000), ("NVDA", "NVIDIA", 3315000000000),
    ("AMZN", "Amazon", 2876000000000), ("AVGO", "Broadcom", 1872000000000),
    ("META", "Meta Platforms", 1821000000000), ("TSLA", "Tesla", 1546000000000),
    ("BRK-B", "Berkshire Hathaway", 1225000000000), ("LLY", "Eli Lilly", 1171000000000),
    ("WMT", "Walmart", 969930000000), ("MU", "Micron Technology", 893840000000),
    ("AMD", "Advanced Micro Devices", 841860000000), ("JPM", "JPMorgan Chase", 812820000000),
    ("V", "Visa", 804150000000), ("XOM", "Exxon Mobil", 628360000000),
    ("JNJ", "Johnson & Johnson", 613740000000), ("MA", "Mastercard", 575450000000),
    ("CSCO", "Cisco Systems", 520120000000), ("ABBV", "AbbVie", 508370000000),
    ("PLTR", "Palantir Technologies", 493990000000), ("COST", "Costco", 462160000000),
    ("PG", "Procter & Gamble", 405720000000), ("PANW", "Palo Alto Networks", 405670000000),
    ("KO", "Coca-Cola", 405060000000), ("CVX", "Chevron", 390730000000),
    ("ORCL", "Oracle", 379770000000), ("GE", "GE Aerospace", 348730000000),
    ("MRK", "Merck", 339520000000), ("HD", "Home Depot", 333350000000),
    ("BAC", "Bank of America", 323430000000), ("UNH", "UnitedHealth", 314360000000),
    ("INTC", "Intel", 306410000000), ("ANET", "Arista Networks", 285010000000),
    ("PM", "Philip Morris International", 284890000000), ("RTX", "RTX", 273110000000),
    ("TXN", "Texas Instruments", 269280000000), ("TMO", "Thermo Fisher Scientific", 266900000000),
    ("CRWD", "CrowdStrike", 266480000000), ("IBM", "IBM", 266200000000),
    ("MS", "Morgan Stanley", 265320000000), ("CAT", "Caterpillar", 263040000000),
    ("AMGN", "Amgen", 258450000000), ("NFLX", "Netflix", 255180000000),
    ("AMAT", "Applied Materials", 252090000000), ("LRCX", "Lam Research", 242670000000),
    ("GS", "Goldman Sachs", 238380000000), ("WFC", "Wells Fargo", 236660000000),
    ("DIS", "Walt Disney", 221220000000), ("DELL", "Dell Technologies", 219530000000),
]

# (yahoo_symbol, name, approx USD reference cap for ordering only)
SGX_TOP = [
    ("D05.SI", "DBS Group Holdings", 129420000000), ("O39.SI", "Oversea-Chinese Banking Corp", 83910000000),
    ("Z74.SI", "Singtel", 52420000000), ("U11.SI", "United Overseas Bank", 42330000000),
    ("S63.SI", "ST Engineering", 21430000000), ("S68.SI", "Singapore Exchange", 16450000000),
    ("C6L.SI", "Singapore Airlines", 16310000000), ("F34.SI", "Wilmar International", 13560000000),
    ("C38U.SI", "CapitaLand Integrated Commercial Trust", 13310000000),
    ("Y92.SI", "Thai Beverage", 13000000000), ("BN4.SI", "Keppel", 11660000000),
    ("J36.SI", "Jardine Matheson Holdings", 10000000000), ("BS6.SI", "Yangzijiang Shipbuilding", 8000000000),
    ("U96.SI", "Sembcorp Industries", 8670000000), ("9CI.SI", "CapitaLand Investment", 8390000000),
    ("A17U.SI", "CapitaLand Ascendas REIT", 8130000000), ("C07.SI", "Jardine Cycle & Carriage", 7620000000),
    ("G13.SI", "Genting Singapore", 4950000000), ("N2IU.SI", "Mapletree Pan Asia Commercial Trust", 4540000000),
    ("U14.SI", "UOL Group", 4480000000), ("C09.SI", "City Developments", 4200000000),
    ("S58.SI", "SATS", 4020000000), ("M44U.SI", "Mapletree Logistics Trust", 3930000000),
    ("ME8U.SI", "Mapletree Industrial Trust", 3570000000), ("D01.SI", "DFI Retail Group", 3000000000),
    ("5E2.SI", "Seatrium", 3400000000), ("41B.SI", "Keppel Infrastructure Trust", 3300000000),
    ("V03.SI", "Venture Corporation", 3120000000), ("K71U.SI", "Keppel REIT", 3080000000),
    ("T82U.SI", "Suntec REIT", 2810000000), ("CJLU.SI", "NetLink NBN Trust", 2750000000),
    ("U06.SI", "Singapore Land Group", 2670000000), ("HMN.SI", "CapitaLand Ascott Trust", 2400000000),
    ("S59.SI", "SIA Engineering", 2360000000), ("OV8.SI", "Sheng Siong Group", 2350000000),
    ("BUOU.SI", "Frasers Logistics & Commercial Trust", 2270000000), ("E5H.SI", "Golden Agri-Resources", 2230000000),
    ("VC2.SI", "Olam Group", 2220000000), ("H02.SI", "Haw Par Corporation", 2070000000),
    ("J69U.SI", "Frasers Centrepoint Trust", 1900000000), ("H15.SI", "Hotel Properties", 2030000000),
    ("C52.SI", "ComfortDelGro", 1990000000), ("NS8U.SI", "Hutchison Port Holdings Trust", 1820000000),
    ("AIY.SI", "iFAST Corporation", 1660000000), ("C2PU.SI", "Parkway Life REIT", 1300000000),
    ("AU8U.SI", "CapitaLand China Trust", 1200000000), ("P15.SI", "Pacific Century Regional Developments", 940000000),
    ("AP4.SI", "Riverstone Holdings", 810000000), ("Z25.SI", "Yanlord Land", 550000000),
    ("S08.SI", "Singapore Post", 460000000),
]

YAHOO_AUX = ["^GSPC", "^IXIC", "^DJI", "^VIX", "^TNX", "^STI", "TSLA"]  # TSLA again w/ series


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def http_get(url, headers=None, timeout=15):
    req = urllib.request.Request(url, headers=headers or UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def save(name, payload):
    payload["_collected_at"] = now_iso()
    with open(os.path.join(SEED_DIR, name + ".json"), "w") as f:
        json.dump(payload, f)
    print(f"[seed] saved {name}", flush=True)


def load_state():
    try:
        with open(os.path.join(SEED_DIR, "_state.json")) as f:
            return json.load(f)
    except Exception:
        return {}


def mark_state(key):
    st = load_state()
    st[key] = now_iso()
    with open(os.path.join(SEED_DIR, "_state.json"), "w") as f:
        json.dump(st, f)


def fetch_cryptocommando():
    """CoinGecko crypto seed: top 50 + global."""
    try:
        raw = json.loads(http_get(
            "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc"
            "&per_page=50&page=1&sparkline=true&price_change_percentage=24h", timeout=20))
        glob = json.loads(http_get("https://api.coingecko.com/api/v3/global", timeout=20))
        save("crypto_top50", {"rows": raw, "global": glob["data"]})
        mark_state("crypto_top50")
        return True
    except Exception as e:
        print(f"[seed] coingecko failed: {e}", flush=True)
        return False


def fetch_fx():
    try:
        raw = json.loads(http_get("https://open.er-api.com/v6/latest/USD", timeout=20))
        if raw.get("result") == "success":
            save("fx", {"rates": {"INR": raw["rates"]["INR"], "SGD": raw["rates"]["SGD"]},
                        "time_last_update_utc": raw.get("time_last_update_utc")})
            mark_state("fx")
            return True
    except Exception as e:
        print(f"[seed] fx failed: {e}", flush=True)
    return False


def fetch_coin_ohlc(coin, days):
    for attempt in range(3):
        try:
            raw = json.loads(http_get(
                f"https://api.coingecko.com/api/v3/coins/{coin}/ohlc?vs_currency=usd&days={days}", timeout=20))
            return raw
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(8 * (attempt + 1))
                continue
            raise
        except Exception:
            time.sleep(5)
    return None


def fetch_crypto_charts():
    btc = fetch_coin_ohlc("bitcoin", 30)
    eth = fetch_coin_ohlc("ethereum", 30)
    if btc or eth:
        save("crypto_ohlc", {"btc_usd": btc or [], "eth_usd": eth or []})
        mark_state("crypto_ohlc")
        return True
    return False


_cj = http.cookiejar.CookieJar()
_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(_cj))
_opener.addheaders = [("User-Agent", UA["User-Agent"])]
_crumb = None


def yahoo_chart(symbol, rng="1d", interval="1d", tries=4):
    """Single-symbol Yahoo chart fetch with 429 backoff."""
    global _crumb
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{quote(symbol)}?range={rng}&interval={interval}"
    for attempt in range(tries):
        try:
            raw = json.loads(_opener.open(url, timeout=15).read())
            return raw
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < tries - 1:
                wait = 75 * (attempt + 1)
                print(f"[seed] {symbol}: {e.code} — backing off {wait}s", flush=True)
                time.sleep(wait)
                continue
            print(f"[seed] {symbol}: HTTP {e.code}", flush=True)
            return None
        except Exception as e:
            print(f"[seed] {symbol}: {type(e).__name__} {e}", flush=True)
            time.sleep(3)
    return None


def parse_chart(raw, symbol):
    """Extract a compact validated observation from a Yahoo chart response."""
    if not raw or not raw.get("chart", {}).get("result"):
        return None
    res = raw["chart"]["result"][0]
    m = res.get("meta", {})
    price = m.get("regularMarketPrice")
    prev = m.get("previousClose", m.get("chartPreviousClose"))
    if price is None or prev is None:
        return None
    # OHLC/volume from the last bar of the series
    o = h = low = v = None
    try:
        q = res["indicators"]["quote"][0]
        for i in range(len(q.get("close", [])) - 1, -1, -1):
            if q["close"][i] is not None:
                o, h, low, v = q["open"][i], q["high"][i], q["low"][i], q["volume"][i]
                break
    except Exception:
        pass
    return {
        "symbol": m.get("symbol", symbol),
        "currency": m.get("currency"),
        "exchange": m.get("fullExchangeName") or m.get("exchangeName"),
        "timezone": m.get("exchangeTimezoneName"),
        "price": price,
        "previous_close": prev,
        "open": o, "high": h, "low": low, "volume": v,
        "regular_market_time": m.get("regularMarketTime"),
        "fifty_two_week_high": m.get("fiftyTwoWeekHigh"),
        "fifty_two_week_low": m.get("fiftyTwoWeekLow"),
    }


def yahoo_batch_quote(symbols):
    """Try the crumb-based batch quote (1 request for all symbols incl. marketCap)."""
    global _crumb
    try:
        _opener.open("https://fc.yahoo.com", timeout=10).read(1)
    except Exception:
        pass
    if not _crumb:
        try:
            _crumb = _opener.open("https://query1.finance.yahoo.com/v1/test/getcrumb", timeout=10).read().decode()
        except Exception as e:
            print(f"[seed] getcrumb unavailable: {e}", flush=True)
            return None
    url = ("https://query1.finance.yahoo.com/v7/finance/quote?symbols="
           + quote(",".join(symbols)) + "&crumb=" + quote(_crumb))
    try:
        raw = json.loads(_opener.open(url, timeout=20).read())
        if raw.get("quoteResponse", {}).get("result"):
            return raw["quoteResponse"]["result"]
    except Exception as e:
        print(f"[seed] batch quote failed: {e}", flush=True)
        _crumb = None
    return None


def collect_quotes(symbols, group):
    """Batch-first, per-symbol fallback; resumable; returns rows."""
    rows_path = os.path.join(SEED_DIR, f"quotes_{group}.json")
    rows = {}
    try:
        with open(rows_path) as f:
            rows = json.load(f)
    except Exception:
        pass
    pending = [s for s in symbols if s not in rows]
    if not pending:
        return rows
    print(f"[seed] {group}: {len(rows)}/{len(symbols)} collected, {len(pending)} pending", flush=True)

    batch = yahoo_batch_quote(pending)
    if batch:
        for q in batch:
            sym = q.get("symbol")
            rows[sym] = {
                "symbol": sym, "name": q.get("longName") or q.get("shortName"),
                "currency": q.get("currency"), "exchange": q.get("fullExchangeName"),
                "price": q.get("regularMarketPrice"), "previous_close": q.get("previousClose"),
                "open": q.get("regularMarketOpen"), "high": q.get("regularMarketDayHigh"),
                "low": q.get("regularMarketDayLow"), "volume": q.get("regularMarketVolume"),
                "market_cap": q.get("marketCap"),
                "fifty_two_week_high": q.get("fiftyTwoWeekHigh"), "fifty_two_week_low": q.get("fiftyTwoWeekLow"),
                "regular_market_time": q.get("regularMarketTime"),
                "market_state": q.get("marketState"),
            }
        save(f"quotes_{group}", rows)
        mark_state(f"quotes_{group}")
        print(f"[seed] {group}: batch quote filled {len(rows)} symbols", flush=True)
        return rows

    # per-symbol fallback (frugal, spaced, resumable)
    consecutive_429 = 0
    for i, sym in enumerate(pending):
        raw = yahoo_chart(sym)
        obs = parse_chart(raw, sym)
        if obs:
            rows[sym] = obs
            consecutive_429 = 0
        else:
            consecutive_429 += 1
            if consecutive_429 >= 3:
                print(f"[seed] {group}: quota exhausted — stopping this run ({len(rows)}/{len(symbols)} done)", flush=True)
                with open(rows_path, "w") as f:
                    json.dump(rows, f)
                return rows
        with open(rows_path, "w") as f:
            json.dump(rows, f)
        if obs:
            print(f"[seed] {group} {i+1}/{len(pending)} {sym} OK {obs['price']}", flush=True)
        time.sleep(1.6)
    mark_state(f"quotes_{group}")
    return rows


def collect_tsla_series():
    raw = yahoo_chart("TSLA", rng="3mo", interval="1d")
    if raw and raw.get("chart", {}).get("result"):
        res = raw["chart"]["result"][0]
        ts = res.get("timestamp", [])
        q = res.get("indicators", {}).get("quote", [{}])[0]
        candles = []
        for i in range(len(ts)):
            if q.get("close", [None])[i] is None:
                continue
            candles.append([ts[i] * 1000, q["open"][i], q["high"][i], q["low"][i], q["close"][i], q["volume"][i]])
        if len(candles) > 20:
            save("tsla_daily", {"candles": candles})
            mark_state("tsla_daily")
            return True
    return False


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode in ("all", "simple"):
        fetch_fx()
        fetch_cryptocommando()
        fetch_crypto_charts()
    if mode in ("all", "yahoo"):
        st = load_state()
        # priority: indices + TSLA series first, then US top-10, SGX top-10, then the rest
        collect_quotes(YAHOO_AUX, "aux")
        collect_tsla_series()
        us_syms = [s for s, _, _ in US_TOP]
        sgx_syms = [s for s, _, _ in SGX_TOP]
        collect_quotes(us_syms[:10], "us")          # top-10 first pass
        collect_quotes(sgx_syms[:10], "sgx")
        collect_quotes(us_syms, "us")                # complete the rest
        collect_quotes(sgx_syms, "sgx")
    print("[seed] run complete", flush=True)


if __name__ == "__main__":
    main()
