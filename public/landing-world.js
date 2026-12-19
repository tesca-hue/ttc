/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · ORCHESTRATOR
   One continuous scroll-driven film: the financial metropolis → the
   exhibition chamber → physical→digital translation → the three worlds →
   the collection finale.

   Loaded lazily by app.js ONLY on the landing page when WebGL + GSAP are
   available and the visitor has not requested reduced motion.
   ============================================================================ */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { buildCity } from './landing/city.js';
import { buildChamber } from './landing/chamber.js';
import { buildTransform } from './landing/transform.js';
import { buildTechnology, buildMarkets, buildResearch } from './landing/worlds.js';
import { buildMonuments } from './landing/monuments.js';
import { clamp01, lerp, smoothstep } from './landing/util.js';

const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;

/* ==========================================================================
   WORLD CONSTANTS — the zones are laid out along the −z axis
   ========================================================================== */
const TOKEN_C = new THREE.Vector3(0, 6.2, -260);
const FINALE_C = new THREE.Vector3(0, 5.6, -670);

/* ==========================================================================
   CAMERA RIGS — one per scene; continuity by shared endpoints
   ========================================================================== */
function buildRigs(T) {
    const cityCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 30, 96),
        new T.Vector3(-7, 18, 46),
        new T.Vector3(7, 11, 6),
        new T.Vector3(-8, 10, -44),
        new T.Vector3(6, 12, -96),
        new T.Vector3(-4, 14, -150),
        new T.Vector3(0, 17, -196),
    ]);
    /* detour to the equity wall (left flank), then onward */
    const eqCurve = new T.CatmullRomCurve3([
        new T.Vector3(-8, 10, -44),
        new T.Vector3(-14, 11, -49),
        new T.Vector3(-20, 11.5, -54),
        new T.Vector3(-23, 12, -58),
    ]);
    /* cross back over the avenue toward the tesla monolith (right flank) */
    const tslCurve = new T.CatmullRomCurve3([
        new T.Vector3(-23, 12, -58),
        new T.Vector3(-10, 12.5, -72),
        new T.Vector3(6, 12, -96),
        new T.Vector3(16, 12.5, -104),
        new T.Vector3(24, 13, -108),
    ]);
    /* descend into the crypto exchange canyon toward the exhibition gate */
    const cryCurve = new T.CatmullRomCurve3([
        new T.Vector3(24, 13, -108),
        new T.Vector3(8, 13.5, -128),
        new T.Vector3(-4, 14, -150),
        new T.Vector3(0, 13.5, -160),
        new T.Vector3(2, 15, -175),
        new T.Vector3(0, 17, -196),
    ]);
    const exCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 17, -196),
        new T.Vector3(0, 27, -224),
        new T.Vector3(6, 13, -246),
        new T.Vector3(2.5, 8.5, -252),
    ]);
    const transCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 6.2, -260),
        new T.Vector3(0, 6.3, -268),
        new T.Vector3(1.6, 6.7, -300),
        new T.Vector3(-1.2, 6.9, -336),
        new T.Vector3(0, 8.0, -372),
    ]);
    const techCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 8.5, -372),
        new T.Vector3(-4.5, 9, -392),
        new T.Vector3(4.5, 10, -412),
        new T.Vector3(0, 10.5, -430),
    ]);
    const marketsCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 10.5, -430),
        new T.Vector3(-5, 11.5, -452),
        new T.Vector3(5, 12.5, -474),
        new T.Vector3(0, 13, -508),
    ]);
    const researchCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 13, -508),
        new T.Vector3(-3, 10, -532),
        new T.Vector3(3, 9.5, -556),
        new T.Vector3(0, 10, -588),
    ]);
    const finaleCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 10, -588),
        new T.Vector3(0, 18, -620),
        new T.Vector3(-9.5, 12.5, -654),
    ]);

    /* scratch vectors reused across frames — the rigs used to allocate these
       per frame (up to a dozen small objects at 60fps), feeding the GC and
       landing as micro-stutters */
    const AHEAD = new THREE.Vector3();
    const LOOK_AT_CRYPTO = new THREE.Vector3(0, 18, -238);
    const LOOK_OFF = new THREE.Vector3();

    return {
        /* 01 — ARRIVAL: high above the haze, the city emerges */
        arrival(t, pos, look) {
            const e = t * t * (3 - 2 * t);
            pos.set(0, lerp(47, 29, e), lerp(170, 96, e));
            look.set(6, lerp(17, 11, e), lerp(-24, -40, e));
            return lerp(40, 46, e);
        },
        /* 02 — METROPOLIS: weaving down the avenue (first half of the city) */
        metropolis(t, pos, look) {
            const ct = t * 0.5;
            cityCurve.getPointAt(ct, pos);
            const ahead = AHEAD;
            cityCurve.getPointAt(Math.min(ct + 0.07, 1), ahead);
            ahead.y -= 2.5;
            look.copy(ahead);
            return 46;
        },
        /* 03 — EQUITY SYSTEM: approach the monumental market-data wall */
        equity(t, pos, look) {
            eqCurve.getPointAt(t, pos);
            /* the wall illuminates as the camera closes in */
            look.set(-40 + t * 1.6, 9.5 + t * 0.9, -62 + t * 0.6);
            return lerp(46, 40, smoothstep(0.08, 0.72, t));
        },
        /* 04 — TESLA VALUATION: cross the avenue to the corporate monolith */
        tesla(t, pos, look) {
            tslCurve.getPointAt(t, pos);
            look.set(42 - t * 1.2, 8 + t * 1.1, -116 + t * 0.4);
            return lerp(40, 43, smoothstep(0, 0.3, t));
        },
        /* 05 — CRYPTO ECONOMY: descend into the exchange canyon */
        crypto(t, pos, look) {
            cryCurve.getPointAt(t, pos);
            const ahead = AHEAD;
            cryCurve.getPointAt(Math.min(t + 0.1, 1), ahead);
            look.copy(ahead);
            look.y += 1.6;
            const b = smoothstep(0.8, 1, t);
            look.lerp(LOOK_AT_CRYPTO, b);
            return lerp(43, 46, t);
        },
        /* 03 — EXHIBITION: descent into the chamber */
        exhibition(t, pos, look) {
            exCurve.getPointAt(t, pos);
            LOOK_OFF.set(0, lerp(3, 0.4, t), 0);
            look.copy(TOKEN_C).add(LOOK_OFF);
            return lerp(46, 38, t);
        },
        /* 04 — ORBIT: full slow circle of the artifact */
        orbit(t, pos, look) {
            const th = lerp(3.45, -0.55, t);
            const r = lerp(24, 9, smoothstep(0, 1, t));
            const y = lerp(13.0, 5.3, t);
            pos.set(TOKEN_C.x + Math.sin(th) * r, y, TOKEN_C.z + Math.cos(th) * r);
            LOOK_OFF.set(0, lerp(1.2, -0.2, t), 0);
            look.copy(TOKEN_C).add(LOOK_OFF);
            return 38;
        },
        /* 05 — TRANSLATION: dive into the token, then through the network */
        translation(t, pos, look) {
            if (t < 0.45) {
                const lt = t / 0.45;
                const th = lerp(-0.55, -0.14, lt);
                const r = lerp(9, 0.9, smoothstep(0, 1, lt));
                pos.set(TOKEN_C.x + Math.sin(th) * r, lerp(5.3, 6.1, lt), TOKEN_C.z + Math.cos(th) * r);
                look.copy(TOKEN_C);
                return lerp(38, 42, lt);
            }
            const lt = (t - 0.45) / 0.55;
            transCurve.getPointAt(lt, pos);
            const ahead = AHEAD;
            transCurve.getPointAt(Math.min(lt + 0.18, 1), ahead);
            look.copy(ahead);
            return lerp(42, 58, smoothstep(0, 0.55, lt)) * (1 - smoothstep(0.75, 1, lt) * 0.16);
        },
        /* 06 — TECHNOLOGY */
        technology(t, pos, look) {
            techCurve.getPointAt(t, pos);
            const ahead = AHEAD;
            techCurve.getPointAt(Math.min(t + 0.15, 1), ahead);
            look.copy(ahead);
            return 50;
        },
        /* 07 — MARKETS */
        markets(t, pos, look) {
            marketsCurve.getPointAt(t, pos);
            const ahead = AHEAD;
            marketsCurve.getPointAt(Math.min(t + 0.15, 1), ahead);
            ahead.y -= 1.5;
            look.copy(ahead);
            return 48;
        },
        /* 08 — RESEARCH */
        research(t, pos, look) {
            researchCurve.getPointAt(t, pos);
            const ahead = AHEAD;
            researchCurve.getPointAt(Math.min(t + 0.15, 1), ahead);
            look.copy(ahead);
            return 46;
        },
        /* 09 — FINALE: approach, then the closing orbit — token framed above the text */
        finale(t, pos, look) {
            look.set(FINALE_C.x, 3.1, FINALE_C.z);
            if (t < 0.35) {
                finaleCurve.getPointAt(t / 0.35, pos);
                return 44;
            }
            const lt = (t - 0.35) / 0.65;
            const th = lerp(-2.62, -1.31, lt);
            const r = lerp(17, 8.5, smoothstep(0, 1, lt));
            const y = lerp(11.5, 6.4, lt);
            pos.set(FINALE_C.x + Math.sin(th) * r, y, FINALE_C.z + Math.cos(th) * r);
            return lerp(44, 40, lt);
        },
    };
}

