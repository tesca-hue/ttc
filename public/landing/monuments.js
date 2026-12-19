/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · THE FINANCIAL MONUMENTS
   Three monumental data structures embedded in the metropolis, visited by
   the camera between the avenue and the exhibition chamber:

     A. THE EQUITY WALL      — an immense black-glass market-information wall
     B. THE TESLA MONOLITH   — a corporate valuation screen + rotating emblem
     C. THE CRYPTO EXCHANGE  — a canyon of chart walls, node network, BTC/ETH

   The monumental FIGURES themselves are crisp DOM typography (readability
   first); these structures are their architectural counterparts.
   ============================================================================ */
import * as THREE from 'three';
import { HOLO, STREAM, POINTS, LINES, BEAM, RING } from './shaders.js';
import { makeMat, mulberry32, lerp } from './util.js';

export function buildMonuments(ctx) {
    const { THREE: T, scene, quality } = ctx;
    const rnd = mulberry32(9004);
    const group = new T.Group();
    group.name = 'monuments';

    const isMobile = ctx.isMobile;

    /* local-frame helper: offset from a wall anchor — dx lateral, dy vertical,
       dz along the wall's FRONT normal (toward the approaching camera) */
    const wallPoint = (M, dx, dy, dz) => new T.Vector3(
        M.x + dx * Math.cos(M.ry) + dz * Math.sin(M.ry),
        M.y + dy,
        M.z - dx * Math.sin(M.ry) + dz * Math.cos(M.ry)
    );

    /* =============================================================== A ====
       THE EQUITY WALL — total US equity market capitalization
       ===================================================================== */
    const equity = new T.Group();
    equity.name = 'equity-wall';
    const EW = { x: -40, y: 9.5, z: -62, ry: 0.66 };

    /* black-glass slab */
    const slabMat = new T.MeshStandardMaterial({
        color: 0x05070c, metalness: 0.92, roughness: 0.32, envMapIntensity: 1.5,
    });
    const eqSlab = new T.Mesh(new T.BoxGeometry(34, 19, 1.6), slabMat);
    eqSlab.position.set(EW.x, EW.y, EW.z);
    eqSlab.rotation.y = EW.ry;
    equity.add(eqSlab);

    /* holographic market display covering the slab face */
    const eqHolo = makeMat(ctx, {
        vert: HOLO.vert, frag: HOLO.frag,
        extra: {
            uVariant: { value: 0 },
            uOpacity: { value: 0.0 },
            uCyan: { value: ctx.colors.cyan },
            uCrimson: { value: ctx.colors.crimson },
            uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    const eqHoloMesh = new T.Mesh(new T.PlaneGeometry(30, 15.5), eqHolo);
    eqHoloMesh.position.copy(wallPoint(EW, 0, 0, 0.88));
    eqHoloMesh.rotation.y = EW.ry;
    eqHoloMesh.renderOrder = 4;
    equity.add(eqHoloMesh);

    /* luminous edge frame — thin beams around the slab */
    const frameMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: ctx.colors.cyan } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [
        { w: 34.6, h: 0.5, dy: 9.6 }, { w: 34.6, h: 0.5, dy: -9.6 },
        { w: 0.5, h: 19.4, dx: -17.3 }, { w: 0.5, h: 19.4, dx: 17.3 },
    ].forEach((f) => {
        const m = new T.Mesh(new T.PlaneGeometry(f.w, f.h), frameMat);
        m.position.set(EW.x + (f.dx || 0) * Math.cos(EW.ry), EW.y + f.dy, EW.z - (f.dx || 0) * Math.sin(EW.ry));
        m.rotation.y = EW.ry;
        m.renderOrder = 5;
        equity.add(m);
    });

    /* stepped plinth anchoring the wall to the street */
    [
        { w: 38.5, h: 0.9, d: 4.6, y: 0.45 },
        { w: 36.2, h: 0.8, d: 3.4, y: 1.25 },
    ].forEach((s) => {
        const m = new T.Mesh(new T.BoxGeometry(s.w, s.h, s.d), slabMat);
        m.position.copy(wallPoint(EW, 0, s.y - 9.5 + 0.0, s.d * 0.18));
        m.rotation.y = EW.ry;
        equity.add(m);
    });

    /* flanking pylon columns with interior light strips */
    const eqStripMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: ctx.colors.cyan } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [-18.8, 18.8].forEach((dx) => {
        const py = new T.Mesh(new T.BoxGeometry(1.9, 21.5, 1.9), slabMat);
        py.position.copy(wallPoint(EW, dx, 10.75 - 9.5, 0.3));
        py.rotation.y = EW.ry;
        equity.add(py);
        const cap = new T.Mesh(new T.BoxGeometry(2.3, 0.5, 2.3), slabMat);
        cap.position.copy(wallPoint(EW, dx, 21.5 - 9.5 + 0.2, 0.3));
        cap.rotation.y = EW.ry;
        equity.add(cap);
        const strip = new T.Mesh(new T.PlaneGeometry(0.24, 19.5), eqStripMat);
        strip.position.copy(wallPoint(EW, dx, 10.75 - 9.5, 1.28));
        strip.rotation.y = EW.ry;
        strip.renderOrder = 5;
        equity.add(strip);
        /* antenna mast above each pylon cap — a lattice tower with beacon */
        const mast = new T.Mesh(new T.CylinderGeometry(0.09, 0.22, 5.5, 6), slabMat);
        mast.position.copy(wallPoint(EW, dx, 21.5 - 9.5 + 0.2 + 3.0, 0.3));
        mast.rotation.y = EW.ry;
        equity.add(mast);
        for (let mi = 0; mi < 3; mi++) {
            const brace = new T.Mesh(new T.TorusGeometry(0.34 - mi * 0.08, 0.045, 4, 20), slabMat);
            brace.rotation.x = Math.PI / 2;
            brace.position.copy(wallPoint(EW, dx, 21.5 - 9.5 + 0.2 + 1.1 + mi * 1.7, 0.3));
            equity.add(brace);
        }
    });

    /* structural depth behind the slab — a stepped backing mass so the wall
       reads as a building face, not a floating panel */
    [
        { w: 30.5, h: 17.5, d: 2.6, dz: -1.9 },
        { w: 26.0, h: 14.5, d: 2.2, dz: -3.6 },
    ].forEach((bk) => {
        const m = new T.Mesh(new T.BoxGeometry(bk.w, bk.h, bk.d), slabMat);
        m.position.copy(wallPoint(EW, 0, 0, bk.dz));
        m.rotation.y = EW.ry;
        equity.add(m);
    });

    /* vertical ticker strips flanking the display face */
    const tickerMat = makeMat(ctx, {
        vert: HOLO.vert, frag: HOLO.frag,
        extra: {
            uVariant: { value: 2 },
            uOpacity: { value: 0.0 },
            uCyan: { value: ctx.colors.cyan },
            uCrimson: { value: ctx.colors.crimson },
            uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [-15.4, -13.6, 13.6, 15.4].forEach((dx, i) => {
        const strip = new T.Mesh(new T.PlaneGeometry(0.75, 12.5), tickerMat);
        strip.position.copy(wallPoint(EW, dx, i < 2 ? 1.5 : 1.5, 0.95));
        strip.rotation.y = EW.ry;
        strip.renderOrder = 5;
        equity.add(strip);
    });

    /* floating index readout panels drifting before the wall */
    const idxPanels = [];
    for (let i = 0; i < 3; i++) {
        const pm = makeMat(ctx, {
            vert: HOLO.vert, frag: HOLO.frag,
            extra: {
                uVariant: { value: 1 },
                uOpacity: { value: 0.0 },
                uCyan: { value: ctx.colors.cyan },
                uCrimson: { value: ctx.colors.crimson },
                uUV: { value: ctx.colors.uv },
            },
            transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
        });
        const mesh = new T.Mesh(new T.PlaneGeometry(7.5, 4.2), pm);
        const px = EW.x + Math.cos(EW.ry) * (10 + i * 2.6) * (i % 2 ? -0.28 : 1);
        mesh.position.set(px, EW.y + 2.4 - i * 5.6, EW.z + 8 + i * 2.2);
        mesh.rotation.y = EW.ry * 0.72;
        mesh.renderOrder = 6;
        equity.add(mesh);
        idxPanels.push({ mesh, pm, y0: mesh.position.y, phase: i * 2.1 });
    }
    group.add(equity);

    /* =============================================================== B ====
       THE TESLA MONOLITH — corporate valuation structure
       ===================================================================== */
    const tesla = new T.Group();
    tesla.name = 'tesla-monolith';
    const TM = { x: 42, y: 8, z: -116, ry: -0.62 };

    const tslSlab = new T.Mesh(new T.BoxGeometry(26, 15, 1.6), slabMat);
    tslSlab.position.set(TM.x, TM.y, TM.z);
    tslSlab.rotation.y = TM.ry;
    tesla.add(tslSlab);

    const tslHolo = makeMat(ctx, {
        vert: HOLO.vert, frag: HOLO.frag,
        extra: {
            uVariant: { value: 1 },
            uOpacity: { value: 0.0 },
            uCyan: { value: ctx.colors.cyan },
            uCrimson: { value: ctx.colors.crimson },
            uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    const tslHoloMesh = new T.Mesh(new T.PlaneGeometry(22.5, 12), tslHolo);
    tslHoloMesh.position.copy(wallPoint(TM, 0, 0, 0.88));
    tslHoloMesh.rotation.y = TM.ry;
    tslHoloMesh.renderOrder = 4;
    tesla.add(tslHoloMesh);

    /* champagne edge frame */
    const tslFrameMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: ctx.colors.champagne } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [
        { w: 26.6, h: 0.45, dy: 7.6 }, { w: 26.6, h: 0.45, dy: -7.6 },
        { w: 0.45, h: 15.4, dx: -13.3 }, { w: 0.45, h: 15.4, dx: 13.3 },
    ].forEach((f) => {
        const m = new T.Mesh(new T.PlaneGeometry(f.w, f.h), tslFrameMat);
        m.position.set(TM.x + (f.dx || 0) * Math.cos(TM.ry), TM.y + f.dy, TM.z - (f.dx || 0) * Math.sin(TM.ry));
        m.rotation.y = TM.ry;
        m.renderOrder = 5;
        tesla.add(m);
    });

    /* rotating valuation emblem — a fine ring before the monolith */
    const ringMat = makeMat(ctx, {
        vert: RING.vert, frag: RING.frag,
        extra: {
            uOpacity: { value: 0.0 },
            uColor: { value: ctx.colors.champagne },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    const emblem = new T.Mesh(new T.PlaneGeometry(9, 9), ringMat);
    emblem.position.copy(wallPoint(TM, 0, 6.5, 4.5));
    emblem.rotation.y = TM.ry;
    emblem.renderOrder = 6;
    tesla.add(emblem);

    /* twin champagne orbit rings breathing around the emblem */
    const orbitA = new T.Mesh(new T.PlaneGeometry(11.5, 11.5), ringMat);
    orbitA.position.copy(wallPoint(TM, 0, 6.5, 5.4));
    orbitA.rotation.y = TM.ry;
    orbitA.renderOrder = 6;
    const orbitB = new T.Mesh(new T.PlaneGeometry(13.8, 13.8), ringMat);
    orbitB.position.copy(wallPoint(TM, 0, 6.5, 6.3));
    orbitB.rotation.y = TM.ry;
    orbitB.renderOrder = 6;
    tesla.add(orbitA, orbitB);

    /* stepped plinth + corner pillars: the monolith becomes architecture */
    [
        { w: 30, h: 0.9, d: 4.2, y: 0.45 },
        { w: 28, h: 0.7, d: 3.2, y: 1.2 },
    ].forEach((s) => {
        const m = new T.Mesh(new T.BoxGeometry(s.w, s.h, s.d), slabMat);
        m.position.copy(wallPoint(TM, 0, s.y - 8, s.d * 0.18));
        m.rotation.y = TM.ry;
        tesla.add(m);
    });
    [-13.6, 13.6].forEach((dx) => {
        const pil = new T.Mesh(new T.BoxGeometry(1.6, 17.2, 1.6), slabMat);
        pil.position.copy(wallPoint(TM, dx, 8.6 - 8, 0.4));
        pil.rotation.y = TM.ry;
        tesla.add(pil);
        const cap = new T.Mesh(new T.BoxGeometry(2.0, 0.45, 2.0), slabMat);
        cap.position.copy(wallPoint(TM, dx, 17.4 - 8, 0.4));
        cap.rotation.y = TM.ry;
        tesla.add(cap);
    });

    /* vertical champagne light fins on the display face */
    const tslStripMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: ctx.colors.champagne } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [-9.5, 0, 9.5].forEach((dx) => {
        const strip = new T.Mesh(new T.PlaneGeometry(0.2, 13.2), tslStripMat);
        strip.position.copy(wallPoint(TM, dx, 0, 0.92));
        strip.rotation.y = TM.ry;
        strip.renderOrder = 5;
        tesla.add(strip);
    });
    group.add(tesla);

    /* =============================================================== C ====
       THE CRYPTO EXCHANGE — canyon of chart walls + digital network
       ===================================================================== */
    const crypto = new T.Group();
    crypto.name = 'crypto-exchange';

    /* two angled chart walls flanking the approach corridor */
    const chartMats = [0, 1].map((v) => makeMat(ctx, {
        vert: HOLO.vert, frag: HOLO.frag,
        extra: {
            uVariant: { value: v === 0 ? 2 : 1 },
            uOpacity: { value: 0.0 },
            uCyan: { value: ctx.colors.cyan },
            uCrimson: { value: ctx.colors.crimson },
            uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    }));
    const chartWalls = [];
    [
        { x: -13.5, z: -158, ry: 0.34 },
        { x: 13.5, z: -158, ry: -0.34 },
        { x: -14.5, z: -176, ry: 0.5 },
        { x: 14.5, z: -176, ry: -0.5 },
    ].forEach((s, i) => {
        const w = 16, h = 9.5;
        const mesh = new T.Mesh(new T.PlaneGeometry(w, h), chartMats[i % 2]);
        mesh.position.set(s.x, 7.2, s.z);
        mesh.rotation.y = s.ry;
        mesh.renderOrder = 4;
        crypto.add(mesh);
        chartWalls.push({ mesh, y0: 7.2, phase: i * 1.4 });
    });

    /* dark corridor slabs behind the holo walls */
    [
        { x: -15.8, z: -158, ry: 0.34 }, { x: 15.8, z: -158, ry: -0.34 },
        { x: -17, z: -176, ry: 0.5 }, { x: 17, z: -176, ry: -0.5 },
    ].forEach((s) => {
        const m = new T.Mesh(new T.BoxGeometry(17, 11, 1.2), slabMat);
        m.position.set(s.x, 5.5, s.z);
        m.rotation.y = s.ry;
        crypto.add(m);
    });

    /* overhead arches tying each wall pair into one structure */
    const archStripMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: ctx.colors.cyan } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [
        { z: -158, y: 13.2 }, { z: -176, y: 13.6 },
    ].forEach((a) => {
        const beam = new T.Mesh(new T.BoxGeometry(31, 1.2, 2.4), slabMat);
        beam.position.set(0, a.y, a.z);
        crypto.add(beam);
        const strip = new T.Mesh(new T.PlaneGeometry(29, 0.5), archStripMat);
        strip.position.set(0, a.y - 0.75, a.z);
        strip.rotation.x = -Math.PI / 2;
        strip.renderOrder = 5;
        crypto.add(strip);
    });

    /* the exchange gate — a lintelled portal at the corridor's end, marking
       the passage from the trading canyons to the exhibition approach */
    const gateStripMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: ctx.colors.champagne } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [-13, 13].forEach((x) => {
        const pil = new T.Mesh(new T.BoxGeometry(2.1, 11.5, 2.1), slabMat);
        pil.position.set(x, 5.75, -193);
        crypto.add(pil);
    });
    {
        const lintel = new T.Mesh(new T.BoxGeometry(28.6, 1.6, 2.4), slabMat);
        lintel.position.set(0, 12.2, -193);
        crypto.add(lintel);
        const strip = new T.Mesh(new T.PlaneGeometry(27, 0.55), gateStripMat);
        strip.position.set(0, 11.3, -193);
        strip.rotation.x = -Math.PI / 2;
        strip.renderOrder = 5;
        crypto.add(strip);
    }

    /* floor light strips running the length of the corridor */
    const floorStripMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: ctx.colors.cyan } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    {
        const fsg = new T.PlaneGeometry(44, 0.55);
        fsg.rotateZ(Math.PI / 2);          /* length → y, thickness → x */
        fsg.rotateX(-Math.PI / 2);         /* length → z, thickness → x */
        [-12.2, 12.2].forEach((x) => {
            const s = new T.Mesh(fsg, floorStripMat);
            s.position.set(x, 0.08, -172);
            s.renderOrder = 3;
            crypto.add(s);
        });
    }

    /* the digital network — nodes + connecting lines between the walls */
    const nNodes = quality.marketStreams * (isMobile ? 8 : 18);
    const nodePos = new Float32Array(nNodes * 3);
    for (let i = 0; i < nNodes; i++) {
        nodePos[i * 3] = lerp(-12, 12, rnd());
        nodePos[i * 3 + 1] = lerp(2.5, 13.5, rnd());
        nodePos[i * 3 + 2] = lerp(-196, -152, rnd());
    }
    const nodeGeo = new T.BufferGeometry();
    nodeGeo.setAttribute('position', new T.BufferAttribute(nodePos, 3));
    const nodeSeeds = new Float32Array(nNodes);
    const nodeSizes = new Float32Array(nNodes);
    const nodeTints = new Float32Array(nNodes);
    for (let i = 0; i < nNodes; i++) {
        nodeSeeds[i] = rnd();
        nodeSizes[i] = lerp(0.7, 1.8, rnd());
        nodeTints[i] = rnd() < 0.6 ? rnd() * 0.3 : 0.55 + rnd() * 0.45;
    }
    nodeGeo.setAttribute('aPhase', new T.BufferAttribute(nodeSeeds, 1));
    nodeGeo.setAttribute('aSize', new T.BufferAttribute(nodeSizes, 1));
    nodeGeo.setAttribute('aTint', new T.BufferAttribute(nodeTints, 1));
    const nodeMat = makeMat(ctx, {
        vert: POINTS.vert, frag: POINTS.frag,
        extra: {
            uCyan: { value: ctx.colors.cyan },
            uUV: { value: ctx.colors.uv },
            uOpacity: { value: 0.0 },
            uSizeScale: { value: isMobile ? 0.7 : 1.0 },
            uReveal: { value: 1 },
            uSpread: { value: 0 },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const nodes = new T.Points(nodeGeo, nodeMat);
    nodes.frustumCulled = false;
    crypto.add(nodes);

    const linePos = [];
    const linePhase = [];
    const lineTint = [];
    {
        const pts = [];
        for (let i = 0; i < nNodes; i++) pts.push([nodePos[i * 3], nodePos[i * 3 + 1], nodePos[i * 3 + 2]]);
        for (let a = 0; a < pts.length; a++) {
            const dists = [];
            for (let b = 0; b < pts.length; b++) {
                if (a === b) continue;
                const dx = pts[a][0] - pts[b][0], dy = pts[a][1] - pts[b][1], dz = pts[a][2] - pts[b][2];
                dists.push([dx * dx + dy * dy + dz * dz, b]);
            }
            dists.sort((u, v) => u[0] - v[0]);
            for (let j = 0; j < Math.min(2, dists.length); j++) {
                const b = dists[j][1];
                if (b < a) continue;
                const ph = rnd();
                const tn = rnd();
                [pts[a], pts[b]].forEach((p) => {
                    linePos.push(p[0], p[1], p[2]);
                    linePhase.push(ph);
                    lineTint.push(tn);
                });
            }
        }
    }
    const lineGeo = new T.BufferGeometry();
    lineGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(linePos), 3));
    lineGeo.setAttribute('aPhase', new T.BufferAttribute(new Float32Array(linePhase), 1));
    lineGeo.setAttribute('aTint', new T.BufferAttribute(new Float32Array(lineTint), 1));
    const lineMat = makeMat(ctx, {
        vert: LINES.vert, frag: LINES.frag,
        extra: {
            uCyan: { value: ctx.colors.cyan },
            uUV: { value: ctx.colors.uv },
            uOpacity: { value: 0.0 },
            uReveal: { value: 1 },
            uSpread: { value: 0 },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const lines = new T.LineSegments(lineGeo, lineMat);
    lines.frustumCulled = false;
    crypto.add(lines);

    /* BTC + ETH — the two principal nodes of the network: layered cores
       with icosahedral shells and fine orbit rings, read as instruments */
    const nodeSphereMat = (col) => new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
    const wireMat = (col) => new T.MeshBasicMaterial({
        color: col, wireframe: true, transparent: true, opacity: 0,
        blending: T.AdditiveBlending, depthWrite: false,
    });
    const btcCore = new T.Mesh(new T.SphereGeometry(1.15, 20, 14), nodeSphereMat(ctx.colors.cyan));
    btcCore.position.set(-4.5, 8.6, -168);
    const ethCore = new T.Mesh(new T.SphereGeometry(0.72, 18, 12), nodeSphereMat(ctx.colors.uv));
    ethCore.position.set(5.2, 6.4, -172);
    const btcGlow = new T.Mesh(new T.SphereGeometry(2.3, 20, 14), nodeSphereMat(ctx.colors.cyan));
    btcGlow.position.copy(btcCore.position);
    const ethGlow = new T.Mesh(new T.SphereGeometry(1.5, 18, 12), nodeSphereMat(ctx.colors.uv));
    ethGlow.position.copy(ethCore.position);
    /* instrument shells — geodesic wireframes around each core */
    const btcShell = new T.Mesh(new T.IcosahedronGeometry(1.7, 1), wireMat(ctx.colors.cyan));
    btcShell.position.copy(btcCore.position);
    const ethShell = new T.Mesh(new T.IcosahedronGeometry(1.05, 1), wireMat(ctx.colors.uv));
    ethShell.position.copy(ethCore.position);
    /* fine orbit rings — gyroscope gimbals around the shells */
    const nodeRingMat = (col) => makeMat(ctx, {
        vert: RING.vert, frag: RING.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: col } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    const btcRingMat = nodeRingMat(ctx.colors.cyan);
    const ethRingMat = nodeRingMat(ctx.colors.uv);
    const btcRingA = new T.Mesh(new T.PlaneGeometry(4.6, 4.6), btcRingMat);
    btcRingA.position.copy(btcCore.position);
    btcRingA.rotation.set(0.4, 0.2, 0);
    const btcRingB = new T.Mesh(new T.PlaneGeometry(5.2, 5.2), btcRingMat);
    btcRingB.position.copy(btcCore.position);
    btcRingB.rotation.set(-0.9, 0, 0.5);
    const ethRingA = new T.Mesh(new T.PlaneGeometry(3.0, 3.0), ethRingMat);
    ethRingA.position.copy(ethCore.position);
    ethRingA.rotation.set(0.6, 0, -0.3);
    btcRingA.renderOrder = 6; btcRingB.renderOrder = 6; ethRingA.renderOrder = 6;
    crypto.add(btcCore, ethCore, btcGlow, ethGlow, btcShell, ethShell, btcRingA, btcRingB, ethRingA);

    /* data streams rushing down the corridor */
    const streamMat = makeMat(ctx, {
        vert: STREAM.vert, frag: STREAM.frag,
        extra: {
            uCyan: { value: ctx.colors.cyan },
            uUV: { value: ctx.colors.uv },
            uOpacity: { value: 0.0 },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    const streamGeo = new T.PlaneGeometry(1, 1);
    streamGeo.rotateX(-Math.PI / 2);
    const vStreamGeo = new T.PlaneGeometry(1, 1);
    vStreamGeo.rotateZ(Math.PI / 2);      /* upright: y = pulse axis */
    const nStreams = isMobile ? 8 : 16;
    const streams = new T.InstancedMesh(vStreamGeo, streamMat, nStreams);
    {
        const tints = new Float32Array(nStreams);
        const speeds = new Float32Array(nStreams);
        const phases = new Float32Array(nStreams);
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        for (let i = 0; i < nStreams; i++) {
            const vertical = rnd() < 0.4;
            const len = vertical ? lerp(6, 14, rnd()) : lerp(14, 34, rnd());
            const x = lerp(-11, 11, rnd());
            const z = lerp(-193, -155, rnd());
            const y = vertical ? lerp(3, 12, rnd()) : lerp(1.2, 13.5, rnd());
            if (vertical) {
                m.compose(new T.Vector3(x, y + len / 2 - 3, z), new T.Quaternion(), new T.Vector3(0.4, len, 0.4));
            } else {
                m.compose(new T.Vector3(x, y, z), new T.Quaternion(), new T.Vector3(len, 0.9, 0.5));
            }
            streams.setMatrixAt(i, m);
            tints[i] = rnd();
            speeds[i] = lerp(0.8, 2.2, rnd());
            phases[i] = rnd();
        }
        const gg = streams.geometry;
        gg.setAttribute('aTint', new T.InstancedBufferAttribute(tints, 1));
        gg.setAttribute('aSpeed', new T.InstancedBufferAttribute(speeds, 1));
        gg.setAttribute('aPhase', new T.InstancedBufferAttribute(phases, 1));
        streams.frustumCulled = false;
        streams.renderOrder = 2;
    }
    crypto.add(streams);
    group.add(crypto);

    scene.add(group);

    /* ------------------------------------------------------------- energy */
    const E = { equity: 0, tesla: 0, crypto: 0 };
    const sphereMats = [btcCore.material, ethCore.material, btcGlow.material, ethGlow.material];
    const shellMats = [btcShell.material, ethShell.material];
    const nodeRingMats = [btcRingMat, ethRingMat];

    return {
        group,
        setEnergy(zone, v) {
            const e = Math.max(0, Math.min(1, v));
            if (zone === 'equity' && e !== E.equity) {
                E.equity = e;
                eqHolo.uniforms.uOpacity.value = 0.92 * e;
                frameMat.uniforms.uOpacity.value = 0.55 * e;
                eqStripMat.uniforms.uOpacity.value = 0.6 * e;
                tickerMat.uniforms.uOpacity.value = 0.8 * e;
                idxPanels.forEach((p) => { p.pm.uniforms.uOpacity.value = 0.8 * e; });
            } else if (zone === 'tesla' && e !== E.tesla) {
                E.tesla = e;
                tslHolo.uniforms.uOpacity.value = 0.92 * e;
                tslFrameMat.uniforms.uOpacity.value = 0.6 * e;
                tslStripMat.uniforms.uOpacity.value = 0.62 * e;
                ringMat.uniforms.uOpacity.value = 0.85 * e;
            } else if (zone === 'crypto' && e !== E.crypto) {
                E.crypto = e;
                chartMats.forEach((m) => { m.uniforms.uOpacity.value = 0.9 * e; });
                nodeMat.uniforms.uOpacity.value = 0.9 * e;
                lineMat.uniforms.uOpacity.value = 0.5 * e;
                streamMat.uniforms.uOpacity.value = e;
                archStripMat.uniforms.uOpacity.value = 0.55 * e;
                gateStripMat.uniforms.uOpacity.value = 0.75 * e;
                floorStripMat.uniforms.uOpacity.value = 0.65 * e;
                sphereMats.forEach((m, i) => { m.opacity = (i === 0 || i === 2 ? 0.9 : 0.75) * e; });
                shellMats.forEach((m) => { m.opacity = 0.55 * e; });
                nodeRingMats.forEach((m) => { m.uniforms.uOpacity.value = 0.6 * e; });
            }
        },
        update(t) {
            idxPanels.forEach((p) => { p.mesh.position.y = p.y0 + Math.sin(t * 0.5 + p.phase) * 0.5; });
            chartWalls.forEach((w) => { w.mesh.position.y = w.y0 + Math.sin(t * 0.42 + w.phase) * 0.4; });
            emblem.rotation.z = t * 0.22;
            orbitA.rotation.z = -t * 0.14;
            orbitB.rotation.z = t * 0.09;
            const pulse = 0.82 + Math.sin(t * 1.8) * 0.16;
            btcGlow.scale.setScalar(pulse * E.crypto);
            ethGlow.scale.setScalar(0.9 + Math.sin(t * 2.2 + 1.2) * 0.14 * E.crypto);
            /* the instrument shells counter-rotate; gimbals precess slowly */
            btcShell.rotation.y = t * 0.35;
            btcShell.rotation.x = Math.sin(t * 0.22) * 0.3;
            ethShell.rotation.y = -t * 0.5;
            ethShell.rotation.z = Math.cos(t * 0.3) * 0.25;
            btcRingA.rotation.z = t * 0.16;
            btcRingB.rotation.z = -t * 0.11;
            ethRingA.rotation.z = t * 0.24;
        },
    };
}
