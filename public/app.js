/* ============================================================================
   TESLA TOKEN CLUB — UNIFIED APPLICATION JAVASCRIPT
   One custom JS file for all six pages. Page behavior is selected through
   document.body.dataset.page. Heavy visual dependencies (Three.js) load
   lazily and only on the landing page.
   ----------------------------------------------------------------------------
   01. Application configuration      08. Landing page bootstrap
   02. Utilities                       09. Market terminal (3 universes)
   03. API client                     10. Membership (static presentation)
   04. Navigation                     11. Registration record (in-browser doc)
   05. Toasts, modals, forms           12. Research hub
   06. Scroll reveal                  13. Global initialization
   07. Market formatting helpers
   ----------------------------------------------------------------------------
   This phase has no accounts: no auth calls, no sessions, no CSRF — the only
   server dependency is the central market-data terminal (/api/v1/markets/*).
   ============================================================================ */

'use strict';

/* ----------------------------------------------------------------------------
   01. APPLICATION CONFIGURATION
   ---------------------------------------------------------------------------- */
const CONFIG = {
    apiPrefix: '/api/v1',
    tokenModel: '/assets/models/token-art.glb',
    refreshMs: 60000,          // market auto-refresh cadence
    snapshotRefreshMs: 600000, // landing snapshot (ticker indices) cadence
    quality: {
        dprDesktop: 1.75,
        dprMobile: 1.25,
        particlesDesktop: 900,
        particlesMobile: 320,
        bloomDesktop: true,
        bloomMobile: false,
    },
    scenes: [
        { id: 1, key: 'ignition' },
        { id: 2, key: 'reveal' },
        { id: 3, key: 'orbit' },
        { id: 4, key: 'construction' },
        { id: 5, key: 'translation' },
        { id: 6, key: 'frontier' },
        { id: 7, key: 'collection' },
    ],
};

const PAGE = document.body.dataset.page || '';

const state = {
    webgl: null,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    finePointer: window.matchMedia('(pointer: fine)').matches,
};

/* ----------------------------------------------------------------------------
   02. UTILITIES
   ---------------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const escapeHtml = (v) => String(v ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

const debounce = (fn, ms = 300) => {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
};

/* ----------------------------------------------------------------------------
   07. MARKET FORMATTING HELPERS (used across the terminal + research hub)
   ---------------------------------------------------------------------------- */
const fmt = {
    usd(v, maxFrac = 2) {
        if (v == null || Number.isNaN(+v)) return '—';
        const n = +v;
        const frac = n !== 0 && Math.abs(n) < 0.001 ? 8 : n !== 0 && Math.abs(n) < 1 ? 4 : maxFrac;
        return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: frac });
    },
    sgd(v, maxFrac = 2) {
        if (v == null || Number.isNaN(+v)) return '—';
        const n = +v;
        const frac = n !== 0 && Math.abs(n) < 0.001 ? 8 : n !== 0 && Math.abs(n) < 1 ? 4 : maxFrac;
        return 'S$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: frac });
    },
    money(v, currency = 'USD', maxFrac = 2) {
        return currency === 'SGD' ? fmt.sgd(v, maxFrac) : fmt.usd(v, maxFrac);
    },
    compact(v) {
        if (v == null || Number.isNaN(+v)) return '—';
        const n = +v;
        if (n >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
        if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
        if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
        if (n >= 1e3) return '$' + (n / 1e3).toFixed(2) + 'K';
        return '$' + n.toFixed(0);
    },
    compactCur(v, currency = 'USD') {
        if (v == null || Number.isNaN(+v)) return '—';
        return (currency === 'SGD' ? 'S$' : '$') + fmt.compact(v).slice(1);
    },
    numCompact(v) {
        if (v == null || Number.isNaN(+v)) return '—';
        const n = +v;
        if (n >= 1e12) return (n / 1e12).toFixed(2) + 'T';
        if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
        if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
        if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K';
        return n.toFixed(0);
    },
    pct(v) {
        if (v == null || Number.isNaN(+v)) return '—';
        return (v > 0 ? '+' : '') + (+v).toFixed(2) + '%';
    },
    date(v) {
        if (!v) return '—';
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return '—';
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    },
    dateTime(v) {
        if (!v) return '—';
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return '—';
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
            ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ' UTC';
    },
    timeHM(v) {
        if (!v) return '—';
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return '—';
        return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    },
    changeClass(v) { return v == null ? '' : (+v >= 0 ? 'up' : 'down'); },
};

/* --- toast --- */
function toastRegion() {
    let region = $('[data-toast-region]');
    if (!region) {
        region = document.createElement('div');
        region.dataset.toastRegion = '';
        region.className = 'toast-region';
        region.setAttribute('aria-live', 'polite');
        document.body.appendChild(region);
    }
    return region;
}

function toast(message, type = 'info', ms = 4200) {
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.textContent = message;
    toastRegion().appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-in'));
    setTimeout(() => {
        el.classList.remove('is-in');
        setTimeout(() => el.remove(), 400);
    }, ms);
}

/* --- modals --- */
function openModal(name) {
    const m = $(`[data-modal="${name}"]`);
    if (!m) return;
    m.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    const focusable = m.querySelector('button, a[href]');
    if (focusable) focusable.focus();
}

function closeModal(m) {
    if (!m) return;
    m.classList.remove('is-open');
    if (!$('.modal-backdrop.is-open')) document.body.style.overflow = '';
}

document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-modal-open]');
    if (opener) { e.preventDefault(); openModal(opener.dataset.modalOpen); return; }
    const closer = e.target.closest('[data-modal-close]');
    if (closer) { closeModal(closer.closest('.modal-backdrop')); return; }
    const backdrop = e.target.closest('.modal-backdrop.is-open');
    if (backdrop && e.target === backdrop) closeModal(backdrop);
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        $$('.modal-backdrop.is-open').forEach(closeModal);
        const drawer = $('[data-drawer]');
        if (drawer && !drawer.hidden) closeDrawer();
    }
});

/* --- form helpers --- */
function setFieldError(name, message, root = document) {
    const wrap = root.querySelector(`[data-field="${name}"]`);
    if (!wrap) return;
    const err = wrap.querySelector('[data-error]');
    if (message) {
        wrap.classList.add('invalid');
        if (err) err.textContent = message;
    } else {
        wrap.classList.remove('invalid');
        if (err) err.textContent = '';
    }
}

function clearFormErrors(form) {
    $$('.invalid', form).forEach((w) => w.classList.remove('invalid'));
    $$('[data-error]', form).forEach((e) => { e.textContent = ''; });
    const banner = $('[data-form-error]', form);
    if (banner) { banner.hidden = true; banner.textContent = ''; }
}

function showFormError(form, message) {
    const banner = $('[data-form-error]', form);
    if (banner) {
        banner.hidden = false;
        banner.innerHTML = `<p class="alert-title">Attention</p><p class="small">${escapeHtml(message)}</p>`;
    }
}

function setSubmitLoading(form, loading, labelBusy = 'PROCESSING') {
    const btn = form.querySelector('[data-submit]');
    if (!btn) return;
    if (loading) {
        btn.dataset.label = btn.textContent;
        btn.textContent = labelBusy;
        btn.disabled = true;
        btn.classList.add('is-loading');
    } else {
        btn.textContent = btn.dataset.label || btn.textContent;
        btn.disabled = false;
        btn.classList.remove('is-loading');
    }
}

function formData(form) {
    const out = {};
    $$('input, select, textarea', form).forEach((el) => {
        if (!el.name) return;
        if (el.type === 'checkbox') out[el.name] = el.checked;
        else out[el.name] = el.value;
    });
    return out;
}

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));
const notEmpty = (v) => String(v || '').trim().length > 0;

/* --- scroll reveal (native, all pages) --- */
function initReveal() {
    const els = $$('[data-reveal]');
    if (!els.length) return;
    if (state.reducedMotion || !('IntersectionObserver' in window)) {
        els.forEach((el) => el.classList.add('is-revealed'));
        return;
    }
    const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
            if (en.isIntersecting) {
                en.target.classList.add('is-revealed');
                io.unobserve(en.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });
    els.forEach((el) => io.observe(el));
}

/* ----------------------------------------------------------------------------
   03. API CLIENT (read-only — no mutating requests exist in this phase)
   ---------------------------------------------------------------------------- */
async function api(path, { silent = false } = {}) {
    const url = path.startsWith('http') ? path : CONFIG.apiPrefix + path;
    let res;
    try {
        res = await fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    } catch {
        if (!silent) toast('Network error — the club service is unreachable.', 'error');
        return { ok: false, status: 0, data: { error: { code: 'NETWORK', message: 'Network error' } } };
    }
    let data = null;
    const text = await res.text();
    if (text) { try { data = JSON.parse(text); } catch { data = null; } }
    return { ok: res.ok, status: res.status, data: data || {} };
}

/* ----------------------------------------------------------------------------
   04. NAVIGATION
   ---------------------------------------------------------------------------- */
function initNavigation() {
    const header = $('[data-header]');
    if (header) {
        const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
    }

    const navMap = { home: 'home', markets: 'markets', membership: 'membership', library: 'library' };
    const active = navMap[PAGE];
    if (active) $$(`.nav-links a[data-nav="${active}"]`).forEach((a) => a.classList.add('is-active'));

    const toggle = $('[data-nav-toggle]');
    const menu = $('[data-mobile-menu]');
    if (toggle && menu) {
        toggle.addEventListener('click', () => {
            const open = menu.classList.toggle('is-open');
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
            document.body.style.overflow = open ? 'hidden' : '';
        });
        $$('a', menu).forEach((a) => a.addEventListener('click', () => {
            menu.classList.remove('is-open');
            toggle.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        }));
    }

    /* smooth anchors (native; Lenis takes over on the landing page when active) */
    document.addEventListener('click', (e) => {
        const a = e.target.closest('[data-scroll-to]');
        if (!a) return;
        const target = $(a.dataset.scrollTo);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: state.reducedMotion ? 'auto' : 'smooth' });
    });
}

/* ============================================================================
   LANDING PAGE — CINEMATIC EXPERIENCE
   ============================================================================ */

/* ----------------------------------------------------------------------------
   08. LANDING PAGE — cinematic frontier bootstrap
   The full experience lives in /landing-world.js (+ /landing/* modules) and is
   imported lazily, only when WebGL + GSAP are available and motion is welcome.
   ---------------------------------------------------------------------------- */
async function initLanding() {
    const stage = $('[data-stage]');
    if (!stage) return;

    const reduceMotion = state.reducedMotion;

    /* WebGL capability probe */
    let webgl = false;
    try {
        const c = document.createElement('canvas');
        webgl = Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch { webgl = false; }
    state.webgl = webgl;

    const fallback = () => {
        document.body.classList.add(reduceMotion ? 'reduced-motion' : 'no-webgl');
        const loader = $('[data-stage-loader]');
        if (loader) loader.classList.add('is-done');
    };

    if (reduceMotion || !webgl) { fallback(); return; }

    /* GSAP availability (self-hosted, deferred) */
    if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined'
        || typeof window.Lenis !== 'function') {
        fallback();
        return;
    }

    window.gsap.registerPlugin(window.ScrollTrigger);

    try {
        const mod = await import('/landing-world.js');
        await mod.createCinematic(stage);
    } catch (err) {
        console.error('[TTC] cinematic experience failed, falling back:', err);
        fallback();
    }
}

