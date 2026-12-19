/* ============================================================================
   TESLA TOKEN CLUB — LANDING MARKET DATA LAYER
   Fetches the validated daily snapshot from the public endpoint and binds it
   to the landing page: monumental cinematic figures, the market ribbon, the
   FX indicator and "The Frontier, Measured" constellation.

   Number formatting contract:
     USD — international three-digit grouping            $1,575,170,000,000
     INR — Indian two-two-three lakh/crore grouping      ₹14,93,63,94,84,75,000
     Compact INR — lakh crore denomination               ₹149.36 LAKH CRORE

   Every [data-mkt-path] element is hydrated from the snapshot; authored
   static values in the HTML act as the no-JS / offline fallback.
   ============================================================================ */

const API = '/api/v1/public/landing-market-snapshot';

/* --------------------------------------------------------------- formatting */
const nfCache = new Map();
function nf(locale, dec) {
    const key = locale + ':' + dec;
    if (!nfCache.has(key)) nfCache.set(key, new Intl.NumberFormat(locale, { minimumFractionDigits: dec, maximumFractionDigits: dec }));
    return nfCache.get(key);
}

function groupINR(n, dec = 0) {
    const neg = n < 0 ? '-' : '';
    const s = Math.abs(n).toFixed(dec);
    const dot = s.indexOf('.');
    let ip = dot === -1 ? s : s.slice(0, dot);
    const fp = dot === -1 ? '' : s.slice(dot);
    if (ip.length > 3) {
        const tail = ip.slice(-3);
        let head = ip.slice(0, -3);
        const parts = [];
        while (head.length > 2) { parts.unshift(head.slice(-2)); head = head.slice(0, -2); }
        if (head) parts.unshift(head);
        ip = parts.join(',') + ',' + tail;
    }
    return neg + ip + fp;
}

export const fmt = {
    /* full, grouped */
    usd(n, dec = 0) { return n == null || !Number.isFinite(+n) ? '—' : '$' + nf('en-US', dec).format(+n); },
    inr(n, dec = 0) { return n == null || !Number.isFinite(+n) ? '—' : '₹' + groupINR(+n, dec); },

    /* compact trillion mantissa for monumental USD figures: 78.74 */
    tval(n) { const v = +n / 1e12; return Number.isFinite(v) ? nf('en-US', Math.abs(v) >= 10 ? 2 : 3).format(v) : '—'; },

    /* compact lakh-crore mantissa for monumental INR figures: 7,467.05 */
    lcval(n) { const v = +n / 1e12; return Number.isFinite(v) ? nf('en-IN', 2).format(v) : '—'; },

    /* compact dollar scale: $1.58T / $75.88B / $23.9M */
    usdc(n) {
        const v = +n;
        if (!Number.isFinite(v)) return '—';
        if (v >= 1e12) return '$' + nf('en-US', 3).format(v / 1e12).replace(/0+$/, '').replace(/\.$/, '') + 'T';
        if (v >= 1e9) return '$' + nf('en-US', 2).format(v / 1e9) + 'B';
        if (v >= 1e6) return '$' + nf('en-US', 1).format(v / 1e6) + 'M';
        return '$' + nf('en-US', 0).format(v);
    },

    /* plain numbers */
    num(n, dec = 0) { return n == null || !Number.isFinite(+n) ? '—' : nf('en-US', dec).format(+n); },
    numIN(n, dec = 0) { return n == null || !Number.isFinite(+n) ? '—' : groupINR(+n, dec); },

    /* percentages with sign */
    pct(n, dec = 2) {
        if (n == null || !Number.isFinite(+n)) return '—';
        const v = +n;
        return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(dec) + '%';
    },

    /* FX rate ₹94.83 / yield 4.94% / index points */
    fx(n) { return n == null || !Number.isFinite(+n) ? '—' : '₹' + (+n).toFixed(2); },
    yield(n) { return n == null || !Number.isFinite(+n) ? '—' : (+n).toFixed(3) + '%'; },
    pts(n) { return n == null || !Number.isFinite(+n) ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(+n).toFixed(2); },

    text(v) { return v == null ? '—' : String(v); },
};

/* ------------------------------------------------------------------ helpers */
function getPath(obj, path) {
    let cur = obj;
    for (const seg of String(path).split('.')) {
        if (cur == null) return undefined;
        cur = cur[seg];
    }
    return cur;
}

