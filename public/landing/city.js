/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · ZONE A
   THE FINANCIAL METROPOLIS — monumental black-glass towers with setback
   crowns, spires, antennae and sky-bridges; holographic market displays;
   luminous data pathways; avenue light pylons; low-altitude traffic lanes;
   drifting light motes; avenue gantries; volumetric light; digital ground.
   The camera flies down a central avenue (|x| < 13 kept clear of towers).
   ============================================================================ */
import * as THREE from 'three';
import { TOWER, HOLO, STREAM, GRIDFLOOR, SKY, BEAM } from './shaders.js';
import { makeMat, mulberry32, lerp } from './util.js';

export function buildCity(ctx) {
    const { THREE: T, scene, quality } = ctx;
    const rnd = mulberry32(2107);
    const group = new T.Group();
    group.name = 'city';

    /* ------------------------------------------------------------------
       SKY DOME — follows the camera; paints atmosphere and moving lights
    ------------------------------------------------------------------ */
    const sky = new T.Mesh(
        new T.SphereGeometry(820, 40, 20),
        makeMat(ctx, {
            vert: SKY.vert, frag: SKY.frag,
            extra: {
                uCyan: { value: ctx.colors.cyan },
                uUV: { value: ctx.colors.uv },
                uHaze: { value: 1.0 },
            },
            side: T.BackSide,
            depthWrite: false,
        })
    );
    sky.renderOrder = -10;
    group.add(sky);
    ctx.sky = sky;

    /* ------------------------------------------------------------------
       DIGITAL GROUND — grid, avenue light pathways, travelling pulses
    ------------------------------------------------------------------ */
    const ground = new T.Mesh(
        new T.PlaneGeometry(520, 440),
        makeMat(ctx, {
            vert: GRIDFLOOR.vert, frag: GRIDFLOOR.frag,
            extra: {
                uCyan: { value: ctx.colors.cyan },
                uUV: { value: ctx.colors.uv },
                uBounds: { value: new T.Vector2(250, 210) },
                uOpacity: { value: 1.0 },
            },
            transparent: true,
            blending: T.AdditiveBlending,
            depthWrite: false,
        })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0.02, -70);
    ground.renderOrder = 0;
    group.add(ground);

    /* ------------------------------------------------------------------
       ARCHITECTURAL TOWERS — instanced monoliths with procedural windows.
       Fields are mirrored to BOTH sides of the avenue.
    ------------------------------------------------------------------ */
    const towerMat = makeMat(ctx, {
        vert: TOWER.vert, frag: TOWER.frag,
        extra: {
            uCyan: { value: ctx.colors.cyan },
            uUV: { value: ctx.colors.uv },
            uCityLights: { value: 1.0 },
        },
    });

    const boxGeo = new T.BoxGeometry(1, 1, 1);
    boxGeo.translate(0, 0.5, 0);          /* base sits on the ground */

    /* place a field of towers on both flanks; returns per-instance data */
    function towerField({ count, zFrom, zTo, xMin, xMax, hMin, hMax, wMin, wMax, tallBias = 1.6, violet = false }) {
        const seeds = [];
        const tints = [];
        const matrices = [];
        const meta = [];
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        const pos = new T.Vector3();
        const scl = new T.Vector3();
        const yAxis = new T.Vector3(0, 1, 0);
        let guard = 0;
        while (meta.length < count && guard < count * 30) {
            guard++;
            const side = rnd() < 0.5 ? -1 : 1;               /* both sides of the avenue */
            const x = side * lerp(xMin, xMax, rnd());
            const z = lerp(zFrom, zTo, rnd());
            /* keep the avenue and its approaches clear */
            if (Math.abs(x) < 17 && z < 110 && z > -215) continue;
            /* keep the monument detour corridors (equity wall / tesla monolith) clear */
            if (x < -11 && x > -36 && z < -38 && z > -78) continue;
            if (x > 11 && x < 36 && z < -88 && z > -128) continue;
            /* avoid cross-street bands */
            if (Math.abs(((z + 1000) % 46) - 23) < 3.2 && Math.abs(x) > 15) continue;
            const distAve = Math.abs(x);
            const h = distAve < 30
                ? lerp(hMax * 0.55, hMax, rnd()) * (0.75 + rnd() * 0.35)   /* flanking supertalls */
                : lerp(hMin, hMax, Math.pow(rnd(), tallBias));
            const w = lerp(wMin, wMax, rnd());
            const d = w * lerp(0.8, 1.4, rnd());
            const rotY = rnd() < 0.12 ? Math.PI / 2 : 0;
            q.setFromAxisAngle(yAxis, rotY);
            /* mostly cyan towers — the ultraviolet accent survives only in the
               far field, where the haze diffuses it into a distant glow */
            const seed = rnd();
            const tint = violet && rnd() < 0.18 ? 0.5 + rnd() * 0.5 : rnd() * 0.3;

            /* architectural massing — tall towers rise in stepped setback
               tiers (like modelled skyscrapers) instead of one extruded slab */
            const tiers = h > 46 ? 3 : h > 26 ? (rnd() < 0.78 ? 2 : 1) : 1;
            const fracs = tiers === 3 ? [0.50, 0.30, 0.20] : [0.62, 0.38];
            let yBase = 0;
            let tw = w, td = d;
            for (let ti = 0; ti < tiers; ti++) {
                const frac = ti === tiers - 1 ? 1 - yBase / h : fracs[ti];
                const th = Math.max(0.5, h * frac);
                pos.set(x, yBase, z);
                scl.set(tw, th, td);
                m.compose(pos, q, scl);
                matrices.push(m.clone());
                seeds.push(seed);
                tints.push(tint);
                yBase += th;
                tw *= 0.78;
                td *= 0.78;
            }
            meta.push({ x, z, h, w, d, rotY, seed, tint });
        }
        return { seeds, tints, matrices, meta };
    }

    const near = towerField({ count: quality.towersNear, zFrom: 96, zTo: -212, xMin: 15, xMax: 120, hMin: 10, hMax: 58, wMin: 6, wMax: 12 });
    const far  = towerField({ count: quality.towersFar,  zFrom: 170, zTo: -260, xMin: 120, xMax: 260, hMin: 16, hMax: 74, wMin: 8, wMax: 16, tallBias: 1.3, violet: true });
    const allTowers = [near, far];

    function instantiateField(field) {
        const n = field.matrices.length;
        const geo = boxGeo.clone();
        const mesh = new T.InstancedMesh(geo, towerMat, n);
        field.matrices.forEach((mt, i) => mesh.setMatrixAt(i, mt));
        geo.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(field.seeds), 1));
        geo.setAttribute('aTint', new T.InstancedBufferAttribute(new Float32Array(field.tints), 1));
        mesh.frustumCulled = false;
        return mesh;
    }
    allTowers.forEach((f) => group.add(instantiateField(f)));

    /* ------------------------------------------------------------------
       VERTICAL DETAIL — setback crowns, spires, mechanical penthouses and
       rooftop antennae on the taller structures (all instanced, same
       black-glass shader; seeds chosen to keep their own beacons rare)
    ------------------------------------------------------------------ */
    function detailField(entries) {
        const seeds = [];
        const tints = [];
        const matrices = [];
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        const yAxis = new T.Vector3(0, 1, 0);
        entries.forEach(({ x, z, y, w, h, rotY, seed, tint }) => {
            q.setFromAxisAngle(yAxis, rotY || 0);
            m.compose(new T.Vector3(x, y, z), q, new T.Vector3(w, h, w));
            matrices.push(m.clone());
            seeds.push(seed);
            tints.push(tint);
        });
        const geo = boxGeo.clone();
        const mesh = new T.InstancedMesh(geo, towerMat, matrices.length);
        matrices.forEach((mt, i) => mesh.setMatrixAt(i, mt));
        geo.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(seeds), 1));
        geo.setAttribute('aTint', new T.InstancedBufferAttribute(new Float32Array(tints), 1));
        mesh.frustumCulled = false;
        return mesh;
    }

    const crownEntries = [];
    const quietSeed = () => rnd() * 0.09;               /* fract(seed·7.31) < 0.66 → no beacon */
    allTowers.forEach((field, fi) => {
        field.meta.forEach((t) => {
            const side = Math.sign(t.x) || 1;
            const rotY = t.rotY || 0;                  /* crowns follow their tower's rotation */
            const topW = t.w * (t.h > 46 ? 0.78 * 0.78 : t.h > 26 ? 0.78 : 1.0);
            /* two setback crowns on supertalls */
            if (t.h > 30) {
                crownEntries.push({
                    x: t.x, z: t.z, y: t.h, w: topW * 0.80, h: t.h * lerp(0.1, 0.2, rnd()),
                    rotY, seed: quietSeed(), tint: rnd() * 0.3,
                });
                if (t.h > 44) {
                    crownEntries.push({
                        x: t.x, z: t.z, y: t.h + t.h * 0.15, w: topW * 0.46, h: t.h * lerp(0.07, 0.13, rnd()),
                        rotY, seed: quietSeed(), tint: rnd() * 0.3,
                    });
                }
            }
            /* mechanical penthouse + rooftop plant cluster on mid-rise blocks */
            if (t.h > 16 && t.h <= 34 && rnd() < 0.75) {
                const px = t.x + side * lerp(-0.8, 0.8, rnd());
                const pz = t.z + lerp(-0.8, 0.8, rnd());
                crownEntries.push({
                    x: px, z: pz, y: t.h, w: t.w * 0.46, h: lerp(1.4, 3.2, rnd()),
                    rotY, seed: quietSeed(), tint: rnd() * 0.3,
                });
                /* 2–4 rooftop machines: AHU boxes and cooling units; a few
                   carry small red aviation/service beacons so roofs read at night */
                const nMach = 2 + Math.floor(rnd() * 3);
                for (let mi = 0; mi < nMach; mi++) {
                    crownEntries.push({
                        x: t.x + lerp(-t.w * 0.32, t.w * 0.32, rnd()),
                        z: t.z + lerp(-t.w * 0.32, t.w * 0.32, rnd()),
                        y: t.h, w: t.w * lerp(0.14, 0.30, rnd()),
                        h: lerp(0.8, 2.2, rnd()),
                        rotY, seed: rnd() < 0.35 ? rnd() : quietSeed(), tint: rnd() * 0.3,
                    });
                }
            }
            /* rooftop plant on the setback shoulders of supertalls */
            if (t.h > 30 && rnd() < 0.65) {
                crownEntries.push({
                    x: t.x + side * t.w * 0.34, z: t.z + lerp(-t.w * 0.2, t.w * 0.2, rnd()),
                    y: t.h * (t.h > 46 ? 0.5 : 0.62), w: t.w * lerp(0.16, 0.28, rnd()),
                    h: lerp(0.9, 1.8, rnd()),
                    rotY, seed: quietSeed(), tint: rnd() * 0.3,
                });
            }
            /* spire + antenna on the tallest towers in any field */
            if (t.h > 40) {
                if (rnd() < 0.8) {
                    crownEntries.push({
                        x: t.x, z: t.z, y: t.h + t.h * 0.26, w: t.w * 0.08, h: t.h * lerp(0.18, 0.32, rnd()),
                        rotY, seed: quietSeed(), tint: 0,
                    });
                }
                if (rnd() < 0.65) {
                    crownEntries.push({
                        x: t.x + side * lerp(-1.4, 1.4, rnd()), z: t.z + lerp(-1.4, 1.4, rnd()),
                        y: t.h + (t.h > 44 ? t.h * 0.27 : 0), w: 0.22, h: lerp(4.5, 9.5, rnd()),
                        rotY, seed: rnd(), tint: 0,        /* this one may carry a beacon */
                    });
                }
            }
        });
    });
    group.add(detailField(crownEntries));

    /* ------------------------------------------------------------------
       SKY-BRIDGES — dark connectors spanning between towers and across
       the avenue, always above the camera's flight corridor
    ------------------------------------------------------------------ */
    const darkMat = new T.MeshStandardMaterial({ color: 0x05070c, metalness: 0.9, roughness: 0.38, envMapIntensity: 0.7 });
    const bridgeEntries = [];
    const nBridges = quality.bridges;
    let bGuard = 0;
    while (bridgeEntries.length < nBridges && bGuard < nBridges * 40) {
        bGuard++;
        const cross = rnd() < 0.45;                       /* across the avenue, or flank-to-flank */
        const z = lerp(-30, -190, rnd());
        const y = lerp(22, 44, rnd());
        if (cross) {
            /* span between two facing supertalls — sit just above the avenue */
            const span = lerp(34, 44, rnd());
            bridgeEntries.push({ x: 0, z, y, w: span, h: lerp(0.9, 1.5, rnd()) });
        } else {
            const side = rnd() < 0.5 ? -1 : 1;
            const x = side * lerp(34, 88, rnd());
            bridgeEntries.push({ x, z, y, w: lerp(10, 20, rnd()), h: lerp(0.8, 1.3, rnd()) });
        }
    }
    {
        const seeds = bridgeEntries.map(() => quietSeed());
        const tints = bridgeEntries.map(() => rnd() * 0.3);
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        const yAxis = new T.Vector3(0, 1, 0);
        const mesh = new T.InstancedMesh(boxGeo.clone(), towerMat, bridgeEntries.length);
        bridgeEntries.forEach((b, i) => {
            /* bridges pass THROUGH towers: orient across the avenue (x axis) */
            q.setFromAxisAngle(yAxis, 0);
            m.compose(new T.Vector3(b.x, b.y - b.h / 2, b.z), q, new T.Vector3(b.w, b.h, lerp(1.6, 2.6, rnd())));
            mesh.setMatrixAt(i, m);
        });
        mesh.geometry.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(seeds), 1));
        mesh.geometry.setAttribute('aTint', new T.InstancedBufferAttribute(new Float32Array(tints), 1));
        mesh.frustumCulled = false;
        group.add(mesh);
    }

    /* ------------------------------------------------------------------
       AVENUE GANTRIES — data gateways straddling the avenue (dark frames
       with a luminous underside), aligned to the cross-street rhythm
    ------------------------------------------------------------------ */
    const gantryStripMat = makeMat(ctx, {
        vert: BEAM.vert, frag: BEAM.frag,
        extra: { uOpacity: { value: 0.5 }, uColor: { value: ctx.colors.cyan } },
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    [46, -2, -50, -98, -146].forEach((z) => {
        const g = new T.Group();
        const clearH = lerp(24, 30, rnd());
        const legGeo = new T.BoxGeometry(0.9, clearH, 0.9);
        const legA = new T.Mesh(legGeo, darkMat); legA.position.set(-16.5, clearH / 2, 0);
        const legB = new T.Mesh(legGeo.clone(), darkMat); legB.position.set(16.5, clearH / 2, 0);
        const beam = new T.Mesh(new T.BoxGeometry(34.4, 1.1, 1.4), darkMat); beam.position.set(0, clearH + 0.55, 0);
        const strip = new T.Mesh(new T.PlaneGeometry(33, 0.4), gantryStripMat);
        strip.position.set(0, clearH - 0.05, 0);
        strip.rotation.x = -Math.PI / 2;
        g.add(legA, legB, beam, strip);
        g.position.set(0, 0, z);
        group.add(g);
    });

    /* ------------------------------------------------------------------
       HOLOGRAPHIC FINANCIAL DISPLAYS — decorative market visualisations
       mounted beside the avenue and high on the flanks, facing the flight
    ------------------------------------------------------------------ */
    const holoMats = [0, 1, 2].map((variant) => makeMat(ctx, {
        vert: HOLO.vert, frag: HOLO.frag,
        extra: {
            uVariant: { value: variant },
            uOpacity: { value: 0.85 },
            uCyan: { value: ctx.colors.cyan },
            uCrimson: { value: ctx.colors.crimson },
            uUV: { value: ctx.colors.uv },
        },
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
    }));
    const holoBob = [];
    const HOLO_SPOTS = [
        { x: 17,  y: 14, z: 34,  w: 15, h: 8.5, ry: -0.42, v: 0 },
        { x: -18, y: 20, z: 2,   w: 17, h: 9.5, ry: 0.5,   v: 1 },
        { x: 16,  y: 10, z: -28, w: 13, h: 7.5, ry: -0.5,  v: 2 },
        { x: -17, y: 26, z: -66, w: 19, h: 10,  ry: 0.46,  v: 0 },
        { x: 18,  y: 17, z: -104, w: 15, h: 8.5, ry: -0.48, v: 1 },
        { x: -16, y: 12, z: -138, w: 14, h: 8,  ry: 0.5,   v: 2 },
        { x: 17,  y: 22, z: -170, w: 16, h: 9,  ry: -0.45, v: 0 },
        /* upper-city layer — panels riding high on the supertalls */
        { x: -21, y: 38, z: 22,  w: 12, h: 6.5, ry: 0.55,  v: 2 },
        { x: 22,  y: 44, z: -18, w: 13, h: 7,   ry: -0.5,  v: 1 },
        { x: -20, y: 48, z: -92, w: 12, h: 6.5, ry: 0.5,   v: 0 },
        { x: 21,  y: 40, z: -140, w: 12, h: 6.5, ry: -0.52, v: 2 },
        { x: -22, y: 34, z: -186, w: 13, h: 7,   ry: 0.48,  v: 1 },
    ];
    const holoAnchors = [];
    HOLO_SPOTS.forEach((s, i) => {
        /* physical mount: a dark backing slab + support mast, so every holo
           display reads as installed architecture rather than a floating slab */
        const nrm = new T.Vector3(Math.sin(s.ry), 0, Math.cos(s.ry));
        const back = new T.Mesh(new T.BoxGeometry(s.w + 0.9, s.h + 0.9, 0.5), darkMat);
        back.position.set(s.x - nrm.x * 0.42, s.y, s.z - nrm.z * 0.42);
        back.rotation.y = s.ry;
        group.add(back);
        /* support mast down to the ground — a slim pylon carrying the display */
        const mastH = s.y + s.h / 2;
        const mast = new T.Mesh(new T.BoxGeometry(0.55, mastH, 0.55), darkMat);
        mast.position.set(s.x - nrm.x * 1.1, mastH / 2, s.z - nrm.z * 1.1);
        mast.rotation.y = s.ry;
        group.add(mast);
        /* horizontal arm from mast to backing */
        const arm = new T.Mesh(new T.BoxGeometry(0.4, 0.4, 1.6), darkMat);
        arm.position.set(s.x - nrm.x * 0.8, s.y - s.h * 0.32, s.z - nrm.z * 0.8);
        arm.rotation.y = s.ry + Math.PI / 2;
        group.add(arm);

        const mesh = new T.Mesh(new T.PlaneGeometry(s.w, s.h), holoMats[s.v]);
        mesh.position.set(s.x, s.y, s.z);
        mesh.rotation.y = s.ry;
        mesh.renderOrder = 3;
        group.add(mesh);
        holoBob.push({ mesh, y0: s.y, phase: i * 1.7 });
        if (i === 1 || i === 3 || i === 6) {
            holoAnchors.push({
                pos: new T.Vector3(s.x, s.y, s.z),
                label: s.v === 1 ? 'MARKET DEPTH // AMBIENT' : 'MARKET MESH // AMBIENT',
            });
        }
    });

    /* ------------------------------------------------------------------
       DATA STREAMS — luminous pathways threading the metropolis
    ------------------------------------------------------------------ */
    const streamMat = makeMat(ctx, {
        vert: STREAM.vert, frag: STREAM.frag,
        extra: {
            uCyan: { value: ctx.colors.cyan },
            uUV: { value: ctx.colors.uv },
            uOpacity: { value: 1.0 },
        },
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
    });
    const streamGeo = new T.PlaneGeometry(1, 1);
    streamGeo.rotateX(-Math.PI / 2);      /* lies flat: x = length, z = width */
    const vStreamGeo = new T.PlaneGeometry(1, 1);
    vStreamGeo.rotateZ(Math.PI / 2);      /* stands upright: y = length (pulse axis) */
    const nStreams = quality.streams;
    const streams = new T.InstancedMesh(streamGeo, streamMat, nStreams);
    {
        const tints = new Float32Array(nStreams);
        const speeds = new Float32Array(nStreams);
        const phases = new Float32Array(nStreams);
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        const up = new T.Vector3(0, 1, 0);
        for (let i = 0; i < nStreams; i++) {
            /* horizontal feeds stay LOW (they are read side-on from the avenue
               flight path — high flat planes read as slabs from the arrival
               view); vertical feeds climb the tower flanks */
            const vertical = rnd() < 0.34;
            const len = vertical ? lerp(20, 58, rnd()) : lerp(20, 58, rnd());
            const y = vertical ? lerp(3, 16, rnd()) : lerp(2.2, 13, rnd());
            if (vertical) {
                /* a rising/dropping feed hugging a tower flank */
                const x = (rnd() < 0.5 ? -1 : 1) * lerp(13.8, 17.5, rnd());
                const z = lerp(80, -200, rnd());
                m.compose(new T.Vector3(x, y + len / 2 - 6, z), new T.Quaternion(), new T.Vector3(0.5, len, 0.5));
            } else {
                const alongZ = rnd() < 0.62;
                const x = alongZ ? (rnd() < 0.5 ? -1 : 1) * lerp(4, 11, rnd()) : lerp(-55, 55, rnd());
                const z = alongZ ? lerp(70, -190, rnd()) : (rnd() < 0.5 ? -1 : 1) * lerp(15, 26, rnd());
                q.setFromAxisAngle(up, alongZ ? 0 : Math.PI / 2);
                m.compose(new T.Vector3(x, y, z), q, new T.Vector3(len, 1, 0.55));
            }
            streams.setMatrixAt(i, m);
            tints[i] = vertical ? rnd() : rnd() * 0.3;
            speeds[i] = lerp(0.6, 1.8, rnd());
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

    /* ------------------------------------------------------------------
       AVENUE PYLONS — slim vertical light ribbons lining the avenue edge,
       calm rising pulses marking the roadway like runway lights
    ------------------------------------------------------------------ */
    const pylonGeo = new T.PlaneGeometry(1, 1);
    pylonGeo.rotateZ(Math.PI / 2);        /* stands upright: y = length, z = width */
    const nPylons = quality.pylons;
    const pylons = new T.InstancedMesh(pylonGeo, streamMat, nPylons);
    {
        const tints = new Float32Array(nPylons);
        const speeds = new Float32Array(nPylons);
        const phases = new Float32Array(nPylons);
        const m = new T.Matrix4();
        const step = 188 / (nPylons / 2);
        for (let i = 0; i < nPylons; i++) {
            const side = i % 2 === 0 ? -1 : 1;
            const k = Math.floor(i / 2);
            const z = 84 - k * step + (rnd() - 0.5) * 4;
            const h = lerp(5.5, 8.5, rnd());
            m.compose(new T.Vector3(side * 12.6, h / 2, z), new T.Quaternion(), new T.Vector3(0.4, h, 0.4));
            pylons.setMatrixAt(i, m);
            tints[i] = rnd() * 0.22;
            speeds[i] = lerp(0.35, 0.8, rnd());
            phases[i] = rnd();
        }
        const g = pylons.geometry;
        g.setAttribute('aTint', new T.InstancedBufferAttribute(tints, 1));
        g.setAttribute('aSpeed', new T.InstancedBufferAttribute(speeds, 1));
        g.setAttribute('aPhase', new T.InstancedBufferAttribute(phases, 1));
        pylons.frustumCulled = false;
        pylons.renderOrder = 2;
    }
    group.add(pylons);

    /* ------------------------------------------------------------------
       FACADE LIGHT FINS — thin luminous blades climbing the tower faces
       nearest the avenue: slow data pulses, one calm accent per facade
    ------------------------------------------------------------------ */
    {
        const finGeo = new T.PlaneGeometry(1, 0.16);
        finGeo.rotateZ(Math.PI / 2);      /* length stands upright (y = length) */
        const finEntries = [];
        const fTints = [], fSpeeds = [], fPhases = [];
        const fm = new T.Matrix4();
        const fyAxis = new T.Vector3(0, 1, 0);
        near.meta.forEach((t) => {
            if (t.h < 22 || Math.abs(t.x) > 44 || rnd() > 0.6) return;
            const side = Math.sign(t.x) || 1;
            const nFins = rnd() < 0.35 ? 2 : 1;
            for (let fi2 = 0; fi2 < nFins; fi2++) {
                const fh = t.h * lerp(0.5, 0.82, rnd());
                const fq = new T.Quaternion().setFromAxisAngle(fyAxis, side > 0 ? -Math.PI / 2 : Math.PI / 2);
                fm.compose(
                    new T.Vector3(
                        t.x - side * (t.w / 2 + 0.07),
                        fh * 0.5 + lerp(0.5, 2.0, rnd()),
                        t.z + lerp(-t.w * 0.22, t.w * 0.22, rnd()) + fi2 * lerp(1.2, 2.4, rnd())
                    ),
                    fq,
                    new T.Vector3(1, fh, 1)
                );
                finEntries.push(fm.clone());
                fTints.push(rnd() * 0.3);
                fSpeeds.push(lerp(0.35, 0.85, rnd()));
                fPhases.push(rnd());
            }
        });
        if (finEntries.length) {
            const fins = new T.InstancedMesh(finGeo, streamMat, finEntries.length);
            finEntries.forEach((fmx, i) => fins.setMatrixAt(i, fmx));
            fins.geometry.setAttribute('aTint', new T.InstancedBufferAttribute(new Float32Array(fTints), 1));
            fins.geometry.setAttribute('aSpeed', new T.InstancedBufferAttribute(new Float32Array(fSpeeds), 1));
            fins.geometry.setAttribute('aPhase', new T.InstancedBufferAttribute(new Float32Array(fPhases), 1));
            fins.frustumCulled = false;
            fins.renderOrder = 2;
            group.add(fins);
        }
    }

    /* ------------------------------------------------------------------
       AVENUE CURBS — low dark verges framing the roadway, so the avenue
       reads as a built street with edges rather than an open strip
    ------------------------------------------------------------------ */
    {
        const curbGeo = new T.BoxGeometry(1.5, 0.6, 306);
        [-13.9, 13.9].forEach((cx) => {
            const curb = new T.Mesh(curbGeo, darkMat);
            curb.position.set(cx, 0.3, -58);
            group.add(curb);
        });
    }

    /* ------------------------------------------------------------------
       TRAFFIC LANES — fast short ribbons at low altitude: the city's
       autonomous light-traffic threading the avenue and cross streets
    ------------------------------------------------------------------ */
    const nTraffic = quality.traffic;
    const traffic = new T.InstancedMesh(streamGeo, streamMat, nTraffic);
    {
        const tints = new Float32Array(nTraffic);
        const speeds = new Float32Array(nTraffic);
        const phases = new Float32Array(nTraffic);
        const m = new T.Matrix4();
        const q = new T.Quaternion();
        const up = new T.Vector3(0, 1, 0);
        const LANES = [-12, -8.8, -5.6, 5.6, 8.8, 12];
        for (let i = 0; i < nTraffic; i++) {
            const alongZ = rnd() < 0.78;
            const len = lerp(2.6, 5.2, rnd());
            if (alongZ) {
                const lane = LANES[Math.floor(rnd() * LANES.length)] + (rnd() - 0.5) * 0.6;
                const z = lerp(84, -206, rnd());
                const y = rnd() < 0.72 ? lerp(1.8, 7.5, rnd()) : lerp(15, 24, rnd());
                q.setFromAxisAngle(up, 0);
                m.compose(new T.Vector3(lane, y, z), q, new T.Vector3(len, 0.6, 0.34));
            } else {
                const z = lerp(-20, -180, rnd());
                const x = (rnd() < 0.5 ? -1 : 1) * lerp(18, 60, rnd());
                const y = lerp(2, 14, rnd());
                q.setFromAxisAngle(up, Math.PI / 2);
                m.compose(new T.Vector3(x, y, z), q, new T.Vector3(len, 0.5, 0.3));
            }
            traffic.setMatrixAt(i, m);
            tints[i] = rnd() < 0.82 ? rnd() * 0.25 : 0.6 + rnd() * 0.4;
            speeds[i] = lerp(2.4, 4.4, rnd());
            phases[i] = rnd();
        }
        const g = traffic.geometry;
        g.setAttribute('aTint', new T.InstancedBufferAttribute(tints, 1));
        g.setAttribute('aSpeed', new T.InstancedBufferAttribute(speeds, 1));
        g.setAttribute('aPhase', new T.InstancedBufferAttribute(phases, 1));
        traffic.frustumCulled = false;
        traffic.renderOrder = 2;
    }
    group.add(traffic);

    /* ------------------------------------------------------------------
       ATMOSPHERIC MOTES — fine drifting light dust giving the air depth
    ------------------------------------------------------------------ */
    const nMotes = quality.motes;
    const moteGeo = new T.BufferGeometry();
    {
        const p = new Float32Array(nMotes * 3);
        const ph = new Float32Array(nMotes);
        const sz = new Float32Array(nMotes);
        const tn = new Float32Array(nMotes);
        for (let i = 0; i < nMotes; i++) {
            p[i * 3] = lerp(-80, 80, rnd());
            p[i * 3 + 1] = lerp(2, 52, rnd());
            p[i * 3 + 2] = lerp(95, -215, rnd());
            ph[i] = rnd();
            sz[i] = lerp(0.5, 1.5, Math.pow(rnd(), 1.4));
            tn[i] = rnd() < 0.75 ? rnd() * 0.3 : 0.55 + rnd() * 0.45;
        }
        moteGeo.setAttribute('position', new T.BufferAttribute(p, 3));
        moteGeo.setAttribute('aPhase', new T.BufferAttribute(ph, 1));
        moteGeo.setAttribute('aSize', new T.BufferAttribute(sz, 1));
        moteGeo.setAttribute('aTint', new T.BufferAttribute(tn, 1));
    }
    const moteMat = makeMat(ctx, {
        vert: POINTS_MOTE.vert, frag: POINTS_MOTE.frag,
        extra: {
            uCyan: { value: ctx.colors.cyan },
            uUV: { value: ctx.colors.uv },
            uOpacity: { value: 0.55 },
            uSizeScale: { value: ctx.isMobile ? 0.7 : 1.0 },
        },
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
    });
    const motes = new T.Points(moteGeo, moteMat);
    motes.frustumCulled = false;
    motes.renderOrder = 2;
    group.add(motes);

    /* ------------------------------------------------------------------
       VOLUMETRIC LIGHT SHAFTS — desktop only, angled architectural beams
    ------------------------------------------------------------------ */
    if (quality.beams) {
        const beamCyan = makeMat(ctx, {
            vert: BEAM.vert, frag: BEAM.frag,
            extra: { uOpacity: { value: 0.4 }, uColor: { value: ctx.colors.cyan } },
            transparent: true, blending: T.AdditiveBlending, depthWrite: false,
            side: T.DoubleSide,
        });
        const beamUV = makeMat(ctx, {
            vert: BEAM.vert, frag: BEAM.frag,
            extra: { uOpacity: { value: 0.34 }, uColor: { value: ctx.colors.uv } },
            transparent: true, blending: T.AdditiveBlending, depthWrite: false,
            side: T.DoubleSide,
        });
        for (let i = 0; i < 11; i++) {
            const w = lerp(7, 16, rnd());
            const h = lerp(30, 58, rnd());
            const mesh = new T.Mesh(new T.PlaneGeometry(w, h), i % 4 === 0 ? beamUV : beamCyan);
            const x = (rnd() < 0.5 ? -1 : 1) * lerp(16, 60, rnd());
            const z = lerp(70, -190, rnd());
            mesh.position.set(x, h / 2 + 2, z);
            mesh.rotation.set(lerp(-0.16, 0.16, rnd()), rnd() * Math.PI, lerp(-0.1, 0.1, rnd()));
            mesh.renderOrder = 1;
            group.add(mesh);
        }
    }

    scene.add(group);

    /* ------------------------------------------------------------------ */
    return {
        group,
        holoAnchors,
        setEnergy(e) {                       /* opening: the city activates */
            holoMats.forEach((m) => { m.uniforms.uOpacity.value = 0.85 * e; });
            streamMat.uniforms.uOpacity.value = e;
            towerMat.uniforms.uCityLights.value = e;
            moteMat.uniforms.uOpacity.value = 0.55 * e;
            gantryStripMat.uniforms.uOpacity.value = 0.5 * e;
            sky.material.uniforms.uHaze.value = 0.25 + 0.75 * e;
        },
        update(t) {
            holoBob.forEach((b) => { b.mesh.position.y = b.y0 + Math.sin(t * 0.4 + b.phase) * 0.45; });
            sky.position.x = ctx.camera.position.x;
            sky.position.z = ctx.camera.position.z;
        },
    };
}

/* ------------------------------------------------------------------------
   MOTE POINTS — the shared POINTS shader minus the reveal/spread machinery
   (static positions, twinkle only) so the dust never "draws in"
   ------------------------------------------------------------------------ */
const POINTS_MOTE = {
    vert: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        attribute float aTint;
        uniform float uSizeScale;
        varying float vPhase;
        varying float vTint;
        varying float vFade;
        void main() {
            vPhase = aPhase;
            vTint = aTint;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            float dist = -mvPosition.z;
            vFade = smoothstep(560.0, 40.0, dist);
            gl_PointSize = aSize * uSizeScale * (260.0 / max(dist, 1.0));
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uUV;
        uniform float uOpacity;
        varying float vPhase;
        varying float vTint;
        varying float vFade;
        void main() {
            float d = length(gl_PointCoord - 0.5);
            float halo = smoothstep(0.5, 0.04, d);
            float core = smoothstep(0.16, 0.02, d);
            float tw = 0.55 + 0.45 * sin(uTime * (0.6 + vPhase * 1.4) + vPhase * 40.0);
            vec3 col = mix(uCyan, uUV, vTint);
            float e = (halo * 0.22 + core * 0.85) * tw * uOpacity * vFade;
            if (e < 0.003) discard;
            gl_FragColor = vec4(col * e, e);
        }
    `,
};