/* ----------------------------------------------------------------------------
   08b. LANDING — MARKET DATA (monumental figures + candlestick replays)
   The landing page's financial presentation is hydrated from the validated
   daily snapshot endpoint (/api/v1/public/landing-market-snapshot).
   Authored static values in the HTML are the offline fallback; count-ups run
   only when motion is welcome. Candlestick charts replay REAL recorded OHLC
   history — labelled as accelerated historical replay.
   ---------------------------------------------------------------------------- */
async function initMarketConstellation() {
    if (!$('[data-market-root]') && !$('[data-market-ribbon]')) return;
    try {
        const market = await import('/landing/market.js');
        let charts = null;
        if (document.querySelector('[data-chart]')) {
            charts = await import('/landing/charts.js');
        }
        await market.initHome({ charts });
    } catch (err) {
        console.error('[TTC] market data layer failed; authored values remain:', err);
    }
}

/* ============================================================================
   09. MARKET TERMINAL — three universes, one first-party panel
   All data comes from the club's central market service; no widget here is
   an external embed, nothing clicks out to a parent site.
   ============================================================================ */
const TERMINAL = {
    markets: ['crypto', 'us', 'sgx'],
    data: {},
    snapshot: null,
    active: 'crypto',
    filters: { q: '', sector: 'all', sort: 'rank' },
    loaded: false,
    refreshTimer: null,
    snapshotTimer: null,
};

const MARKET_TAB_TITLES = {
    crypto: ['Cryptocurrency Market', 'TOP 50 CRYPTOCURRENCIES BY MARKET CAPITALISATION'],
    us: ['US Equity Market', 'TOP 50 US-LISTED COMPANIES BY MARKET CAPITALISATION'],
    sgx: ['Singapore Equity Market — SGX', 'TOP 50 SGX-LISTED EQUITIES BY MARKET CAPITALISATION'],
};

function initMarkets() {
    /* tabs */
    $$('[data-mkt-tab]').forEach((btn) => {
        btn.addEventListener('click', () => setTerminalMarket(btn.dataset.mktTab));
    });

    /* toolbar */
    const search = $('[data-mkt-search]');
    if (search) search.addEventListener('input', debounce(() => {
        TERMINAL.filters.q = search.value.trim().toLowerCase();
        renderTerminalTable();
    }, 260));

    const sector = $('[data-mkt-sector]');
    if (sector) sector.addEventListener('change', () => {
        TERMINAL.filters.sector = sector.value;
        renderTerminalTable();
    });

    const sort = $('[data-mkt-sort]');
    if (sort) sort.addEventListener('change', () => {
        TERMINAL.filters.sort = sort.value;
        renderTerminalTable();
    });

    $$('[data-refresh]').forEach((btn) => btn.addEventListener('click', () => {
        toast('Refreshing the market service…');
        loadMarkets(true);
    }));
    $$('[data-retry]').forEach((btn) => btn.addEventListener('click', () => loadMarkets(true)));
    const clearBtn = $('[data-clear-filters]');
    if (clearBtn) clearBtn.addEventListener('click', () => {
        TERMINAL.filters = { q: '', sector: 'all', sort: 'rank' };
        if (search) search.value = '';
        if (sector) sector.value = 'all';
        if (sort) sort.value = 'rank';
        renderTerminalTable();
    });

    /* sortable column headers */
    $$('[data-sort-col]').forEach((th) => th.addEventListener('click', () => {
        const col = th.dataset.sortCol;
        const map = { name: 'name-asc', symbol: 'name-asc', price: 'cap-desc', change: 'change-desc', market_cap: 'cap-desc', volume: 'volume-desc' };
        TERMINAL.filters.sort = map[col] || 'rank';
        if (sort) sort.value = TERMINAL.filters.sort;
        renderTerminalTable();
    }));

    /* drawer wiring */
    initMarketDrawer();

    /* unified technical chart — hosted TradingView Advanced Chart (lazy iframe) */
    initTechChart();

    /* first load + auto refresh (visibility-aware) */
    loadMarkets(true);
    loadTickerSnapshot();
    TERMINAL.refreshTimer = setInterval(() => {
        if (document.visibilityState === 'visible') loadMarkets(false);
    }, CONFIG.refreshMs);
    TERMINAL.snapshotTimer = setInterval(() => {
        if (document.visibilityState === 'visible') loadTickerSnapshot();
    }, CONFIG.snapshotRefreshMs);
}

async function loadMarkets(manual) {
    const loadEl = $('[data-state="terminal-loading"]');
    const errorEl = $('[data-state="terminal-error"]');
    if (!TERMINAL.loaded) { if (loadEl) loadEl.classList.add('is-visible'); if (errorEl) errorEl.classList.remove('is-visible'); }

    const results = await Promise.all(TERMINAL.markets.map((m) => api(`/markets/${m}`, { silent: !manual })));
    let anyOk = false;
    results.forEach((r, i) => {
        const market = TERMINAL.markets[i];
        if (r.ok && r.data.data) {
            TERMINAL.data[market] = r.data.data;
            anyOk = true;
        }
    });

    if (loadEl) loadEl.classList.remove('is-visible');
    if (!anyOk && !TERMINAL.loaded) {
        if (errorEl) errorEl.classList.add('is-visible');
        setSrcPill('terminal', 'UNAVAILABLE', 'error');
        return;
    }
    if (errorEl) errorEl.classList.remove('is-visible');
    if (!TERMINAL.loaded) {
        TERMINAL.loaded = true;
        setTerminalMarket(TERMINAL.active);
    }
    renderOverviewCards();
    renderTicker();
}

async function loadTickerSnapshot() {
    const r = await api('/public/landing-market-snapshot', { silent: true });
    if (r.ok && r.data.data) {
        TERMINAL.snapshot = r.data.data;
        renderTicker();
    }
}

function setTerminalMarket(market) {
    TERMINAL.active = market;
    $$('[data-mkt-tab]').forEach((t) => {
        const on = t.dataset.mktTab === market;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
    });
    const title = $('[data-terminal-title]');
    const sub = $('[data-universe-label]');
    if (title && MARKET_TAB_TITLES[market]) title.childNodes[0].nodeValue = MARKET_TAB_TITLES[market][0];
    if (sub && MARKET_TAB_TITLES[market]) sub.textContent = MARKET_TAB_TITLES[market][1];

    /* sector filter availability */
    const sectorField = $('[data-mkt-sector]');
    if (sectorField) {
        sectorField.value = 'all';
        TERMINAL.filters.sector = 'all';
        const meta = (TERMINAL.data[market] || {}).meta || {};
        if (market === 'crypto' || !(meta.sectors || []).length) {
            sectorField.closest('.field').hidden = true;
        } else {
            sectorField.closest('.field').hidden = false;
            sectorField.innerHTML = '<option value="all">All sectors</option>'
                + meta.sectors.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        }
    }

    const refreshBtn = $('[data-refresh-market]');
    if (refreshBtn) refreshBtn.dataset.refreshMarket = market;

    renderTerminalTable();
    renderOverviewCards();
}

function terminalSrcInfo(payload) {
    const meta = payload.meta || {};
    const src = (meta.source || '').toUpperCase();
    const t = meta.updated_at ? fmt.timeHM(meta.updated_at) : '';
    if (meta.data_mode === 'live') return { text: `LIVE · ${src} · ${t}`, mode: '' };
    if (meta.data_mode === 'delayed') return { text: `DELAYED · ${src} · ${t}`, mode: 'delayed' };
    if (meta.data_mode === 'partial') return { text: `PARTIAL LIVE · ${src} · ${t}`, mode: 'delayed' };
    return { text: 'REFERENCE SNAPSHOT · VALIDATED', mode: 'delayed' };
}

function setSrcPill(key, text, mode) {
    const el = $(`[data-src="${key}"]`);
    if (!el) return;
    const dot = el.querySelector('.src-dot');
    const txt = el.querySelector('[data-src-text]');
    if (txt) txt.textContent = text;
    if (dot) dot.className = 'src-dot' + (mode === 'delayed' ? ' src-dot--delayed' : mode === 'error' ? ' src-dot--error' : '');
}

function filterTerminalRows(payload) {
    let rows = (payload.rows || []).slice();
    const { q, sector, sort } = TERMINAL.filters;
    if (q) rows = rows.filter((r) => `${r.name} ${r.symbol}`.toLowerCase().includes(q));
    if (sector !== 'all' && payload.market !== 'crypto') rows = rows.filter((r) => r.sector === sector);
    const num = (v) => (v == null || Number.isNaN(+v) ? -Infinity : +v);
    const sorters = {
        'rank': (a, b) => (a.rank ?? 99) - (b.rank ?? 99),
        'change-desc': (a, b) => num(b.change) - num(a.change),
        'change-asc': (a, b) => num(a.change) - num(b.change),
        'volume-desc': (a, b) => num(b.volume) - num(a.volume),
        'cap-desc': (a, b) => num(b.market_cap) - num(a.market_cap),
        'name-asc': (a, b) => String(a.name).localeCompare(String(b.name)),
    };
    rows.sort(sorters[sort] || sorters.rank);
    return rows;
}