function applyFmt(value, mode) {
    switch (mode) {
        case 'usd': return fmt.usd(value);
        case 'usd2': return fmt.usd(value, 2);
        case 'inr': return fmt.inr(value);
        case 'inr2': return fmt.inr(value, 2);
        case 'tval': return fmt.tval(value);
        case 'lcval': return fmt.lcval(value);
        case 'usdc': return fmt.usdc(value);
        case 'num': return fmt.num(value);
        case 'num2': return fmt.num(value, 2);
        case 'numIN': return fmt.numIN(value);
        case 'numIN2': return fmt.numIN(value, 2);
        case 'pct': return fmt.pct(value);
        case 'fx': return fmt.fx(value);
        case 'yield': return fmt.yield(value);
        case 'pts': return fmt.pts(value);
        default: return fmt.text(value);
    }
}

/* ------------------------------------------------------------ count-up anim */
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

function countUp(el, target, formatter, duration) {
    const dur = duration || (Math.abs(target) >= 1e12 ? 2400 : Math.abs(target) >= 1e9 ? 1900 : 1400);
    const start = performance.now();
    let raf = 0;
    const tick = (now) => {
        const t = Math.min(Math.max((now - start) / dur, 0), 1);
        el.textContent = formatter(target * easeOutExpo(t));
        if (t < 1) raf = requestAnimationFrame(tick);
        else {
            el.textContent = formatter(target);
            el.classList.add('is-set');
            const scope = el.closest('[data-mkt-anim-group]');
            if (scope && Array.from(scope.querySelectorAll('[data-mkt-anim]')).every((v) => v.classList.contains('is-set'))) {
                scope.classList.add('is-live');
            }
        }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
}

/* --------------------------------------------------------------- hydration */
export function hydrate(root, snap) {
    const els = Array.from((root || document).querySelectorAll('[data-mkt-path]'));
    els.forEach((el) => {
        const value = getPath(snap, el.dataset.mktPath);
        const mode = el.dataset.mktFmt || 'text';
        el.textContent = applyFmt(value, mode);
        if (value == null) el.classList.add('mkt-missing');
        /* stash target for count-up */
        if (el.dataset.mktAnim === 'count' && typeof value === 'number' && Number.isFinite(value)) {
            el.dataset.mktTarget = String(value);
        }
    });

    /* stale-data indicators: any block flagged is_stale shows its badge */
    const staleScopes = [
        ['us_equities', 'us_equities.is_stale'],
        ['tesla', 'tesla.is_stale'],
        ['crypto', 'crypto.is_stale'],
        ['fx', 'fx.is_stale'],
    ];
    (root || document).querySelectorAll('[data-mkt-scope]').forEach((el) => {
        const key = el.dataset.mktScope;
        const entry = staleScopes.find((s) => s[0] === key);
        el.classList.toggle('mkt-stale', Boolean(entry && getPath(snap, entry[1])));
    });

    /* per-group as-of labels rendered into dedicated slots */
    (root || document).querySelectorAll('[data-mkt-src]').forEach((el) => {
        const key = el.dataset.mktSrc;
        const src = getPath(snap, key + '.source');
        const asOf = getPath(snap, key + '.as_of_label');
        if (src || asOf) el.textContent = [src, asOf].filter(Boolean).join(' · ');
    });
}

/* ------------------------------------------------------- count-up choreo */
export function armCountUps(root, { reducedMotion = false } = {}) {
    const groups = Array.from((root || document).querySelectorAll('[data-mkt-anim-group]'));
    if (!groups.length) return;
    if (reducedMotion || !('IntersectionObserver' in window)) {
        groups.forEach((g) => g.classList.add('is-live'));
        return;
    }
    const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
            if (!en.isIntersecting) return;
            io.unobserve(en.target);
            Array.from(en.target.querySelectorAll('[data-mkt-anim]')).forEach((el, i) => {
                const target = parseFloat(el.dataset.mktTarget);
                if (!Number.isFinite(target)) { el.classList.add('is-set'); return; }
                el.style.opacity = '1';
                countUp(el, target, (v) => applyFmt(v, el.dataset.mktFmt), undefined);
                void i;
            });
        });
    }, { threshold: 0.25, rootMargin: '0px 0px -6% 0px' });
    groups.forEach((g) => io.observe(g));
}

/* ------------------------------------------------------------- observatory */
const RING_C = 2 * Math.PI * 80;                       /* r=80 in the SVG */