/* ==========================================================================
   ATMOSPHERE KEYFRAMES — fog / bloom / exposure across the twelve scenes
   (scene boundaries: .051 .160 .257 .358 .471 .546 .640 .734 .797 .861 .918)
   ========================================================================== */
const ATMOS = [
    { p: 0.00, fog: 0.0088, color: 0x05060c, bloom: 0.30, exposure: 0.85 },
    { p: 0.06, fog: 0.0092, color: 0x06080f, bloom: 0.42, exposure: 0.90 },
    { p: 0.13, fog: 0.0105, color: 0x070a12, bloom: 0.40, exposure: 0.90 },
    { p: 0.20, fog: 0.0060, color: 0x04060b, bloom: 0.50, exposure: 0.92 },
    { p: 0.26, fog: 0.0046, color: 0x04060b, bloom: 0.54, exposure: 0.93 },
    { p: 0.31, fog: 0.0050, color: 0x05070c, bloom: 0.50, exposure: 0.92 },
    { p: 0.36, fog: 0.0046, color: 0x03050a, bloom: 0.52, exposure: 0.90 },
    { p: 0.42, fog: 0.0080, color: 0x050312, bloom: 0.56, exposure: 0.88 },
    { p: 0.47, fog: 0.0110, color: 0x020812, bloom: 0.62, exposure: 0.86 },
    { p: 0.53, fog: 0.0090, color: 0x030409, bloom: 0.56, exposure: 0.88 },
    { p: 0.60, fog: 0.0140, color: 0x02030a, bloom: 0.62, exposure: 0.86 },
    { p: 0.67, fog: 0.0130, color: 0x020810, bloom: 0.48, exposure: 0.88 },
    { p: 0.74, fog: 0.0120, color: 0x0a0616, bloom: 0.52, exposure: 0.90 },
    { p: 0.80, fog: 0.0095, color: 0x06070c, bloom: 0.46, exposure: 0.88 },
    { p: 0.87, fog: 0.0060, color: 0x04050a, bloom: 0.42, exposure: 0.87 },
    { p: 0.93, fog: 0.0042, color: 0x04050a, bloom: 0.36, exposure: 0.86 },
    { p: 1.00, fog: 0.0038, color: 0x04050a, bloom: 0.34, exposure: 0.84 },
];

