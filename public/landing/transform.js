/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · ZONE C
   PHYSICAL → DIGITAL TRANSLATION — the token's geometry becomes a particle
   network, then the camera flies through a luminous data tunnel toward the
   three worlds.
   ============================================================================ */
import * as THREE from 'three';
import { POINTS, LINES, TUNNEL } from './shaders.js';
import { makeMat, mulberry32, connectNearest, lerp, smoothstep } from './util.js';

export function buildTransform(ctx, tokenGroup) {
    const { THREE: T, scene, quality } = ctx;
    const rnd = mulberry32(3313);
    const TOKEN_CENTER = tokenGroup.position.clone();
    const group = new T.Group();
    group.name = 'transformation';

    /* ------------------------------------------------------------------
       SAMPLE THE TOKEN GEOMETRY — vertices become network nodes
    ------------------------------------------------------------------ */
    tokenGroup.updateMatrixWorld(true);
    const raw = [];
    tokenGroup.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const pos = o.geometry.attributes.position;
        const v = new T.Vector3();
        const stride = Math.max(1, Math.floor(pos.count / (quality.tokenPoints / 4)));
        for (let i = 0; i < pos.count; i += stride) {
            v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
            raw.push(v.clone().sub(TOKEN_CENTER));
        }
    });

    /* deduplicate near-coincident samples to spread the cloud evenly */
    const pts = [];
    const grid = new Map();
    const GS = 0.16;
    raw.forEach((p) => {
        const key = [Math.round(p.x / GS), Math.round(p.y / GS), Math.round(p.z / GS)].join(',');
        if (!grid.has(key)) { grid.set(key, true); pts.push(p); }
    });

    /* ------------------------------------------------------------------
       GLOW POINTS — the token resolved into data
    ------------------------------------------------------------------ */
    const n = pts.length;
    const pPos = new Float32Array(n * 3);
    const pPhase = new Float32Array(n);
    const pSize = new Float32Array(n);
    const pTint = new Float32Array(n);
    pts.forEach((p, i) => {
        pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
        pPhase[i] = rnd();
        pSize[i] = lerp(1.6, 3.6, rnd());
        pTint[i] = rnd() < 0.72 ? rnd() * 0.3 : rnd();      /* mostly cyan */
    });
    const pointsGeo = new T.BufferGeometry();
    pointsGeo.setAttribute('position', new T.BufferAttribute(pPos, 3));
    pointsGeo.setAttribute('aPhase', new T.BufferAttribute(pPhase, 1));
    pointsGeo.setAttribute('aSize', new T.BufferAttribute(pSize, 1));
    pointsGeo.setAttribute('aTint', new T.BufferAttribute(pTint, 1));

    const pointsUniforms = {
        uReveal: { value: 0 },
        uSpread: { value: 0 },
        uSizeScale: { value: 1.0 },
        uOpacity: { value: 1.0 },
        uCyan: { value: ctx.colors.cyan },
        uUV: { value: ctx.colors.uv },
    };
    const pointsMat = makeMat(ctx, {
        vert: POINTS.vert, frag: POINTS.frag,
        extra: pointsUniforms,
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const points = new T.Points(pointsGeo, pointsMat);
    points.position.copy(TOKEN_CENTER);
    points.frustumCulled = false;
    points.renderOrder = 5;
    group.add(points);

    /* ------------------------------------------------------------------
       NETWORK LINES — connections drawing on around the token
    ------------------------------------------------------------------ */
    const segs = connectNearest(pPos, { k: 2, maxDist: 0.75 });
    const cap = Math.min(segs.length, quality.networkLines);
    const lPos = new Float32Array(cap * 6);
    const lPhase = new Float32Array(cap * 2);
    const lTint = new Float32Array(cap * 2);
    for (let i = 0; i < cap; i++) {
        const [a, b] = segs[i];
        lPos.set([a[0], a[1], a[2], b[0], b[1], b[2]], i * 6);
        const ph = i / cap;
        lPhase[i * 2] = ph; lPhase[i * 2 + 1] = ph;
        const tint = rnd() * 0.4;
        lTint[i * 2] = tint; lTint[i * 2 + 1] = tint;
    }
    const linesGeo = new T.BufferGeometry();
    linesGeo.setAttribute('position', new T.BufferAttribute(lPos, 3));
    linesGeo.setAttribute('aPhase', new T.BufferAttribute(lPhase, 1));
    linesGeo.setAttribute('aTint', new T.BufferAttribute(lTint, 1));

    const linesUniforms = {
        uReveal: { value: 0 },
        uSpread: { value: 0 },
        uOpacity: { value: 0.9 },
        uCyan: { value: ctx.colors.cyan },
        uUV: { value: ctx.colors.uv },
    };
    const linesMat = makeMat(ctx, {
        vert: LINES.vert, frag: LINES.frag,
        extra: linesUniforms,
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const lines = new T.LineSegments(linesGeo, linesMat);
    lines.position.copy(TOKEN_CENTER);
    lines.frustumCulled = false;
    lines.renderOrder = 5;
    group.add(lines);

    /* ------------------------------------------------------------------
       GEOMETRY TRACE RINGS — fine luminous lines around the silhouette
    ------------------------------------------------------------------ */
    const ringMatA = new T.MeshBasicMaterial({
        color: ctx.colors.cyan.clone().multiplyScalar(1.8),
        transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false,
        side: T.DoubleSide,
    });
    const ringMatB = ringMatA.clone();
    const traceA = new T.Mesh(new T.TorusGeometry(1.32, 0.014, 6, 128), ringMatA);
    const traceB = new T.Mesh(new T.TorusGeometry(1.58, 0.011, 6, 128), ringMatB);
    traceA.position.copy(TOKEN_CENTER);
    traceB.position.copy(TOKEN_CENTER);
    group.add(traceA, traceB);

    /* ------------------------------------------------------------------
       THE DATA TUNNEL — flight through the digital structure
    ------------------------------------------------------------------ */
    const tunnelMat = makeMat(ctx, {
        vert: TUNNEL.vert, frag: TUNNEL.frag,
        extra: {
            uOpacity: { value: 0 },
            uCyan: { value: ctx.colors.cyan },
            uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        side: T.BackSide,
    });
    const tunnel = new T.Mesh(new T.CylinderGeometry(7.6, 7.6, 116, 30, 1, true), tunnelMat);
    tunnel.rotation.x = Math.PI / 2;                 /* length runs along z */
    tunnel.position.set(0, 6.2, -322);               /* mouth at -264 → -380 */
    tunnel.frustumCulled = false;
    tunnel.renderOrder = 4;
    group.add(tunnel);

    /* streaming particles rushing past inside the tunnel */
    const fn = quality.tunnelParticles;
    const fPos = new Float32Array(fn * 3);
    const fPhase = new Float32Array(fn);
    const fSize = new Float32Array(fn);
    const fTint = new Float32Array(fn);
    for (let i = 0; i < fn; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.pow(rnd(), 0.6) * 6.8;
        fPos[i * 3] = Math.cos(a) * r;
        fPos[i * 3 + 1] = 6.2 + Math.sin(a) * r;
        fPos[i * 3 + 2] = lerp(-378, -266, rnd());
        fPhase[i] = rnd();
        fSize[i] = lerp(1.2, 2.6, rnd());
        fTint[i] = rnd() * 0.5;
    }
    const fGeo = new T.BufferGeometry();
    fGeo.setAttribute('position', new T.BufferAttribute(fPos, 3));
    fGeo.setAttribute('aPhase', new T.BufferAttribute(fPhase, 1));
    fGeo.setAttribute('aSize', new T.BufferAttribute(fSize, 1));
    fGeo.setAttribute('aTint', new T.BufferAttribute(fTint, 1));
    const flowMat = makeMat(ctx, {
        vert: POINTS.vert, frag: POINTS.frag,
        extra: {
            uReveal: { value: 1 }, uSpread: { value: 0 }, uSizeScale: { value: 0.8 },
            uOpacity: { value: 0 },
            uCyan: { value: ctx.colors.cyan }, uUV: { value: ctx.colors.uv },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const flow = new T.Points(fGeo, flowMat);
    flow.frustumCulled = false;
    flow.renderOrder = 5;
    group.add(flow);

    scene.add(group);

    /* ------------------------------------------------------------------ */
    return {
        group,
        uniforms: {
            points: pointsUniforms,
            lines: linesUniforms,
            tunnel: tunnelMat.uniforms,
            flow: flowMat.uniforms,
        },
        update(t, lt) {
            /* trace rings appear with the scan, then spin and fade */
            const trace = smoothstep(0.02, 0.14, lt) * (1 - smoothstep(0.55, 0.75, lt));
            ringMatA.opacity = trace * 0.85;
            ringMatB.opacity = trace * 0.55;
            traceA.rotation.set(t * 0.7, t * 0.9, 0);
            traceB.rotation.set(Math.PI / 2.6 + Math.sin(t * 0.4) * 0.2, 0, t * -0.5);

            /* particle network: reveal, then spread outward as we fly on */
            const reveal = smoothstep(0.06, 0.5, lt);
            pointsUniforms.uReveal.value = reveal;
            linesUniforms.uReveal.value = smoothstep(0.12, 0.62, lt);
            pointsUniforms.uSpread.value = smoothstep(0.42, 0.95, lt) * 52;
            linesUniforms.uSpread.value = smoothstep(0.42, 0.95, lt) * 52;
            pointsUniforms.uOpacity.value = 1 - smoothstep(0.8, 1.0, lt) * 0.85;
            linesUniforms.uOpacity.value = 0.9 * (1 - smoothstep(0.72, 0.95, lt));

            /* tunnel opacity ramps in through the token, out at the far mouth */
            tunnelMat.uniforms.uOpacity.value = smoothstep(0.38, 0.55, lt) * (1 - smoothstep(0.86, 1.0, lt));
            flowMat.uniforms.uOpacity.value = smoothstep(0.45, 0.6, lt) * (1 - smoothstep(0.85, 1.0, lt)) * 0.9;

            /* streaming particles wrap forward */
            const wrap = ((t * 26) % 112);
            flow.position.z = wrap;
        },
    };
}