function renderTerminalTable() {
    const payload = TERMINAL.data[TERMINAL.active];
    const table = $('[data-table="terminal"]');
    const tbody = $('[data-tbody="terminal"]');
    const noMatch = $('[data-state="terminal-nomatch"]');
    const count = $('[data-mkt-count]');
    if (!payload || !tbody) return;

    const rows = filterTerminalRows(payload);
    const meta = payload.meta || {};
    const isCrypto = TERMINAL.active === 'crypto';

    /* the circulating-supply column exists only in the cryptocurrency universe */
    const supplyTh = $('[data-col="supply"]');
    if (supplyTh) supplyTh.hidden = !isCrypto;

    if (count) count.textContent = `${rows.length} / ${meta.count || (payload.rows || []).length} INSTRUMENTS`;

    if (!rows.length) {
        if (table) table.hidden = true;
        if (noMatch) noMatch.hidden = false;
        return;
    }
    if (noMatch) noMatch.hidden = true;
    if (table) table.hidden = false;

    const currency = meta.currency || 'USD';
    tbody.innerHTML = rows.map((row, i) => {
        const rowCur = row.currency || currency;
        const glyph = escapeHtml(String(row.symbol || row.name || '?').slice(0, 2).toUpperCase());
        const name = escapeHtml(row.name);
        const sym = escapeHtml(String(row.symbol || '').toUpperCase());
        /* crypto logos come from the provider payload; a monogram is the fallback */
        const logo = isCrypto && row.image
            ? `<img class="asset-logo" src="${escapeHtml(row.image)}" alt="" width="22" height="22" loading="lazy" decoding="async">` : '';
        const glyphCls = logo ? 'glyph glyph--tucked' : 'glyph';
        const refCap = row.market_cap_source === 'reference' && row.market_cap ? '<sup class="ref-mark" title="Reference snapshot value">R</sup>' : '';
        const supply = isCrypto
            ? (row.circulating_supply != null ? `${fmt.numCompact(row.circulating_supply)} ${sym}` : '—') : '';
        return `<tr tabindex="0" role="button" aria-label="Open ${sym} details" data-drawer-open="${TERMINAL.active}|${escapeHtml(row.symbol)}">
            <td class="rank">${String(row.rank || i + 1).padStart(2, '0')}</td>
            <td><span class="asset"><span class="${glyphCls}" aria-hidden="true">${glyph}</span>${logo}${name}</span></td>
            <td class="sym">${sym}</td>
            <td class="num">${fmt.money(row.price, rowCur)}</td>
            <td class="num ${fmt.changeClass(row.change)}">${fmt.pct(row.change)}</td>
            <td class="num">${fmt.compactCur(row.market_cap, currency)}${refCap}</td>
            <td class="num">${row.volume == null ? '—' : fmt.numCompact(row.volume)}</td>
            <td class="num" ${isCrypto ? '' : 'hidden'}>${supply}</td>
        </tr>`;
    }).join('');

    /* a failed logo falls back to the monogram glyph, never a broken image */
    $$('.asset-logo', tbody).forEach((img) => {
        img.addEventListener('error', () => {
            img.previousElementSibling && img.previousElementSibling.classList.remove('glyph--tucked');
            img.remove();
        }, { once: true });
    });

    const info = terminalSrcInfo(payload);
    setSrcPill('terminal', info.text, info.mode);
}

function renderOverviewCards() {
    TERMINAL.markets.forEach((market) => {
        const payload = TERMINAL.data[market];
        if (!payload) return;
        const rows = (payload.rows || []).filter((r) => r.change != null);
        const caps = (payload.rows || []).map((r) => +r.market_cap || 0).reduce((a, b) => a + b, 0);
        const advancers = rows.filter((r) => +r.change > 0).length;
        const decliners = rows.filter((r) => +r.change < 0).length;
        let mover = null;
        rows.forEach((r) => { if (!mover || Math.abs(+r.change) > Math.abs(+mover.change)) mover = r; });
        const cur = (payload.meta || {}).currency || 'USD';
        const set = (sel, val) => { const el = $(`[data-ov="${market}-${sel}"]`); if (el) el.textContent = val; };
        set('total', caps > 0 ? fmt.compactCur(caps, cur) : '—');
        const sentimentEl = $(`[data-ov="${market}-sentiment"]`);
        if (sentimentEl) {
            sentimentEl.textContent = rows.length ? `${advancers}▲ / ${decliners}▼` : '—';
            sentimentEl.className = 'mono ' + (advancers > decliners ? 'sentiment-up' : advancers < decliners ? 'sentiment-down' : '');
        }
        const moverEl = $(`[data-ov="${market}-mover"]`);
        if (moverEl) {
            moverEl.textContent = mover ? `${mover.symbol ? String(mover.symbol).toUpperCase() : '—'} ${fmt.pct(mover.change)}` : '—';
            moverEl.className = 'mono ' + fmt.changeClass(mover ? mover.change : null);
        }
        const info = terminalSrcInfo(payload);
        setSrcPill(market, info.text, info.mode);
        const note = $(`[data-ov-note="${market}"]`);
        if (note) {
            const meta = payload.meta || {};
            note.textContent = (meta.delay_label || '').toUpperCase()
                + (meta.data_mode === 'reference' ? ' · SHOWING VALIDATED REFERENCE SNAPSHOT' : '')
                + (meta.data_mode === 'partial' ? ' · PARTIAL LIVE' : '');
        }
    });
}

/* --- first-party ticker tape (fed by the central service, no external widget) --- */
function renderTicker() {
    const track = $('[data-ticker-track]');
    if (!track) return;
    const items = [];
    const push = (label, price, change, currency) => {
        if (price == null) return;
        items.push(`<span class="tk-item"><b>${escapeHtml(label)}</b><span class="tk-price">${escapeHtml(fmt.money(price, currency || 'USD'))}</span><em class="${fmt.changeClass(change)}">${fmt.pct(change)}</em></span>`);
    };
    const crypto = TERMINAL.data.crypto;
    if (crypto) (crypto.rows || []).slice(0, 5).forEach((r) => push(r.symbol, r.price, r.change, 'USD'));
    if (TERMINAL.snapshot && Array.isArray(TERMINAL.snapshot.indices)) {
        const idx = TERMINAL.snapshot.indices;
        if (idx[0]) push('S&P 500', idx[0].level, idx[0].change_pct);
        if (idx[5]) push('STI · SGX', idx[5].level, idx[5].change_pct);
    }
    const us = TERMINAL.data.us;
    if (us) (us.rows || []).slice(0, 4).forEach((r) => push(r.symbol, r.price, r.change, 'USD'));
    const sgx = TERMINAL.data.sgx;
    if (sgx) (sgx.rows || []).slice(0, 4).forEach((r) => push(r.symbol, r.price, r.change, 'SGD'));
    if (!items.length) return;
    const html = items.join('');
    if (track.dataset.cloned !== '1' || track.dataset.hash !== String(items.length)) {
        track.innerHTML = html + html;  /* duplicated for the seamless -50% loop */
        track.dataset.cloned = '1';
        track.dataset.hash = String(items.length);
    }
}

/* --- instrument drawer: first-party chart, no external embeds --- */
let drawerChart = null;

function initMarketDrawer() {
    const drawer = $('[data-drawer]');
    const backdrop = $('[data-drawer-backdrop]');
    if (!drawer) return;

    document.addEventListener('click', (e) => {
        const row = e.target.closest('[data-drawer-open]');
        if (row) {
            const [market, symbol] = row.dataset.drawerOpen.split('|');
            openDrawer(market, symbol);
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const row = e.target.closest('[data-drawer-open]');
            if (row) {
                const [market, symbol] = row.dataset.drawerOpen.split('|');
                openDrawer(market, symbol);
            }
        }
    });
    $$('[data-drawer-close]').forEach((b) => b.addEventListener('click', closeDrawer));
    if (backdrop) backdrop.addEventListener('click', closeDrawer);
    $$('[data-range-btn]').forEach((b) => b.addEventListener('click', () => {
        const drawerState = drawerStateCurrent();
        if (!drawerState) return;
        $$('[data-range-btn]').forEach((x) => x.classList.toggle('is-active', x === b));
        loadDrawerChart(drawerState.market, drawerState.symbol, b.dataset.rangeBtn);
    }));
    window.addEventListener('resize', debounce(() => {
        const cur = drawerStateCurrent();
        if (cur && drawerChart && drawerChart.points.length) drawDrawerChart(drawerChart.points, drawerChart.currency);
    }, 200));
}

function drawerStateCurrent() {
    const drawer = $('[data-drawer]');
    if (!drawer || drawer.hidden) return null;
    return { market: drawer.dataset.market, symbol: drawer.dataset.symbol };
}

function openDrawer(market, symbol) {
    const drawer = $('[data-drawer]');
    const backdrop = $('[data-drawer-backdrop]');
    if (!drawer) return;
    const payload = TERMINAL.data[market];
    if (!payload) return;
    const row = (payload.rows || []).find((r) => String(r.symbol).toUpperCase() === String(symbol).toUpperCase());
    if (!row) return;
    drawer.dataset.market = market;
    drawer.dataset.symbol = row.symbol;

    const meta = payload.meta || {};
    const cur = row.currency || meta.currency || 'USD';
    const set = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
    set('[data-drawer-market]', market === 'crypto' ? 'CRYPTOCURRENCY · COINGECKO'
        : market === 'us' ? 'US EQUITY · YAHOO FINANCE' : 'SGX EQUITY · YAHOO FINANCE');
    const nameEl = $('[data-drawer-name]');
    if (nameEl) {
        nameEl.textContent = row.name || String(row.symbol).toUpperCase();
        /* crypto instruments carry the provider logo; nothing is fetched for equities */
        if (market === 'crypto' && row.image) {
            const img = document.createElement('img');
            img.className = 'drawer-logo';
            img.src = row.image;
            img.alt = '';
            img.width = 26;
            img.height = 26;
            img.loading = 'lazy';
            img.addEventListener('error', () => img.remove(), { once: true });
            nameEl.prepend(img);
        }
    }
    set('[data-drawer-sub]', `${String(row.symbol).toUpperCase()} · ${row.sector || ''} · ${cur}`);
    set('[data-drawer-price]', fmt.money(row.price, cur));
    const chgEl = $('[data-drawer-change]');
    if (chgEl) {
        const abs = row.change_abs != null ? ` ${fmt.money(row.change_abs, cur)}` : '';
        chgEl.textContent = fmt.pct(row.change) + abs;
        chgEl.className = 'mono drawer-change ' + fmt.changeClass(row.change);
    }
    const stEl = $('[data-drawer-state]');
    if (stEl) stEl.textContent = row.market_state ? String(row.market_state).toUpperCase() : (market === 'crypto' ? '24/7' : '—');

    const stats = [
        ['OPEN', row.open != null ? fmt.money(row.open, cur) : '—'],
        ['DAY HIGH', row.high != null ? fmt.money(row.high, cur) : '—'],
        ['DAY LOW', row.low != null ? fmt.money(row.low, cur) : '—'],
        ['PREV CLOSE', row.previous_close != null ? fmt.money(row.previous_close, cur) : '—'],
        ['VOLUME', row.volume != null ? fmt.numCompact(row.volume) : '—'],
        ['MARKET CAP', row.market_cap != null ? fmt.compactCur(row.market_cap, cur) + (row.market_cap_source === 'reference' ? ' ·REF' : '') : '—'],
        ['52W HIGH', row.week52_high != null ? fmt.money(row.week52_high, cur) : '—'],
        ['52W LOW', row.week52_low != null ? fmt.money(row.week52_low, cur) : '—'],
    ];
    if (market === 'crypto' && row.circulating_supply != null) {
        stats.push(['CIRCULATING SUPPLY', `${fmt.numCompact(row.circulating_supply)} ${String(row.symbol).toUpperCase()}`]);
    }
    const statsEl = $('[data-drawer-stats]');
    if (statsEl) statsEl.innerHTML = stats.map(([k, v]) => `<div class="ds-item"><dt>${k}</dt><dd class="mono">${v}</dd></div>`).join('');
    const attrEl = $('[data-drawer-attribution]');
    if (attrEl) attrEl.textContent = `${meta.source || ''} · ${meta.delay_label || ''} · AS OF ${fmt.dateTime(row.observed_at || meta.updated_at)} · ${row.data_mode === 'reference' ? 'REFERENCE SNAPSHOT — NOT A LIVE TICK' : 'INDICATIVE, EDUCATIONAL USE ONLY'}`;

    $$('[data-range-btn]').forEach((x) => x.classList.toggle('is-active', x.dataset.rangeBtn === '1d'));

    drawer.hidden = false;
    if (backdrop) backdrop.hidden = false;
    requestAnimationFrame(() => {
        drawer.classList.add('is-open');
        backdrop && backdrop.classList.add('is-open');
    });
    const closeBtn = drawer.querySelector('[data-drawer-close]');
    if (closeBtn) closeBtn.focus();
    loadDrawerChart(market, row.symbol, '1d');
}

