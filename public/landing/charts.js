/* ============================================================================
   TESLA TOKEN CLUB — CANDLESTICK MARKET REPLAY
   An accelerated replay of REAL historical OHLC data, drawn as a holographic
   candlestick chart inside the cinematic environment.

   · Candles form the way a real candle does: the open is established, the
     price path walks toward the recorded close between the candle's own
     recorded high/low, wicks extend as the extremes are visited, the volume
     bar grows, the candle closes and the next one begins.
   · Bull candles are cyan, bear candles crimson; a luminous last-price line,
     a fine grid and a right-hand price scale keep it a genuine financial chart.
   · Labelled ACCELERATED HISTORICAL MARKET REPLAY with its true instrument,
     source timeframe and data-through timestamp — never presented as live.
   · Honours prefers-reduced-motion by rendering the completed chart once.
   ============================================================================ */

const COLORS = {
    grid: 'rgba(135, 147, 162, 0.15)',
    gridStrong: 'rgba(135, 147, 162, 0.30)',
    bull: '#36D9FF',
    bullFill: 'rgba(54, 217, 255, 0.16)',
    bear: '#FF4D66',
    bearFill: 'rgba(255, 77, 102, 0.14)',
    dim: 'rgba(135, 147, 162, 0.78)',
    last: 'rgba(198, 174, 125, 0.95)',
    volBull: 'rgba(54, 217, 255, 0.34)',
    volBear: 'rgba(255, 77, 102, 0.30)',
};

const MONO = (px) => `500 ${px}px "IBM Plex Mono", ui-monospace, monospace`;

