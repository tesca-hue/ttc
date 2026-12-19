"""
TESLA TOKEN CLUB — CENTRAL MARKET DATA SERVICE
==============================================
The single, rate-limit-aware data layer behind every market widget on the
site. Widgets never talk to external providers directly — they all call
the terminal's own API, which is served from this module.

Design rules
------------
* Centralised      — one place decides providers, pacing, caching, honesty.
* Rate-limit-aware — per-provider token-bucket pacing + single-flight
                     (concurrent callers share one in-flight request).
* Cached           — in-memory TTL caches per key; a stale entry is served
                     with an honest `is_stale` / data_mode marker rather
                     than dropped or fabricated.
* Honest fallbacks — every figure is either LIVE, DELAYED (live but not
                     real-time) or REFERENCE (a real, timestamped bundled
                     observation — never an invented number).
* Free sources only — CoinGecko (public, optional demo key), Yahoo Finance
                     (public chart/quote endpoints), ExchangeRate-API.

Terminology used in payloads
----------------------------
data_mode: "live"      — fetched live from the provider (crypto: ~60s cadence)
           "delayed"   — live but exchange-delayed (equities quotes)
           "reference" — validated bundled observation, timestamped, shown
                          only when the live feed cannot be reached
"""

from __future__ import annotations

import asyncio
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx

try:
    from market_seed_data import (  # bundled validated observations
        AUX_SEED, CRYPTO_SEED, FX_SEED, SGX_SEED, TSLA_SERIES_SEED, US_SEED,
    )
except Exception:  # pragma: no cover — module is always bundled
    AUX_SEED, CRYPTO_SEED, FX_SEED, SGX_SEED, TSLA_SERIES_SEED, US_SEED = {}, {}, {}, {}, {}, {}

from landing_seed_data import LANDING_SEED  # validated landing snapshot (Nov 2026)


# ---------------------------------------------------------------------------
# configuration
# ---------------------------------------------------------------------------
def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


COINGECKO_KEY = _env("COINGECKO_DEMO_API_KEY")

TTL_CRYPTO = 60            # seconds for live crypto tables
TTL_EQUITY = 120           # seconds for equity quote caches
TTL_DETAIL = 300           # seconds for per-symbol chart series
TTL_SNAPSHOT = 3600        # landing snapshot refresh cadence

YAHOO_MIN_INTERVAL = 1.25  # min seconds between Yahoo requests
YAHOO_SWEEP_COOLDOWN = 1800  # min seconds between full universe sweeps
SWEEP_BATCH = 8            # symbols refreshed per sweep step (round-robin chunks)

YAHOO_BASE = "https://query1.finance.yahoo.com"
COINGECKO_BASE = "https://api.coingecko.com/api/v3"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36"

# per-category display facts
MARKET_META = {
    "crypto": {
        "title": "Digital Asset Markets",
        "universe_label": "TOP 50 CRYPTOCURRENCIES BY MARKET CAPITALISATION",
        "delay_label": "REAL-TIME · ~60s UPDATE CADENCE",
        "source": "CoinGecko",
        "attribution": "CoinGecko public API — indicative prices, updated continuously.",
        "currency": "USD",
        "market_hours": "24 / 7",
    },
    "us": {
        "title": "US Equity Markets",
        "universe_label": "TOP 50 US-LISTED COMPANIES BY MARKET CAPITALISATION",
        "delay_label": "DELAYED · UP TO 15 MIN",
        "source": "Yahoo Finance",
        "attribution": "Yahoo Finance public data — exchange-delayed consolidated quotes. Universe: US-domiciled operating companies on NYSE / NASDAQ, ETFs and funds excluded.",
        "currency": "USD",
        "market_hours": "NYSE + NASDAQ SESSIONS",
    },
    "sgx": {
        "title": "Singapore Equity Markets",
        "universe_label": "TOP 50 SGX-LISTED EQUITIES BY MARKET CAPITALISATION",
        "delay_label": "DELAYED · UP TO 20 MIN",
        "source": "Yahoo Finance",
        "attribution": "Yahoo Finance public data — SGX quotes, exchange-delayed. Universe: equities and trusts listed on Singapore Exchange, ranked by reference market capitalisation. Jardine-group listings quote in USD; universe market caps are restated in SGD.",
        "currency": "SGD",
        "market_hours": "SGX MAIN + SGX SESSIONS",
    },
}

CATEGORIES = ("crypto", "us", "sgx")


# ---------------------------------------------------------------------------
# instrument universes (curated, with verified reference market caps)
# Reference caps: companiesmarketcap.com ranking observed 19 Dec 2026 — used
# for ordering and as the labelled REFERENCE fallback, never as live data.
# ---------------------------------------------------------------------------
US_TOP: List[Dict[str, Any]] = [
    {"rank": 1, "symbol": "AAPL", "name": "Apple", "sector": "Technology", "ref_cap": 4913000000000},
    {"rank": 2, "symbol": "GOOGL", "name": "Alphabet", "sector": "Technology", "ref_cap": 3409000000000},
    {"rank": 3, "symbol": "MSFT", "name": "Microsoft", "sector": "Technology", "ref_cap": 3344000000000},
    {"rank": 4, "symbol": "NVDA", "name": "NVIDIA", "sector": "Technology", "ref_cap": 3315000000000},
    {"rank": 5, "symbol": "AMZN", "name": "Amazon", "sector": "Consumer Discretionary", "ref_cap": 2876000000000},
    {"rank": 6, "symbol": "AVGO", "name": "Broadcom", "sector": "Technology", "ref_cap": 1872000000000},
    {"rank": 7, "symbol": "META", "name": "Meta Platforms", "sector": "Technology", "ref_cap": 1821000000000},
    {"rank": 8, "symbol": "TSLA", "name": "Tesla", "sector": "Consumer Discretionary", "ref_cap": 1546000000000},
    {"rank": 9, "symbol": "BRK-B", "name": "Berkshire Hathaway", "sector": "Financials", "ref_cap": 1225000000000},
    {"rank": 10, "symbol": "LLY", "name": "Eli Lilly", "sector": "Healthcare", "ref_cap": 1171000000000},
    {"rank": 11, "symbol": "WMT", "name": "Walmart", "sector": "Consumer Staples", "ref_cap": 969930000000},
    {"rank": 12, "symbol": "MU", "name": "Micron Technology", "sector": "Technology", "ref_cap": 893840000000},
    {"rank": 13, "symbol": "AMD", "name": "Advanced Micro Devices", "sector": "Technology", "ref_cap": 841860000000},
    {"rank": 14, "symbol": "JPM", "name": "JPMorgan Chase", "sector": "Financials", "ref_cap": 812820000000},
    {"rank": 15, "symbol": "V", "name": "Visa", "sector": "Financials", "ref_cap": 804150000000},
    {"rank": 16, "symbol": "XOM", "name": "Exxon Mobil", "sector": "Energy", "ref_cap": 628360000000},
    {"rank": 17, "symbol": "JNJ", "name": "Johnson & Johnson", "sector": "Healthcare", "ref_cap": 613740000000},
    {"rank": 18, "symbol": "MA", "name": "Mastercard", "sector": "Financials", "ref_cap": 575450000000},
    {"rank": 19, "symbol": "CSCO", "name": "Cisco Systems", "sector": "Technology", "ref_cap": 520120000000},
    {"rank": 20, "symbol": "ABBV", "name": "AbbVie", "sector": "Healthcare", "ref_cap": 508370000000},
    {"rank": 21, "symbol": "PLTR", "name": "Palantir Technologies", "sector": "Technology", "ref_cap": 493990000000},
    {"rank": 22, "symbol": "COST", "name": "Costco", "sector": "Consumer Staples", "ref_cap": 462160000000},
    {"rank": 23, "symbol": "PG", "name": "Procter & Gamble", "sector": "Consumer Staples", "ref_cap": 405720000000},
    {"rank": 24, "symbol": "PANW", "name": "Palo Alto Networks", "sector": "Technology", "ref_cap": 405670000000},
    {"rank": 25, "symbol": "KO", "name": "Coca-Cola", "sector": "Consumer Staples", "ref_cap": 405060000000},
    {"rank": 26, "symbol": "CVX", "name": "Chevron", "sector": "Energy", "ref_cap": 390730000000},
    {"rank": 27, "symbol": "ORCL", "name": "Oracle", "sector": "Technology", "ref_cap": 379770000000},
    {"rank": 28, "symbol": "GE", "name": "GE Aerospace", "sector": "Industrials", "ref_cap": 348730000000},
    {"rank": 29, "symbol": "MRK", "name": "Merck", "sector": "Healthcare", "ref_cap": 339520000000},
    {"rank": 30, "symbol": "HD", "name": "Home Depot", "sector": "Consumer Discretionary", "ref_cap": 333350000000},
    {"rank": 31, "symbol": "BAC", "name": "Bank of America", "sector": "Financials", "ref_cap": 323430000000},
    {"rank": 32, "symbol": "UNH", "name": "UnitedHealth", "sector": "Healthcare", "ref_cap": 314360000000},
    {"rank": 33, "symbol": "INTC", "name": "Intel", "sector": "Technology", "ref_cap": 306410000000},
    {"rank": 34, "symbol": "ANET", "name": "Arista Networks", "sector": "Technology", "ref_cap": 285010000000},
    {"rank": 35, "symbol": "PM", "name": "Philip Morris International", "sector": "Consumer Staples", "ref_cap": 284890000000},
    {"rank": 36, "symbol": "RTX", "name": "RTX", "sector": "Industrials", "ref_cap": 273110000000},
    {"rank": 37, "symbol": "TXN", "name": "Texas Instruments", "sector": "Technology", "ref_cap": 269280000000},
    {"rank": 38, "symbol": "TMO", "name": "Thermo Fisher Scientific", "sector": "Healthcare", "ref_cap": 266900000000},
    {"rank": 39, "symbol": "CRWD", "name": "CrowdStrike", "sector": "Technology", "ref_cap": 266480000000},
    {"rank": 40, "symbol": "IBM", "name": "IBM", "sector": "Technology", "ref_cap": 266200000000},
    {"rank": 41, "symbol": "MS", "name": "Morgan Stanley", "sector": "Financials", "ref_cap": 265320000000},
    {"rank": 42, "symbol": "CAT", "name": "Caterpillar", "sector": "Industrials", "ref_cap": 263040000000},
    {"rank": 43, "symbol": "AMGN", "name": "Amgen", "sector": "Healthcare", "ref_cap": 258450000000},
    {"rank": 44, "symbol": "NFLX", "name": "Netflix", "sector": "Communication Services", "ref_cap": 255180000000},
    {"rank": 45, "symbol": "AMAT", "name": "Applied Materials", "sector": "Technology", "ref_cap": 252090000000},
    {"rank": 46, "symbol": "LRCX", "name": "Lam Research", "sector": "Technology", "ref_cap": 242670000000},
    {"rank": 47, "symbol": "GS", "name": "Goldman Sachs", "sector": "Financials", "ref_cap": 238380000000},
    {"rank": 48, "symbol": "WFC", "name": "Wells Fargo", "sector": "Financials", "ref_cap": 236660000000},
    {"rank": 49, "symbol": "DIS", "name": "Walt Disney", "sector": "Communication Services", "ref_cap": 221220000000},
    {"rank": 50, "symbol": "DELL", "name": "Dell Technologies", "sector": "Technology", "ref_cap": 219530000000},
]