function closeDrawer() {
    const drawer = $('[data-drawer]');
    const backdrop = $('[data-drawer-backdrop]');
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove('is-open');
    backdrop && backdrop.classList.remove('is-open');
    setTimeout(() => { drawer.hidden = true; if (backdrop) backdrop.hidden = true; }, 320);
}

async function loadDrawerChart(market, symbol, range) {
    const note = $('[data-drawer-chart-note]');
    if (note) note.textContent = 'LOADING SERIES…';
    const r = await api(`/markets/detail?market=${encodeURIComponent(market)}&symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(range)}`, { silent: true });
    if (!r.ok || !r.data.data) {
        if (note) note.textContent = 'SERIES UNAVAILABLE — THE FEED COULD NOT BE REACHED. NO FABRICATED CHART IS SHOWN.';
        return;
    }
    const d = r.data.data;
    let points = d.points || [];
    const cur = d.currency || 'USD';
    if (points.length && typeof points[0] === 'number') {
        /* crypto sparkline: hourly closes, newest last */
        const nowSec = Math.floor(Date.now() / 1000);
        points = points.map((p, i) => ({ t: nowSec - (points.length - 1 - i) * 3600, c: p }));
    }
    if (note) {
        note.textContent = `${d.interval_label || ''} · ${d.source || ''} · ${d.delay_label || ''}${d.data_mode === 'reference' ? ' · REFERENCE SNAPSHOT' : ''}`;
    }
    drawerChart = { points, currency: cur };
    if (points.length > 1) drawDrawerChart(points, cur);
    else if (note) note.textContent = 'NO SERIES AVAILABLE FOR THIS RANGE.';
}

/* first-party canvas chart — area line, no chart libraries, no external tools */
function drawDrawerChart(points, currency) {
    const canvas = $('[data-drawer-canvas]');
    if (!canvas || !points.length) return;
    const wrap = canvas.parentElement;
    const w = Math.max(wrap.clientWidth, 220);
    const h = Math.max(wrap.clientHeight, 160);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const padL = 8, padR = 58, padT = 14, padB = 26;
    const cw = w - padL - padR, ch = h - padT - padB;
    const vals = points.map((p) => +p.c).filter((v) => Number.isFinite(v));
    if (vals.length < 2) return;
    let min = Math.min(...vals), max = Math.max(...vals);
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    min -= span * 0.06; max += span * 0.06;
    const X = (i) => padL + (i / (points.length - 1)) * cw;
    const Y = (v) => padT + (1 - (v - min) / (max - min)) * ch;
    const upTrend = vals[vals.length - 1] >= vals[0];
    const stroke = upTrend ? '#00D19A' : '#FF536C';

    /* grid + y labels */
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.fillStyle = '#5A6675';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    for (let g = 0; g <= 3; g++) {
        const v = min + ((max - min) * g) / 3;
        const y = Y(v);
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + cw, y); ctx.stroke();
        ctx.fillText(v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 1 ? v.toFixed(2) : v.toPrecision(4), padL + cw + 8, y + 3);
    }
    /* x labels: first / middle / last */
    ctx.textAlign = 'center';
    const fmtT = (t) => {
        const d = new Date(t * 1000);
        const spanMs = (points[points.length - 1].t - points[0].t) * 1000;
        if (spanMs > 86400000 * 35) return d.toLocaleDateString('en-GB', { month: 'short', day: '2-digit' });
        if (spanMs > 86400000) return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    };
    [0, Math.floor((points.length - 1) / 2), points.length - 1].forEach((i) => {
        if (points[i] && points[i].t) ctx.fillText(fmtT(points[i].t), X(i), h - 8);
    });

    /* area fill */
    const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
    const col = upTrend ? '0,209,154' : '255,83,108';
    grad.addColorStop(0, `rgba(${col},0.28)`);
    grad.addColorStop(1, `rgba(${col},0.0)`);
    ctx.beginPath();
    points.forEach((p, i) => { const x = X(i), y = Y(+p.c); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.lineTo(X(points.length - 1), padT + ch);
    ctx.lineTo(X(0), padT + ch);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    /* last point marker */
    const last = points[points.length - 1];
    ctx.beginPath();
    ctx.arc(X(points.length - 1), Y(+last.c), 3, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
    void currency;
}

/* ============================================================================
   09b. TECHNICAL CHART — hosted TradingView Advanced Chart (iframe)
   A ready-made, provider-hosted candlestick chart embedded directly in the
   Markets page. There is no club-side chart engine and no OHLCV endpoint:
   the widget's candles, volume, timeframes, drawing tools and indicators
   are the provider's own, so no additional data-fetching infrastructure is
   involved.

   · Three market categories switch without leaving the page:
     CRYPTOCURRENCY · US EQUITY · SINGAPORE — SGX.
   · Every instrument below was verified against the widget's free feeds
     before being listed, so no curated selection can land on the provider's
     "symbol isn't available here" state. Direct SGX and US-index feeds are
     premium-entitled on every free hosted chart — Singapore companies are
     therefore served through their US OTC ADR quotations (USD) and US
     benchmarks through their listed ETF proxies (QQQ · SPY · DIA), each
     named honestly in the selector.
   · The hosted widget boots lazily as the section approaches the viewport,
     and re-navigates in place when the instrument or timeframe changes.
   ============================================================================ */
const TECH_TV_GROUPS = {
    crypto: {
        label: 'CRYPTOCURRENCY',
        groups: [
            { label: 'DIGITAL ASSETS · BINANCE SPOT · USDT PAIRS · INDICATIVE', items: [
                { symbol: 'BINANCE:BTCUSDT', label: 'BTC', name: 'Bitcoin' },
                { symbol: 'BINANCE:ETHUSDT', label: 'ETH', name: 'Ethereum' },
                { symbol: 'BINANCE:SOLUSDT', label: 'SOL', name: 'Solana' },
                { symbol: 'BINANCE:XRPUSDT', label: 'XRP', name: 'XRP' },
                { symbol: 'BINANCE:BNBUSDT', label: 'BNB', name: 'BNB' },
                { symbol: 'BINANCE:ADAUSDT', label: 'ADA', name: 'Cardano' },
                { symbol: 'BINANCE:DOGEUSDT', label: 'DOGE', name: 'Dogecoin' },
                { symbol: 'BINANCE:TRXUSDT', label: 'TRX', name: 'TRON' },
                { symbol: 'BINANCE:AVAXUSDT', label: 'AVAX', name: 'Avalanche' },
                { symbol: 'BINANCE:LINKUSDT', label: 'LINK', name: 'Chainlink' },
                { symbol: 'BINANCE:LTCUSDT', label: 'LTC', name: 'Litecoin' },
            ] },
        ],
    },
    us: {
        label: 'US EQUITY',
        groups: [
            { label: 'MEGA-CAP TECHNOLOGY & SEMICONDUCTORS · NASDAQ', items: [
                { symbol: 'NASDAQ:AAPL', label: 'AAPL', name: 'Apple' },
                { symbol: 'NASDAQ:MSFT', label: 'MSFT', name: 'Microsoft' },
                { symbol: 'NASDAQ:NVDA', label: 'NVDA', name: 'NVIDIA' },
                { symbol: 'NASDAQ:GOOGL', label: 'GOOGL', name: 'Alphabet (Class A)' },
                { symbol: 'NASDAQ:AMZN', label: 'AMZN', name: 'Amazon' },
                { symbol: 'NASDAQ:META', label: 'META', name: 'Meta Platforms' },
                { symbol: 'NASDAQ:TSLA', label: 'TSLA', name: 'Tesla' },
                { symbol: 'NASDAQ:AVGO', label: 'AVGO', name: 'Broadcom' },
                { symbol: 'NASDAQ:AMD', label: 'AMD', name: 'Advanced Micro Devices' },
                { symbol: 'NASDAQ:NFLX', label: 'NFLX', name: 'Netflix' },
                { symbol: 'NASDAQ:COST', label: 'COST', name: 'Costco Wholesale' },
                { symbol: 'NASDAQ:INTC', label: 'INTC', name: 'Intel' },
                { symbol: 'NASDAQ:QCOM', label: 'QCOM', name: 'Qualcomm' },
            ] },
            { label: 'FINANCIALS · CONSUMER · HEALTH · ENERGY · NYSE', items: [
                { symbol: 'NYSE:JPM', label: 'JPM', name: 'JPMorgan Chase' },
                { symbol: 'NYSE:V', label: 'V', name: 'Visa' },
                { symbol: 'NYSE:BRK.B', label: 'BRK.B', name: 'Berkshire Hathaway' },
                { symbol: 'NYSE:BAC', label: 'BAC', name: 'Bank of America' },
                { symbol: 'NYSE:LLY', label: 'LLY', name: 'Eli Lilly' },
                { symbol: 'NYSE:ORCL', label: 'ORCL', name: 'Oracle' },
                { symbol: 'NYSE:KO', label: 'KO', name: 'Coca-Cola' },
                { symbol: 'NYSE:JNJ', label: 'JNJ', name: 'Johnson & Johnson' },
                { symbol: 'NYSE:HD', label: 'HD', name: 'Home Depot' },
                { symbol: 'NYSE:UNH', label: 'UNH', name: 'UnitedHealth Group' },
                { symbol: 'NYSE:XOM', label: 'XOM', name: 'Exxon Mobil' },
            ] },
            { label: 'BENCHMARK INDEX ETFS · LISTED PROXIES · CBOE ONE, 15-MIN DELAYED', items: [
                { symbol: 'NASDAQ:QQQ', label: 'QQQ', name: 'Invesco QQQ — NASDAQ-100 ETF' },
                { symbol: 'AMEX:SPY', label: 'SPY', name: 'SPDR S&P 500 ETF' },
                { symbol: 'AMEX:DIA', label: 'DIA', name: 'SPDR Dow Jones Industrial Average ETF' },
            ] },
        ],
    },
    sgx: {
        label: 'SINGAPORE — SGX',
        groups: [
            { label: 'SGX-LISTED COMPANIES · US OTC ADR QUOTES · USD · 15-MIN DELAYED', items: [
                { symbol: 'OTC:DBSDY', label: 'DBSDY', name: 'DBS Group (SGX D05)' },
                { symbol: 'OTC:OVCHY', label: 'OVCHY', name: 'OCBC (SGX O39)' },
                { symbol: 'OTC:UOVEY', label: 'UOVEY', name: 'UOB (SGX U11)' },
                { symbol: 'OTC:SGAPY', label: 'SGAPY', name: 'Singtel (SGX Z74)' },
                { symbol: 'OTC:KPELY', label: 'KPELY', name: 'Keppel (SGX BN4)' },
                { symbol: 'OTC:WLMIY', label: 'WLMIY', name: 'Wilmar International (SGX F34)' },
                { symbol: 'OTC:SINGY', label: 'SINGY', name: 'Singapore Airlines (SGX C6L)' },
                { symbol: 'OTC:JMHLY', label: 'JMHLY', name: 'Jardine Matheson (SGX J36)' },
                { symbol: 'OTC:CDEVY', label: 'CDEVY', name: 'City Developments (SGX C09)' },
                { symbol: 'OTC:GIGNY', label: 'GIGNY', name: 'Genting Singapore (SGX G13)' },
                { symbol: 'OTC:UOLGY', label: 'UOLGY', name: 'UOL Group (SGX U14)' },
                { symbol: 'OTC:DFIHY', label: 'DFIHY', name: 'DFI Retail Group (SGX D01)' },
                { symbol: 'OTC:SPXCY', label: 'SPXCY', name: 'Singapore Exchange (SGX S68)' },
            ] },
            { label: 'SINGAPORE DOLLAR REFERENCE', items: [
                { symbol: 'FX_IDC:USDSGD', label: 'USDSGD', name: 'US Dollar / Singapore Dollar' },
            ] },
        ],
    },
};

/* timeframe chips -> the provider widget's bar-interval values */
const TECH_TV_TF = { '1m': '1', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '4h': '240', '1D': 'D', '1W': 'W', '1M': 'M' };

const TECH = {
    group: 'crypto',              // active market category: crypto | us | sgx
    symbol: 'BINANCE:BTCUSDT',   // active instrument (a verified provider symbol)
    tf: '1D',                     // active timeframe: 1m 5m 15m 30m 1h 4h 1D 1W 1M
    started: false,               // true once the hosted widget has booted
};

function initTechChart() {
    const section = $('[data-chart-section]');
    if (!section) return;

    renderTechInstrumentSelect();

    /* market-category tabs */
    $$('[data-tech-group]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const g = btn.dataset.techGroup;
            if (!TECH_TV_GROUPS[g] || g === TECH.group) return;
            TECH.group = g;
            TECH.symbol = TECH_TV_GROUPS[g].groups[0].items[0].symbol;
            $$('[data-tech-group]').forEach((b) => {
                const on = b === btn;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-selected', String(on));
            });
            renderTechInstrumentSelect();
            if (TECH.started) updateTechFrame();
        });
    });

    /* instrument dropdown */
    const sel = $('[data-tech-instrument]');
    if (sel) sel.addEventListener('change', () => {
        if (!sel.value || sel.value === TECH.symbol) return;
        TECH.symbol = sel.value;
        if (TECH.started) updateTechFrame();
    });

    /* timeframe chips — re-navigate the hosted chart to the new bar interval */
    updateTechRangeChips();
    $$('[data-tech-range]').forEach((btn) => btn.addEventListener('click', () => {
        if (btn.dataset.techRange === TECH.tf) return;
        TECH.tf = btn.dataset.techRange;
        updateTechRangeChips();
        if (TECH.started) updateTechFrame();
    }));

    /* lazy-load: the hosted widget only boots as the section approaches the viewport */
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    io.disconnect();
                    TECH.started = true;
                    updateTechFrame();
                }
            });
        }, { rootMargin: '600px 0px' });
        io.observe(section);
    } else {
        TECH.started = true;
        updateTechFrame();
    }
}

