/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · SHARED UTILITIES
   ============================================================================ */
import * as THREE from 'three';

/* deterministic pseudo-random — the world must look identical every visit */
export function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* build a ShaderMaterial bound to the shared context uniforms */
export function makeMat(ctx, { vert, frag, extra = {}, transparent = false, blending = null, side = null, depthWrite = true } = {}) {
    const uniforms = {
        uTime: ctx.uTime,
        uFogColor: ctx.uFogColor,
        uFogDensity: ctx.uFogDensity,
    };
    for (const [k, v] of Object.entries(extra)) uniforms[k] = v;
    const m = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
        transparent,
        depthWrite,
    });
    if (blending) m.blending = blending;
    if (side !== null) m.side = side;
    return m;
}

/* k-nearest-neighbour connection builder for network graphs */
export function connectNearest(positions, { k = 2, maxDist = Infinity, offset = 0, stride = 1 } = {}) {
    const pts = [];
    for (let i = offset; i < positions.length; i += stride * 3) {
        pts.push([positions[i], positions[i + 1], positions[i + 2], i / 3]);
    }
    const segs = [];
    for (let a = 0; a < pts.length; a++) {
        /* collect distances to all others, then take the k smallest */
        const dists = [];
        for (let b = 0; b < pts.length; b++) {
            if (a === b) continue;
            const dx = pts[a][0] - pts[b][0], dy = pts[a][1] - pts[b][1], dz = pts[a][2] - pts[b][2];
            const d = dx * dx + dy * dy + dz * dz;
            if (d > maxDist * maxDist) continue;
            dists.push([d, b]);
        }
        dists.sort((x, y) => x[0] - y[0]);
        for (let j = 0; j < Math.min(k, dists.length); j++) {
            const b = dists[j][1];
            if (b < a) continue;                       /* dedupe */
            segs.push([pts[a], pts[b]]);
        }
    }
    return segs;
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
    const t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
};