SGX_TOP: List[Dict[str, Any]] = [
    {"rank": 1, "symbol": "D05.SI", "name": "DBS Group Holdings", "sector": "Banking", "ref_cap": 129420000000},
    {"rank": 2, "symbol": "O39.SI", "name": "Oversea-Chinese Banking Corp", "sector": "Banking", "ref_cap": 83910000000},
    {"rank": 3, "symbol": "Z74.SI", "name": "Singtel", "sector": "Telecommunications", "ref_cap": 52420000000},
    {"rank": 4, "symbol": "U11.SI", "name": "United Overseas Bank", "sector": "Banking", "ref_cap": 42330000000},
    {"rank": 5, "symbol": "S63.SI", "name": "ST Engineering", "sector": "Industrials", "ref_cap": 21430000000},
    {"rank": 6, "symbol": "S68.SI", "name": "Singapore Exchange", "sector": "Financials", "ref_cap": 16450000000},
    {"rank": 7, "symbol": "C6L.SI", "name": "Singapore Airlines", "sector": "Transport", "ref_cap": 16310000000},
    {"rank": 8, "symbol": "F34.SI", "name": "Wilmar International", "sector": "Consumer Staples", "ref_cap": 13560000000},
    {"rank": 9, "symbol": "C38U.SI", "name": "CapitaLand Integrated Commercial Trust", "sector": "REIT", "ref_cap": 13310000000},
    {"rank": 10, "symbol": "Y92.SI", "name": "Thai Beverage", "sector": "Consumer Staples", "ref_cap": 13000000000},
    {"rank": 11, "symbol": "BN4.SI", "name": "Keppel", "sector": "Industrials", "ref_cap": 11660000000},
    {"rank": 12, "symbol": "J36.SI", "name": "Jardine Matheson Holdings", "sector": "Conglomerate", "ref_cap": 10000000000},
    {"rank": 13, "symbol": "U96.SI", "name": "Sembcorp Industries", "sector": "Industrials", "ref_cap": 8670000000},
    {"rank": 14, "symbol": "BS6.SI", "name": "Yangzijiang Shipbuilding", "sector": "Industrials", "ref_cap": 8000000000},
    {"rank": 15, "symbol": "9CI.SI", "name": "CapitaLand Investment", "sector": "Real Estate", "ref_cap": 8390000000},
    {"rank": 16, "symbol": "A17U.SI", "name": "CapitaLand Ascendas REIT", "sector": "REIT", "ref_cap": 8130000000},
    {"rank": 17, "symbol": "C07.SI", "name": "Jardine Cycle & Carriage", "sector": "Conglomerate", "ref_cap": 7620000000},
    {"rank": 18, "symbol": "G13.SI", "name": "Genting Singapore", "sector": "Consumer Discretionary", "ref_cap": 4950000000},
    {"rank": 19, "symbol": "N2IU.SI", "name": "Mapletree Pan Asia Commercial Trust", "sector": "REIT", "ref_cap": 4540000000},
    {"rank": 20, "symbol": "U14.SI", "name": "UOL Group", "sector": "Real Estate", "ref_cap": 4480000000},
    {"rank": 21, "symbol": "C09.SI", "name": "City Developments", "sector": "Real Estate", "ref_cap": 4200000000},
    {"rank": 22, "symbol": "S58.SI", "name": "SATS", "sector": "Transport", "ref_cap": 4020000000},
    {"rank": 23, "symbol": "M44U.SI", "name": "Mapletree Logistics Trust", "sector": "REIT", "ref_cap": 3930000000},
    {"rank": 24, "symbol": "ME8U.SI", "name": "Mapletree Industrial Trust", "sector": "REIT", "ref_cap": 3570000000},
    {"rank": 25, "symbol": "D01.SI", "name": "DFI Retail Group", "sector": "Consumer Staples", "ref_cap": 3000000000},
    {"rank": 26, "symbol": "5E2.SI", "name": "Seatrium", "sector": "Industrials", "ref_cap": 3400000000},
    {"rank": 27, "symbol": "41B.SI", "name": "Keppel Infrastructure Trust", "sector": "Infrastructure Trust", "ref_cap": 3300000000},
    {"rank": 28, "symbol": "V03.SI", "name": "Venture Corporation", "sector": "Technology", "ref_cap": 3120000000},
    {"rank": 29, "symbol": "K71U.SI", "name": "Keppel REIT", "sector": "REIT", "ref_cap": 3080000000},
    {"rank": 30, "symbol": "T82U.SI", "name": "Suntec REIT", "sector": "REIT", "ref_cap": 2810000000},
    {"rank": 31, "symbol": "CJLU.SI", "name": "NetLink NBN Trust", "sector": "Infrastructure Trust", "ref_cap": 2750000000},
    {"rank": 32, "symbol": "U06.SI", "name": "Singapore Land Group", "sector": "Real Estate", "ref_cap": 2670000000},
    {"rank": 33, "symbol": "HMN.SI", "name": "CapitaLand Ascott Trust", "sector": "REIT", "ref_cap": 2400000000},
    {"rank": 34, "symbol": "S59.SI", "name": "SIA Engineering", "sector": "Transport", "ref_cap": 2360000000},
    {"rank": 35, "symbol": "OV8.SI", "name": "Sheng Siong Group", "sector": "Consumer Staples", "ref_cap": 2350000000},
    {"rank": 36, "symbol": "BUOU.SI", "name": "Frasers Logistics & Commercial Trust", "sector": "REIT", "ref_cap": 2270000000},
    {"rank": 37, "symbol": "E5H.SI", "name": "Golden Agri-Resources", "sector": "Consumer Staples", "ref_cap": 2230000000},
    {"rank": 38, "symbol": "VC2.SI", "name": "Olam Group", "sector": "Consumer Staples", "ref_cap": 2220000000},
    {"rank": 39, "symbol": "H02.SI", "name": "Haw Par Corporation", "sector": "Conglomerate", "ref_cap": 2070000000},
    {"rank": 40, "symbol": "J69U.SI", "name": "Frasers Centrepoint Trust", "sector": "REIT", "ref_cap": 1900000000},
    {"rank": 41, "symbol": "H15.SI", "name": "Hotel Properties", "sector": "Real Estate", "ref_cap": 2030000000},
    {"rank": 42, "symbol": "C52.SI", "name": "ComfortDelGro", "sector": "Transport", "ref_cap": 1990000000},
    {"rank": 43, "symbol": "NS8U.SI", "name": "Hutchison Port Holdings Trust", "sector": "Infrastructure Trust", "ref_cap": 1820000000},
    {"rank": 44, "symbol": "AIY.SI", "name": "iFAST Corporation", "sector": "Financials", "ref_cap": 1660000000},
    {"rank": 45, "symbol": "C2PU.SI", "name": "Parkway Life REIT", "sector": "REIT", "ref_cap": 1300000000},
    {"rank": 46, "symbol": "AU8U.SI", "name": "CapitaLand China Trust", "sector": "REIT", "ref_cap": 1200000000},
    {"rank": 47, "symbol": "P15.SI", "name": "Pacific Century Regional Developments", "sector": "Conglomerate", "ref_cap": 940000000},
    {"rank": 48, "symbol": "AP4.SI", "name": "Riverstone Holdings", "sector": "Healthcare", "ref_cap": 810000000},
    {"rank": 49, "symbol": "Z25.SI", "name": "Yanlord Land", "sector": "Real Estate", "ref_cap": 550000000},
    {"rank": 50, "symbol": "S08.SI", "name": "Singapore Post", "sector": "Transport", "ref_cap": 460000000},
]