/* --- instrument dropdown for the active category ------------------------- */
function renderTechInstrumentSelect() {
    const sel = $('[data-tech-instrument]');
    if (!sel) return;
    const group = TECH_TV_GROUPS[TECH.group];
    sel.innerHTML = '';
    group.groups.forEach((g) => {
        const og = document.createElement('optgroup');
        og.label = g.label;
        g.items.forEach((inst) => {
            const o = document.createElement('option');
            o.value = inst.symbol;
            o.textContent = inst.label === inst.name ? inst.label : `${inst.label} — ${inst.name}`;
            if (inst.symbol === TECH.symbol) o.selected = true;
            og.appendChild(o);
        });
        sel.appendChild(og);
    });
}

function updateTechRangeChips() {
    $$('[data-tech-range]').forEach((b) => {
        const on = b.dataset.techRange === TECH.tf;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
    });
}

/* --- metadata for the active instrument (iframe title) -------------------- */
function techInstrument(symbol) {
    for (const g of Object.values(TECH_TV_GROUPS)) {
        for (const grp of g.groups) {
            const hit = grp.items.find((i) => i.symbol === symbol);
            if (hit) return hit;
        }
    }
    return null;
}

/* --- the provider's own widget URL (the loader script's embed contract):
       locale/symbol travel as query params, the full settings JSON travels
       URL-encoded in the fragment ------------------------------------------- */
function techWidgetUrl(symbol, interval) {
    const settings = {
        symbol: symbol,
        interval: interval,
        timezone: 'Asia/Singapore',
        theme: 'dark',
        style: '1',
        locale: 'en',
        enable_publishing: false,
        allow_symbol_change: true,
        withdateranges: true,
        hide_side_toolbar: false,
        save_image: false,
        details: false,
        hotlist: false,
        calendar: false,
    };
    return 'https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale=en&symbol=' +
        encodeURIComponent(symbol) + '#' + encodeURIComponent(JSON.stringify(settings));
}

/* --- render: a fresh iframe per selection ---------------------------------
   The hosted chart must boot fresh for every instrument or timeframe
   change: re-navigating an already-live widget iframe leaves its data
   subscription empty. The previous iframe is therefore discarded and a
   new one mounted — the same way the provider's own embed loader works. */
function updateTechFrame() {
    const mount = $('[data-tech-mount]');
    if (!mount) return;
    const skeleton = $('[data-chart-skeleton]');
    const inst = techInstrument(TECH.symbol);
    const title = `${inst ? inst.name : TECH.symbol} — candlestick chart`;
    if (skeleton) skeleton.hidden = false;
    mount.innerHTML = '';
    const frame = document.createElement('iframe');
    frame.className = 'chart-embed';
    frame.setAttribute('title', title);
    frame.addEventListener('load', () => { if (skeleton) skeleton.hidden = true; });
    frame.src = techWidgetUrl(TECH.symbol, TECH_TV_TF[TECH.tf] || 'D');
    mount.appendChild(frame);
}


/* ----------------------------------------------------------------------------
   10. MEMBERSHIP — static presentation (no configuration API in this phase)
   ---------------------------------------------------------------------------- */
function initMembership() { /* pricing panel stays in its authored pre-launch presentation */ }

/* ============================================================================
   11. REGISTRATION — in-browser record generation
   No database, no network submission. The form is validated locally and the
   record is generated as a branded PDF (jsPDF, self-hosted) or a PNG card,
   both produced entirely on the client. No account is ever created.
   ============================================================================ */
const REGISTER_RULES = {
    full_name: { test: (v) => notEmpty(v) && String(v).length >= 2, message: 'Enter your full name (2+ characters).' },
    phone: { test: (v) => notEmpty(v) && /^[+()\-\s\d]{7,20}$/.test(v), message: 'Enter a valid telephone number.' },
    city: { test: notEmpty, message: 'City is required.' },
    state: { test: notEmpty, message: 'State / province is required.' },
    postal_code: { test: notEmpty, message: 'Postal code is required.' },
    country: { test: notEmpty, message: 'Select your country.' },
    token_quantity: { test: (v) => Number.isInteger(+v) && +v >= 0 && +v <= 9999, message: 'Enter a whole number of pieces (0–9999).' },
};

function initRegister() {
    const form = $('[data-register-form]');
    if (!form) return;
    const steps = $$('[data-progress-steps] i');
    const lastRecord = { ref: null, vals: null, generatedAt: null };
    const qrState = { custom: false };

    function updateProgress() {
        const groups = [
            ['full_name', 'phone'],
            ['city', 'state', 'postal_code', 'country', 'token_quantity'],
        ];
        const vals = formData(form);
        const consents = ['reg-terms', 'reg-privacy', 'reg-datanotice'].every((id) => { const el = $(`#${id}`); return el && el.checked; });
        groups.forEach((g, i) => {
            const ok = g.every((n) => REGISTER_RULES[n] && REGISTER_RULES[n].test(vals[n], vals));
            if (steps[i]) steps[i].classList.toggle('is-done', ok);
        });
        if (steps[2]) steps[2].classList.toggle('is-done', qrState.custom);
        if (steps[3]) steps[3].classList.toggle('is-done', consents);
    }

    form.addEventListener('input', (e) => {
        const name = e.target.name;
        if (!name || !REGISTER_RULES[name]) return;
        setFieldError(name, REGISTER_RULES[name].test(e.target.value, formData(form)) ? '' : REGISTER_RULES[name].message);
        updateProgress();
    });
    form.addEventListener('change', (e) => {
        if (e.target.type === 'checkbox') updateProgress();
    });

    /* --- club payment QR: served from assets/images — the club drops their file in
       as payment-qr.png / .jpg / .jpeg / .webp / .svg and the page picks it up
       automatically; the built-in placeholder shows only while it is missing --- */
    const qrImg = $('#payment-qr-img');
    (function probeQr(i) {
        const formats = ['png', 'jpg', 'jpeg', 'webp', 'svg'];
        if (!qrImg || i >= formats.length) return;
        const probe = new Image();
        probe.onload = () => {
            qrImg.src = probe.src;
            qrState.custom = true;
            updateProgress();
        };
        probe.onerror = () => probeQr(i + 1);
        probe.src = `/assets/images/payment-qr.${formats[i]}`;
    })(0);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        clearFormErrors(form);
        const vals = formData(form);
        let valid = true;
        for (const [name, rule] of Object.entries(REGISTER_RULES)) {
            if (!rule.test(vals[name], vals)) { setFieldError(name, rule.message); valid = false; }
        }
        for (const [id, field] of [['reg-terms', 'agree_terms'], ['reg-privacy', 'agree_privacy'], ['reg-datanotice', 'agree_data_notice']]) {
            const box = $(`#${id}`);
            const wrap = form.querySelector(`[data-field="${field}"]`);
            if (box && !box.checked) {
                valid = false;
                if (wrap) {
                    wrap.classList.add('invalid');
                    const err = wrap.querySelector('[data-error]');
                    if (err) err.textContent = 'This consent is required to generate the record.';
                }
            } else if (wrap) {
                wrap.classList.remove('invalid');
                const err = wrap.querySelector('[data-error]');
                if (err) err.textContent = '';
            }
        }
        if (!valid) {
            showFormError(form, 'Some fields need attention before the document can be generated.');
            const firstBad = form.querySelector('.invalid input, .invalid select');
            if (firstBad) firstBad.focus();
            return;
        }

        /* generate the record — entirely client-side */
        setSubmitLoading(form, true, 'GENERATING…');
        setTimeout(() => {
            const ref = 'TTC-' + Date.now().toString(36).toUpperCase().slice(-5) + '-' +
                Math.random().toString(36).toUpperCase().slice(2, 6);
            lastRecord.ref = ref;
            lastRecord.vals = vals;
            lastRecord.generatedAt = new Date();

            const success = $('[data-register-success]');
            const nameEl = $('#success-name');
            const refEl = $('[data-success-ref]');
            if (nameEl) nameEl.textContent = vals.full_name;
            if (refEl) refEl.textContent = ref;
            if (success) success.hidden = false;
            const head = $('[data-register-head]');
            if (head) head.style.display = 'none';
            form.style.display = 'none';
            const meta = $('.register-meta');
            if (meta) meta.style.display = 'none';
            const prog = $('.progress-steps');
            if (prog) prog.style.display = 'none';
            setSubmitLoading(form, false);
            toast('Registration record generated in your browser — ready to download.', 'success');
            success.scrollIntoView({ behavior: state.reducedMotion ? 'auto' : 'smooth', block: 'center' });
        }, 350);
    });

    /* download actions */
    document.addEventListener('click', async (e) => {
        const pdfBtn = e.target.closest('[data-download-pdf]');
        const pngBtn = e.target.closest('[data-download-png]');
        const editBtn = e.target.closest('[data-edit-again]');
        if (editBtn) {
            const success = $('[data-register-success]');
            const head = $('[data-register-head]');
            if (success) success.hidden = true;
            if (head) head.style.display = '';
            const formEl = $('[data-register-form]');
            if (formEl) formEl.style.display = '';
            const meta = $('.register-meta');
            if (meta) meta.style.display = '';
            const prog = $('.progress-steps');
            if (prog) prog.style.display = '';
            return;
        }
        if (!pdfBtn && !pngBtn) return;
        if (!lastRecord.ref) return;
        const base = `TTC-Registration-Record-${lastRecord.ref}`;
        if (pdfBtn) {
            const ok = generateRecordPdf(lastRecord);
            if (!ok) toast('The PDF engine did not load — use the PNG download instead.', 'error');
            return;
        }
        if (pngBtn) {
            const blob = await generateRecordPng(lastRecord);
            if (!blob) { toast('The image could not be rendered.', 'error'); return; }
            downloadBlob(blob, base + '.png');
            toast('Registration image saved.', 'success');
        }
    });
}

