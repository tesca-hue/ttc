/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · ZONES D / E / F
   TECHNOLOGY  — an immense lattice of consensus nodes and rotating rings
   MARKETS     — a science-fiction exchange built from candlestick architecture
   RESEARCH    — a luminous archive of data monoliths and flowing knowledge
   ============================================================================ */
import * as THREE from 'three';
import { NODE, CANDLE, DEPTHWALL, MONOLITH, STREAM, GRIDFLOOR, POINTS, LINES } from './shaders.js';
import { makeMat, mulberry32, connectNearest, lerp } from './util.js';

/* ==========================================================================
   ZONE D — TECHNOLOGY
   ========================================================================== */
export function buildTechnology(ctx) {
    const { THREE: T, scene, quality } = ctx;
    const rnd = mulberry32(4009);
    const C = new T.Vector3(0, 0, -398);
    const group = new T.Group();
    group.name = 'technology';

    /* --- floor patch --- */
    const floor = new T.Mesh(
        new T.PlaneGeometry(150, 100),
        makeMat(ctx, {
            vert: GRIDFLOOR.vert, frag: GRIDFLOOR.frag,
            extra: {
                uCyan: { value: ctx.colors.cyan },
                uUV: { value: ctx.colors.uv },
                uBounds: { value: new T.Vector2(75, 50) },
                uOpacity: { value: 0.85 },
            },
            transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(C.x, 0.02, C.z);
    group.add(floor);

    /* --- consensus lattice: instanced glowing nodes --- */
    const count = quality.techNodes;
    const nodeGeo = new T.OctahedronGeometry(1, 0);
    const nodeMat = makeMat(ctx, {
        vert: NODE.vert, frag: NODE.frag,
        extra: { uCyan: { value: ctx.colors.cyan }, uWhite: { value: ctx.colors.white } },
    });
    const nodes = new T.InstancedMesh(nodeGeo, nodeMat, count);
    const phases = new Float32Array(count);
    const scales = new Float32Array(count);
    const positions = [];
    const m = new T.Matrix4();
    const q = new T.Quaternion();
    const yAxis = new T.Vector3(0, 1, 0);
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
        guard++;
        const x = lerp(-42, 42, rnd());
        const y = lerp(2, 26, rnd());
        const z = C.z + lerp(-44, 44, rnd());
        /* keep the flight corridor clear */
        if (Math.abs(x) < 7.5 && y < 16) continue;
        positions.push([x, y, z]);
        q.setFromAxisAngle(yAxis, rnd() * Math.PI);
        m.compose(new T.Vector3(x, y, z), q, new T.Vector3(1, 1, 1));
        nodes.setMatrixAt(placed, m);
        phases[placed] = rnd();
        scales[placed] = lerp(0.42, 1.5, Math.pow(rnd(), 1.7));
        placed++;
    }
    nodes.count = placed;
    nodeGeo.setAttribute('aPhase', new T.InstancedBufferAttribute(phases, 1));
    nodeGeo.setAttribute('aScale', new T.InstancedBufferAttribute(scales, 1));
    nodes.frustumCulled = false;
    group.add(nodes);

    /* --- lattice connections --- */
    const segs = connectNearest(new Float32Array(positions.flat()), { k: 3, maxDist: 16 });
    const cap = Math.min(segs.length, quality.techLines);
    const lPos = new Float32Array(cap * 6);
    const lPhase = new Float32Array(cap * 2);
    const lTint = new Float32Array(cap * 2);
    for (let i = 0; i < cap; i++) {
        const [a, b] = segs[i];
        lPos.set([a[0], a[1], a[2], b[0], b[1], b[2]], i * 6);
        lPhase[i * 2] = rnd(); lPhase[i * 2 + 1] = lPhase[i * 2];
        lTint[i * 2] = 0.12; lTint[i * 2 + 1] = 0.12;
    }
    const linesGeo = new T.BufferGeometry();
    linesGeo.setAttribute('position', new T.BufferAttribute(lPos, 3));
    linesGeo.setAttribute('aPhase', new T.BufferAttribute(lPhase, 1));
    linesGeo.setAttribute('aTint', new T.BufferAttribute(lTint, 1));
    const linesMat = makeMat(ctx, {
        vert: LINES.vert, frag: LINES.frag,
        extra: {
            uReveal: { value: 1 }, uSpread: { value: 0 }, uOpacity: { value: 0.55 },
            uCyan: { value: ctx.colors.cyan }, uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const lines = new T.LineSegments(linesGeo, linesMat);
    lines.frustumCulled = false;
    group.add(lines);

    /* --- three rotating consensus rings --- */
    const rings = [];
    [[7, 0.5], [11, 0.34], [15.5, 0.2]].forEach(([r, op], i) => {
        const ring = new T.Mesh(
            new T.IcosahedronGeometry(r, 1),
            new T.MeshBasicMaterial({
                color: ctx.colors.cyan.clone().lerp(ctx.colors.white, 0.35),
                wireframe: true, transparent: true, opacity: op,
                blending: T.AdditiveBlending, depthWrite: false,
            })
        );
        ring.position.set(C.x, 11, C.z);
        group.add(ring);
        rings.push({ mesh: ring, axis: i === 1 ? 'y' : (i === 0 ? 'x' : 'z'), speed: (i % 2 ? -1 : 1) * (0.10 + i * 0.05) });
    });

    /* --- cryptographic monoliths around the perimeter --- */
    const monoMat = new T.MeshStandardMaterial({ color: 0x070a10, metalness: 0.9, roughness: 0.4, envMapIntensity: 0.5 });
    const stripMat = new T.MeshBasicMaterial({ color: ctx.colors.cyan.clone().multiplyScalar(1.3) });
    const monoGeo = new T.BoxGeometry(1, 1, 1);
    monoGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const r = 34;
        const h = lerp(12, 24, rnd());
        const mono = new T.Mesh(monoGeo, monoMat);
        mono.scale.set(lerp(2, 3.6, rnd()), h, 1.4);
        mono.position.set(C.x + Math.cos(a) * r, 0, C.z + Math.sin(a) * r);
        mono.lookAt(C.x, 0, C.z);
        group.add(mono);
        const strip = new T.Mesh(new T.BoxGeometry(0.08, h * 0.72, 0.08), stripMat);
        strip.position.set(C.x + Math.cos(a) * (r - 1.1), h * 0.38, C.z + Math.sin(a) * (r - 1.1));
        group.add(strip);
    }

    scene.add(group);
    return {
        group,
        update(t) {
            rings.forEach((r) => { r.mesh.rotation[r.axis] = t * r.speed; });
        },
    };
}

/* ==========================================================================
   ZONE E — MARKETS
   ========================================================================== */
export function buildMarkets(ctx) {
    const { THREE: T, scene, quality } = ctx;
    const rnd = mulberry32(5201);
    const C = new T.Vector3(0, 0, -478);
    const group = new T.Group();
    group.name = 'markets';

    /* --- floor patch (violet-keyed) --- */
    const floor = new T.Mesh(
        new T.PlaneGeometry(160, 100),
        makeMat(ctx, {
            vert: GRIDFLOOR.vert, frag: GRIDFLOOR.frag,
            extra: {
                uCyan: { value: ctx.colors.uv.clone().multiplyScalar(0.8) },
                uUV: { value: ctx.colors.crimson.clone().multiplyScalar(0.55) },
                uBounds: { value: new T.Vector2(80, 50) },
                uOpacity: { value: 0.8 },
            },
            transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(C.x, 0.02, C.z);
    group.add(floor);

    /* --- candlestick architecture islands --- */
    const candleGeo = new T.BoxGeometry(1, 1, 1);
    candleGeo.translate(0, 0.5, 0);
    const candleMat = makeMat(ctx, {
        vert: CANDLE.vert, frag: CANDLE.frag,
        extra: { uCyan: { value: ctx.colors.cyan }, uCrimson: { value: ctx.colors.crimson } },
    });
    const wickMat = makeMat(ctx, {
        vert: CANDLE.vert, frag: CANDLE.frag,
        extra: { uCyan: { value: ctx.colors.white.clone().multiplyScalar(0.7) }, uCrimson: { value: ctx.colors.white.clone().multiplyScalar(0.55) } },
    });

    const bodies = [];
    const wicks = [];
    const CLUSTERS = [
        { x: -22, z: -12 }, { x: 24, z: 4 }, { x: -14, z: 22 }, { x: 15, z: -25 },
    ];
    CLUSTERS.forEach((cl, ci) => {
        const n = 13 + Math.floor(rnd() * 5);
        for (let i = 0; i < n; i++) {
            const up = rnd() < 0.5;
            const h = lerp(4, up ? 17 : 11, rnd());
            const w = lerp(1.6, 2.8, rnd());
            const x = cl.x + lerp(-8, 8, rnd());
            const z = C.z + cl.z + lerp(-8, 8, rnd());
            /* keep the flight corridor clear */
            if (Math.abs(x) < 7 && h > 9) continue;
            bodies.push({ x, y: 0, z, w, h, d: w * 0.9, dir: up ? 0 : 1, seed: rnd() });
            const wh = h + lerp(2, 5, rnd());
            wicks.push({ x, y: h, z, w: 0.26, h: wh - h, d: 0.26, dir: up ? 0 : 1, seed: rnd() });
        }
    });

    function instantiateCandles(list, mat) {
        const geo = candleGeo.clone();
        const mesh = new T.InstancedMesh(geo, mat, list.length);
        const dirs = new Float32Array(list.length);
        const seeds = new Float32Array(list.length);
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        list.forEach((c, i) => {
            m.compose(new T.Vector3(c.x, c.y, c.z), q, new T.Vector3(c.w, c.h, c.d));
            mesh.setMatrixAt(i, m);
            dirs[i] = c.dir;
            seeds[i] = c.seed;
        });
        geo.setAttribute('aDir', new T.InstancedBufferAttribute(dirs, 1));
        geo.setAttribute('aSeed', new T.InstancedBufferAttribute(seeds, 1));
        mesh.frustumCulled = false;
        return mesh;
    }
    group.add(instantiateCandles(bodies, candleMat));
    group.add(instantiateCandles(wicks, wickMat));

    /* --- flanking analytical depth walls --- */
    const depthMat = makeMat(ctx, {
        vert: DEPTHWALL.vert, frag: DEPTHWALL.frag,
        extra: {
            uOpacity: { value: 0.85 },
            uCyan: { value: ctx.colors.cyan }, uCrimson: { value: ctx.colors.crimson }, uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        side: T.DoubleSide,
    });
    [[-34, 0.5], [34, -0.5]].forEach(([x, ry]) => {
        const wall = new T.Mesh(new T.PlaneGeometry(28, 19), depthMat);
        wall.position.set(x, 12.5, C.z - 4);
        wall.rotation.y = ry;
        wall.renderOrder = 3;
        group.add(wall);
    });

    /* --- the violet "exchange sun" --- */
    const sunA = new T.Mesh(
        new T.CircleGeometry(15, 48),
        new T.MeshBasicMaterial({ color: ctx.colors.uv.clone().multiplyScalar(0.30), transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false })
    );
    sunA.position.set(0, 30, C.z - 52);
    const sunB = new T.Mesh(
        new T.CircleGeometry(6.5, 48),
        new T.MeshBasicMaterial({ color: ctx.colors.uv.clone().multiplyScalar(0.9), transparent: true, opacity: 0.42, blending: T.AdditiveBlending, depthWrite: false })
    );
    sunB.position.copy(sunA.position);
    sunB.position.z += 0.5;
    group.add(sunA, sunB);

    /* --- order-flow ribbons threading the exchange --- */
    const streamMat = makeMat(ctx, {
        vert: STREAM.vert, frag: STREAM.frag,
        extra: {
            uCyan: { value: ctx.colors.cyan }, uUV: { value: ctx.colors.uv },
            uOpacity: { value: 0.9 },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        side: T.DoubleSide,
    });
    const streamGeo = new T.PlaneGeometry(1, 1);
    streamGeo.rotateX(-Math.PI / 2);
    const nS = quality.marketStreams;
    const streams = new T.InstancedMesh(streamGeo, streamMat, nS);
    {
        const tints = new Float32Array(nS);
        const speeds = new Float32Array(nS);
        const phases = new Float32Array(nS);
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        const yAxis = new T.Vector3(0, 1, 0);
        for (let i = 0; i < nS; i++) {
            const len = lerp(20, 60, rnd());
            const y = lerp(6, 24, rnd());
            const x = lerp(-26, 26, rnd());
            const z = C.z + lerp(-30, 30, rnd());
            q.setFromAxisAngle(yAxis, rnd() < 0.5 ? 0 : Math.PI / 2 + lerp(-0.3, 0.3, rnd()));
            m.compose(new T.Vector3(x, y, z), q, new T.Vector3(len, 1, 0.5));
            streams.setMatrixAt(i, m);
            tints[i] = rnd();
            speeds[i] = lerp(0.8, 2.2, rnd());
            phases[i] = rnd();
        }
        const g = streams.geometry;
        g.setAttribute('aTint', new T.InstancedBufferAttribute(tints, 1));
        g.setAttribute('aSpeed', new T.InstancedBufferAttribute(speeds, 1));
        g.setAttribute('aPhase', new T.InstancedBufferAttribute(phases, 1));
        streams.frustumCulled = false;
        streams.renderOrder = 2;
    }
    group.add(streams);

    scene.add(group);
    return { group, update() {} };
}

/* ==========================================================================
   ZONE F — RESEARCH
   ========================================================================== */
export function buildResearch(ctx) {
    const { THREE: T, scene, quality } = ctx;
    const rnd = mulberry32(6113);
    const C = new T.Vector3(0, 0, -558);
    const group = new T.Group();
    group.name = 'research';

    /* --- floor patch (champagne-keyed) --- */
    const floor = new T.Mesh(
        new T.PlaneGeometry(140, 90),
        makeMat(ctx, {
            vert: GRIDFLOOR.vert, frag: GRIDFLOOR.frag,
            extra: {
                uCyan: { value: ctx.colors.champagne.clone().multiplyScalar(0.75) },
                uUV: { value: ctx.colors.uv.clone().multiplyScalar(0.5) },
                uBounds: { value: new T.Vector2(70, 45) },
                uOpacity: { value: 0.75 },
            },
            transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(C.x, 0.02, C.z);
    group.add(floor);

    /* --- the data monoliths (archive shelves) --- */
    const monoGeo = new T.BoxGeometry(1, 1, 1);
    monoGeo.translate(0, 0.5, 0);
    const monoMat = makeMat(ctx, {
        vert: MONOLITH.vert, frag: MONOLITH.frag,
        extra: { uChampagne: { value: ctx.colors.champagne }, uCyan: { value: ctx.colors.cyan } },
    });
    const monos = [];
    const COUNT = quality.researchMonoliths;
    for (let i = 0; i < COUNT; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * lerp(9.5, 30, rnd());
        const z = C.z + lerp(-36, 36, rnd());
        const h = lerp(10, 22, rnd());
        const w = lerp(2.4, 3.4, rnd());
        monos.push({ x, z, h, w, ry: side * -Math.PI / 2 + lerp(-0.22, 0.22, rnd()), seed: rnd() });
    }
    const mesh = new T.InstancedMesh(monoGeo, monoMat, monos.length);
    const seeds = new Float32Array(monos.length);
    const m = new T.Matrix4();
    const q = new T.Quaternion();
    const yAxis = new T.Vector3(0, 1, 0);
    monos.forEach((mo, i) => {
        q.setFromAxisAngle(yAxis, mo.ry);
        m.compose(new T.Vector3(mo.x, 0, mo.z), q, new T.Vector3(mo.w, mo.h, 1.15));
        mesh.setMatrixAt(i, m);
        seeds[i] = mo.seed;
    });
    monoGeo.setAttribute('aSeed', new T.InstancedBufferAttribute(seeds, 1));
    mesh.frustumCulled = false;
    group.add(mesh);

    /* --- the index: a slowly rotating champagne polyhedron --- */
    const index = new T.Mesh(
        new T.IcosahedronGeometry(4.6, 1),
        new T.MeshBasicMaterial({
            color: ctx.colors.champagne.clone().multiplyScalar(1.25),
            wireframe: true, transparent: true, opacity: 0.4,
            blending: T.AdditiveBlending, depthWrite: false,
        })
    );
    index.position.set(C.x, 10, C.z);
    group.add(index);

    /* --- knowledge particles drifting along the aisle --- */
    const kn = quality.researchParticles;
    const kPos = new Float32Array(kn * 3);
    const kPhase = new Float32Array(kn);
    const kSize = new Float32Array(kn);
    const kTint = new Float32Array(kn);
    for (let i = 0; i < kn; i++) {
        kPos[i * 3] = lerp(-8, 8, rnd());
        kPos[i * 3 + 1] = lerp(1, 18, rnd());
        kPos[i * 3 + 2] = C.z + lerp(-38, 38, rnd());
        kPhase[i] = rnd();
        kSize[i] = lerp(1.0, 2.2, rnd());
        kTint[i] = rnd() < 0.3 ? 0.85 : rnd() * 0.15;      /* mostly champagne-warm */
    }
    const kGeo = new T.BufferGeometry();
    kGeo.setAttribute('position', new T.BufferAttribute(kPos, 3));
    kGeo.setAttribute('aPhase', new T.BufferAttribute(kPhase, 1));
    kGeo.setAttribute('aSize', new T.BufferAttribute(kSize, 1));
    kGeo.setAttribute('aTint', new T.BufferAttribute(kTint, 1));
    const kMat = makeMat(ctx, {
        vert: POINTS.vert, frag: POINTS.frag,
        extra: {
            uReveal: { value: 1 }, uSpread: { value: 0 }, uSizeScale: { value: 0.9 },
            uOpacity: { value: 0.8 },
            uCyan: { value: ctx.colors.champagne }, uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const knowledge = new T.Points(kGeo, kMat);
    knowledge.frustumCulled = false;
    knowledge.renderOrder = 5;
    group.add(knowledge);

    /* --- accession streams feeding the archive --- */
    const streamMat = makeMat(ctx, {
        vert: STREAM.vert, frag: STREAM.frag,
        extra: {
            uCyan: { value: ctx.colors.champagne.clone().multiplyScalar(0.9) }, uUV: { value: ctx.colors.uv },
            uOpacity: { value: 0.7 },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        side: T.DoubleSide,
    });
    const streamGeo = new T.PlaneGeometry(1, 1);
    streamGeo.rotateX(-Math.PI / 2);
    const nS = 6;
    const streams = new T.InstancedMesh(streamGeo, streamMat, nS);
    {
        const tints = new Float32Array(nS);
        const speeds = new Float32Array(nS);
        const phases = new Float32Array(nS);
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        for (let i = 0; i < nS; i++) {
            const len = lerp(30, 70, rnd());
            m.compose(new T.Vector3(lerp(-6, 6, rnd()), lerp(4, 16, rnd()), C.z + lerp(-30, 30, rnd())), q, new T.Vector3(len, 0.8, 0.4));
            streams.setMatrixAt(i, m);
            tints[i] = 0.1;
            speeds[i] = lerp(0.5, 1.2, rnd());
            phases[i] = rnd();
        }
        const g = streams.geometry;
        g.setAttribute('aTint', new T.InstancedBufferAttribute(tints, 1));
        g.setAttribute('aSpeed', new T.InstancedBufferAttribute(speeds, 1));
        g.setAttribute('aPhase', new T.InstancedBufferAttribute(phases, 1));
        streams.frustumCulled = false;
        streams.renderOrder = 2;
    }
    group.add(streams);

    scene.add(group);
    return {
        group,
        update(t) {
            index.rotation.y = t * 0.12;
            index.rotation.x = Math.sin(t * 0.1) * 0.3;
            knowledge.rotation.y = t * 0.02;
        },
    };
}