const ATMOS_OUT = { fog: 0, color: 0, bloom: 0, exposure: 1 }; /* reused — no per-frame allocation */
function atmosAt(p) {
    let a = ATMOS[0], b = ATMOS[ATMOS.length - 1];
    for (let i = 0; i < ATMOS.length - 1; i++) {
        if (p >= ATMOS[i].p && p <= ATMOS[i + 1].p) { a = ATMOS[i]; b = ATMOS[i + 1]; break; }
    }
    const t = (p - a.p) / Math.max(b.p - a.p, 1e-5);
    ATMOS_OUT.fog = lerp(a.fog, b.fog, t);
    ATMOS_OUT.color = lerp(a.color, b.color, t);
    ATMOS_OUT.bloom = lerp(a.bloom, b.bloom, t);
    ATMOS_OUT.exposure = lerp(a.exposure, b.exposure, t);
    return ATMOS_OUT;
}

/* ==========================================================================
   MAIN ENTRY
   ========================================================================== */
export async function createCinematic(stage) {
    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    const canvas = $('#stage-canvas', stage);
    const wrap = $('.stage-canvas-wrap', stage);   /* fixed inset:0 — the true viewport */
    const loaderEl = $('[data-stage-loader]', stage);
    const tracks = $$('.scene-track', stage);
    const railItems = $$('.rail-item', stage);
    const chapters = $$('.scene-chapter', stage);

    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    const quality = {
        towersNear: isMobile ? 84 : 156,
        towersFar: isMobile ? 44 : 84,
        streams: isMobile ? 16 : 36,
        bridges: isMobile ? 4 : 11,
        pylons: isMobile ? 28 : 56,
        traffic: isMobile ? 12 : 40,
        motes: isMobile ? 130 : 300,
        beams: !isMobile,
        tokenPoints: isMobile ? 420 : 900,
        networkLines: isMobile ? 600 : 1500,
        tunnelParticles: isMobile ? 200 : 480,
        techNodes: isMobile ? 80 : 160,
        techLines: isMobile ? 320 : 900,
        marketStreams: isMobile ? 5 : 9,
        researchMonoliths: isMobile ? 14 : 24,
        researchParticles: isMobile ? 120 : 220,
        dpr: Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2.0),
        bloom: true,
    };

    /* --------------------------------------------------------------- ctx */
    const ctx = {
        THREE,
        scene: null,
        camera: null,
        renderer: null,
        isMobile,
        quality,
        uTime: { value: 0 },
        uFogColor: { value: new THREE.Color(0x05060c) },
        uFogDensity: { value: 0.021 },
        colors: {
            cyan: new THREE.Color(0x36d9ff),
            uv: new THREE.Color(0x7b5cff),
            crimson: new THREE.Color(0xff3b4e),
            champagne: new THREE.Color(0xc6ae7d),
            white: new THREE.Color(0xf5f7fa),
        },
        tokenTemplate: null,
        camera: null,
        sky: null,
    };

    /* -------------------------------------------------------- renderer */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
    renderer.setPixelRatio(quality.dpr);
    renderer.setSize(wrap.clientWidth, wrap.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x04050a, 1);

    ctx.renderer = renderer;
    ctx.scene = new THREE.Scene();
    ctx.camera = new THREE.PerspectiveCamera(42, wrap.clientWidth / wrap.clientHeight, 0.1, 950);
    ctx.camera.position.set(0, 47, 170);

    /* procedural studio environment for the token's metal reflections */
    {
        const c = document.createElement('canvas');
        c.width = 1024; c.height = 512;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, '#0A0F18'); grad.addColorStop(0.55, '#101722'); grad.addColorStop(1, '#05070B');
        g.fillStyle = grad; g.fillRect(0, 0, 1024, 512);
        const soft = (x, y, w, h, color, a) => { g.globalAlpha = a; g.fillStyle = color; g.fillRect(x, y, w, h); g.globalAlpha = 1; };
        soft(160, 90, 200, 130, '#F2F6FB', 0.9);
        soft(640, 70, 150, 120, '#DFF6FF', 0.55);
        soft(420, 300, 260, 26, '#36D9FF', 0.75);
        soft(880, 320, 110, 60, '#C6AE7D', 0.35);
        soft(60, 330, 90, 40, '#7B5CFF', 0.28);
        const tex = new THREE.CanvasTexture(c);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        const pmrem = new THREE.PMREMGenerator(renderer);
        ctx.scene.environment = pmrem.fromEquirectangular(tex).texture;
        tex.dispose();
        pmrem.dispose();
    }

    /* ------------------------------------------------- post-processing */
    let composer = null;
    let bloomPass = null;
    /* a multisampled render target: the composer draws into this buffer, so
       the canvas antialias flag alone would never reach the image — without
       MSAA here every edge in the film renders with hard jaggies. 4× on
       desktop, 2× on mobile (cheaper tiles), half-float for clean bloom. */
    const rtSize = new THREE.Vector2();
    renderer.getDrawingBufferSize(rtSize);
    const sceneTarget = new THREE.WebGLRenderTarget(rtSize.x, rtSize.y, {
        type: THREE.HalfFloatType,
        samples: isMobile ? 2 : 4,
    });
    composer = new EffectComposer(renderer, sceneTarget);
    composer.setPixelRatio(quality.dpr);
    composer.setSize(wrap.clientWidth, wrap.clientHeight);
    composer.addPass(new RenderPass(ctx.scene, ctx.camera));
    bloomPass = new UnrealBloomPass(
        new THREE.Vector2(wrap.clientWidth, wrap.clientHeight),
        isMobile ? 0.4 : 0.5, 0.5, 0.86
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    /* ------------------------------------------------------------ load */
    let loadProgress = 0;
    const setLoad = (v) => {
        loadProgress = Math.max(loadProgress, v);
        const bar = $('.load-bar i', loaderEl);
        if (bar) bar.style.transform = `scaleX(${loadProgress})`;
    };
    setLoad(0.1);

    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync('/assets/models/token-art.glb');
    ctx.tokenTemplate = gltf.scene;
    gltf.scene.traverse((o) => {
        if (o.isMesh && o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach((m) => { if ('envMapIntensity' in m) m.envMapIntensity = 1.4; });
        }
    });
    setLoad(0.45);

    /* ------------------------------------------------------------ zones */
    const city = buildCity(ctx);
    setLoad(0.55);
    const monuments = buildMonuments(ctx);
    setLoad(0.62);
    const chamber = buildChamber(ctx, { center: TOKEN_C.clone(), radius: 42, height: 44, finale: false });
    const finale = buildChamber(ctx, { center: FINALE_C.clone(), radius: 34, height: 36, finale: true });
    setLoad(0.72);
    const transform = buildTransform(ctx, chamber.tokenGroup);
    const technology = buildTechnology(ctx);
    const markets = buildMarkets(ctx);
    const research = buildResearch(ctx);
    setLoad(0.9);

    /* precompile every material now, while the loader is still up: the eight
       zones light up one by one as the film scrolls, and without this the
       first frame of each new zone stalls on shader compilation — the
       biggest source of mid-scroll hitches in the film. */
    try {
        await renderer.compileAsync(ctx.scene, ctx.camera);
    } catch { /* very old GL drivers: fall back to lazy compilation */ }

    const zones = [
        { group: city.group, from: -1, to: 0.50 },
        { group: monuments.group, from: 0.10, to: 0.53 },
        { group: chamber.group, from: 0.30, to: 0.68 },
        { group: transform.group, from: 0.62, to: 0.80 },
        { group: technology.group, from: 0.66, to: 0.88 },
        { group: markets.group, from: 0.78, to: 0.92 },
        { group: research.group, from: 0.86, to: 0.96 },
        { group: finale.group, from: 0.88, to: 2 },
    ];

    /* ------------------------------------------------------------ rigs */
    const rigs = buildRigs(THREE);
    const SCENES = [
        { key: 'arrival',    label: '01 ARRIVAL' },
        { key: 'metropolis', label: '02 METROPOLIS' },
        { key: 'equity',     label: '03 EQUITY SYSTEM' },
        { key: 'tesla',      label: '04 TESLA VALUATION' },
        { key: 'crypto',     label: '05 DIGITAL ASSETS' },
        { key: 'exhibition', label: '06 EXHIBITION' },
        { key: 'orbit',      label: '07 ORBIT' },
        { key: 'translation', label: '08 TRANSLATION' },
        { key: 'technology', label: '09 TECHNOLOGY' },
        { key: 'markets',    label: '10 MARKETS' },
        { key: 'research',   label: '11 RESEARCH' },
        { key: 'finale',     label: '12 COLLECTION' },
    ];
    /* scroll ranges per scene, measured from the track elements */
    let ranges = [];
    function measureRanges() {
        const stageH = stage.scrollHeight || 1;
        ranges = tracks.map((tr) => {
            const top = tr.offsetTop;
            return { p0: top / stageH, p1: (top + tr.offsetHeight) / stageH };
        });
    }
    measureRanges();

    /* ---------------------------------------------------- smooth scroll */
    const lenis = new window.Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.lagSmoothing(0);
    /* debug/testing handle — the film's scroll belongs to Lenis */
    window.__ttcLenis = lenis;
    window.__ttcDebug = {
        get p() { return p; },
        get target() { return targetP; },
        get ranges() { return ranges; },
        get stageActive() { return stageActive; },
        force(v) { targetP = v; p = v; },      /* test hook: skip camera damping */
        cam() {
            return {
                pos: ctx.camera.position.toArray().map((n) => +n.toFixed(1)),
                look: camLook.toArray().map((n) => +n.toFixed(1)),
                fov: +ctx.camera.fov.toFixed(1),
                fog: +ctx.uFogDensity.value.toFixed(4),
            };
        },
        zones() { return zones.map((z) => [z.group.name, z.group.visible]); },
        info() {
            const i = renderer.info;
            return { calls: i.render.calls, tris: i.render.triangles, geoms: i.memory.geometries, progs: i.programs.length };
        },
    };

    /* CTAs inside the stage scroll the film via Lenis (not native) */
    stage.addEventListener('click', (e) => {
        const a = e.target.closest('[data-scroll-to]');
        if (a) {
            const target = $(a.dataset.scrollTo);
            if (target) {
                e.preventDefault();
                e.stopPropagation();
                lenis.scrollTo(target, { duration: 1.8 });
            }
            return;
        }
        const rail = e.target.closest('.rail-item[data-goto]');
        if (rail) {
            const tr = tracks.find((t) => t.dataset.track === rail.dataset.goto);
            if (tr) lenis.scrollTo(tr, { duration: 2.0 });
        }
    }, true);

    /* ------------------------------------------------- overlay triggers */
    const overlayTriggers = tracks.map((tr, i) => {
        const ch = $('.scene-chapter', tr);
        if (!ch) return null;
        return ScrollTrigger.create({
            trigger: tr,
            start: 'top 62%',
            /* the live window must end BEFORE the sticky chapter starts riding
               up out of its track (which happens when the track bottom crosses
               the viewport bottom). 'bottom 115%' retires the chapter while it
               is still pinned, so its text fades out in place instead of
               sliding up under the fixed site header */
            end: 'bottom 115%',
            onToggle: (self) => ch.classList.toggle('is-live', self.isActive),
            onEnter: () => stage.dataset.scene = SCENES[i].key,
            onEnterBack: () => stage.dataset.scene = SCENES[i].key,
        });
    });

    /* ------------------------------------------------------- master st */
    let targetP = 0;
    let p = 0;
    let lastSceneIdx = -1;
    let stageActive = true;
    ScrollTrigger.create({
        trigger: stage,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => { targetP = self.progress; },
    });
    ScrollTrigger.create({
        trigger: stage,
        start: 'top bottom',
        end: 'bottom top+=120%',
        /* film chrome (rail · market ribbon) fades with the
           canvas once the journey is scrolled past, so the real content
           below the film — market constellation, collection, footer —
           reads clean and stays clickable. onRefresh covers pages that
           load already deep-scrolled (restored position / shared links). */
        onRefresh: (self) => stage.classList.toggle('is-past', !self.isActive),
        onToggle: (self) => {
            stageActive = self.isActive;
            stage.classList.toggle('is-past', !self.isActive);
            const wrap = $('.stage-canvas-wrap', stage);
            if (wrap) gsap.to(wrap, { opacity: self.isActive ? 1 : 0, duration: 0.5, overwrite: true });
        },
    });

    /* ------------------------------------------------------ intro film */
    /* the restored opening statement: brand line, discipline line, then the
       display title lands word by word while the city ignites — the calm
       financial highlights strip settles in beneath it, CTAs last */
    function playIntro() {
        const ch = chapters[0];
        const words = $$('.display-hero .hw', ch);
        const cells = $$('.hs-cell', ch);
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        tl.to(loaderEl, { opacity: 0, duration: 0.45, onComplete: () => loaderEl.classList.add('is-done') })
            .fromTo($('.scene-eyebrow', ch), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6 }, '-=0.1')
            .fromTo($('.scene-sub', ch), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.6 }, '-=0.4')
            .fromTo(words, { opacity: 0, y: 26, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.9, stagger: 0.07 }, '-=0.3')
            .fromTo($('.scene-copy', ch), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7 }, '-=0.55')
            .fromTo($('.hero-strip', ch), { opacity: 0, y: 22, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.85 }, '-=0.4')
            .fromTo(cells, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.55, stagger: 0.1, clearProps: 'opacity,transform' }, '-=0.45')
            .fromTo($('.scene-cta--hero', ch), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6 }, '-=0.35')
            .fromTo($('.stage-rail', stage), { opacity: 0 }, { opacity: 1, duration: 0.8, clearProps: 'opacity' }, '-=0.4');
    }

    /* --------------------------------------------------------- the loop */
    const camPos = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    const rigPosB = new THREE.Vector3();
    const rigLookB = new THREE.Vector3();
    let t0 = null;
    let introPlayed = false;

    /* rig cross-blending: near each scene boundary the outgoing and incoming
       rigs are blended so position, look target and fov stay continuous —
       no jumps, no chunky hand-offs. */
    const BLEND = 0.1;
    function blendedRig(idx, lt, pos, look) {
        const fov = rigs[SCENES[idx].key](lt, pos, look);
        if (lt < BLEND && idx > 0) {
            const prevFov = rigs[SCENES[idx - 1].key](1, rigPosB, rigLookB);
            const w = smoothstep(0, 1, lt / BLEND);
            pos.lerp(rigPosB, 1 - w);
            look.lerp(rigLookB, 1 - w);
            return lerp(prevFov, fov, w);
        }
        if (lt > 1 - BLEND && idx < SCENES.length - 1) {
            const nextFov = rigs[SCENES[idx + 1].key](0, rigPosB, rigLookB);
            const w = smoothstep(0, 1, (lt - (1 - BLEND)) / BLEND);
            pos.lerp(rigPosB, w);
            look.lerp(rigLookB, w);
            return lerp(fov, nextFov, w);
        }
        return fov;
    }

    /* adaptive pixel ratio — steps down under sustained load, back up when
       headroom returns. Hysteresis + a cooldown keep it from oscillating:
       every step re-allocates the bloom targets, and a machine hovering
       between the old thresholds used to flip resolution (and hitch) every
       few seconds. */
    const baseDpr = quality.dpr;
    const DPR_MIN = 1.25;
    let curDpr = baseDpr;
    let fpsAcc = 0, fpsN = 0;
    let dprCooldown = 0;                       /* frames left before another step */
    function applyDpr() {
        renderer.setPixelRatio(curDpr);
        composer.setPixelRatio(curDpr);
        renderer.setSize(wrap.clientWidth, wrap.clientHeight);
        composer.setSize(wrap.clientWidth, wrap.clientHeight);
        dprCooldown = 6;                        /* 6 check periods ≈ 4–7s between steps */
    }

    function frame(time, deltaMS) {
        lenis.raf(time * 1000);          /* gsap ticker time is seconds; Lenis wants ms */
        const rawDt = (deltaMS || 16.7) / 1000;
        const dt = Math.min(rawDt, 0.05);
        if (t0 === null) t0 = time;
        const t = time - t0;             /* seconds since the film started */
        ctx.uTime.value = t;

        if (!stageActive) return;

        /* damped journey progress */
        p += (targetP - p) * (1 - Math.exp(-dt * 4.6));
        if (Math.abs(targetP - p) < 1e-5) p = targetP;

        /* adaptive resolution check — a wide dead band (34–55fps) so the
           ratio settles instead of thrashing between two steps */
        if (rawDt > 0) {
            fpsAcc += 1 / rawDt; fpsN++;
            if (fpsN >= 40) {
                const avg = fpsAcc / fpsN;
                fpsAcc = 0; fpsN = 0;
                if (dprCooldown > 0) dprCooldown--;
                else if (avg < 34 && curDpr > DPR_MIN) { curDpr = Math.max(DPR_MIN, curDpr - 0.25); applyDpr(); }
                else if (avg > 55 && curDpr < baseDpr) { curDpr = Math.min(baseDpr, curDpr + 0.25); applyDpr(); }
            }
        }

        /* scene index + local t */
        let idx = ranges.length - 1;
        for (let i = 0; i < ranges.length; i++) {
            if (p < ranges[i].p1) { idx = i; break; }
        }
        const r = ranges[idx] || { p0: 0, p1: 1 };
        const lt = clamp01((p - r.p0) / Math.max(r.p1 - r.p0, 1e-5));
        const scene = SCENES[idx];

        /* camera rig (blended across scene boundaries) + handheld breath */
        const fov = blendedRig(idx, lt, camPos, camLook);
        camPos.y += Math.sin(t * 0.42) * 0.14;
        camPos.x += Math.sin(t * 0.31 + 1.7) * 0.10;
        ctx.camera.position.copy(camPos);
        ctx.camera.lookAt(camLook);
        if (Math.abs(ctx.camera.fov - fov) > 0.01) {
            ctx.camera.fov = fov;
            ctx.camera.updateProjectionMatrix();
        }

        /* atmosphere */
        const at = atmosAt(p);
        ctx.uFogDensity.value = at.fog;
        ctx.uFogColor.value.setHex(at.color);
        renderer.toneMappingExposure = at.exposure;
        bloomPass.strength = at.bloom;

        /* zone visibility + per-zone life */
        zones.forEach((z) => { z.group.visible = p >= z.from && p <= z.to; });
        city.update(t);
        monuments.update(t);
        chamber.update(t);
        finale.update(t);
        transform.update(t, idx === 7 ? lt : (p > ranges[7].p1 ? 1 : 0));
        technology.update(t);
        markets.update(t);
        research.update(t);

        /* narrative energies */
        city.setEnergy(0.12 + 0.88 * smoothstep(0.0, 0.09, p));
        monuments.setEnergy('equity', smoothstep(0.155, 0.20, p) * (1 - smoothstep(0.245, 0.275, p) * 0.9));
        monuments.setEnergy('tesla', smoothstep(0.25, 0.30, p) * (1 - smoothstep(0.34, 0.37, p) * 0.9));
        monuments.setEnergy('crypto', smoothstep(0.35, 0.41, p) * (1 - smoothstep(0.465, 0.52, p) * 0.95));
        chamber.setEnergy(smoothstep(0.44, 0.53, p) * (1 - smoothstep(0.62, 0.70, p) * 0.85));
        chamber.setBeam(smoothstep(0.44, 0.53, p) * (1 - smoothstep(0.56, 0.64, p)));
        finale.setEnergy(smoothstep(0.90, 0.96, p));
        if (chamber.dissolveUniforms) {
            const dStart = ranges[7].p0, dEnd = ranges[7].p0 + (ranges[7].p1 - ranges[7].p0) * 0.52;
            chamber.dissolveUniforms.uDissolve.value = smoothstep(dStart, dEnd, p);
        }

        /* scene rail */
        if (idx !== lastSceneIdx) {
            lastSceneIdx = idx;
            railItems.forEach((el, i) => el.classList.toggle('is-active', i === idx));
        }
        /* the scene rail yields the opening viewport to the financial data */
        stage.classList.toggle('hero-scene', idx === 0);

        /* gentle departure drift of the opening statement as the film moves on */
        if (idx === 0) {
            const heroInner = $('.scene-inner--hero', stage);
            if (heroInner) {
                const dr = smoothstep(0.35, 1, lt);
                heroInner.style.opacity = String(1 - dr * 0.9);
                heroInner.style.transform = `translateY(${-dr * 46}px)`;
            }
        }

        composer.render();

        if (!introPlayed) {
            introPlayed = true;
            setLoad(1);
            playIntro();
        }
    }
    gsap.ticker.add(frame);

    /* --------------------------------------------------------- resize */
    function onResize() {
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        renderer.setSize(w, h);
        composer.setSize(w, h);
        ctx.camera.aspect = w / h;
        ctx.camera.updateProjectionMatrix();
        measureRanges();
        ScrollTrigger.refresh();
    }
    window.addEventListener('resize', onResize);
    /* re-measure after webfonts settle */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureRanges(); ScrollTrigger.refresh(); });

    /* -------------------------------------------------------- teardown */
    const onUnload = () => {
        gsap.ticker.remove(frame);
        lenis.destroy();
        overlayTriggers.forEach((st) => st && st.kill());
        ScrollTrigger.getAll().forEach((st) => st.kill());
        renderer.dispose();
    };
    window.addEventListener('pagehide', onUnload, { once: true });

    return { lenis, destroy: onUnload };
}
