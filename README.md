# TESLA TOKEN CLUB

Premium physical token-art collectible + digital membership platform.
Six HTML pages, one unified stylesheet, one unified application script, one thin FastAPI
market-data service, deployed on Vercel.

> **Identity notice** — Tesla Token Club is an independent project with a provisional identity
> pending trademark clearance. It is not affiliated with, sponsored by, or endorsed by Tesla, Inc.

---

## 1. What this phase is (and is not)

The platform is in its **pre-launch phase**. The scope is deliberately honest:

| Capability | Status |
|---|---|
| Market terminal (crypto + US + SGX) | **Live** — served by the central market-data service |
| Research hub | **Live** — curated in-platform briefings |
| Registration | **Client-side record generation** — a polished PDF (or PNG) generated entirely in the browser; nothing is transmitted or stored |
| Sign-in / member accounts | **Coming soon** — a professional holding page; no forms, no database, no auth |
| Member dashboard / profile / admin | **Removed** — reintroduced when the membership system launches |

There is **no database** anywhere in this build: no accounts, sessions, user uploads or
member records exist. The only backend is the market-data service.

---

## 2. Repository layout

```
tesla-token-club/
├── public/                     # the entire frontend — served statically
│   ├── index.html              # cinematic landing — nine-scene sci-fi financial film
│   ├── markets.html            # global market terminal — 3 universes, first-party widgets
│   ├── membership.html         # membership presentation
│   ├── register.html           # registration record — in-browser PDF/PNG generation
│   ├── login.html              # member sign-in — coming soon presentation
│   ├── library.html            # research hub — curated in-platform briefings
│   ├── styles.css              # ONE unified stylesheet
│   ├── app.js                  # shared page script (nav, terminal, research, registration)
│   ├── landing-world.js        # landing orchestrator — camera rigs, scroll film
│   ├── landing/                # the cinematic world + market data layer, as ES modules
│   └── assets/
│       ├── models/  images/  icons/
│       └── vendor/              # pinned, self-hosted libraries
│           ├── three/  gsap/  lenis/  jspdf/   (jsPDF 2.5.2 — registration PDFs)
├── app.py                      # the single FastAPI application (thin)
├── market_data.py              # CENTRAL market-data service — see §4
├── market_seed_data.py         # bundled validated observations (generated)
├── landing_seed_data.py        # bundled validated landing snapshot
├── scripts/                    # seed collection + build helpers (dev only)
├── requirements.txt
├── vercel.json
├── .env.example
└── README.md
```

Frontend contract: **6 HTML + 1 CSS + shared JS + the landing module set.** Every page loads the
same `styles.css` and `app.js`; the active page is selected via `<body data-page="…">`.
Heavy visual libraries load **only** where needed: on the landing page, `app.js` probes WebGL + GSAP
and motion preference, then lazily imports `landing-world.js`. jsPDF loads **only** on the
registration page. All libraries are **pinned and self-hosted** — no unversioned CDN links.

---

## 3. Local development

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

uvicorn app:app --reload --port 3000
# → http://localhost:3000
```

No `.env` is required for local development — the market service works keyless
(CoinGecko + Yahoo Finance + TradingView + ExchangeRate-API) and falls back to bundled
validated reference snapshots when providers are unreachable.

### Troubleshooting: “Yahoo Finance is blocking my data” when running locally

Yahoo's public endpoints sit behind an edge network that **refuses the plain Python TLS
fingerprint** (httpx/requests) with `429 Too Many Requests` / `403` on many networks —
residential connections included — while answering the identical request sent through a
Chrome-shaped TLS stack. This is fingerprint blocking, not a quota you exceeded.

Three layers solve it (all already built in):

1. **Install the full requirements** (the fix in most cases). `curl_cffi` ships a
   Chrome-impersonating transport that Yahoo answers normally:

   ```bash
   pip install -r requirements.txt      # curl_cffi is listed there
   # verify it imports cleanly:
   python3 -c "import curl_cffi; print(curl_cffi.__version__)"
   ```

   If you installed only `fastapi uvicorn httpx` by hand, that is why Yahoo blocks you.
2. **Keyless fallback provider.** If Yahoo still refuses your network, the equity feeds
   (US + SGX) automatically re-serve from the **TradingView screener feed** — the same
   public endpoint that powers TradingView's screeners — in one request per market, with
   prices, changes, volumes and market caps. No key, no signup, and it works on networks
   where Yahoo refuses servers. The UI labels the switch honestly (“TradingView (fallback
   feed)”).
3. **Honest last resort.** If neither provider can be reached, the terminal shows its
   bundled validated reference snapshots with true observation dates — labelled as such,
   never fabricated.

**Diagnose in one request:** `curl http://localhost:3000/api/v1/health` returns the active
Yahoo transport (`curl_cffi (Chrome TLS impersonation)` = good; `plain httpx` = expect
blocks), the equity fallback chain and per-provider cooldown states.