SGX_USD_QUOTED = {"J36.SI", "D01.SI"}  # Jardine-group listings quote in USD on SGX

US_SECTOR_FILTERS = ["Technology", "Financials", "Healthcare", "Consumer Discretionary", "Consumer Staples", "Energy", "Industrials", "Communication Services"]
SGX_SECTOR_FILTERS = ["Banking", "Technology", "Financials", "Industrials", "REIT", "Real Estate", "Consumer Staples", "Conglomerate", "Transport", "Infrastructure Trust", "Telecommunications", "Consumer Discretionary", "Healthcare"]

# The SGX reference caps were observed in USD (companiesmarketcap ranking, 19 Dec 2026);
# they are restated into SGD at the bundled observed USD/SGD reference rate so the
# whole SGX column — prices, live caps and reference caps — is one currency.
try:
    import market_seed_data as _msd
    _FX_USD_SGD = float((_msd.FX_SEED or {}).get("sgd") or 1.301914)
except Exception:
    _FX_USD_SGD = 1.301914


# ---------------------------------------------------------------------------
# small utilities
# ---------------------------------------------------------------------------
def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    return dt.isoformat().replace("+00:00", "Z")


def _ts_to_iso(ts: Optional[int]) -> Optional[str]:
    if not ts:
        return None
    try:
        return iso(datetime.fromtimestamp(int(ts), timezone.utc))
    except Exception:
        return None


class _Cache:
    """Tiny TTL cache with stale-read support (stale entries kept + flagged)."""

    def __init__(self) -> None:
        self._store: Dict[str, Dict[str, Any]] = {}
        self._locks: Dict[str, asyncio.Lock] = {}

    def lock(self, key: str) -> asyncio.Lock:
        if key not in self._locks:
            self._locks[key] = asyncio.Lock()
        return self._locks[key]

    def get(self, key: str, max_age: Optional[int] = None) -> Tuple[Optional[Any], bool]:
        """Returns (value, is_stale). Stale values are still returned when present."""
        rec = self._store.get(key)
        if not rec:
            return None, False
        age = time.time() - rec["t"]
        if max_age is not None and age <= max_age:
            return rec["v"], False
        return rec["v"], True

    def peek_fresh(self, key: str, max_age: int) -> Optional[Any]:
        rec = self._store.get(key)
        if rec and time.time() - rec["t"] <= max_age:
            return rec["v"]
        return None

    def set(self, key: str, value: Any) -> None:
        self._store[key] = {"v": value, "t": time.time()}


CACHE = _Cache()


class _Pacer:
    """Token-bucket-ish minimum interval pacer for a rate-limited provider."""

    def __init__(self, min_interval: float, window: float = 300.0, max_calls: int = 120) -> None:
        self.min_interval = min_interval
        self.window = window
        self.max_calls = max_calls
        self._last = 0.0
        self._call_times: List[float] = []
        self._lock = asyncio.Lock()

    async def acquire(self) -> bool:
        async with self._lock:
            now = time.time()
            self._call_times = [t for t in self._call_times if now - t < self.window]
            if len(self._call_times) >= self.max_calls:
                return False
            wait = self._last + self.min_interval - now
            if wait > 0:
                await asyncio.sleep(wait)
            now = time.time()
            self._last = now
            self._call_times.append(now)
            return True


YAHOO_PACER = _Pacer(YAHOO_MIN_INTERVAL, 300.0, 100)
COINGECKO_PACER = _Pacer(1.0, 60.0, 20)

_client: Optional[httpx.AsyncClient] = None

# Yahoo Finance blocks the plain Python TLS fingerprint on some networks with
# 403/429 responses while answering identical requests from a Chrome-shaped
# TLS stack. When the optional curl_cffi transport is installed, blocked or
# unreachable Yahoo calls are retried once through a Chrome-impersonating
# session; without it the service keeps its honest fast-fail behaviour.
try:
    from curl_cffi import requests as _curl_requests  # type: ignore
    _curl_session: Optional[Any] = None
except Exception:  # pragma: no cover - optional dependency
    _curl_requests = None
    _curl_session = None

_YAHOO_HOSTS = ("query1.finance.yahoo.com", "query2.finance.yahoo.com", "fc.yahoo.com")
_TV_HOSTS = ("scanner.tradingview.com",)


def _is_yahoo(url: str) -> bool:
    return any(h in url for h in _YAHOO_HOSTS)


def _http() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(timeout=15.0, headers={"User-Agent": UA, "Accept": "application/json"}, follow_redirects=True)
    return _client


async def _get(url: str, params: Optional[Dict[str, Any]] = None, headers: Optional[Dict[str, str]] = None) -> Optional[httpx.Response]:
    if _is_yahoo(url) and _curl_requests is not None:
        # Yahoo blocks the plain Python TLS fingerprint on some networks
        # (403/429 to identical requests that a Chrome-shaped stack gets).
        # Going straight to the Chrome-impersonating transport both fixes
        # that and halves the request volume — no doomed plain attempt.
        global _curl_session
        try:
            if _curl_session is None:
                _curl_session = _curl_requests.AsyncSession(impersonate="chrome", timeout=15)
            h = dict(headers or {})
            h.setdefault("User-Agent", UA)
            h.setdefault("Accept", "application/json")
            return await _curl_session.get(url, params=params, headers=h)  # type: ignore[return-value]
        except Exception:
            return None
    try:
        return await _http().get(url, params=params, headers=headers)
    except httpx.HTTPError:
        return None


async def _post_json(url: str, payload: Dict[str, Any]) -> Optional[httpx.Response]:
    """POST JSON with the same transport rule as _get: TradingView's CloudFront
    (like Yahoo) rejects the plain Python TLS fingerprint on some networks, so
    the Chrome-impersonating transport is used whenever it is available."""
    global _curl_session
    headers = {"User-Agent": UA, "Accept": "application/json"}
    if _curl_requests is not None and any(h in url for h in _TV_HOSTS):
        try:
            if _curl_session is None:
                _curl_session = _curl_requests.AsyncSession(impersonate="chrome", timeout=15)
            return await _curl_session.post(url, json=payload, headers=headers)  # type: ignore[return-value]
        except Exception:
            return None
    try:
        return await _http().post(url, json=payload, headers=headers)
    except httpx.HTTPError:
        return None


async def _aclose_http() -> None:
    global _client, _curl_session
    try:
        if _client is not None and not _client.is_closed:
            await _client.aclose()
    except Exception:
        pass
    _client = None
    try:
        if _curl_session is not None:
            await _curl_session.close()
    except Exception:
        pass
    _curl_session = None