function renderObservatory(snap) {
    const ue = snap.us_equities || {};
    const cr = snap.crypto || {};
    const ts = snap.tesla || {};
    const usTotal = +ue.total_market_cap_usd || 0;

    /* proportional bars — linear share of the US total */
    const scale = {
        us: usTotal,
        crypto: +cr.total_market_cap_usd || 0,
        sgx: +((snap.sgx_equities || {}).total_market_cap_usd) || 0,
        tesla: +ts.market_cap_usd || 0,
        vol: +cr.volume_24h_usd || 0,
    };
    document.querySelectorAll('[data-obs-bar]').forEach((el) => {
        const v = scale[el.dataset.obsBar];
        if (!Number.isFinite(v) || !usTotal) return;
        el.style.width = Math.max(0.12, (v / usTotal) * 100).toFixed(3) + '%';
    });
    document.querySelectorAll('[data-obs-pct]').forEach((el) => {
        const v = scale[el.dataset.obsPct];
        if (!Number.isFinite(v) || !usTotal) return;
        el.textContent = (v / usTotal * 100).toFixed(2) + '% OF US TOTAL';
    });

    /* logarithmic comparison — log10 domain $1B → $100T */
    const logPos = (v) => {
        if (!Number.isFinite(v) || v <= 0) return 0;
        return Math.max(0, Math.min(100, ((Math.log10(v) - 9) / 5) * 100));
    };
    document.querySelectorAll('[data-obs-logbar]').forEach((el) => {
        el.style.width = logPos(scale[el.dataset.obsLogbar]).toFixed(1) + '%';
    });

    /* BTC vs ETH share of the total crypto market */
    const totCrypto = +cr.total_market_cap_usd || 0;
    const btcM = +cr.btc?.market_cap_usd || 0;
    const ethM = +cr.eth?.market_cap_usd || 0;
    const bb = document.querySelector('[data-obs-btcbtc]');
    const be = document.querySelector('[data-obs-btceth]');
    if (bb && totCrypto) bb.style.width = (btcM / totCrypto * 100).toFixed(1) + '%';
    if (be && totCrypto) be.style.width = (ethM / totCrypto * 100).toFixed(1) + '%';

    /* dominance ring — BTC / ETH / everything else, actual market shares */
    const btcDom = +cr.btc?.dominance_pct || 0;
    const ethDom = +cr.eth?.dominance_pct || 0;
    const otherDom = Math.max(0, 100 - btcDom - ethDom);
    const otherEl = document.querySelector('[data-obs-otherdom]');
    if (otherEl && otherDom > 0) otherEl.textContent = otherDom.toFixed(2);
    const segs = [['btc', btcDom], ['eth', ethDom], ['other', otherDom]];
    let acc = 0;
    segs.forEach(([key, share]) => {
        const el = document.querySelector(`[data-obs-ring="${key}"]`);
        if (!el) return;
        const len = (share / 100) * RING_C;
        el.setAttribute('stroke-dasharray', `${len.toFixed(1)} ${RING_C.toFixed(1)}`);
        el.setAttribute('stroke-dashoffset', (-acc).toFixed(1));
        acc += len;
    });
}

/* ------------------------------------------------------------ fetch + init */
let current = null;

export function snapshot() { return current; }

export async function fetchSnapshot() {
    try {
        const r = await fetch(API, { headers: { accept: 'application/json' } });
        if (!r.ok) return null;
        const body = await r.json();
        if (body && body.ok && body.data) return body.data;
        return null;
    } catch {
        return null;
    }
}

/**
 * Landing-page entry point. Loads the snapshot, hydrates every binding,
 * arms the count-up choreography and starts the candlestick replays.
 * Falls back silently to the authored static values when unreachable.
 */
export async function initHome({ charts = null } = {}) {
    const snap = await fetchSnapshot();
    if (!snap) {
        document.querySelectorAll('[data-market-root]').forEach((el) => el.classList.add('mkt-offline'));
        return null;
    }
    current = snap;
    hydrate(document, snap);
    renderObservatory(snap);
    armCountUps(document, { reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
    document.documentElement.classList.add('mkt-live');

    /* seamless marquee: duplicate the ribbon items once for the -50% loop */
    document.querySelectorAll('.mr-track').forEach((track) => {
        if (track.childElementCount && track.dataset.cloned !== '1') {
            track.innerHTML += track.innerHTML;
            track.dataset.cloned = '1';
        }
    });

    if (charts && typeof charts.mountAll === 'function') {
        charts.mountAll(snap, { reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
    }
    window.dispatchEvent(new CustomEvent('ttc:snapshot', { detail: snap }));
    return snap;
}