---

## 4. The central market-data service (`market_data.py`)

Every market figure on the site — the landing snapshot, the terminal ticker, the three
market tables, the instrument drawer charts — flows through **one** service. Widgets never
call external providers directly.

### Endpoints (`/api/v1/`)

```
GET /markets/crypto          top 50 digital assets (CoinGecko)
GET /markets/us              top 50 US-listed operating companies (Yahoo Finance)
GET /markets/sgx             top 50 SGX-listed equities + trusts (Yahoo Finance)
GET /markets/detail          per-instrument close series for the chart drawer
GET /public/landing-market-snapshot   validated daily snapshot for the landing page
GET /health                 service health + feed diagnostics (transport, fallback chain)
```

Every response uses the envelope `{"ok": true, "data": …}`.

### Universes

* **Crypto** — top 50 by market capitalisation (CoinGecko `/coins/markets`).
* **US** — top 50 US-domiciled operating companies listed on NYSE/NASDAQ, ETFs and funds
  excluded, ranked by market capitalisation (curated universe, reference ranking observed
  19 Dec 2026 via companiesmarketcap.com).
* **SGX** — top 50 equities and trusts listed on the Singapore Exchange, ranked by market
  capitalisation (same reference observation). Prices are quoted in SGD.

### The honesty ladder

Every figure is labelled with one of three data modes, and the UI renders them with
distinct source pills and notes:

| Mode | Meaning | UI treatment |
|---|---|---|
| `live` | Fetched live, ~60s cadence (crypto) | green dot · "LIVE · COINGECKO · time" |
| `delayed` | Live but exchange-delayed (US ≤15 min, SGX ≤20 min) | champagne dot · "DELAYED · YAHOO FINANCE · time" |
| `reference` | Bundled validated observation, true timestamp | champagne dot · "REFERENCE SNAPSHOT · VALIDATED" |

A failed provider **never fabricates values**: the last validated block is retained with
its true observation date and a `reference`/`is_stale` flag. Market-cap cells computed from
the reference universe are marked with an `R` superscript.

### Rate-limit-awareness

* Per-provider **pacers** (min-interval token buckets) govern every outbound call.
* **Batch-first equity refresh with a layered fallback chain**: one cookie+crumb batch
  quote covers the whole universe (including live market caps); if Yahoo's quote feed is
  unreachable (TLS-fingerprint block, exhausted quota, geo-restriction) the keyless
  **TradingView screener feed** serves the same universes in one request; if that is
  unreachable too, a paced per-symbol sweep through Yahoo's chart endpoint runs; the
  bundled reference snapshot is the labelled last resort. Whichever layer served the
  figures is named in the payload's `meta.source` and rendered in the UI's source pill.
* **Single-flight refreshes** run in the background — requests are always served immediately
  from cache/reference, so the terminal never blocks on a provider.
* In-memory TTL caches: crypto 60 s, equities 120 s, chart series 300 s, snapshot 1 h.

### Landing snapshot

`GET /api/v1/public/landing-market-snapshot` composes FX (ExchangeRate-API), crypto totals
(CoinGecko), TSLA + S&P 500 / NASDAQ / DOW / VIX / US-10Y / **STI** (Yahoo Finance), the
quarterly US total market cap series (preserved from the last validated reading) and the
SGX top-50 universe total — carrying forward validated blocks with `is_stale` flags whenever
a provider fails. The payload contract matches the original build, so the landing hydration
layer (`landing/market.js`) is unchanged apart from the new SGX observatory scale.

---

## 5. Functional walkthrough

1. `/` — the cinematic landing; market figures hydrate from the snapshot, the observatory
   now includes the **STI ribbon figure** and the **SGX top-50 universe**.
2. `/markets.html` — the terminal. First-party ticker tape (fed by the central service —
   **no external widgets, no click-out**), three overview cards, the three-universe table
   with search / sector filter / six sort modes, an instrument drawer with a first-party
   canvas chart (1D/5D/1M/3M), and the **technical chart** — a ready-made, **hosted
   TradingView Advanced Chart embedded as an iframe**. No club-side chart engine and
   no OHLCV endpoint: candles, volume, drawing tools, indicators and timeframes are the
   provider's own. Three categories switch without leaving the page — **Cryptocurrency**
   (flagship Binance USDT pairs), **US Equity** (mega-caps plus the listed benchmark
   ETF proxies QQQ · SPY · DIA) and **Singapore — SGX** (the flagship SGX-listed companies
   via their US OTC ADR quotations, honestly labelled). Nine timeframes (1m · 5m · 15m
   · 30m · 1h · 4h · 1D · 1W · 1M) and a fully responsive layout. Every instrument in
   the selector was verified against the widget's free feeds before being listed, so
   no curated selection can land on an unavailable-symbol state — direct SGX and
   US-index feeds are premium on every free hosted chart (SoftCapital is US-data
   focused, investing.com offers no verifiable free iframe embed, Yahoo refuses
   framing), which is why the honest ADR/ETF routes were chosen instead.