export function createCandleReplay(canvas, cfg) {
    const candles = (cfg.candles || []).filter(
        (c) => c && c.length >= 5 && [1, 2, 3, 4].every((i) => Number.isFinite(+c[i]))
    );
    if (candles.length < 12) return null;

    const hasVolume = candles.every((c) => c.length >= 6 && +c[5] > 0);
    const windowN = Math.max(20, Math.min(cfg.window || 44, candles.length));
    const speed = cfg.speed || 1.7;                        /* candles per second */
    const reduced = Boolean(cfg.reducedMotion);
    const intraday = Boolean(cfg.intraday);

    const g = canvas.getContext('2d');
    let raf = 0;
    let running = false;
    let visible = true;
    let dead = false;

    /* replay state — cursor is a fractional candle index. The window starts
       pre-filled with recent history so the very first frame already reads
       as a live market chart; the accelerated replay then advances it. */
    let cursor = reduced
        ? candles.length - 1
        : Math.min(windowN - 1, candles.length - 1);
    let holdUntil = 0;
    let prevNow = 0;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
        const w = canvas.clientWidth || 640;
        const h = canvas.clientHeight || 320;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (reduced) render();
    }

    function priceRange(from, to) {
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = from; i <= to; i++) {
            lo = Math.min(lo, +candles[i][3]);
            hi = Math.max(hi, +candles[i][2]);
        }
        if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
        const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.02 || 1;
        return [lo - pad, hi + pad];
    }

    /* the forming candle: a plausible intra-candle path that stays strictly
       within this candle's OWN recorded OHLC and finishes at its real close */
    function liveCandle(i, intra) {
        const o = +candles[i][1], h = +candles[i][2], l = +candles[i][3], c = +candles[i][4];
        const up = c >= o;
        const firstTarget = up ? l : h;                    /* visit the far extreme first */
        let price, wickLo, wickHi;
        if (intra < 0.45) {
            const t = intra / 0.45;
            price = o + (firstTarget - o) * t;
            wickLo = Math.min(o, price);
            wickHi = Math.max(o, price);
        } else {
            const t = (intra - 0.45) / 0.55;
            price = firstTarget + (c - firstTarget) * t;
            wickLo = Math.min(o, firstTarget, price);
            wickHi = Math.max(o, firstTarget, price);
        }
        return { o, c, price, wickLo: Math.min(wickLo, l), wickHi: Math.max(wickHi, h), vol: (+candles[i][5] || 0) * intra };
    }

    function render() {
        const w = canvas.clientWidth || 640;
        const h = canvas.clientHeight || 320;
        const padR = 78;
        const padB = 24;
        const padT = 14;
        const volH = hasVolume ? Math.round((h - padT - padB) * 0.18) : 0;
        const plotW = w - padR - 10;
        const plotH = h - padT - padB - (hasVolume ? volH + 10 : 0);
        if (plotW <= 10 || plotH <= 10) return;
        const x0 = 10;

        const frac = cursor - Math.floor(cursor);
        const idx = Math.min(Math.floor(cursor), candles.length - 1);
        const start = Math.max(0, idx - windowN + 1);
        const isForming = !reduced && (frac > 0 || idx < candles.length - 1) && idx < candles.length;
        const lc = isForming ? liveCandle(idx, frac) : null;

        const [lo, hi] = priceRange(start, idx);
        const y = (p) => padT + plotH - ((p - lo) / (hi - lo)) * plotH;
        const slot = plotW / windowN;

        g.clearRect(0, 0, w, h);

        /* ---- grid + price scale ---- */
        g.font = MONO(11);
        g.textBaseline = 'middle';
        for (let k = 0; k <= 5; k++) {
            const p = lo + ((hi - lo) * k) / 5;
            const yy = y(p);
            g.strokeStyle = k === 0 || k === 5 ? COLORS.gridStrong : COLORS.grid;
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(x0, yy);
            g.lineTo(x0 + plotW, yy);
            g.stroke();
            g.fillStyle = COLORS.dim;
            g.textAlign = 'left';
            g.fillText(scaleLabel(p), x0 + plotW + 10, yy);
        }
        for (let k = 0; k <= 6; k++) {
            const xx = x0 + (plotW * k) / 6;
            g.strokeStyle = COLORS.grid;
            g.beginPath();
            g.moveTo(xx, padT);
            g.lineTo(xx, padT + plotH + (hasVolume ? volH + 10 : 0));
            g.stroke();
        }

        /* ---- candles + volume ---- */
        const bodyW = Math.max(2.5, slot * 0.62);
        let maxVol = 1;
        if (hasVolume) for (let i = start; i <= idx; i++) maxVol = Math.max(maxVol, +candles[i][5] || 0);

        for (let i = start; i <= idx; i++) {
            const isLive = isForming && i === idx;
            const o = +candles[i][1], h = +candles[i][2], l = +candles[i][3], c = +candles[i][4];
            const price = isLive ? lc.price : c;
            const wickLo = isLive ? lc.wickLo : l;
            const wickHi = isLive ? lc.wickHi : h;
            const vol = isLive ? lc.vol : (+candles[i][5] || 0);
            const up = price >= o;
            const col = up ? COLORS.bull : COLORS.bear;
            const cx = x0 + (i - start) * slot + slot / 2;
            const yO = y(o), yP = y(price);
            const bodyTop = Math.min(yO, yP);
            const bodyH = Math.max(1.5, Math.abs(yO - yP));
            const yH = y(wickHi), yL = y(wickLo);

            g.strokeStyle = col;
            g.lineWidth = 1.25;
            g.globalAlpha = isLive ? 0.95 : 0.75;
            g.beginPath();
            g.moveTo(cx, yH);
            g.lineTo(cx, bodyTop);
            g.moveTo(cx, bodyTop + bodyH);
            g.lineTo(cx, yL);
            g.stroke();
            g.globalAlpha = 1;

            g.fillStyle = up ? COLORS.bullFill : COLORS.bearFill;
            g.fillRect(cx - bodyW / 2, bodyTop, bodyW, bodyH);
            g.strokeStyle = col;
            g.lineWidth = 1.5;
            g.strokeRect(cx - bodyW / 2, bodyTop, bodyW, bodyH);

            if (hasVolume) {
                const vh = (vol / maxVol) * volH;
                g.fillStyle = up ? COLORS.volBull : COLORS.volBear;
                const vy = padT + plotH + 10 + volH - vh;
                g.fillRect(cx - bodyW / 2, vy, bodyW, vh);
            }
        }

        /* ---- last-price line + tag ---- */
        const lastY = y(isForming ? lc.price : +candles[idx][4]);
        g.setLineDash([5, 4]);
        g.strokeStyle = COLORS.last;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x0, lastY);
        g.lineTo(x0 + plotW, lastY);
        g.stroke();
        g.setLineDash([]);
        const lp = isForming ? lc.price : +candles[idx][4];
        g.fillStyle = 'rgba(198, 174, 125, 0.92)';
        g.fillRect(x0 + plotW + 4, lastY - 9, 72, 18);
        g.fillStyle = '#0A0E15';
        g.font = MONO(11);
        g.textAlign = 'left';
        g.fillText(lp >= 10000 ? lp.toLocaleString('en-US', { maximumFractionDigits: 0 }) : lp.toFixed(2), x0 + plotW + 9, lastY);

        /* ---- time axis ---- */
        g.fillStyle = COLORS.dim;
        g.font = MONO(10);
        g.textAlign = 'center';
        const step = Math.max(1, Math.floor((idx - start) / 5));
        for (let i = start; i <= idx; i += step) {
            const d = new Date(+candles[i][0]);
            const label = intraday
                ? `${String(d.getUTCDate()).padStart(2, '0')} ${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()} ${String(d.getUTCHours()).padStart(2, '0')}:00`
                : `${String(d.getUTCDate()).padStart(2, '0')} ${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()}`;
            const cx = x0 + (i - start) * slot + slot / 2;
            if (cx > x0 + 20 && cx < x0 + plotW - 20) g.fillText(label, cx, h - padB / 2 + 2);
        }

        /* forming-price blip */
        if (isForming) {
            g.fillStyle = lc.price >= lc.o ? COLORS.bull : COLORS.bear;
            g.beginPath();
            g.arc(x0 + (idx - start) * slot + slot / 2, y(lc.price), 2.6, 0, Math.PI * 2);
            g.fill();
        }
    }

    function scaleLabel(p) {
        if (p >= 10000) return (p / 1000).toFixed(1) + 'k';
        if (p >= 100) return p.toFixed(0);
        return p.toFixed(2);
    }

    function tick(now) {
        if (dead) return;
        const dt = Math.min((now - (prevNow || now)) / 1000, 0.08);
        prevNow = now;
        if (running && visible && !document.hidden) {
            if (now >= holdUntil) {
                if (cursor >= candles.length - 1) {
                    cursor = 0;                        /* loop the historical replay */
                } else {
                    cursor = Math.min(cursor + speed * dt, candles.length - 1);
                    if (cursor >= candles.length - 1) holdUntil = now + 2400;
                }
            }
            render();
        }
        raf = requestAnimationFrame(tick);
    }

    function start() {
        if (reduced) { resize(); render(); return; }
        if (running) return;
        running = true;
        raf = requestAnimationFrame(tick);
    }
    function stop() { running = false; }

    const io = new IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        if (visible) start(); else stop();
    }, { threshold: 0.05 });
    io.observe(canvas);

    const onVis = () => { if (document.hidden) stop(); else start(); };
    document.addEventListener('visibilitychange', onVis);

    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => resize()).observe(canvas);
    resize();
    if (reduced) render();

    return { el: canvas, start, stop, destroy() { dead = true; running = false; cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', onVis); } };
}

/* -------------------------------------------------------------- mounting */
export function mountAll(snap, { reducedMotion = false } = {}) {
    const out = [];
    document.querySelectorAll('[data-chart]').forEach((el) => {
        const key = el.dataset.chart;
        const chart = snap && snap.charts && snap.charts[key];
        const canvas = el.querySelector('canvas');
        if (!canvas || !chart || !Array.isArray(chart.candles)) return;
        const replay = createCandleReplay(canvas, {
            candles: chart.candles,
            window: 44,
            speed: key === 'btc_usd' ? 1.9 : 1.3,
            intraday: key === 'btc_usd',
            reducedMotion,
        });
        if (replay) out.push(replay);
    });
    return out;
}