function recordFields(record) {
    const v = record.vals;
    return [
        ['FULL NAME', v.full_name],
        ['TELEPHONE', v.phone],
        ['CITY', v.city],
        ['STATE / PROVINCE', v.state],
        ['POSTAL CODE', v.postal_code],
        ['COUNTRY', v.country],
        ['TOKEN-ART PIECES CLAIMED', String(v.token_quantity)],
        ['CONSENTS', 'Terms of Service, Privacy Notice and Personal-Data Notice — agreed'],
        ['REFERENCE', record.ref],
        ['GENERATED', record.generatedAt.toLocaleString('en-GB') + ' (holder local time)'],
    ];
}

/* --- PDF (jsPDF, self-hosted) — branded, vector, printable --- */
function generateRecordPdf(record) {
    const jsPDFCtor = window.jspdf && window.jspdf.jsPDF;
    if (!jsPDFCtor) return false;
    const doc = new jsPDFCtor({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const M = 44;
    const INK = '#0B0F16', GOLD = '#C6AE7D', CYAN = '#36D9FF', PALE = '#D7DEE8', DIM = '#8793A2';

    doc.setFillColor(INK); doc.rect(0, 0, W, H, 'F');
    doc.setDrawColor('#1B2634'); doc.setLineWidth(1);
    doc.rect(M - 14, M - 14, W - 2 * (M - 14), H - 2 * (M - 14));

    /* brand mark — orbit + T */
    const cx = M + 16, cy = M + 16;
    doc.setDrawColor(PALE); doc.setLineWidth(2.2);
    doc.circle(cx + 2, cy + 2, 13, 'S');
    doc.setFillColor(CYAN);
    doc.circle(cx + 11, cy + 11, 1.8, 'F');
    doc.circle(cx - 7, cy - 7, 1.8, 'F');
    doc.setTextColor(PALE); doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
    doc.text('TESLA TOKEN CLUB', cx + 30, cy - 2);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(DIM);
    doc.text('PHYSICAL ARTIFACT · DIGITAL FRONTIER', cx + 30, cy + 9);

    doc.setFont('helvetica', 'bold'); doc.setFontSize(21); doc.setTextColor(PALE);
    doc.text('REGISTRATION RECORD', M, M + 74);
    doc.setDrawColor(GOLD); doc.setLineWidth(1.4);
    doc.line(M, M + 86, M + 128, M + 86);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(DIM);
    doc.text('PRE-LAUNCH PHASE · NO ACCOUNT CREATED · PROCESSED ENTIRELY IN THE HOLDER\'S BROWSER', M, M + 104);

    /* fields */
    let y = M + 140;
    const colW = (W - 2 * M) / 2 - 10;
    recordFields(record).forEach(([label, value], i) => {
        const col = i % 2;
        const rowIdx = Math.floor(i / 2);
        const x = M + col * (colW + 20);
        const ry = y + rowIdx * 46;
        if (ry > H - 210) return; /* stay on one page — 10 fields fit comfortably */
        doc.setFontSize(7); doc.setTextColor(DIM); doc.setFont('helvetica', 'bold');
        doc.text(label, x, ry);
        doc.setDrawColor('#1B2634'); doc.setLineWidth(0.6);
        doc.line(x, ry + 5, x + colW, ry + 5);
        doc.setFontSize(10); doc.setTextColor(PALE); doc.setFont('helvetica', 'normal');
        const v = String(value ?? '—');
        doc.text(v.length > 34 ? v.slice(0, 33) + '…' : v, x, ry + 20);
    });

    y = Math.min(y + Math.ceil(recordFields(record).length / 2) * 46 + 12, H - 150);

    /* notice block */
    doc.setFillColor('#10151F'); doc.setDrawColor('#1B2634');
    doc.roundedRect(M, y, W - 2 * M, 108, 4, 4, 'FD');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(GOLD);
    doc.text('HOW THIS DOCUMENT CAME TO EXIST', M + 14, y + 20);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(DIM);
    const notice = [
        'This record was generated locally in the holder\'s web browser from the details entered on the',
        'registration form. It was never transmitted to a server, stored in a database or attached to any',
        'account — the club\'s membership system is not yet open. The holder should keep this document',
        'safe; it will assist the club in matching the token-art claim when verification opens.',
    ];
    notice.forEach((line, i) => doc.text(line, M + 14, y + 36 + i * 12));

    /* footer */
    doc.setDrawColor('#1B2634'); doc.setLineWidth(0.8);
    doc.line(M, H - 92, W - M, H - 92);
    doc.setFontSize(7); doc.setTextColor(DIM);
    doc.text('The token-art collectible is a physical art object. It is not a security, confers no financial rights, and this document is not a certificate of ownership, membership or title.', M, H - 76);
    doc.text('Tesla Token Club is an independent project with a provisional identity pending trademark clearance; it is not affiliated with, sponsored by, or endorsed by Tesla, Inc.', M, H - 65);
    doc.setTextColor(GOLD); doc.setFont('helvetica', 'bold');
    doc.text('TESLA TOKEN CLUB — REGISTRATION RECORD — ' + record.ref, W / 2, H - 48, { align: 'center' });

    doc.save(`TTC-Registration-Record-${record.ref}.pdf`);
    toast('Registration PDF saved.', 'success');
    return true;
}

/* --- PNG card (hand-drawn canvas, no libraries) --- */
async function generateRecordPng(record) {
    try { await document.fonts.ready; } catch { /* fonts optional */ }
    const Wc = 1240, Hc = 1754; /* A4-ish at 150dpi */
    const canvas = document.createElement('canvas');
    canvas.width = Wc; canvas.height = Hc;
    const ctx = canvas.getContext('2d');

    const INK = '#0B0F16', GOLD = '#C6AE7D', CYAN = '#36D9FF', PALE = '#D7DEE8', DIM = '#8793A2', LINE = '#1B2634';
    ctx.fillStyle = INK; ctx.fillRect(0, 0, Wc, Hc);
    ctx.strokeStyle = LINE; ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, Wc - 112, Hc - 112);

    /* brand mark */
    const cx = 120, cy = 128;
    ctx.strokeStyle = PALE; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx + 4, cy + 4, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = CYAN;
    ctx.beginPath(); ctx.arc(cx + 26, cy + 26, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - 16, cy - 16, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALE;
    ctx.font = '700 30px Sora, Manrope, sans-serif';
    ctx.fillText('TESLA TOKEN CLUB', cx + 64, cy - 2);
    ctx.fillStyle = DIM;
    ctx.font = '400 17px Manrope, sans-serif';
    ctx.fillText('PHYSICAL ARTIFACT · DIGITAL FRONTIER', cx + 64, cy + 22);

    ctx.fillStyle = PALE;
    ctx.font = '700 52px Sora, Manrope, sans-serif';
    ctx.fillText('REGISTRATION RECORD', 120, 300);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(120, 322); ctx.lineTo(360, 322); ctx.stroke();
    ctx.fillStyle = DIM;
    ctx.font = '400 19px Manrope, sans-serif';
    ctx.fillText('PRE-LAUNCH PHASE · NO ACCOUNT CREATED · GENERATED ENTIRELY IN THE HOLDER\'S BROWSER', 120, 356);

    /* fields */
    const fields = recordFields(record);
    let y = 430;
    fields.forEach(([label, value]) => {
        ctx.fillStyle = DIM; ctx.font = '700 17px Manrope, sans-serif';
        ctx.fillText(label, 120, y);
        ctx.strokeStyle = LINE; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(120, y + 10); ctx.lineTo(Wc - 120, y + 10); ctx.stroke();
        ctx.fillStyle = PALE; ctx.font = '400 24px Manrope, sans-serif';
        const v = String(value ?? '—');
        ctx.fillText(v.length > 64 ? v.slice(0, 63) + '…' : v, 120, y + 42);
        y += 78;
    });

    /* notice */
    ctx.fillStyle = '#10151F';
    ctx.strokeStyle = LINE; ctx.lineWidth = 2;
    ctx.fillRect(120, y + 10, Wc - 240, 190);
    ctx.strokeRect(120, y + 10, Wc - 240, 190);
    ctx.fillStyle = GOLD; ctx.font = '700 20px Manrope, sans-serif';
    ctx.fillText('HOW THIS DOCUMENT CAME TO EXIST', 144, y + 46);
    ctx.fillStyle = DIM; ctx.font = '400 17px Manrope, sans-serif';
    [
        'This record was generated locally in the holder\'s web browser from the details entered on the',
        'registration form. It was never transmitted to a server, stored in a database or attached to any',
        'account — the club\'s membership system is not yet open. The holder should keep this document',
        'safe; it will assist the club in matching the token-art claim when verification opens.',
    ].forEach((line, i) => ctx.fillText(line, 144, y + 78 + i * 26));

    /* footer */
    ctx.fillStyle = DIM; ctx.font = '400 16px Manrope, sans-serif';
    ctx.fillText('The token-art collectible is a physical art object. It is not a security, confers no financial rights, and this document is not a certificate of ownership, membership or title.', 120, Hc - 170);
    ctx.fillText('Tesla Token Club is an independent project with a provisional identity pending trademark clearance; not affiliated with, sponsored by, or endorsed by Tesla, Inc.', 120, Hc - 144);
    ctx.fillStyle = GOLD; ctx.font = '700 20px Sora, Manrope, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`TESLA TOKEN CLUB — REGISTRATION RECORD — ${record.ref}`, Wc / 2, Hc - 100);
    ctx.textAlign = 'left';

    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ============================================================================
   12. RESEARCH HUB — curated in-platform briefings
   No server documents, no downloads, no external links: every briefing is
   written by the club's research desk and rendered from this catalog.
   ============================================================================ */
const RESEARCH_CATALOG = [
    {
        id: 'sgx-visitor-guide', category: 'sgx', type: 'primer', featured: true,
        title: 'A Visitor\'s Guide to the Singapore Exchange',
        description: 'How SGX is structured, when it trades, and what makes its listed universe different from the US market.',
        author: 'Club Research Desk', date: '2026-12-12', minutes: 6,
        tags: ['SGX', 'market structure', 'Singapore'],
        body: [
            ['One exchange, many instruments', 'The Singapore Exchange (SGX) is the sole securities exchange in Singapore, operating a Mainboard for established companies alongside Catalist for younger, sponsor-supervised ones. Beyond company shares, SGX is also a significant listing venue for real estate investment trusts (REITs) and business trusts, plus a global hub for derivatives — the club\'s terminal, however, tracks only SGX-listed equities and trusts.'],
            ['When the market is open', 'SGX securities trade in a morning session from 09:00 to 12:00 and an afternoon session from 13:00 to 17:00 Singapore time, with pre-opening routines before the start and closing auctions that complete each day. Quotes shown in the club\'s terminal carry an exchange-delay label because real-time SGX data is a licensed product; delayed figures remain fully usable for education.'],
            ['What makes SGX different', 'Three banking groups anchor the local market, and a long tail of REITs follows them — so index movements often reflect a handful of large names more than the broad tape. Foreign-incorporated companies with primary listings in Singapore, such as Jardine group companies and Thai Beverage, are part of the universe too. Free-float weighting matters: the Straits Times Index counts only shares actually available to trade.'],
            ['Reading the club\'s SGX table', 'The terminal\'s SGX tab lists the top 50 SGX-listed equities by market capitalisation — a broader universe than the 30-member Straits Times Index. Prices are quoted in Singapore dollars, and trusts are marked with their sector so you can see the REIT cluster at a glance.'],
        ],
    },
    {
        id: 'sti-mapped', category: 'sgx', type: 'briefing',
        title: 'The Straits Times Index, Mapped',
        description: 'What the STI measures, how its 30 constituents are chosen, and why it differs from a top-50 universe.',
        author: 'Club Research Desk', date: '2026-12-05', minutes: 5,
        tags: ['SGX', 'indices', 'methodology'],
        body: [
            ['What the STI is', 'The Straits Times Index is Singapore\'s headline equity benchmark. It tracks the top 30 SGX-listed companies by full market capitalisation, adjusted for free float, and is reviewed quarterly by the index operator with input from the exchange.'],
            ['Concentration is the design', 'Because the STI is a market-capitalisation-weighted index of only 30 members, its three banking groups historically carry a meaningful share of the index weight together. A top-50 universe like the club\'s terminal table spreads the same market across more names — banks, industrials, trusts, consumer businesses — which is useful when you want breadth rather than the headline.'],
            ['Index reviews and liquidity', 'Quarterly reviews can add or remove constituents, which reshapes the index\'s character over time. Liquidity and free-float screens sit alongside size, so index membership is not simply "the 30 biggest names". When you compare the STI ribbon figure on the landing page with the 50-name table in the terminal, you are looking at two different lenses on the same market.'],
        ],
    },
    {
        id: 'sgx-reits', category: 'sgx', type: 'primer',
        title: 'Why SGX Loves REITs',
        description: 'Singapore is one of Asia\'s deepest markets for listed property trusts — here is how they work and what to watch.',
        author: 'Club Research Desk', date: '2026-11-27', minutes: 7,
        tags: ['SGX', 'REITs', 'income'],
        body: [
            ['The trust structure', 'A Singapore REIT holds a portfolio of income-producing property — malls, offices, logistics sheds, data centres, hospitals, hotels — and is required to distribute the bulk of its taxable income to unit holders. The trust lists on SGX and trades like a share, which is why the club\'s SGX table marks them with their own sector.'],
            ['What moves them', 'REIT quotes tend to respond to interest-rate expectations, property valuations and occupancy updates. Because distributions are contractual in spirit, the sector often trades more like a bond proxy than a growth stock, and it behaves differently from the banks that dominate the headline index.'],
            ['The umbrella groups', 'Several sponsor families — CapitaLand, Mapletree, Keppel, Frasers — anchor multiple listed trusts each, so a single sponsor\'s fortunes can run through several rows of the terminal\'s SGX table at once. Recognising the families is one of the fastest ways to read the sector.'],
            ['A reading habit', 'The club\'s delay label is worth remembering for trusts too: SGX quotes arrive delayed in the terminal, which is perfectly adequate for studying how the sector trades — and entirely unsuitable for anything transactional, which is not what this club does.'],
        ],
    },
    {
        id: 'crypto-market-prices', category: 'blockchain', type: 'primer',
        title: 'How the Crypto Market Prices Itself',
        description: 'Market cap ranking, stablecoins, and why the same coin shows different prices on different venues.',
        author: 'Club Research Desk', date: '2026-12-10', minutes: 6,
        tags: ['crypto', 'market structure', 'stablecoins'],
        body: [
            ['No central tape', 'Equities have consolidated exchanges, but digital assets trade on many independent venues at once. The "price" you see is a reference — an aggregation of recent trades across venues — which is why the terminal labels crypto figures as indicative and refreshes on a ~60-second cadence rather than tick by tick.'],
            ['Market cap as the organising principle', 'Ranking by market capitalisation — price times circulating supply — is the market\'s default way to sort significance. It is how the club\'s top-50 list is ordered, but it has blind spots: supply schedules change, and ranking is a snapshot of size, not of quality or liquidity.'],
            ['Stablecoins in the ranks', 'Because stablecoins hold large market caps while deliberately holding steady prices, they sit high in any size-ranked table while barely moving. They serve as the market\'s cash lanes — most trading pairs quote against them — which is why a size-ranked table is full of them and why they are still informative to track.'],
            ['Volume tells its own story', 'Reported volume in crypto aggregates venue self-reporting, so treat it as directional rather than audited. The club shows it because breadth matters, with the attribution note keeping the honesty rule visible.'],
        ],
    },
    {
        id: 'crypto-cycle', category: 'blockchain', type: 'briefing',
        title: 'Reading the 24-Hour Cycle',
        description: 'The crypto market never closes — but it still has rhythm. Sessions, weekends, and what "real-time" really means here.',
        author: 'Club Research Desk', date: '2026-11-30', minutes: 5,
        tags: ['crypto', 'sessions', 'data'],
        body: [
            ['A market without a bell', 'Digital asset markets quote continuously — there is no opening auction, no closing print, no settlement pause. The terminal\'s crypto tab is therefore the only one of the three that is genuinely live around the clock, updating on a short cadence while the equity tabs wait for their sessions.'],
            ['Session rhythm still exists', 'Even without official hours, activity clusters when the world\'s financial centres are awake. Asian, European and American sessions hand liquidity to one another, and weekend depth is famously thinner. For education, watching when volume surges is more useful than watching when prices wiggle.'],
            ['Real-time versus reference', 'The club distinguishes its data honestly: crypto rows are labelled real-time with an update cadence, equity rows are labelled exchange-delayed, and when any feed cannot be reached the terminal falls back to a validated reference snapshot with its true observation date — never an invented figure. That distinction is the most important habit this club teaches.'],
        ],
    },
    {
        id: 'crypto-custody', category: 'blockchain', type: 'primer',
        title: 'Custody, Keys and Counterparty Risk',
        description: 'Where digital assets actually live, and why "not your keys" became the market\'s oldest warning.',
        author: 'Club Research Desk', date: '2026-11-21', minutes: 6,
        tags: ['crypto', 'custody', 'risk'],
        body: [
            ['Three places an asset can live', 'Digital assets can be self-custodied — you hold the private key; held on an exchange — the exchange holds the key and owes you a balance; or held through regulated custodians and funds. Each layer moves counterparty risk around rather than eliminating it.'],
            ['The oldest warning', 'Exchange failures across the market\'s history made "not your keys, not your coins" a permanent piece of folklore. The deeper lesson is not about slogans but about tracing who actually owes you what, and what happens if they fail — the same question a share registrar answers for equities.'],
            ['Why the club stays educational', 'Tesla Token Club studies markets; it does not run wallets, take deposits or advise trades. The terminal shows prices to build understanding of market structure — custody literacy is part of that structure, which is why this briefing exists at all.'],
        ],
    },
    {
        id: 'sp500-plain', category: 'us', type: 'primer',
        title: 'The S&P 500 in Plain Language',
        description: 'What America\'s headline index actually measures — float adjustment, sector weights, and why it is not "the market".',
        author: 'Club Research Desk', date: '2026-12-08', minutes: 6,
        tags: ['US', 'indices', 'methodology'],
        body: [
            ['What it is', 'The S&P 500 tracks 500 large US-listed companies chosen by an index committee against size, liquidity and profitability criteria. It is float-adjusted — only shares available to public investors count — and float-weighted by market capitalisation, so the biggest companies move it most.'],
            ['What it is not', 'It is not the 500 biggest companies, and it is not the whole market: thousands of smaller US-listed names live outside it. The club\'s US tab lists the top 50 by market capitalisation, which overlaps the index heavily at the top but is a different universe in principle — no committee, pure size.'],
            ['Concentration happens', 'Large-cap indices periodically become concentrated in whatever sector has grown largest — technology in recent years. When a handful of names carry heavy weight, the index\'s story and the average stock\'s story can diverge; the terminal\'s sector filter is the fastest way to see that divergence for yourself.'],
        ],
    },
    {
        id: 'delayed-vs-realtime', category: 'us', type: 'briefing', featured: false,
        title: 'Reading Delayed Versus Real-Time Data',
        description: 'Why exchanges charge for the instant tape, what a 15-minute delay really costs, and the club\'s honesty rules.',
        author: 'Club Research Desk', date: '2026-12-02', minutes: 4,
        tags: ['US', 'data', 'methodology'],
        body: [
            ['The licensed tape', 'Real-time equity quotes in the US are a licensed product — exchanges sell the live tape to distributors, who resell it. Free public sources, including the one behind the club\'s delayed figures, show the same prices a quarter of an hour late. The price is true; the timestamp is not instant.'],
            ['What a delay changes', 'For education — studying how markets breathe, comparing breadth, watching a week take shape — a 15-minute delay changes almost nothing. For execution it would change everything, which is precisely why the license exists. The club is an education platform, so delayed data is not a compromise; it is the correct tool.'],
            ['The club\'s rules', 'Three habits to keep: check the label before you quote a number; check the "as of" timestamp, because delayed is not the same as stale; and when the terminal falls back to a reference snapshot, read its true observation date. Numbers without labels are how education slides into trading — and this club does not trade.'],
        ],
    },
    {
        id: 'earnings-season', category: 'us', type: 'primer',
        title: 'Earnings Season, Explained',
        description: 'Why a handful of weeks each quarter moves US markets more than the rest of the year combined.',
        author: 'Club Research Desk', date: '2026-11-24', minutes: 5,
        tags: ['US', 'earnings', 'calendar'],
        body: [
            ['The quarterly drumbeat', 'US-listed companies report financial results roughly every quarter, and the weeks when the biggest names report are known as earnings season. Because the top of the market is concentrated, a small number of announcements carries outsized index weight.'],
            ['Guidance beats arithmetic', 'Markets often react more to outlook statements — guidance — than to the reported numbers themselves. A strong quarter with a cautious outlook can fall; a weak quarter with confidence can rise. Watching the reaction rather than the report is the educational habit.'],
            ['Where the terminal fits', 'The US tab\'s change and volume columns concentrate their stories around these weeks. Sort by change on a reporting day and the breadth statistic on the overview card tells you whether the day belonged to the whole market or just a few giants.'],
        ],
    },
    {
        id: 'token-what-it-is', category: 'club', type: 'briefing',
        title: 'What the Token Actually Is',
        description: 'A physical art object, a membership key, and — deliberately — nothing financial.',
        author: 'Club Research Desk', date: '2026-12-15', minutes: 4,
        tags: ['club', 'collectible', 'membership'],
        body: [
            ['A physical artifact', 'The Tesla Token Club collectible is a physical token — machined, engraved, numbered. It exists to be held, displayed and collected; its purpose is membership, not investment. It is not a security, carries no financial rights, and promises no return.'],
            ['What membership will do', 'When the membership system opens, verified ownership of the token will anchor member status, with entitlements to the research library and the club\'s future programme. Registration in the pre-launch phase records your claim — it does not itself create membership.'],
            ['Why this matters', 'The club sits next to a market terminal on purpose: markets are the club\'s subject of study, not its product. Keeping the collectible financial-free and the market data educational-free is the same discipline, applied twice.'],
        ],
    },
    {
        id: 'terminal-data-sources', category: 'club', type: 'briefing',
        title: 'How the Terminal Sources Its Data',
        description: 'One central data service, free public providers, honest fallbacks — a tour of the plumbing behind every number.',
        author: 'Club Research Desk', date: '2026-12-14', minutes: 5,
        tags: ['club', 'data', 'architecture'],
        body: [
            ['One service, every widget', 'Every market figure on this website — the ticker tape, the three terminal tables, the drawer charts, the landing page\'s monumental numbers — comes from a single central market service. Widgets never call outside providers directly, which keeps caching, pacing and attribution consistent everywhere.'],
            ['Free, permitted sources', 'The service uses CoinGecko\'s public API for digital assets, Yahoo Finance\'s public data for US and SGX equities and indices, and a keyless exchange-rate service for currency reference. Requests are paced and cached so the club consumes these free feeds gently.'],
            ['The honesty ladder', 'Every figure is labelled: real-time, delayed, or reference. When a provider cannot be reached, the terminal shows the last validated snapshot with its true observation date rather than inventing anything — the same rule the landing page has followed since its first release.'],
        ],
    },
    {
        id: 'mcap-blind-spots', category: 'club', type: 'briefing',
        title: 'Market Cap and Its Blind Spots',
        description: 'The terminal ranks by market capitalisation — here is what that number hides.',
        author: 'Club Research Desk', date: '2026-11-28', minutes: 5,
        tags: ['methodology', 'market structure'],
        body: [
            ['A constructed number', 'Market capitalisation is price times a share count — and the share count you choose matters. Total shares include stakes that never trade; free float excludes them. Size rankings shift depending on the convention, which is why two websites can honestly disagree.'],
            ['Dual classes and cross-holdings', 'Some companies issue multiple share classes with different votes; some conglomerates hold big stakes in one another. Both distort naive size comparisons — a reason the club\'s universe lists curated operating companies and trusts rather than every security with a ticker.'],
            ['Use it as a map, not a verdict', 'Ranking by size answers "what is big", never "what is good". It is the right sort for orientation — stable, intuitive, comparable across the three markets — and the wrong sort for decisions, which is exactly the boundary between this club\'s purpose and someone else\'s.'],
        ],
    },
];

function initLibrary() {
    const featuredItem = RESEARCH_CATALOG.find((r) => r.featured);
    const catLabels = { all: 'All', blockchain: 'Blockchain', us: 'US Markets', sgx: 'Singapore · SGX', club: 'Club Research' };

    /* chip counts */
    const countFor = (cat) => cat === 'all' ? RESEARCH_CATALOG.length : RESEARCH_CATALOG.filter((r) => r.category === cat).length;
    $$('[data-chip-count]').forEach((el) => { el.textContent = countFor(el.dataset.chipCount); });

    const libState = { category: 'all', type: 'all', q: '', sort: 'newest' };

    /* featured panel */
    const fp = $('[data-featured]');
    if (fp && featuredItem) {
        fp.hidden = false;
        const set = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
        set('[data-f-title]', featuredItem.title);
        set('[data-f-desc]', featuredItem.description);
        set('[data-f-cat]', catLabels[featuredItem.category].toUpperCase());
        set('[data-f-author]', featuredItem.author);
        set('[data-f-date]', fmt.date(featuredItem.date));
        set('[data-f-time]', `${featuredItem.minutes} MIN READ · ${(featuredItem.type || 'briefing').toUpperCase()}`);
        const openBtn = $('[data-f-open]');
        if (openBtn) openBtn.dataset.openBriefing = featuredItem.id;
    }

    const search = $('[data-lib-search]');
    if (search) search.addEventListener('input', debounce(() => {
        libState.q = search.value.trim().toLowerCase();
        renderResearchList();
    }, 260));

    const sortSel = $('[data-lib-sort]');
    if (sortSel) sortSel.addEventListener('change', () => { libState.sort = sortSel.value; renderResearchList(); });

    $$('.library-chips .chip[data-cat]').forEach((chip) => {
        chip.addEventListener('click', () => {
            $$('.library-chips .chip[data-cat]').forEach((c) => c.classList.remove('is-active'));
            chip.classList.add('is-active');
            libState.category = chip.dataset.cat;
            renderResearchList();
        });
    });
    $$('.library-chips--type .chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            $$('.library-chips--type .chip').forEach((c) => c.classList.remove('is-active'));
            chip.classList.add('is-active');
            libState.type = chip.dataset.type;
            renderResearchList();
        });
    });

    const reset = $('[data-lib-reset]');
    if (reset) reset.addEventListener('click', () => {
        libState.category = 'all'; libState.type = 'all'; libState.q = '';
        if (search) search.value = '';
        $$('.library-chips .chip').forEach((c) => c.classList.toggle('is-active', c.dataset.cat === 'all' || c.dataset.type === 'all'));
        renderResearchList();
    });

    renderResearchList();

    function currentList() {
        let items = RESEARCH_CATALOG.slice();
        if (libState.category !== 'all') items = items.filter((r) => r.category === libState.category);
        if (libState.type !== 'all') items = items.filter((r) => (r.type || 'briefing') === libState.type);
        if (libState.q) {
            items = items.filter((r) => `${r.title} ${r.description} ${(r.tags || []).join(' ')} ${r.author}`.toLowerCase().includes(libState.q));
        }
        const sorters = {
            newest: (a, b) => b.date.localeCompare(a.date),
            oldest: (a, b) => a.date.localeCompare(b.date),
            title: (a, b) => a.title.localeCompare(b.title),
            shortest: (a, b) => a.minutes - b.minutes,
        };
        items.sort(sorters[libState.sort] || sorters.newest);
        return items;
    }

    function renderResearchList() {
        const list = $('[data-doc-list]');
        const noMatch = $('[data-state="lib-nomatch"]');
        const countEl = $('[data-lib-count]');
        const items = currentList();
        if (countEl) {
            const total = RESEARCH_CATALOG.length;
            countEl.textContent = `${total} BRIEFINGS IN THE HUB · SHOWING ${items.length}`;
        }
        if (!items.length) {
            if (list) list.innerHTML = '';
            if (noMatch) noMatch.hidden = false;
            return;
        }
        if (noMatch) noMatch.hidden = true;
        if (!list) return;
        const catGlyphs = { blockchain: '◈', us: '★', sgx: '◆', club: 'T' };
        list.innerHTML = items.map((d) => `
            <div class="doc-row" data-doc-row="${d.id}">
                <span class="dr-icon" aria-hidden="true">${catGlyphs[d.category] || '§'}</span>
                <div class="dr-main">
                    <p class="dr-title">${escapeHtml(d.title)}</p>
                    <p class="dr-desc">${escapeHtml(d.description)}</p>
                </div>
                <span class="dr-col">${catLabels[d.category].toUpperCase()}</span>
                <span class="dr-col dr-col--date">${fmt.date(d.date)}</span>
                <span class="dr-col dr-col--size">${d.minutes} MIN</span>
                <div class="dr-actions">
                    <button class="btn btn--outline btn--small" data-open-briefing="${d.id}" type="button">Open</button>
                </div>
            </div>`).join('');
    }
}

