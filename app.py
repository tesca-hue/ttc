"""
TESLA TOKEN CLUB — APPLICATION
===============================
Phase 2 architecture: the backend is intentionally thin. With registration,
sign-in, the member dashboard, profiles and administration in their
pre-launch phase, the only server-side responsibility left is the central
market-data terminal:

    GET  /api/v1/markets/crypto        top 50 digital assets (CoinGecko)
    GET  /api/v1/markets/us            top 50 US-listed equities (Yahoo Finance)
    GET  /api/v1/markets/sgx           top 50 SGX-listed equities (Yahoo Finance)
    GET  /api/v1/markets/detail        per-instrument series for the chart drawer
    GET  /api/v1/public/landing-market-snapshot   landing page snapshot
    GET  /api/v1/health                 service health

Registration and sign-in are CLIENT-ONLY experiences for this phase — there
is no database, no sessions, no account persistence anywhere in this app.
Every market widget on every page consumes this one centralised,
rate-limit-aware data layer (see market_data.py).

Run locally:  uvicorn app:app --port 3000
Deploy:       Vercel (public/ is served statically; /api/* routes here).
"""

from __future__ import annotations

from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from typing import Optional

import market_data
from market_data import (
    get_crypto_market, get_equity_market,
    get_landing_snapshot, get_market_detail,
)

app = FastAPI(title="Tesla Token Club — Market Terminal", docs_url=None, redoc_url=None, openapi_url=None)

CATEGORIES = {"crypto", "us", "sgx"}


# --------------------------------------------------------------------------
# envelope helpers (contract preserved from the previous API)
# --------------------------------------------------------------------------
def ok(data=None, **extra):
    payload = {"ok": True, "data": data}
    payload.update(extra)
    return payload


def fail(code: str, message: str, status: int = 400):
    return JSONResponse(status_code=status, content={"ok": False, "error": {"code": code, "message": message}})


# --------------------------------------------------------------------------
# routes
# --------------------------------------------------------------------------
@app.get("/api/v1/health")
async def health():
    """Operational status plus feed diagnostics: which Yahoo transport is in
    use, the equity fallback chain, and per-provider cooldown states. On a
    local run this one request answers 'why is my data blocked' questions."""
    return ok({
        "status": "operational",
        "service": "market-terminal",
        "phase": "pre-launch",
        "feeds": market_data.transport_status(),
    })


@app.get("/api/v1/markets/crypto")
async def markets_crypto():
    return ok(await get_crypto_market())


@app.get("/api/v1/markets/us")
async def markets_us():
    return ok(await get_equity_market("us"))


@app.get("/api/v1/markets/sgx")
async def markets_sgx():
    return ok(await get_equity_market("sgx"))


@app.get("/api/v1/markets/detail")
async def markets_detail(
    market: str = Query(..., description="crypto | us | sgx"),
    symbol: str = Query(..., max_length=12),
    range: str = Query("1d", pattern="^(1d|5d|1mo|3mo|7d)$"),
):
    if market not in CATEGORIES:
        return fail("UNKNOWN_MARKET", "Supported markets: crypto, us, sgx.", status=404)
    try:
        return ok(await get_market_detail(market, symbol, range))
    except KeyError:
        return fail("UNKNOWN_SYMBOL", "This instrument is not part of the terminal universe.", status=404)



@app.get("/api/v1/public/landing-market-snapshot")
async def landing_market_snapshot():
    """Public, cached, validated snapshot for the cinematic landing page.
    Provider failures never fabricate values — the last validated blocks are
    carried forward with their true observation dates and is_stale flags."""
    return ok(await get_landing_snapshot())


# --------------------------------------------------------------------------
# static frontend (Vercel serves public/ directly in production)
# --------------------------------------------------------------------------
app.mount("/", StaticFiles(directory="public", html=True), name="site")


@app.on_event("shutdown")
async def _close_http() -> None:
    try:
        await market_data._aclose_http()
    except Exception:
        pass