# ---------------------------------------------------------------------------
# provider: Yahoo Finance (public endpoints, paced)
# ---------------------------------------------------------------------------
class YahooProvider:
    """Quote + chart access. Batch quote (cookie+crumb) is one request for the
    whole universe and includes market caps; the per-symbol chart endpoint is
    the keyless fallback and also serves the detail charts.

    Every call is fast-fail: after two consecutive failures the provider
    enters a cooldown window during which calls return None immediately, so
    request handlers never hang on an exhausted quota. Inline calls use a
    single attempt; background sweeps may retry more patiently. Chart
    fetches keep a separate, shorter cooldown — a user explicitly asked
    for the chart, so a brief Yahoo burst-throttle should not lock the
    candlestick terminal for ten minutes."""

    COOLDOWN_S = 600.0
    CHART_COOLDOWN_S = 90.0

    def __init__(self) -> None:
        self._cookies: Dict[str, str] = {}
        self._crumb: Optional[str] = None
        self._fails = 0
        self._cooldown_until = 0.0
        self._chart_fails = 0
        self._chart_cooldown_until = 0.0

    def _in_cooldown(self) -> bool:
        return time.time() < self._cooldown_until

    def _note_fail(self) -> None:
        self._fails += 1
        if self._fails >= 2:
            self._cooldown_until = time.time() + self.COOLDOWN_S

    def _note_ok(self) -> None:
        self._fails = 0
        self._cooldown_until = 0.0

    def _in_chart_cooldown(self) -> bool:
        return time.time() < self._chart_cooldown_until

    def _note_chart_fail(self) -> None:
        self._chart_fails += 1
        if self._chart_fails >= 3:
            self._chart_cooldown_until = time.time() + self.CHART_COOLDOWN_S

    def _note_chart_ok(self) -> None:
        self._chart_fails = 0
        self._chart_cooldown_until = 0.0

    async def _ensure_crumb(self) -> Optional[str]:
        if self._crumb:
            return self._crumb
        client = _http()
        try:
            await asyncio.wait_for(client.get("https://fc.yahoo.com", timeout=8), 8)
        except (httpx.HTTPError, asyncio.TimeoutError):
            pass
        try:
            r = await asyncio.wait_for(_get(f"{YAHOO_BASE}/v1/test/getcrumb"), 8)
            if r is not None and r.status_code == 200 and r.text.strip():
                self._crumb = r.text.strip()
                return self._crumb
        except asyncio.TimeoutError:
            pass
        return None

    async def _invalidate_crumb(self) -> None:
        self._crumb = None
        self._note_fail()

    async def batch_quotes(self, symbols: List[str]) -> Optional[Dict[str, Dict[str, Any]]]:
        """One request for up to all symbols. Returns {symbol: quote} or None."""
        if self._in_cooldown():
            return None
        if not await YAHOO_PACER.acquire():
            return None
        crumb = await self._ensure_crumb()
        if not crumb:
            self._note_fail()
            return None
        r = await _get(
            f"{YAHOO_BASE}/v7/finance/quote",
            params={"symbols": ",".join(symbols), "crumb": crumb},
        )
        if r is None or r.status_code != 200:
            await self._invalidate_crumb()
            return None
        try:
            rows = r.json().get("quoteResponse", {}).get("result") or []
        except ValueError:
            self._note_fail()
            return None
        out: Dict[str, Dict[str, Any]] = {}
        for q in rows:
            if q.get("regularMarketPrice") is None:
                continue
            out[str(q.get("symbol"))] = q
        if out:
            self._note_ok()
            return out
        self._note_fail()
        return None

    async def chart(self, symbol: str, rng: str = "1d", interval: str = "1d", tries: int = 1) -> Optional[Dict[str, Any]]:
        """Raw chart response for one symbol (paced, fast-fail, cooldown-aware).
        Yahoo occasionally answers 200 with a literal `null` body (an edge
        throttle artefact) — that is treated as a retryable failure, never
        as a valid empty chart."""
        if self._in_cooldown() or self._in_chart_cooldown():
            return None
        attempts = max(1, tries)
        for attempt in range(attempts):
            if not await YAHOO_PACER.acquire():
                return None
            try:
                r = await asyncio.wait_for(
                    _get(f"{YAHOO_BASE}/v8/finance/chart/{symbol}",
                         params={"range": rng, "interval": interval}), 12)
            except asyncio.TimeoutError:
                r = None
            if r is None:
                self._note_chart_fail()
                return None
            if r.status_code == 200:
                try:
                    body = r.json()
                except ValueError:
                    body = None
                if body:  # a `null` body is a throttle artefact, not data
                    self._note_ok()
                    self._note_chart_ok()
                    return body
            elif r.status_code not in (429, 503):
                self._note_chart_fail()
                return None
            if attempt < attempts - 1:
                await asyncio.sleep(6)
                continue
            self._note_chart_fail()
            return None
        return None

    @staticmethod
    def quote_from_chart(raw: Optional[Dict[str, Any]], symbol: str) -> Optional[Dict[str, Any]]:
        """Compact validated quote from a chart response."""
        try:
            res = (raw or {}).get("chart", {}).get("result") or [None]
            if not res[0]:
                return None
            m = res[0].get("meta", {})
            price = m.get("regularMarketPrice")
            prev = m.get("previousClose", m.get("chartPreviousClose"))
            if price is None or prev is None:
                return None
            o = h = low = v = None
            try:
                q = res[0]["indicators"]["quote"][0]
                for i in range(len(q.get("close", [])) - 1, -1, -1):
                    if q["close"][i] is not None:
                        o, h, low, v = q["open"][i], q["high"][i], q["low"][i], q["volume"][i]
                        break
            except Exception:
                pass
            return {
                "symbol": m.get("symbol", symbol),
                "name": m.get("longName") or m.get("shortName"),
                "currency": m.get("currency"),
                "exchange": m.get("fullExchangeName") or m.get("exchangeName"),
                "price": float(price),
                "previous_close": float(prev),
                "open": o, "high": h, "low": low,
                "volume": (int(v) if v is not None else None),
                "market_state": m.get("marketState") if "marketState" in m else None,
                "regular_market_time": m.get("regularMarketTime"),
                "week52_high": m.get("fiftyTwoWeekHigh"),
                "week52_low": m.get("fiftyTwoWeekLow"),
            }
        except Exception:
            return None

    @staticmethod
    def series_from_chart(raw: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Close/OHLC series from a chart response -> list of {t,o,h,l,c,v}."""
        try:
            res = (raw or {}).get("chart", {}).get("result") or [None]
            if not res[0]:
                return []
            ts = res[0].get("timestamp") or []
            q = res[0].get("indicators", {}).get("quote", [{}])[0]
            out = []
            for i in range(len(ts)):
                c = (q.get("close") or [None])[i] if i < len(q.get("close", [])) else None
                if c is None:
                    continue
                out.append({
                    "t": ts[i],
                    "o": (q.get("open") or [None])[i] if i < len(q.get("open", [])) else None,
                    "h": (q.get("high") or [None])[i] if i < len(q.get("high", [])) else None,
                    "l": (q.get("low") or [None])[i] if i < len(q.get("low", [])) else None,
                    "c": float(c),
                    "v": (q.get("volume") or [None])[i] if i < len(q.get("volume", [])) else None,
                })
            return out
        except Exception:
            return []


YAHOO = YahooProvider()


# ---------------------------------------------------------------------------
# provider: TradingView screener feed (keyless fallback for US + SGX quotes)
# ---------------------------------------------------------------------------
class TradingViewProvider:
    """Keyless fallback for the equity universes when Yahoo's quote feed is
    unreachable (TLS-fingerprint blocks, exhausted quota, geo-restrictions).

    One screener request per market covers the whole curated universe and
    carries price, day change, volume and market capitalisation. The endpoint
    is the same public feed that powers TradingView's own screeners, so it
    pairs naturally with the hosted chart widget already embedded in the
    terminal — and it answers on networks where Yahoo refuses the server.

    Rows are re-keyed onto the universe's own symbols and shaped like Yahoo
    batch quotes, so the rest of the service (overlay, caching, honesty
    labels) is unchanged. As with every provider: paced, single-purpose,
    fast-fail with a cooldown.
    """

    COOLDOWN_S = 600.0
    BASE = "https://scanner.tradingview.com"
    SCAN_MARKET = {"us": "america", "sgx": "singapore"}
    # a cap-ranked scan deep enough to contain the whole curated universe
    SCAN_RANGE = {"us": (0, 250), "sgx": (0, 150)}
    COLUMNS = ("name", "description", "close", "change_abs", "open", "high",
               "low", "volume", "market_cap_basic",
               "price_52_week_high", "price_52_week_low")

    def __init__(self) -> None:
        self._fails = 0
        self._cooldown_until = 0.0

    def _in_cooldown(self) -> bool:
        return time.time() < self._cooldown_until

    def _note_fail(self) -> None:
        self._fails += 1
        if self._fails >= 2:
            self._cooldown_until = time.time() + self.COOLDOWN_S

    def _note_ok(self) -> None:
        self._fails = 0
        self._cooldown_until = 0.0

    # -- symbol normalisation: universe (Yahoo) <-> screener (TradingView) --
    @staticmethod
    def _universe_key(symbol: str) -> str:
        """AAPL -> aapl · D05.SI -> d05 · BRK-B -> brk-b"""
        s = symbol.strip().upper()
        if s.endswith(".SI"):
            s = s[:-3]
        return s

    @staticmethod
    def _screener_key(screener_symbol: str) -> str:
        """NASDAQ:AAPL -> aapl · SGX:D05 -> d05 · NYSE:BRK.B -> brk-b"""
        s = screener_symbol.strip().upper()
        if ":" in s:
            s = s.split(":", 1)[1]
        return s.replace(".", "-")

    @staticmethod
    def _quote_from_row(row: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Screener row -> a Yahoo-batch-quote-shaped dict, or None.

        A row is only accepted when both the last price and the absolute day
        change are present, so the overlay can recompute an honest change
        percentage from the provider's own previous close."""
        try:
            d = row.get("d") or []
            if len(d) < len(TradingViewProvider.COLUMNS):
                return None
            (name, _desc, close, change_abs, o, h, low, v,
             mcap, w52h, w52l) = d[:len(TradingViewProvider.COLUMNS)]
            if close is None or change_abs is None:
                return None
            prev = float(close) - float(change_abs)
            if prev <= 0:
                return None
            q: Dict[str, Any] = {
                "symbol": row.get("s"),
                "regularMarketPrice": float(close),
                "previousClose": round(prev, 6),
            }
            if o is not None:
                q["regularMarketOpen"] = float(o)
            if h is not None:
                q["regularMarketDayHigh"] = float(h)
            if low is not None:
                q["regularMarketDayLow"] = float(low)
            if v is not None:
                q["regularMarketVolume"] = int(v)
            if mcap is not None:
                q["marketCap"] = float(mcap)
            if w52h is not None:
                q["fiftyTwoWeekHigh"] = float(w52h)
            if w52l is not None:
                q["fiftyTwoWeekLow"] = float(w52l)
            if name:
                q["shortName"] = str(name)
            return q
        except Exception:
            return None

    async def screener_quotes(self, market: str) -> Optional[Dict[str, Dict[str, Any]]]:
        """One screener scan for a market -> {universe_symbol: quote} or None.

        Only instruments that actually belong to the curated universe are
        returned; the screener's own ranking is ignored in favour of the
        terminal's reference ordering."""
        if market not in self.SCAN_MARKET or self._in_cooldown():
            return None
        universe = US_TOP if market == "us" else SGX_TOP
        wanted = {self._universe_key(i["symbol"]): i["symbol"] for i in universe}
        rng = self.SCAN_RANGE[market]
        payload = {
            "filter": [],
            "options": {"lang": "en"},
            "markets": [self.SCAN_MARKET[market]],
            "symbols": {"query": {"types": []}, "tickers": []},
            "columns": list(self.COLUMNS),
            "sort": {"sortBy": "market_cap_basic", "sortOrder": "desc"},
            "range": [rng[0], rng[1]],
        }
        try:
            r = await asyncio.wait_for(
                _post_json(f"{self.BASE}/{self.SCAN_MARKET[market]}/scan", payload), 12)
        except asyncio.TimeoutError:
            r = None
        if r is None or r.status_code != 200:
            self._note_fail()
            return None
        try:
            rows = (r.json() or {}).get("data") or []
        except ValueError:
            self._note_fail()
            return None
        out: Dict[str, Dict[str, Any]] = {}
        for row in rows:
            key = self._screener_key(str(row.get("s", "")))
            if key not in wanted:
                continue
            q = self._quote_from_row(row)
            if q:
                q["symbol"] = wanted[key]
                out[wanted[key]] = q
        if not out:
            self._note_fail()
            return None
        self._note_ok()
        return out


TRADINGVIEW = TradingViewProvider()


# ---------------------------------------------------------------------------
# provider: CoinGecko (public, optional demo key)
# ---------------------------------------------------------------------------
class CoinGeckoProvider:
    """CoinGecko public API with a fast-fail cooldown: one failure puts the
    provider on a short cooldown so request paths never wait through long
    retry backoffs. Background refreshes lift the cooldown after 120s."""

    COOLDOWN_S = 120.0

    def __init__(self) -> None:
        self._cooldown_until = 0.0

    def _in_cooldown(self) -> bool:
        return time.time() < self._cooldown_until

    def _note_fail(self) -> None:
        self._cooldown_until = time.time() + self.COOLDOWN_S

    def _note_ok(self) -> None:
        self._cooldown_until = 0.0

    async def _get(self, path: str, params: Dict[str, Any]) -> Optional[httpx.Response]:
        if self._in_cooldown():
            return None
        headers = {"x-cg-demo-api-key": COINGECKO_KEY} if COINGECKO_KEY else None
        for attempt in range(2):
            if not await COINGECKO_PACER.acquire():
                return None
            try:
                r = await asyncio.wait_for(_get(f"{COINGECKO_BASE}{path}", params=params, headers=headers), 12)
            except asyncio.TimeoutError:
                r = None
            if r is None:
                self._note_fail()
                return None
            if r.status_code not in (429, 503):
                if r.status_code == 200:
                    self._note_ok()
                return r
            if attempt == 0:
                await asyncio.sleep(3)
        self._note_fail()
        return None

    async def markets(self, per_page: int = 50, sparkline: bool = True) -> Optional[List[Dict[str, Any]]]:
        r = await self._get("/coins/markets", {
            "vs_currency": "usd", "order": "market_cap_desc", "per_page": per_page,
            "page": 1, "sparkline": str(sparkline).lower(), "price_change_percentage": "24h",
        })
        if r is None or r.status_code != 200:
            return None
        try:
            data = r.json()
            return data if isinstance(data, list) and data else None
        except ValueError:
            return None

    async def global_totals(self) -> Optional[Dict[str, Any]]:
        r = await self._get("/global", {})
        if r is None or r.status_code != 200:
            return None
        try:
            return r.json().get("data")
        except ValueError:
            return None

    async def ohlc(self, coin: str, days: int) -> Optional[List[List[float]]]:
        r = await self._get(f"/coins/{coin}/ohlc", {"vs_currency": "usd", "days": days})
        if r is None or r.status_code != 200:
            return None
        try:
            return r.json()
        except ValueError:
            return None


COINGECKO = CoinGeckoProvider()


# ---------------------------------------------------------------------------
# provider: ExchangeRate-API (keyless FX)
# ---------------------------------------------------------------------------
async def fx_usd_rates() -> Optional[Dict[str, Any]]:
    r = await _get("https://open.er-api.com/v6/latest/USD")
    if r is None or r.status_code != 200:
        return None
    try:
        raw = r.json()
        if raw.get("result") != "success":
            return None
        rates = raw.get("rates", {})
        if not rates.get("INR") or not rates.get("SGD"):
            return None
        as_of = None
        try:
            from datetime import datetime as _dt
            as_of = _dt.strptime(str(raw.get("time_last_update_utc", "")), "%a, %d %b %Y %H:%M:%S %z")
        except ValueError:
            as_of = utcnow()
        return {"inr": float(rates["INR"]), "sgd": float(rates["SGD"]), "as_of": as_of,
                "as_of_label": as_of.strftime("%d %b %Y · %H:%M UTC").upper()}
    except (ValueError, KeyError):
        return None


# ---------------------------------------------------------------------------
# seed helpers (bundled validated observations)
# ---------------------------------------------------------------------------
def _seed_observed_at(seed_map: Dict[str, Any]) -> Optional[str]:
    ts = seed_map.get("_observed_at")
    return ts if isinstance(ts, str) else None


def _seed_reference_quote(seeds: Dict[str, Dict[str, Any]], symbol: str) -> Optional[Dict[str, Any]]:
    rec = seeds.get(symbol)
    if not rec:
        return None
    price = rec.get("price")
    prev = rec.get("previous_close")
    if price is None or prev in (None, 0):
        return None
    chg = round((float(price) / float(prev) - 1.0) * 100.0, 4)
    return {
        "price": float(price),
        "change": chg,
        "change_abs": round(float(price) - float(prev), 4),
        "previous_close": float(prev),
        "open": rec.get("open"), "high": rec.get("high"), "low": rec.get("low"),
        "volume": rec.get("volume"),
        "market_cap": rec.get("market_cap"),
        "week52_high": rec.get("fifty_two_week_high"),
        "week52_low": rec.get("fifty_two_week_low"),
        "observed_at": rec.get("_observed_at"),
        "market_state": rec.get("market_state"),
    }


# ---------------------------------------------------------------------------
# equity rows (US + SGX): reference base + live overlay
# ---------------------------------------------------------------------------
def _equity_seed_map(market: str) -> Dict[str, Dict[str, Any]]:
    return US_SEED if market == "us" else SGX_SEED


def _reference_row(market: str, inst: Dict[str, Any]) -> Dict[str, Any]:
    seed = _seed_reference_quote(_equity_seed_map(market), inst["symbol"]) or {}
    ref_cap = inst["ref_cap"]
    if market == "sgx":
        # restate the USD reference cap into SGD at the observed reference rate
        ref_cap = float(ref_cap) * _FX_USD_SGD if ref_cap else None
    return {
        "rank": inst["rank"],
        "name": inst["name"],
        "symbol": inst["symbol"],
        "sector": inst["sector"],
        "currency": ("USD" if inst["symbol"] in SGX_USD_QUOTED else "SGD") if market == "sgx" else "USD",
        "price": seed.get("price"),
        "change": seed.get("change"),
        "change_abs": seed.get("change_abs"),
        "previous_close": seed.get("previous_close"),
        "open": seed.get("open"), "high": seed.get("high"), "low": seed.get("low"),
        "volume": seed.get("volume"),
        "market_cap": seed.get("market_cap") or ref_cap,
        "market_cap_source": "reference",
        "week52_high": seed.get("week52_high"),
        "week52_low": seed.get("week52_low"),
        "data_mode": "reference",
        "observed_at": seed.get("observed_at") or "2026-12-19T00:00:00Z",
        "market_state": seed.get("market_state"),
    }


def _overlay_live(row: Dict[str, Any], quote: Dict[str, Any], observed_at: Optional[str]) -> Dict[str, Any]:
    # Accept both provider row shapes: Yahoo batch quotes
    # (regularMarketPrice...) and the compact chart/screener quotes
    # (price/previous_close...), so every fallback layer can feed the overlay.
    q = {
        "regularMarketPrice": quote.get("regularMarketPrice", quote.get("price")),
        "previousClose": quote.get("previousClose", quote.get("previous_close")),
        "regularMarketOpen": quote.get("regularMarketOpen", quote.get("open")),
        "regularMarketDayHigh": quote.get("regularMarketDayHigh", quote.get("high")),
        "regularMarketDayLow": quote.get("regularMarketDayLow", quote.get("low")),
        "regularMarketVolume": quote.get("regularMarketVolume", quote.get("volume")),
        "marketCap": quote.get("marketCap"),
        "fiftyTwoWeekHigh": quote.get("fiftyTwoWeekHigh", quote.get("week52_high")),
        "fiftyTwoWeekLow": quote.get("fiftyTwoWeekLow", quote.get("week52_low")),
        "fullExchangeName": quote.get("fullExchangeName", quote.get("exchange")),
        "marketState": quote.get("marketState", quote.get("market_state")),
    }
    price = q["regularMarketPrice"]
    prev = q["previousClose"]
    if price is None:
        return row
    live = dict(row)
    live["price"] = float(price)
    if prev not in (None, 0):
        live["previous_close"] = float(prev)
        live["change"] = round((float(price) / float(prev) - 1.0) * 100.0, 4)
        live["change_abs"] = round(float(price) - float(prev), 4)
    for src, dst in (("regularMarketOpen", "open"), ("regularMarketDayHigh", "high"),
                     ("regularMarketDayLow", "low"), ("regularMarketVolume", "volume"),
                     ("marketCap", "market_cap"), ("fiftyTwoWeekHigh", "week52_high"),
                     ("fiftyTwoWeekLow", "week52_low")):
        if q.get(src) is not None:
            live[dst] = q[src]
    if q.get("marketCap") is not None:
        live["market_cap_source"] = "live"
    if q.get("fullExchangeName"):
        live["exchange"] = q["fullExchangeName"]
    if q.get("marketState"):
        live["market_state"] = q["marketState"]
    live["data_mode"] = "delayed"
    live["observed_at"] = observed_at or iso(utcnow())
    return live


_sweeps: Dict[str, Dict[str, Any]] = {}
_sweep_locks: Dict[str, asyncio.Lock] = {"us": asyncio.Lock(), "sgx": asyncio.Lock()}
_sweep_running: Dict[str, bool] = {"us": False, "sgx": False}
_sweep_last: Dict[str, float] = {"us": 0.0, "sgx": 0.0}


def _kick_background_refresh(market: str) -> None:
    """Refresh in the background when the cache is stale; callers are served
    immediately from the cache/seed so the terminal never blocks on providers."""

    async def _runner() -> None:
        if _sweep_running.get(market):
            return
        _sweep_running[market] = True
        try:
            async with _sweep_locks[market]:
                if time.time() - _sweep_last[market] < YAHOO_SWEEP_COOLDOWN:
                    # still honour short-cycle refreshes (batch attempt) but skip sweeps
                    if time.time() - _sweep_last[market] < TTL_EQUITY:
                        return
                batch = await YAHOO.batch_quotes([i["symbol"] for i in (US_TOP if market == "us" else SGX_TOP)])
                now = iso(utcnow())
                if batch:
                    CACHE.set(f"eq:{market}", batch)
                    CACHE.set(f"eq:{market}:t", now)
                    CACHE.set(f"eq:{market}:src", "yahoo")
                    _sweep_last[market] = time.time()
                    return
                # Yahoo batch unavailable (TLS-fingerprint block, exhausted
                # quota, geo-restriction) — keyless screener fallback: one
                # request, covers the whole universe, market caps included.
                tv = await TRADINGVIEW.screener_quotes(market)
                if tv:
                    CACHE.set(f"eq:{market}", tv)
                    CACHE.set(f"eq:{market}:t", iso(utcnow()))
                    CACHE.set(f"eq:{market}:src", "tradingview")
                    _sweep_last[market] = time.time()
                    return
                # batch + screener both unavailable — paced full sweep via
                # Yahoo's per-symbol chart endpoint (works on networks where
                # the batch-quote endpoint alone is refused)
                symbols = [i["symbol"] for i in (US_TOP if market == "us" else SGX_TOP)]
                existing = dict(CACHE.peek_fresh(f"eq:{market}", 10 ** 9) or {})
                for pos in range(0, len(symbols), SWEEP_BATCH):
                    chunk = symbols[pos:pos + SWEEP_BATCH]
                    for sym in chunk:
                        raw = await YAHOO.chart(sym)
                        q = YAHOO.quote_from_chart(raw, sym) if raw else None
                        if q:
                            existing[sym] = q
                    CACHE.set(f"eq:{market}", existing)
                    CACHE.set(f"eq:{market}:t", iso(utcnow()))
                    CACHE.set(f"eq:{market}:src", "yahoo-chart")
                _sweep_last[market] = time.time()
        except Exception:
            pass
        finally:
            _sweep_running[market] = False

    try:
        loop = asyncio.get_running_loop()
        loop.create_task(_runner())
    except RuntimeError:
        pass


async def get_equity_market(market: str) -> Dict[str, Any]:
    """Rows + meta for US / SGX universes."""
    universe = US_TOP if market == "us" else SGX_TOP
    quotes, stale = CACHE.get(f"eq:{market}", TTL_EQUITY)
    if stale or quotes is None:
        _kick_background_refresh(market)

    rows: List[Dict[str, Any]] = []
    live_count = 0
    for inst in universe:
        row = _reference_row(market, inst)
        q = (quotes or {}).get(inst["symbol"])
        if q:
            row = _overlay_live(row, q, CACHE.get(f"eq:{market}:t", TTL_EQUITY * 10)[0])
            live_count += 1
        rows.append(row)

    meta = dict(MARKET_META[market])
    meta["count"] = len(rows)
    meta["updated_at"] = iso(utcnow())
    meta["sectors"] = US_SECTOR_FILTERS if market == "us" else SGX_SECTOR_FILTERS

    # honest provider attribution: the label follows whichever feed actually
    # served the live figures in the cache
    feed_src = CACHE.peek_fresh(f"eq:{market}:src", 10 ** 9)
    if feed_src == "tradingview":
        meta["source"] = "TradingView (fallback feed)"
        meta["attribution"] = ("TradingView screener public data — exchange-delayed quotes "
                                "served because the primary Yahoo feed was unreachable from this "
                                "network. Market caps: TradingView reference.")
        meta["fallback_note"] = "Primary quote feed unreachable — figures served by the TradingView screener fallback."
    elif feed_src == "yahoo-chart":
        meta["source"] = "Yahoo Finance (per-symbol feed)"
        meta["fallback_note"] = "Batch quote endpoint unreachable — figures refreshed per symbol through Yahoo's chart feed."

    if live_count >= len(rows) * 0.6:
        meta["data_mode"] = "delayed"
    elif live_count > 0:
        meta["data_mode"] = "partial"
        meta["partial_note"] = f"{live_count} of {len(rows)} instruments on the live feed; the rest show the validated reference snapshot."
    else:
        meta["data_mode"] = "reference"
        meta["reference_note"] = "Live feed unreachable — showing the validated reference snapshot with its true observation dates. Figures update automatically when the feed returns."
    return {"market": market, "meta": meta, "rows": rows}


# ---------------------------------------------------------------------------
# crypto rows
# ---------------------------------------------------------------------------
async def get_crypto_market() -> Dict[str, Any]:
    cached, stale = CACHE.get("crypto", TTL_CRYPTO)
    if not stale and cached is not None:
        return cached

    async with CACHE.lock("crypto"):
        cached, stale = CACHE.get("crypto", TTL_CRYPTO)
        if not stale and cached is not None:
            return cached
        raw = await COINGECKO.markets(per_page=50, sparkline=True)
        if not raw:
            previous, _ = CACHE.get("crypto", None)
            if previous:
                prev_meta = previous.get("meta", {})
                prev_meta["data_mode"] = "reference"
                prev_meta["reference_note"] = "Live crypto feed unreachable — showing the last validated observations with their true timestamps."
                previous["meta"] = prev_meta
                return previous
            rows = []
            for i, c in enumerate(CRYPTO_SEED.get("rows", [])[:50]):
                rows.append({
                    "rank": c.get("market_cap_rank") or (i + 1),
                    "name": c.get("name"), "symbol": str(c.get("symbol", "")).upper(),
                    "sector": c.get("category") if c.get("category") else "Digital Asset",
                    "currency": "USD",
                    "price": c.get("current_price"),
                    "change": c.get("price_change_percentage_24h"),
                    "change_abs": c.get("price_change_24h"),
                    "market_cap": c.get("market_cap"),
                    "volume": c.get("total_volume"),
                    "image": c.get("image"),
                    "circulating_supply": c.get("circulating_supply"),
                    "sparkline": (c.get("sparkline_in_7d") or {}).get("price", [])[-168:],
                    "data_mode": "reference",
                    "observed_at": CRYPTO_SEED.get("_observed_at"),
                    "market_state": "24/7",
                })
            meta = dict(MARKET_META["crypto"])
            meta["count"] = len(rows)
            meta["updated_at"] = iso(utcnow())
            meta["data_mode"] = "reference"
            meta["reference_note"] = "Live crypto feed unreachable — showing the bundled validated observations with their true timestamps."
            return {"market": "crypto", "meta": meta, "rows": rows}

        rows = []
        for i, c in enumerate(raw[:50]):
            rows.append({
                "rank": c.get("market_cap_rank") or (i + 1),
                "name": c.get("name"),
                "symbol": str(c.get("symbol", "")).upper(),
                "sector": "Digital Asset",
                "currency": "USD",
                "price": c.get("current_price"),
                "change": c.get("price_change_percentage_24h"),
                "change_abs": c.get("price_change_24h"),
                "market_cap": c.get("market_cap"),
                "volume": c.get("total_volume"),
                "image": c.get("image"),
                "circulating_supply": c.get("circulating_supply"),
                "sparkline": (c.get("sparkline_in_7d") or {}).get("price", [])[-168:],
                "day_high": c.get("high_24h"), "day_low": c.get("low_24h"),
                "ath": c.get("ath"), "atl": c.get("atl"),
                "data_mode": "live",
                "observed_at": iso(utcnow()),
                "market_state": "24/7",
            })
        meta = dict(MARKET_META["crypto"])
        meta["count"] = len(rows)
        meta["updated_at"] = iso(utcnow())
        meta["data_mode"] = "live"
        payload = {"market": "crypto", "meta": meta, "rows": rows}
        CACHE.set("crypto", payload)
        return payload


# ---------------------------------------------------------------------------
# per-symbol detail (for the terminal's chart drawer)
# ---------------------------------------------------------------------------
async def get_market_detail(market: str, symbol: str, rng: str = "1d") -> Dict[str, Any]:
    if market == "crypto":
        data = await get_crypto_market()
        row = next((r for r in data["rows"] if r["symbol"].upper() == symbol.upper()), None)
        series = (row or {}).get("sparkline") or []
        return {
            "market": "crypto", "symbol": symbol.upper(),
            "name": (row or {}).get("name") or symbol.upper(),
            "currency": "USD",
            "range": "7d" if rng not in ("1d", "7d") else rng,
            "interval_label": "HOURLY · 7 DAYS",
            "points": [round(float(p), 8) for p in (series[-24:] if rng == "1d" else series)],
            "data_mode": (row or {}).get("data_mode", data["meta"]["data_mode"]),
            "observed_at": (row or {}).get("observed_at"),
            "delay_label": MARKET_META["crypto"]["delay_label"],
            "source": "CoinGecko",
        }

    universe = US_TOP if market == "us" else SGX_TOP
    inst = next((i for i in universe if i["symbol"].upper() == symbol.upper()), None)
    if not inst:
        raise KeyError(symbol)
    ranges = {"1d": ("1d", "15m", "INTRADAY · 15 MIN"), "5d": ("5d", "30m", "5 DAYS · 30 MIN"),
              "1mo": ("1mo", "1d", "DAILY · 1 MONTH"), "3mo": ("3mo", "1d", "DAILY · 3 MONTHS")}
    y_rng, y_int, label = ranges.get(rng, ranges["1d"])
    cache_key = f"detail:{market}:{symbol}:{y_rng}"
    fresh = CACHE.peek_fresh(cache_key, TTL_DETAIL)
    raw = fresh
    if raw is None:
        raw = await YAHOO.chart(inst["symbol"], y_rng, y_int)
        if raw:
            CACHE.set(cache_key, raw)
    points = YAHOO.series_from_chart(raw) if raw else []
    quote = YAHOO.quote_from_chart(raw, inst["symbol"]) if raw else None
    if quote is None:
        data = await get_equity_market(market)
        quote = next((r for r in data["rows"] if r["symbol"].upper() == inst["symbol"].upper()), {})
    return {
        "market": market, "symbol": inst["symbol"], "name": inst["name"],
        "currency": ("USD" if inst["symbol"] in SGX_USD_QUOTED else "SGD") if market == "sgx" else "USD",
        "sector": inst["sector"],
        "range": rng, "interval_label": label,
        "points": points,
        "price": quote.get("price"), "change": quote.get("change"),
        "volume": quote.get("volume"), "open": quote.get("open"),
        "high": quote.get("high"), "low": quote.get("low"),
        "week52_high": quote.get("week52_high"), "week52_low": quote.get("week52_low"),
        "data_mode": "delayed" if points else (quote.get("data_mode") or "reference"),
        "observed_at": quote.get("observed_at"),
        "delay_label": MARKET_META[market]["delay_label"],
        "source": "Yahoo Finance",
    }


# ---------------------------------------------------------------------------
# landing-page snapshot (payload contract preserved from the original build)
# ---------------------------------------------------------------------------
def _fmt_label(d: datetime) -> str:
    return d.strftime("%d %b %Y · %H:%M UTC").upper()


async def get_landing_snapshot() -> Dict[str, Any]:
    fresh = CACHE.peek_fresh("landing", TTL_SNAPSHOT)
    if fresh is not None:
        return fresh
    async with CACHE.lock("landing"):
        fresh = CACHE.peek_fresh("landing", TTL_SNAPSHOT)
        if fresh is not None:
            return fresh
        snapshot = await _build_landing_snapshot()
        CACHE.set("landing", snapshot)
        return snapshot


async def _build_landing_snapshot() -> Dict[str, Any]:
    import copy
    prev = copy.deepcopy(LANDING_SEED)
    # prefer a newer in-memory validated snapshot when one exists
    newer = CACHE.peek_fresh("landing", 10 ** 9)
    if newer and str(newer.get("snapshot_date", "")) >= str(prev.get("snapshot_date", "")):
        prev = copy.deepcopy(newer)

    now = utcnow()
    snap: Dict[str, Any] = dict(prev)
    snap["generated_at"] = iso(now)
    snap["snapshot_date"] = now.date().isoformat()
    detail: List[str] = []

    # 1) FX — keyless provider
    fx_rate = float(prev["fx"]["usd_inr"])
    fx = await fx_usd_rates()
    if fx:
        snap["fx"] = {"usd_inr": fx["inr"], "usd_sgd": fx["sgd"],
                      "source": "ExchangeRate-API · open.er-api.com",
                      "as_of": iso(fx["as_of"]), "as_of_label": fx["as_of_label"], "is_stale": False}
        fx_rate = fx["inr"]
        detail.append("fx:ok")
    else:
        snap["fx"] = dict(prev["fx"], is_stale=True)
        detail.append("fx:preserved")

    # 2) crypto — CoinGecko global + BTC/ETH detail
    glob = await COINGECKO.global_totals()
    if glob:
        try:
            tot = float(glob["total_market_cap"]["usd"])
            dom = glob["market_cap_percentage"]
            snap["crypto"] = {
                "total_market_cap_usd": tot, "total_market_cap_inr": tot * fx_rate,
                "market_cap_change_24h_pct": glob.get("market_cap_change_percentage_24h_usd"),
                "volume_24h_usd": float(glob["total_volume"]["usd"]),
                "volume_24h_inr": float(glob["total_volume"]["usd"]) * fx_rate,
                "active_assets": int(glob.get("active_cryptocurrencies") or 0),
                "btc": dict(prev["crypto"]["btc"]), "eth": dict(prev["crypto"]["eth"]),
                "stablecoins": dict(prev["crypto"]["stablecoins"]),
                "source": "CoinGecko", "as_of": iso(now), "as_of_label": _fmt_label(now), "is_stale": False,
            }
            # refresh BTC/ETH prices from the live top-50 fetch when possible
            try:
                crypto_live = await get_crypto_market()
                for row in crypto_live["rows"]:
                    if row["symbol"] == "BTC":
                        snap["crypto"]["btc"].update({
                            "price_usd": row["price"], "price_inr": row["price"] * fx_rate,
                            "market_cap_usd": row["market_cap"], "market_cap_inr": row["market_cap"] * fx_rate,
                            "dominance_pct": float(dom.get("btc") or snap["crypto"]["btc"].get("dominance_pct") or 0),
                            "change_24h_pct": row["change"]})
                    if row["symbol"] == "ETH":
                        snap["crypto"]["eth"].update({
                            "price_usd": row["price"], "price_inr": row["price"] * fx_rate,
                            "market_cap_usd": row["market_cap"], "market_cap_inr": row["market_cap"] * fx_rate,
                            "dominance_pct": float(dom.get("eth") or snap["crypto"]["eth"].get("dominance_pct") or 0),
                            "change_24h_pct": row["change"]})
            except Exception:
                pass
            detail.append("crypto:ok")
        except (KeyError, ValueError, TypeError):
            snap["crypto"] = dict(prev["crypto"], is_stale=True)
            detail.append("crypto:preserved")
    else:
        snap["crypto"] = dict(prev["crypto"], is_stale=True)
        detail.append("crypto:preserved")

    # 3) charts — BTC/ETH 4h OHLC from CoinGecko
    charts = snap.setdefault("charts", {})
    btc_ohlc = await COINGECKO.ohlc("bitcoin", 30)
    if btc_ohlc and len(btc_ohlc) >= 24:
        charts["btc_usd"] = {"instrument": "BTC/USD", "interval_label": "4-HOUR", "candles": btc_ohlc,
                             "source": "CoinGecko", "data_through": iso(now), "data_through_label": _fmt_label(now)}
    eth_ohlc = await COINGECKO.ohlc("ethereum", 30)
    if eth_ohlc and len(eth_ohlc) >= 24:
        charts["eth_usd"] = {"instrument": "ETH/USD", "interval_label": "4-HOUR", "candles": eth_ohlc, "source": "CoinGecko"}

    # 4) equities — TSLA + indices via Yahoo (replaces the FMP dependency)
    async def _quote(sym: str) -> Optional[Dict[str, Any]]:
        raw = await YAHOO.chart(sym, "1d", "1d")
        return YAHOO.quote_from_chart(raw, sym)

    tsla = await _quote("TSLA")
    if tsla and tsla.get("price"):
        price = float(tsla["price"])
        seed_shares = float(prev["tesla"].get("shares_outstanding") or 0)
        snap["tesla"] = {
            "label": "TESLA, INC.", "ticker": "TSLA",
            "market_cap_usd": price * seed_shares if seed_shares else float(prev["tesla"]["market_cap_usd"]),
            "market_cap_inr": (price * seed_shares if seed_shares else float(prev["tesla"]["market_cap_usd"])) * fx_rate,
            "share_price_usd": price, "share_price_inr": price * fx_rate,
            "daily_change_usd": tsla.get("change_abs"), "daily_change_pct": tsla.get("change"),
            "week52_high": tsla.get("week52_high") or prev["tesla"].get("week52_high"),
            "week52_low": tsla.get("week52_low") or prev["tesla"].get("week52_low"),
            "pe_ratio": prev["tesla"].get("pe_ratio"),
            "volume": tsla.get("volume"), "shares_outstanding": prev["tesla"].get("shares_outstanding"),
            "source": "Yahoo Finance · NASDAQ: TSLA · mcap implied from reference share count",
            "as_of_label": _fmt_label(now), "is_stale": False,
        }
        detail.append("equities:yahoo")
    else:
        snap["tesla"] = dict(prev["tesla"], is_stale=True)
        detail.append("equities:preserved")

    indices_prev = {i.get("key"): i for i in prev.get("indices", [])}
    indices: List[Dict[str, Any]] = []
    idx_specs = [
        ("sp500", "S&P 500", "^GSPC", "index"), ("nasdaq", "NASDAQ COMPOSITE", "^IXIC", "index"),
        ("dow", "DOW JONES IND. AVG.", "^DJI", "index"), ("vix", "VIX VOLATILITY", "^VIX", "index"),
        ("us10y", "US 10-YEAR TREASURY", "^TNX", "yield"), ("sti", "STRAITS TIMES INDEX (SGX)", "^STI", "index"),
    ]
    live_idx = 0
    for key, label, sym, kind in idx_specs:
        q = await _quote(sym)
        if q and q.get("price"):
            indices.append({"key": key, "label": label, "level": float(q["price"]),
                            "change_pct": q.get("change"), "kind": kind,
                            "source": "Yahoo Finance", "as_of_label": _fmt_label(now)})
            live_idx += 1
        elif key in indices_prev:
            carried = dict(indices_prev[key])
            carried["is_stale"] = True
            indices.append(carried)
    if len(indices) >= 3:
        snap["indices"] = indices
    detail.append(f"indices:{live_idx}-live")

    # 5) TSLA daily series via Yahoo
    tsla_raw = await YAHOO.chart("TSLA", "3mo", "1d")
    series = YAHOO.series_from_chart(tsla_raw) if tsla_raw else []
    if len(series) >= 30:
        charts["tsla"] = {"instrument": "TSLA", "interval_label": "DAILY", "source": "Yahoo Finance",
                         "candles": [[p["t"] * 1000, p["o"], p["h"], p["l"], p["c"], p["v"]] for p in series],
                         "data_through": iso(now), "data_through_label": now.strftime("%d %b %Y").upper()}
    elif not charts.get("tsla") and TSLA_SERIES_SEED:
        charts["tsla"] = {"instrument": "TSLA", "interval_label": "DAILY", "source": "Yahoo Finance (bundled)",
                         "candles": TSLA_SERIES_SEED, "data_through_label": "BUNDLED VALIDATED SERIES"}

    # 6) US total market cap — quarterly series (Siblis), preserved by design
    us_eq = dict(snap.get("us_equities") or prev["us_equities"])
    us_eq["total_market_cap_inr"] = float(us_eq["total_market_cap_usd"]) * fx_rate
    snap["us_equities"] = us_eq

    # 7) SGX block — live top-50 universe when available, reference otherwise.
    #    Native values are SGD (the listing currency); the USD restatement keeps the
    #    observatory's proportional comparison against the US total consistent.
    try:
        sgx_data = await get_equity_market("sgx")
        caps_sgd = [r["market_cap"] for r in sgx_data["rows"] if r.get("market_cap")]
        usd_sgd = float(snap["fx"].get("usd_sgd") or prev["fx"].get("usd_sgd") or _FX_USD_SGD)
        if caps_sgd:
            total_sgd = float(sum(caps_sgd))
            if sgx_data["meta"]["data_mode"] == "delayed":
                total_usd = total_sgd / usd_sgd
                live_sgx = True
            else:
                total_usd = float(sum(i["ref_cap"] for i in SGX_TOP))
                live_sgx = False
            snap["sgx_equities"] = {
                "universe_label": "SGX TOP-50 EQUITIES · THIS TERMINAL",
                "total_market_cap_usd": total_usd,
                "total_market_cap_sgd": total_sgd,
                "currency": "SGD",
                "live": live_sgx,
                "is_stale": not live_sgx,
                "source": "Yahoo Finance" if live_sgx else "Reference snapshot",
                "as_of_label": _fmt_label(now),
            }
    except Exception:
        pass

    snap["status"] = "ok" if all("preserved" not in d for d in detail) else "partial"
    snap["refresh_detail"] = detail
    return snap


# ---------------------------------------------------------------------------
# diagnostics — self-service troubleshooting for local runs
# ---------------------------------------------------------------------------
def transport_status() -> Dict[str, Any]:
    """What the service can reach and how, surfaced by /api/v1/health so a
    local run can be diagnosed in one request.

    Yahoo and TradingView both sit behind edge networks (Akamai / CloudFront)
    that refuse the plain Python TLS fingerprint with 429/403 on many
    networks — a residential connection included. The curl_cffi transport
    (Chrome impersonation, already in requirements.txt) answers normally on
    those same networks, so its presence is the difference between a live
    terminal and a blocked one."""
    has_curl = _curl_requests is not None
    return {
        "yahoo_transport": "curl_cffi (Chrome TLS impersonation)" if has_curl else "plain httpx (will be blocked on many networks)",
        "yahoo_transport_ok": has_curl,
        "equity_fallback_chain": [
            "yahoo:batch-quote",
            "tradingview:screener",
            "yahoo:per-symbol-chart",
            "reference-snapshot (bundled, labelled)",
        ],
        "providers": {
            "yahoo": {"in_cooldown": YAHOO._in_cooldown()},
            "tradingview_screener": {"in_cooldown": TRADINGVIEW._in_cooldown()},
            "coingecko": {"in_cooldown": COINGECKO._in_cooldown()},
        },
        "hint": (
            "All transports healthy."
            if has_curl else
            "Yahoo and TradingView refuse the plain Python TLS fingerprint on many networks. "
            "Install the bundled transport and restart:  pip install curl_cffi"
        ),
    }