/* briefing reader */
document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-briefing]');
    if (!btn) return;
    const item = RESEARCH_CATALOG.find((r) => r.id === btn.dataset.openBriefing);
    if (!item) return;
    const catLabels = { blockchain: 'BLOCKCHAIN & DIGITAL ASSETS', us: 'US MARKETS', sgx: 'SINGAPORE · SGX', club: 'CLUB RESEARCH' };
    const set = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
    set('[data-b-cat]', catLabels[item.category] || 'RESEARCH');
    set('[data-b-title]', item.title);
    const body = $('[data-b-body]');
    if (body) {
        body.innerHTML = item.body.map(([h, p]) => `<h4>${escapeHtml(h)}</h4><p>${escapeHtml(p)}</p>`).join('');
    }
    set('[data-b-meta]', `${item.author} · ${fmt.date(item.date)} · ${item.minutes} MIN READ`);
    openModal('briefing');
});

/* ----------------------------------------------------------------------------
   13. GLOBAL INITIALIZATION
   ---------------------------------------------------------------------------- */
async function boot() {
    initNavigation();
    initReveal();

    switch (PAGE) {
        case 'home':
            initMarketConstellation();
            initLanding();
            break;
        case 'markets': initMarkets(); break;
        case 'membership': initMembership(); break;
        case 'register': initRegister(); break;
        case 'login': /* coming-soon presentation — no interactivity required */ break;
        case 'library': initLibrary(); break;
        default: break;
    }

    /* expose a minimal debug surface */
    window.TTC = { state, api, terminal: TERMINAL, research: RESEARCH_CATALOG, tech: TECH };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