3. `/membership.html` — the membership presentation; enrollment figures are deliberately
   unpublished until launch.
4. `/register.html` — complete the form; a **registration record** (branded PDF via
   self-hosted jsPDF, or PNG) is generated in your browser. No account is created, nothing
   is transmitted. The reference number, timestamp and consents are printed on the document.
5. `/login.html` — the **coming soon** presentation: what opens with membership, and why no
   sign-in form is offered.
6. `/library.html` — the research hub: four collections (blockchain, US markets, Singapore/SGX,
   club research) with count-labelled category chips, type filter, search, four sort orders
   and an in-platform briefing reader.

---

## 6. Deployment (Vercel)

One project, one repository — static frontend + one Python function:

```bash
npm i -g vercel
vercel link
vercel --prod
```

`vercel.json` routes `/api/v1/*` to the FastAPI function in `app.py`; every other path is
served from `public/` with immutable caching for `/assets/*`. No environment variables are
required; `COINGECKO_DEMO_API_KEY` is optional.

---

## 7. Market data notes (honesty rules)

* The terminal's own widgets — the ticker, the three tables, the instrument drawer and the
  landing snapshot — are rendered by the club's own code from the central service: they
  embed no third-party tools and never navigate away from the platform. The one exception
  is clearly fenced: the **technical chart is a hosted TradingView Advanced Chart embed**,
  attributed on the terminal page; its candles and feeds are the provider's own
  (Binance crypto quotes · Cboe One for US equities and ETFs, 15-minute delayed · US OTC
  ADR quotations for the Singapore names), and every instrument it offers was verified
  against the widget's free feeds before being listed.
* Attribution and delay disclosure are printed on the terminal page and echoed in the
  footer sitewide. Nothing on the site is investment advice.
* Free, permitted sources only: CoinGecko public API, Yahoo Finance public endpoints,
  ExchangeRate-API. The bundled reference snapshots were collected from these same sources
  with `scripts/collect_seed.py` (resumable, paced) and are regenerated into
  `market_seed_data.py` by `scripts/build_seed_module.py`.

---

## 8. Performance & accessibility

* Three.js is dynamically imported **only** on the landing page; the GLB loads after first
  paint; device-pixel-ratio is clamped; bloom/post-processing is disabled on mobile;
  rendering pauses when the tab is hidden or the stage scrolls out of view.
* `prefers-reduced-motion` (and missing WebGL / failed library load) switches to a fully
  static, readable presentation — all CTAs keep working without JavaScript.
* The market drawer, tabs, filters and ticker are keyboard-accessible with visible focus
  states; toasts are `aria-live`; tables are semantic; the palette is contrast-checked.

---

## 9. Testing performed

* Backend: all five endpoints exercised (crypto live, US/SGX live + reference fallback,
  detail series per range, landing snapshot composition with carried-forward blocks,
  health).
* Frontend: all six pages smoke-tested headlessly; internal-link audit (no dead routes,
  no references to the removed dashboard/profile/admin pages); market terminal flows
  (tab switching, search/sector/sort, drawer chart, reference-vs-live pills); registration
  document generation (PDF + PNG) verified programmatically; research filters verified
  across categories, types, search and sorts; responsive behaviour checked at desktop,
  tablet and mobile widths.
* Technical chart: the hosted TradingView widget was exercised in a real headless browser
  with every listed instrument across all three categories (Binance crypto pairs, US
  equities and ETFs via Cboe One, SGX-company US OTC ADRs, USD/SGD) at daily and intraday
  intervals — real candles and quotes rendered for each, and the premium-entitled symbols
  that return "this symbol isn't available here" (direct SGX listings, S&P 500 / NASDAQ-100
  index feeds) were deliberately excluded from the selector.
* Equity fallback chain (33 automated checks): symbol normalisation between the Yahoo
  universe and the TradingView screener key-space (all 100 US + SGX symbols round-trip,
  dot/dash class shares such as BRK-B, .SI suffixes); screener row parsing (price,
  derived previous close, volume, market cap, 52-week range, malformed rows rejected);
  cooldown fast-fail; shape-agnostic live overlay (batch and chart/screener quote shapes
  both overlay — this also fixed a latent bug where the per-symbol sweep's quotes could
  never overlay); end-to-end labelling (Yahoo blocked → screener serves → `meta.source`
  names the fallback, UI pill follows); `/api/v1/health` feed diagnostics.
* Worst-case live drill (datacenter IP where Yahoo batch quotes, the TradingView scanner
  and CoinGecko all refuse or throttle): both US and SGX universes self-healed to 50/50
  live rows through the per-symbol chart feed within one 120-second refresh cycle, with
  the honest "per-symbol feed" source label; crypto served its validated reference
  snapshot while the IP sat in CoinGecko's rate-limit window, recovering automatically
  when the window rolled.
