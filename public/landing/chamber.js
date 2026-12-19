/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · ZONES B & G
   THE EXHIBITION CHAMBER — a monumental vaulted hall where the physical
   artifact is presented on a circular platform under a column of light.
   The same builder produces the calmer finale chamber (champagne lighting).
   ============================================================================ */
import * as THREE from 'three';
import { RING, BEAM, TOKEN_DISSOLVE, POINTS } from './shaders.js';
import { makeMat, mulberry32, lerp } from './util.js';

export function buildChamber(ctx, { center, radius = 42, height = 44, finale = false }) {
    const { THREE: T, scene } = ctx;
    const rnd = mulberry32(finale ? 5119 : 1103);
    const group = new T.Group();
    group.name = finale ? 'finale-chamber' : 'exhibition-chamber';

    const accent = finale ? ctx.colors.champagne : ctx.colors.cyan;
    const accent2 = finale ? ctx.colors.champagne : ctx.colors.uv;

    /* --- glossy dark floor disc (reflects the environment map) --- */
    const floor = new T.Mesh(
        new T.CylinderGeometry(radius, radius + 0.6, 1.4, 72),
        new T.MeshStandardMaterial({
            color: 0x05070c,
            metalness: 0.92,
            roughness: 0.28,
            envMapIntensity: 1.05,
        })
    );
    floor.position.set(center.x, -0.7, center.z);
    group.add(floor);

    /* --- concentric glowing platform rings --- */
    const ringMats = [];
    [0.30, 0.55, 0.82].forEach((f, i) => {
        const mat = makeMat(ctx, {
            vert: RING.vert, frag: RING.frag,
            extra: { uOpacity: { value: 0.0 }, uColor: { value: i === 1 ? accent2 : accent } },
            transparent: true, blending: T.AdditiveBlending, depthWrite: false,
            side: T.DoubleSide,
        });
        ringMats.push(mat);
        const r = radius * f;
        const ring = new T.Mesh(new T.TorusGeometry(r, 0.16 + i * 0.05, 8, 160), mat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(center.x, 0.12, center.z);
        ring.renderOrder = 2;
        group.add(ring);
    });

    /* --- central pedestal --- */
    const pedMat = new T.MeshStandardMaterial({ color: 0x0a0d14, metalness: 0.85, roughness: 0.35, envMapIntensity: 0.8 });
    [[3.4, 0.9, 0], [2.3, 1.25, 0.9], [1.5, 0.65, 2.1]].forEach(([r, h, y]) => {
        const disc = new T.Mesh(new T.CylinderGeometry(r, r * 1.06, h, 48), pedMat);
        disc.position.set(center.x, y + h / 2, center.z);
        group.add(disc);
    });
    /* pedestal crown light */
    const crown = new T.Mesh(
        new T.TorusGeometry(1.7, 0.07, 6, 96),
        new T.MeshBasicMaterial({ color: accent.clone().multiplyScalar(1.6) })
    );
    crown.rotation.x = Math.PI / 2;
    crown.position.set(center.x, 2.78, center.z);
    group.add(crown);

    /* --- volumetric light column above the token --- */
    const beamMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.0 }, uColor: { value: accent } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
        side: T.DoubleSide,
    });
    const column = new T.Mesh(
        new T.CylinderGeometry(1.35, 2.4, height * 0.72, 26, 1, true),
        beamMat
    );
    column.position.set(center.x, height * 0.36 + 3, center.z);
    column.renderOrder = 1;
    group.add(column);

    /* --- dust motes suspended in the light column --- */
    const nMotes = finale ? 60 : 110;
    const moteGeo = new T.BufferGeometry();
    {
        const p = new Float32Array(nMotes * 3);
        const ph = new Float32Array(nMotes);
        const sz = new Float32Array(nMotes);
        const tn = new Float32Array(nMotes);
        for (let i = 0; i < nMotes; i++) {
            const a = rnd() * Math.PI * 2;
            const r = Math.sqrt(rnd()) * 2.2;
            p[i * 3] = center.x + Math.cos(a) * r;
            p[i * 3 + 1] = center.y - 3 + lerp(2, height * 0.58, rnd());
            p[i * 3 + 2] = center.z + Math.sin(a) * r;
            ph[i] = rnd();
            sz[i] = lerp(0.5, 1.3, Math.pow(rnd(), 1.3));
            tn[i] = finale ? rnd() * 0.25 : (rnd() < 0.7 ? rnd() * 0.3 : 0.55 + rnd() * 0.45);
        }
        moteGeo.setAttribute('position', new T.BufferAttribute(p, 3));
        moteGeo.setAttribute('aPhase', new T.BufferAttribute(ph, 1));
        moteGeo.setAttribute('aSize', new T.BufferAttribute(sz, 1));
        moteGeo.setAttribute('aTint', new T.BufferAttribute(tn, 1));
    }
    const moteMat = makeMat(ctx, {
        vert: POINTS.vert, frag: POINTS.frag,
        extra: {
            uCyan: { value: accent },
            uUV: { value: accent2 },
            uOpacity: { value: 0.0 },
            uSizeScale: { value: ctx.isMobile ? 0.7 : 1.0 },
            uReveal: { value: 1 },
            uSpread: { value: 0 },
        },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const motes = new T.Points(moteGeo, moteMat);
    motes.frustumCulled = false;
    motes.renderOrder = 2;
    group.add(motes);

    /* --- engraved tick marks ringing the platform edge --- */
    const tickMat = new T.MeshBasicMaterial({
        color: accent.clone().multiplyScalar(0.85),
        transparent: true, opacity: 0,
        blending: T.AdditiveBlending, depthWrite: false,
    });
    const ticks = new T.Group();
    const nTicks = finale ? 36 : 48;
    for (let i = 0; i < nTicks; i++) {
        const a = (i / nTicks) * Math.PI * 2;
        const major = i % 6 === 0;
        const tick = new T.Mesh(new T.BoxGeometry(major ? 1.5 : 0.8, 0.05, 0.12), tickMat);
        const r = radius * (finale ? 0.86 : 0.9);
        tick.position.set(center.x + Math.cos(a) * r, 0.1, center.z + Math.sin(a) * r);
        tick.rotation.y = -a;
        ticks.add(tick);
    }
    group.add(ticks);

    /* --- machined floor inlay — radial spokes + a fine inner ring, so the
       platform reads as a precision instrument surface under the token --- */
    const inlayMat = new T.MeshBasicMaterial({
        color: accent.clone().multiplyScalar(0.5),
        transparent: true, opacity: 0,
        blending: T.AdditiveBlending, depthWrite: false,
    });
    {
        const spokes = new T.Group();
        const nSpokes = finale ? 18 : 24;
        for (let i = 0; i < nSpokes; i++) {
            const a = (i / nSpokes) * Math.PI * 2;
            /* spokes run from the pedestal out to the first platform ring,
               skipping where the pedestal sits */
            const r0 = 4.2, r1 = radius * 0.28;
            const len = r1 - r0;
            const spoke = new T.Mesh(new T.BoxGeometry(len, 0.03, 0.10), inlayMat);
            spoke.position.set(center.x + Math.cos(a) * (r0 + len / 2), 0.055, center.z + Math.sin(a) * (r0 + len / 2));
            spoke.rotation.y = -a;
            spokes.add(spoke);
        }
        group.add(spokes);
        /* fine inner ring halfway to the first glowing ring */
        const inlayRing = new T.Mesh(new T.TorusGeometry(radius * 0.16, 0.05, 6, 120), inlayMat);
        inlayRing.rotation.x = Math.PI / 2;
        inlayRing.position.set(center.x, 0.06, center.z);
        group.add(inlayRing);
    }

    /* --- perimeter architectural slabs with emissive strips --- */
    const slabCount = finale ? 12 : 16;
    const slabGeo = new T.BoxGeometry(1, 1, 1);
    slabGeo.translate(0, 0.5, 0);
    const slabMat = new T.MeshStandardMaterial({ color: 0x07090f, metalness: 0.9, roughness: 0.45, envMapIntensity: 0.55 });
    const stripMat = new T.MeshBasicMaterial({ color: accent.clone().multiplyScalar(1.25) });
    const stripMat2 = new T.MeshBasicMaterial({ color: new T.Color(0xff2233).multiplyScalar(0.9) });
    for (let i = 0; i < slabCount; i++) {
        const a = (i / slabCount) * Math.PI * 2 + (finale ? 0.13 : 0);
        const isGate = !finale && Math.abs(((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI / 2) < 0.30;
        const h = height * lerp(0.5, 0.8, rnd());
        const w = lerp(2.4, 4.2, rnd());
        const r = radius - 2.5;
        const slab = new T.Mesh(slabGeo, slabMat);
        slab.scale.set(w, h, 1.6);
        slab.position.set(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
        slab.lookAt(center.x, 0, center.z);
        group.add(slab);
        /* vertical emissive strip on the inner face */
        const strip = new T.Mesh(new T.BoxGeometry(0.1, h * 0.7, 0.1), isGate ? stripMat2 : stripMat);
        strip.position.set(center.x + Math.cos(a) * (r - 0.9), h * 0.35, center.z + Math.sin(a) * (r - 0.9));
        group.add(strip);
    }

    /* --- suspended architectural lighting bars overhead --- */
    const barMat = new T.MeshBasicMaterial({ color: accent2.clone().multiplyScalar(1.15) });
    [0.42, 0.66].forEach((f, bi) => {
        const r = radius * f;
        const segs = 10;
        for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2 + bi * 0.31;
            const bar = new T.Mesh(new T.BoxGeometry(radius * 0.16, 0.09, 0.09), barMat);
            bar.position.set(center.x + Math.cos(a) * r, height * lerp(0.78, 0.9, bi), center.z + Math.sin(a) * r);
            bar.lookAt(center.x, bar.position.y, center.z);
            group.add(bar);
        }
    });

    /* --- the token's presence halo — readable from the far approach --- */
    const haloTex = (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        const ac = finale ? 'rgba(198,174,125,' : 'rgba(54,217,255,';
        grad.addColorStop(0, ac + '0.85)');
        grad.addColorStop(0.25, ac + '0.28)');
        grad.addColorStop(0.6, ac + '0.07)');
        grad.addColorStop(1, ac + '0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        const tex = new T.CanvasTexture(c);
        tex.colorSpace = T.SRGBColorSpace;
        return tex;
    })();
    const halo = new T.Sprite(new T.SpriteMaterial({
        map: haloTex,
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
    }));
    halo.scale.set(6.5, 6.5, 1);
    halo.position.set(center.x, (finale ? 5.6 : 6.2), center.z);
    group.add(halo);

    /* --- the token itself --- */
    const tokenGroup = new T.Group();
    tokenGroup.position.set(center.x, finale ? 5.6 : 6.2, center.z);
    const tokenTemplate = ctx.tokenTemplate;
    const token = tokenTemplate.clone(true);
    if (finale) {
        /* independent materials — the finale token never dissolves */
        token.traverse((o) => {
            if (o.isMesh && o.material) o.material = o.material.clone();
        });
    }
    tokenGroup.add(token);
    group.add(tokenGroup);

    /* inject the physical→digital translation into the main chamber token */
    let dissolveUniforms = null;
    if (!finale) {
        dissolveUniforms = {
            uDissolve: { value: 0 },
            uDissolveCenter: { value: new T.Vector3(center.x, 6.2, center.z) },
            uScanColor: { value: ctx.colors.cyan },
        };
        token.traverse((o) => {
            if (!o.isMesh || !o.material) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach((mat) => {
                mat.transparent = true;
                mat.onBeforeCompile = (shader) => {
                    Object.assign(shader.uniforms, dissolveUniforms);
                    shader.vertexShader = shader.vertexShader
                        .replace('#include <common>', `#include <common>\n${TOKEN_DISSOLVE.parsVert}`)
                        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TOKEN_DISSOLVE.mainVert}`);
                    shader.fragmentShader = shader.fragmentShader
                        .replace('#include <common>', `#include <common>\n${TOKEN_DISSOLVE.parsFrag}`)
                        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${TOKEN_DISSOLVE.mainFragEmissive}`)
                        .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${TOKEN_DISSOLVE.mainFragAlpha}`);
                };
            });
        });
    }

    /* --- high-contrast product lighting on the token --- */
    const keySpot = new T.SpotLight(finale ? 0xf6ecd8 : 0xe8f6ff, 950, 70, 0.5, 0.5, 1.2);
    keySpot.position.set(center.x, height * 0.62, center.z);
    keySpot.target.position.set(center.x, 6.0, center.z);
    group.add(keySpot, keySpot.target);
    /* platinum rim in the finale: reads cleaner against the red lacquer inlay
       than the previous warm champagne wash */
    const rimA = new T.PointLight(finale ? 0xdfe8f2 : 0x36d9ff, 300, 52, 1.2);
    rimA.position.set(center.x + 9, 9, center.z + 7);
    const rimB = new T.PointLight(finale ? 0x9ab8d8 : 0x7b5cff, 240, 52, 1.2);
    rimB.position.set(center.x - 9, 7, center.z - 8);
    const fill = new T.AmbientLight(0x111a28, 2.0);
    group.add(rimA, rimB, fill);

    scene.add(group);

    /* --- annotation anchors on the token (main chamber only) --- */
    const anchors = finale ? [] : [
        { local: new T.Vector3(1.02, 0.72, 0.10),  title: 'MATERIAL',   body: 'Machined titanium · display grade' },
        { local: new T.Vector3(-1.08, -0.28, 0.0), title: 'ENGRAVING',  body: 'Chrome T relief · reeded edge' },
        { local: new T.Vector3(0.30, -1.05, 0.05), title: 'PAIRING',    body: 'Engraved serial ↔ digital identity' },
    ];

    const baseY = tokenGroup.position.y;

    return {
        group,
        tokenGroup,
        token,
        anchors,
        dissolveUniforms,
        setEnergy(e) {
            ringMats.forEach((m) => { m.uniforms.uOpacity.value = e; });
            beamMat.uniforms.uOpacity.value = e * (finale ? 0.4 : 0.7);
            moteMat.uniforms.uOpacity.value = e * (finale ? 0.35 : 0.5);
            tickMat.opacity = e * 0.4;
            inlayMat.opacity = e * 0.32;
            keySpot.intensity = 950 * lerp(0.25, 1, e);
            rimA.intensity = 300 * lerp(0.2, 1, e);
            rimB.intensity = 240 * lerp(0.2, 1, e);
            halo.material.opacity = e * 0.45;
        },
        setBeam(o) {
            beamMat.uniforms.uOpacity.value = o * (finale ? 0.4 : 0.7);
        },
        update(t) {
            tokenGroup.rotation.y = t * (finale ? 0.09 : 0.14);
            tokenGroup.position.y = baseY + Math.sin(t * 0.55 + (finale ? 2.0 : 0)) * 0.22;
            ticks.rotation.y = t * 0.03;
        },
    };
}
