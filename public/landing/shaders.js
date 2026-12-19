/* ============================================================================
   TESLA TOKEN CLUB — LANDING CINEMATIC · SHADER LIBRARY
   All GLSL for the futuristic financial frontier. GLSL1-style syntax (three.js
   auto-upgrades to GLSL3 under WebGL2). Shared uniforms (uTime, uFogColor,
   uFogDensity) are passed BY REFERENCE from the orchestrator so a single
   per-frame update drives every material.
   ============================================================================ */

/* ---- shared exponential-squared fog (matches THREE.FogExp2 math) ---- */
export const FOG = {
    pars: /* glsl */ `
        uniform vec3  uFogColor;
        uniform float uFogDensity;
        varying float vFogDepth;
    `,
    vert: /* glsl */ `
        vFogDepth = -mvPosition.z;
    `,
    /* opaque surfaces blend toward the fog colour */
    fragOpaque: /* glsl */ `
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, clamp(fogFactor, 0.0, 1.0));
    `,
    /* additive surfaces lose energy with distance instead of tinting */
    fragAdditive: /* glsl */ `
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        gl_FragColor.rgb *= (1.0 - clamp(fogFactor, 0.0, 1.0));
    `,
};

const HASH = /* glsl */ `
    float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
    float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
`;

/* ==========================================================================
   01. ARCHITECTURAL TOWERS — instanced black-glass / titanium monoliths
   ========================================================================== */
export const TOWER = {
    vert: /* glsl */ `
        attribute float aSeed;
        attribute float aTint;
        varying vec2  vUv;
        varying float vSeed;
        varying float vTint;
        varying float vY;
        varying vec3  vWorldPos;
        varying vec3  vNormalW;
        varying vec3  vScale;      /* per-instance world scale (w, h, d) */
        ${FOG.pars}
        void main() {
            vUv   = uv;
            vSeed = aSeed;
            vTint = aTint;
            vY    = position.y;                       /* geometry is base-translated: 0 base → 1 top */
            /* extract the instance's world scale so window density matches the
               building's real dimensions — every facade gets true architectural
               rhythm instead of one stretched grid */
            vScale = vec3(
                length(vec3(instanceMatrix[0])),
                length(vec3(instanceMatrix[1])),
                length(vec3(instanceMatrix[2]))
            );
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vNormalW  = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uUV;
        uniform float uCityLights;
        ${HASH}
        varying vec2  vUv;
        varying float vSeed;
        varying float vTint;
        varying float vY;
        varying vec3  vWorldPos;
        varying vec3  vNormalW;
        varying vec3  vScale;
        ${FOG.pars}

        /* soft rectangular window pane with an inset mullion cross — reads as
           framed glazing rather than a flat lit cell */
        float pane(vec2 f, vec2 lo, vec2 hi) {
            vec2 s = smoothstep(lo, lo + 0.10, f) * smoothstep(hi, hi - 0.10, f);
            return s.x * s.y;
        }

        void main() {
            /* --- dark metallic body --- */
            vec3 col = vec3(0.012, 0.017, 0.030);
            vec3 N = normalize(vNormalW);
            vec3 V = normalize(cameraPosition - vWorldPos);
            float ndv = abs(dot(N, V));

            /* --- directional key light: one cool moonlit key from upper left
               gives every volume a lit / shaded side — real 3D form --- */
            vec3 L = normalize(vec3(-0.42, 0.55, 0.72));
            float key = max(dot(N, L), 0.0);
            col += vec3(0.020, 0.030, 0.052) * key;
            float skyAmb = 0.5 + 0.5 * N.y;
            col += vec3(0.010, 0.014, 0.026) * skyAmb;
            /* rooftop planes catch the open sky — a faint moonlit sheen that
               makes crown boxes, penthouses and parapets read from above */
            float topside = abs(N.y);
            col += mix(uCyan, uUV, vTint) * topside * 0.055;

            /* --- procedural window grid (side faces only; tops stay dark) ---
               columns and floors scale with the building's TRUE size */
            float side = 1.0 - abs(N.y);
            float faceW = abs(N.x) > 0.5 ? vScale.z : vScale.x;
            float cols  = clamp(floor(faceW * 1.15 + 2.0), 4.0, 18.0);
            float rows  = clamp(floor(vScale.y * 1.30 + 4.0), 6.0, 96.0);
            vec2  g = vec2(vUv.x * cols, vY * rows);
            vec2  cell = floor(g);
            vec2  f = fract(g);
            float rnd  = hash12(cell + vSeed * 17.23);
            float rnd2 = hash12(cell.yx + vSeed * 31.7 + 9.1);
            float lit  = step(0.44, rnd);
            float flick = 0.78 + 0.22 * sin(uTime * (0.4 + rnd * 2.2) + rnd * 43.0);

            /* window colour temperature: mostly cool glass-white, with cyan,
               ultraviolet and warm interior outliers per cell */
            vec3 winCol = mix(vec3(0.36, 0.78, 1.0), vec3(1.0, 0.99, 0.96), 0.45);
            winCol = mix(winCol, uUV * 1.25, step(0.88, hash12(cell + vSeed + 4.7)));
            winCol = mix(winCol, vec3(1.0, 0.93, 0.80), step(0.92, hash12(cell + vSeed * 3.0)));
            /* per-cell interior brightness variety — offices vs. dark floors */
            float cellB = 0.35 + 0.65 * rnd2;

            /* the pane: framed glazing with a centre mullion (two lights) */
            float p = pane(f, vec2(0.18, 0.24), vec2(0.82, 0.72));
            float mullionV = smoothstep(0.47, 0.53, f.x);
            float mullionH = smoothstep(0.50, 0.56, f.y);
            float glazing = p * (1.0 - mullionV * 0.42) * (1.0 - mullionH * 0.30);

            /* spandrel shadow gap at every floor line — the architectural
               floor rhythm that makes towers read at true scale */
            float spandrel = smoothstep(0.00, 0.16, f.y) * smoothstep(1.00, 0.86, f.y);
            /* vertical pilaster highlight at every column line */
            float pilaster = (smoothstep(0.00, 0.10, f.x) * smoothstep(1.00, 0.90, f.x)) * 0.10;
            /* coarse luminance zoning — groups of ~7 floors and every 4th column
               band differently, so facades show readable structure from afar */
            float zoneY = hash12(vec2(floor(cell.y / 7.0), vSeed * 3.7));
            float zoneX = hash12(vec2(floor(g.x / 4.0), vSeed * 8.1 + 2.0));
            float zoning = 0.82 + 0.18 * zoneY + 0.10 * zoneX;

            float hFall = smoothstep(0.04, 0.28, vY) * (1.0 - 0.55 * smoothstep(0.72, 1.0, vY));
            col += winCol * glazing * lit * flick * cellB * zoning * (0.45 + 0.85 * hFall) * 0.80 * uCityLights * side;

            /* glass sheen — upper floors catch the sky, base catches street glow */
            float sheen = pow(1.0 - ndv, 2.0) * side;
            col += mix(uCyan, vec3(0.55, 0.75, 1.0), 0.4) * sheen * smoothstep(0.45, 1.0, vY) * 0.10;
            col += vec3(0.05, 0.09, 0.16) * sheen * smoothstep(0.30, 0.0, vY) * 0.35;

            /* street-level lobby band: tall lit storefronts at the base + a
               distinct podium course so towers land as buildings, not slabs */
            float lobby = smoothstep(0.085, 0.07, vY) * side;
            float lobbyPane = pane(vec2(fract(vUv.x * cols * 0.5), fract(vY * rows * 0.5 + 0.5)), vec2(0.12, 0.16), vec2(0.88, 0.88));
            col += mix(uCyan, vec3(1.0, 0.96, 0.90), 0.55) * lobbyPane * lobby * 1.25 * uCityLights;
            col += vec3(0.045, 0.065, 0.10) * smoothstep(0.10, 0.0, vY) * side;

            /* vertical edge treatment — lit corner columns so slabs read solid */
            float edgeAO = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
            col *= mix(0.60, 1.0, edgeAO);
            float corner = (smoothstep(0.035, 0.0, vUv.x) + smoothstep(0.965, 1.0, vUv.x)) * side;
            col += mix(uCyan, uUV, vTint) * corner * 0.16;

            /* occasional fully-lit floor (data centres) */
            float fullFloor = step(0.965, hash12(vec2(cell.y, vSeed * 3.1))) * side;
            col += winCol * fullFloor * 0.35 * hFall * uCityLights;

            /* double-height dark mechanical band roughly every 14 floors —
               one slim floor slice, gated per building */
            float mechPhase = fract(cell.y / 14.0 + vSeed * 0.37);
            float mechBand = (1.0 - smoothstep(0.05, 0.14, mechPhase)) * side;
            mechBand *= step(hash12(vec2(floor(cell.y / 14.0), vSeed * 7.7)), 0.5);
            col *= 1.0 - mechBand * 0.30 * smoothstep(0.18, 0.34, f.y) * smoothstep(0.86, 0.62, f.y);

            /* spandrel + pilaster architectural relief */
            col *= mix(0.70, 1.0, spandrel);
            col += mix(uCyan, uUV, vTint * 0.5) * pilaster * (1.0 + zoneX * 1.6) * uCityLights;

            /* --- crown band + aviation beacon --- */
            float crown = smoothstep(0.955, 0.985, vY) * side;
            col += mix(uCyan, uUV, vTint) * crown * 0.85;
            /* parapet lip — a thin bright rail at the very top edge */
            float parapet = smoothstep(0.988, 0.996, vY) * side;
            col += mix(uCyan, vec3(1.0), 0.25) * parapet * 0.55;
            float beacon = smoothstep(0.994, 0.998, vY) * side;
            col += vec3(1.0, 0.10, 0.14) * beacon * (0.5 + 0.5 * sin(uTime * 2.4 + vSeed * 50.0)) * 1.7
                 * step(0.66, fract(vSeed * 7.31));

            /* --- cool fresnel rim so silhouettes read against the haze --- */
            float rim = pow(1.0 - ndv, 3.0);
            col += mix(uCyan, uUV, vTint) * rim * 0.10;

            gl_FragColor = vec4(col, 1.0);
            ${FOG.fragOpaque}
        }
    `,
};

/* ==========================================================================
   02. HOLOGRAPHIC FINANCIAL DISPLAYS — decorative market visualisations
   uVariant: 0 candlesticks · 1 market depth · 2 order ladder
   ========================================================================== */
export const HOLO = {
    vert: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform float uVariant;
        uniform float uOpacity;
        uniform vec3  uCyan;
        uniform vec3  uCrimson;
        uniform vec3  uUV;
        ${HASH}
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vec2 uv = vUv;
            vec3 col = vec3(0.0);
            float a = 1.0;

            /* gentle whole-panel breathing */
            float drift = sin(uTime * 0.35 + uVariant * 2.1) * 0.5 + 0.5;

            if (uVariant < 0.5) {
                /* ---- candlestick field ---- */
                float cols = 22.0;
                float ci = floor(uv.x * cols);
                float r1 = hash12(vec2(ci, floor(uTime * 0.12)));
                float r2 = hash12(vec2(ci + 7.3, floor(uTime * 0.12) + 2.0));
                float up = step(0.5, r1);
                float bodyLo = mix(0.62, 0.18, up);
                float bodyHi = mix(0.38, 0.82, up);
                float wickHi = bodyHi + 0.10 + r2 * 0.08;
                float wickLo = bodyLo - 0.10 - r1 * 0.08;
                float bx = abs(fract(uv.x * cols) - 0.5);
                float body = step(bx, 0.26) * step(bodyLo, uv.y) * step(uv.y, bodyHi);
                float wick = step(bx, 0.035) * step(wickLo, uv.y) * step(uv.y, wickHi);
                vec3 cCol = mix(uCrimson, uCyan, up);
                col += cCol * body * 1.5;
                col += mix(cCol, vec3(1.0), 0.4) * wick * 1.2;
                /* baseline */
                col += uCyan * smoothstep(0.012, 0.0, abs(uv.y - 0.06)) * 0.5;
            } else if (uVariant < 1.5) {
                /* ---- market-depth histogram ---- */
                float rows = 14.0;
                float ri = floor(uv.y * rows);
                float t = uTime * 0.5 + ri * 0.7;
                float bid = 0.20 + 0.30 * abs(sin(t + hash11(ri)));
                float ask = 0.20 + 0.30 * abs(sin(t * 1.13 + hash11(ri + 9.0)));
                float bidBar = step(uv.x, 0.5) * step(0.5 - bid, uv.x);
                float askBar = step(0.5, uv.x) * step(uv.x, 0.5 + ask);
                col += uCyan * bidBar * 1.1;
                col += uCrimson * askBar * 1.1;
                col += vec3(1.0) * smoothstep(0.006, 0.0, abs(uv.x - 0.5)) * 0.9;
                float rf = fract(uv.y * rows);
                col *= mix(0.35, 1.0, smoothstep(0.12, 0.3, rf) * smoothstep(0.95, 0.7, rf));
            } else {
                /* ---- order ladder ---- */
                float rows = 16.0;
                float ri = floor(uv.y * rows);
                float r = hash11(ri + floor(uTime * 0.4) * 0.37);
                float sz = 0.12 + r * 0.3 * (0.6 + 0.4 * sin(uTime * 1.7 + ri));
                float sideAsk = step(0.5, fract(ri * 0.61));
                float bar = step(uv.x, sz);
                col += mix(uCyan, uCrimson, sideAsk) * bar * 1.0;
                /* price ticks */
                col += vec3(0.85, 0.92, 1.0) * step(uv.x, 0.045) * 0.35;
                float rf = fract(uv.y * rows);
                col *= mix(0.3, 1.0, smoothstep(0.1, 0.26, rf) * smoothstep(0.96, 0.72, rf));
            }

            /* ---- holographic treatment: scanlines, flicker, frame ---- */
            float scan = 0.82 + 0.18 * sin(uv.y * 340.0 + uTime * 6.0);
            float flick = 0.92 + 0.08 * sin(uTime * 23.0 + uv.x * 40.0);
            col *= scan * flick;

            /* thin frame + header strip */
            float frame = smoothstep(0.012, 0.0, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
            col += uCyan * frame * 0.55;
            col += uCyan * step(uv.y, 0.055) * step(0.06, uv.x) * step(uv.x, 0.30) * 0.22;
            col += uUV * step(uv.y, 0.055) * step(0.62, uv.x) * step(uv.x, 0.94) * 0.18;

            /* soft edge fade */
            a = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x)
              * smoothstep(0.0, 0.05, uv.y) * smoothstep(1.0, 0.95, uv.y);

            gl_FragColor = vec4(col * uOpacity * (0.72 + 0.28 * drift), a * uOpacity);
            ${FOG.fragAdditive}
        }
    `,
};

/* ==========================================================================
   03. DATA STREAMS — luminous pathways flowing through the metropolis
   ========================================================================== */
export const STREAM = {
    vert: /* glsl */ `
        attribute float aTint;
        attribute float aSpeed;
        attribute float aPhase;
        varying vec2  vUv;
        varying float vTint;
        varying float vSpeed;
        varying float vPhase;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vTint = aTint;
            vSpeed = aSpeed;
            vPhase = aPhase;
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uUV;
        uniform float uOpacity;
        varying vec2  vUv;
        varying float vTint;
        varying float vSpeed;
        varying float vPhase;
        ${FOG.pars}
        void main() {
            /* flowing pulse trains along the ribbon length */
            float flow = fract(vUv.x * 3.0 - uTime * vSpeed * 0.22 - vPhase);
            float pulse = smoothstep(0.0, 0.22, flow) * smoothstep(0.62, 0.30, flow);
            float comet = smoothstep(0.0, 0.05, flow) * smoothstep(0.16, 0.02, flow);

            /* cross-section falloff */
            float across = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.66, vUv.y);
            /* longitudinal end fade */
            float ends = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x);

            vec3 col = mix(uCyan, uUV, vTint);
            float e = (pulse * 0.55 + comet * 1.9) * across * ends * uOpacity;
            gl_FragColor = vec4(col * e * 1.8, e);
            ${FOG.fragAdditive}
        }
    `,
};

/* ==========================================================================
   04. GRID FLOOR — digital ground plane with light pathways and pulses
   ========================================================================== */
export const GRIDFLOOR = {
    vert: /* glsl */ `
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uUV;
        uniform vec2  uBounds;     /* xz half-extents of the active region */
        uniform float uOpacity;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vec2 p = vWorldPos.xz;
            float e = 0.0;
            vec3 col = uCyan;

            /* fine + major grid */
            vec2 g1 = abs(fract(p * 0.5) - 0.5) / (fwidth(p * 0.5) + 1e-4);
            float l1 = 1.0 - min(min(g1.x, g1.y), 1.0);
            vec2 g2 = abs(fract(p * 0.1) - 0.5) / (fwidth(p * 0.1) + 1e-4);
            float l2 = 1.0 - min(min(g2.x, g2.y), 1.0);
            e += l1 * 0.06 + l2 * 0.16;

            /* avenue light pathways along z at |x| ≈ 11.5 */
            float ave = exp(-pow(abs(abs(p.x) - 11.5) * 0.9, 2.0));
            e += ave * 0.5;
            col = mix(col, vec3(1.0), ave * 0.25);

            /* cross-street light seams — the city's perpendicular rhythm
               (same phase the towers keep their clear bands on) */
            float crossPhase = fract((p.y + 977.0) / 46.0) - 0.5;
            float dz = crossPhase * 46.0;
            float cross = (1.0 - smoothstep(0.25, 1.1, abs(dz)))
                        * smoothstep(46.0, 14.0, abs(p.x));
            e += cross * 0.30;
            col = mix(col, vec3(1.0), cross * 0.18);

            /* intersection glow nodes where avenue meets cross seams */
            float node = exp(-((abs(abs(p.x) - 11.5)) * (abs(abs(p.x) - 11.5)) + dz * dz) * 0.22);
            e += node * 0.55;

            /* travelling pulses along the avenue */
            float pz = fract(p.y * -0.012 - uTime * 0.10);
            float ring = exp(-pow((pz - 0.5) * 14.0, 2.0));
            e += ave * ring * 1.4;

            /* radial breathing ring from the region centre */
            float r = length(p) / max(uBounds.x, 1.0);
            float breathe = exp(-pow((r - fract(uTime * 0.06)) * 6.0, 2.0)) * 0.35;
            e += breathe;
            col = mix(col, uUV, breathe * 1.6);

            /* region edge fade */
            vec2 q = abs(p) / uBounds;
            float edge = 1.0 - clamp(max(q.x, q.y), 0.0, 1.0);
            edge = smoothstep(0.0, 0.42, edge);

            /* near-camera fade to avoid moiré */
            float dist = length(vWorldPos - cameraPosition);
            float near = smoothstep(2.0, 14.0, dist);

            gl_FragColor = vec4(col * e * uOpacity, e * uOpacity * edge * near);
            ${FOG.fragAdditive}
        }
    `,
};

/* ==========================================================================
   05. SKY DOME — near-black atmosphere, horizon glow, aurora, starfield,
       distant moving lights ("shuttles")
   ========================================================================== */
export const SKY = {
    vert: /* glsl */ `
        varying vec3 vDir;
        void main() {
            vDir = position;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uUV;
        uniform float uHaze;
        ${HASH}
        varying vec3 vDir;

        /* smooth value noise on the sky dome — soft nebula clouds */
        float skyNoise(vec2 q, float t) {
            vec2 c = floor(q);
            vec2 f2 = fract(q);
            f2 = f2 * f2 * (3.0 - 2.0 * f2);
            float a = hash13(vec3(c, t));
            float b = hash13(vec3(c + vec2(1.0, 0.0), t));
            float c2 = hash13(vec3(c + vec2(0.0, 1.0), t));
            float d2 = hash13(vec3(c + vec2(1.0, 1.0), t));
            return mix(mix(a, b, f2.x), mix(c2, d2, f2.x), f2.y);
        }

        void main() {
            vec3 d = normalize(vDir);
            float h = d.y;

            /* deep space base */
            vec3 col = mix(vec3(0.011, 0.013, 0.022), vec3(0.004, 0.005, 0.010), smoothstep(-0.1, 0.7, h));

            /* horizon atmosphere — cyan toward the city, violet elsewhere */
            float hor = exp(-abs(h) * 7.5) * uHaze;
            float az = 0.5 + 0.5 * d.z;             /* stronger toward -z */
            col += mix(uUV * 0.55, uCyan * 0.65, az) * hor * 0.55;
            /* a warmer sodium tint just at the horizon line toward the city */
            col += vec3(0.10, 0.07, 0.03) * exp(-abs(h) * 26.0) * az * uHaze * 0.5;

            /* layered nebula haze — two smooth noise octaves of deep sky cloud */
            vec2 nc1 = d.xz / max(h + 0.32, 0.06) * 0.5;
            float nebA = skyNoise(nc1 * 6.0, floor(uTime * 0.01));
            float nebB = skyNoise(nc1 * 13.0 + 31.0, 7.0);
            float neb = smoothstep(0.48, 0.85, nebA * 0.65 + nebB * 0.35)
                      * smoothstep(0.02, 0.30, h) * (1.0 - smoothstep(0.35, 0.85, h));
            col += mix(uUV * 0.10, uCyan * 0.07, nebB) * neb * 0.30;

            /* slow aurora curtains — two layered ribbons */
            float band = sin(d.x * 4.0 + sin(uTime * 0.05) * 1.5 + d.z * 3.0);
            float aur = exp(-pow((h - 0.28 - band * 0.08) * 9.0, 2.0));
            col += uUV * aur * 0.045;
            float band2 = sin(d.x * 7.0 - uTime * 0.03 + d.z * 5.0 + 1.8);
            float aur2 = exp(-pow((h - 0.16 - band2 * 0.05) * 14.0, 2.0));
            col += mix(uCyan, uUV, 0.4) * aur2 * 0.030;

            /* starfield — two octaves: sparse bright + dense faint */
            vec3 sd = d * 220.0;
            vec3 cellc = floor(sd);
            float star = hash13(cellc);
            float sparkle = step(0.9950, star);
            float tw = 0.6 + 0.4 * sin(uTime * (0.6 + star * 3.0) + star * 90.0);
            col += vec3(0.9, 0.95, 1.0) * sparkle * tw * smoothstep(0.05, 0.4, h) * 0.85;
            /* faint dense population */
            vec3 sd2 = d * 460.0;
            float star2 = hash13(floor(sd2));
            float sparkle2 = step(0.9865, star2);
            col += vec3(0.75, 0.82, 1.0) * sparkle2 * (0.5 + 0.5 * star2) * smoothstep(0.08, 0.45, h) * 0.42;

            /* five distant moving lights crossing the sky */
            for (int i = 0; i < 5; i++) {
                float fi = float(i);
                float sp = 0.010 + fi * 0.004;
                vec2 track = vec2(
                    sin(uTime * sp + fi * 2.4) * 0.85,
                    0.34 + fi * 0.085 + cos(uTime * sp * 0.7 + fi) * 0.05
                );
                vec3 sdir = normalize(vec3(track.x, track.y, -0.6 - fi * 0.15));
                float dot_ = distance(d, sdir);
                col += mix(uCyan, vec3(1.0), 0.3) * exp(-dot_ * 900.0) * 2.2;
                col += mix(uCyan, vec3(1.0), 0.3) * exp(-dot_ * 140.0) * 0.10;
            }

            gl_FragColor = vec4(col, 1.0);
        }
    `,
};

/* ==========================================================================
   06. GLOW POINTS — particle networks (token translation, data flows)
   ========================================================================== */
export const POINTS = {
    vert: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        attribute float aTint;
        uniform float uSizeScale;
        uniform float uReveal;
        uniform float uSpread;
        varying float vPhase;
        varying float vTint;
        varying float vFade;
        void main() {
            vPhase = aPhase;
            vTint = aTint;
            /* sequential reveal + outward spread during travel */
            float shown = step(aPhase, uReveal);
            vec3 pos = position;
            pos += normalize(position + vec3(1e-4)) * aPhase * uSpread;
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            float dist = -mvPosition.z;
            vFade = shown * smoothstep(900.0, 60.0, dist);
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
            float tw = 0.7 + 0.3 * sin(uTime * 1.8 + vPhase * 40.0);
            vec3 col = mix(uCyan, uUV, vTint);
            float e = (halo * 0.32 + core * 1.25) * tw * uOpacity * vFade;
            if (e < 0.003) discard;
            gl_FragColor = vec4(col * e, e);
        }
    `,
};

/* ==========================================================================
   07. NETWORK LINES — connections that draw on sequentially
   ========================================================================== */
export const LINES = {
    vert: /* glsl */ `
        attribute float aPhase;
        attribute float aTint;
        uniform float uReveal;
        uniform float uSpread;
        varying float vTint;
        varying float vDrawn;
        void main() {
            vTint = aTint;
            float head = smoothstep(aPhase, aPhase + 0.08, uReveal);
            vDrawn = head;
            vec3 pos = position;
            pos += normalize(position + vec3(1e-4)) * aPhase * uSpread;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uUV;
        uniform float uOpacity;
        varying float vTint;
        varying float vDrawn;
        void main() {
            float pulse = 0.7 + 0.3 * sin(uTime * 2.0 + vTint * 12.0);
            vec3 col = mix(uCyan, uUV, vTint);
            float e = vDrawn * uOpacity * pulse * 0.85;
            if (e < 0.004) discard;
            gl_FragColor = vec4(col * e, e);
        }
    `,
};

/* ==========================================================================
   08. NETWORK TUNNEL — the flight through the digital structure
   ========================================================================== */
export const TUNNEL = {
    vert: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3  uCyan;
        uniform vec3  uUV;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            /* uv.y runs along the tunnel length */
            float flow = fract(vUv.y * 6.0 - uTime * 0.55);
            float ring = smoothstep(0.0, 0.08, flow) * smoothstep(0.30, 0.10, flow);

            /* longitudinal ribs */
            float ribs = abs(fract(vUv.x * 26.0) - 0.5);
            float rib = smoothstep(0.42, 0.5, ribs);

            /* cell glow */
            float cellsX = abs(fract(vUv.x * 26.0 + vUv.y * 6.0) - 0.5);
            float cell = smoothstep(0.36, 0.5, cellsX) * 0.35;

            vec3 col = mix(uCyan, uUV, vUv.x);
            float e = (ring * 1.15 + rib * 0.22 + cell) * uOpacity;

            /* end fades so the tunnel opens at both mouths */
            e *= smoothstep(0.0, 0.10, vUv.y) * smoothstep(1.0, 0.90, vUv.y);

            gl_FragColor = vec4(col * e * 1.05, e);
            ${FOG.fragAdditive}
        }
    `,
};

/* ==========================================================================
   09. LIGHT BEAM — volumetric-looking architectural light columns
   ========================================================================== */
export const BEAM = {
    vert: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3  uColor;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        ${FOG.pars}
        void main() {
            vec3 V = normalize(cameraPosition - vWorldPos);
            float facing = pow(abs(dot(normalize(vNormalW), V)), 1.6);
            float vert = smoothstep(1.0, 0.25, vUv.y) * smoothstep(0.0, 0.18, vUv.y);
            float shimmer = 0.85 + 0.15 * sin(vUv.y * 34.0 - uTime * 1.6 + vUv.x * 6.28);
            float e = facing * vert * shimmer * uOpacity;
            gl_FragColor = vec4(uColor * e * 1.1, e * 0.7);
            ${FOG.fragAdditive}
        }
    `,
};

/* ==========================================================================
   10. PLATFORM RING GLOW — exhibition chamber architecture
   ========================================================================== */
export const RING = {
    vert: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3  uColor;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            /* travelling twin pulses around the ring */
            float p1 = pow(0.5 + 0.5 * sin(vUv.x * 6.2831 * 2.0 - uTime * 1.1), 5.0);
            float p2 = pow(0.5 + 0.5 * sin(vUv.x * 6.2831 * 2.0 + uTime * 0.8 + 3.14), 5.0);
            float base = 0.55;
            float e = (base + p1 * 1.6 + p2 * 0.9) * uOpacity;
            gl_FragColor = vec4(uColor * e * 2.2, e);
            ${FOG.fragAdditive}
        }
    `,
};

/* ==========================================================================
   11. MONOLITH SHELVES — the research archive's data spines
   ========================================================================== */
export const MONOLITH = {
    vert: /* glsl */ `
        attribute float aSeed;
        varying vec2  vUv;
        varying float vSeed;
        varying vec3  vWorldPos;
        varying vec3  vNormalW;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vSeed = aSeed;
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uChampagne;
        uniform vec3  uCyan;
        ${HASH}
        varying vec2  vUv;
        varying float vSeed;
        varying vec3  vWorldPos;
        varying vec3  vNormalW;
        ${FOG.pars}
        void main() {
            vec3 N = normalize(vNormalW);
            float side = 1.0 - abs(N.y);
            vec3 col = vec3(0.016, 0.017, 0.024);

            /* horizontal data-line spines on the broad faces */
            float rows = 24.0;
            float ri = floor(vUv.y * rows);
            float r = hash12(vec2(ri, vSeed * 13.7));
            float lit = step(0.34, r);
            float rf = fract(vUv.y * rows);
            float line = smoothstep(0.30, 0.42, rf) * smoothstep(0.72, 0.58, rf);
            float width = 0.10 + 0.62 * r;
            float bar = step(vUv.x, 0.06 + width) * step(0.05, vUv.x);
            float blink = 0.7 + 0.3 * sin(uTime * (0.5 + r) + ri * 3.1);
            vec3 spineCol = mix(uChampagne, vec3(1.0, 0.98, 0.94), 0.35);
            col += spineCol * line * bar * lit * blink * side * 1.3;

            /* occasional cyan accession markers */
            col += uCyan * line * step(0.05, vUv.x) * step(vUv.x, 0.10)
                 * step(0.82, hash12(vec2(ri + 3.3, vSeed))) * side * 0.9;

            /* edge glow */
            float edge = smoothstep(0.03, 0.0, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
            col += uChampagne * edge * side * 0.7;

            gl_FragColor = vec4(col, 1.0);
            ${FOG.fragOpaque}
        }
    `,
};

/* ==========================================================================
   12. LATTICE NODES — the technology world's consensus architecture
   ========================================================================== */
export const NODE = {
    vert: /* glsl */ `
        attribute float aPhase;
        attribute float aScale;
        varying float vPhase;
        varying vec3  vNormalW;
        varying vec3  vWorldPos;
        ${FOG.pars}
        void main() {
            vPhase = aPhase;
            vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            vec4 wp = modelMatrix * instanceMatrix * vec4(position * aScale, 1.0);
            vWorldPos = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uWhite;
        varying float vPhase;
        varying vec3  vNormalW;
        varying vec3  vWorldPos;
        ${FOG.pars}
        void main() {
            float pulse = 0.55 + 0.45 * sin(uTime * 1.5 + vPhase * 24.0);
            vec3 V = normalize(cameraPosition - vWorldPos);
            float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 1.5);
            vec3 col = mix(uCyan, uWhite, 0.25 + 0.25 * pulse);
            vec3 e = col * (0.35 + pulse * 0.9 + fres * 0.8) * 1.15;
            gl_FragColor = vec4(e, 1.0);
            ${FOG.fragOpaque}
        }
    `,
};

/* ==========================================================================
   13. CANDLESTICK ARCHITECTURE — the markets world exchange
   ========================================================================== */
export const CANDLE = {
    vert: /* glsl */ `
        attribute float aDir;
        attribute float aSeed;
        varying vec2  vUv;
        varying float vDir;
        varying float vSeed;
        varying vec3  vNormalW;
        varying vec3  vWorldPos;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vDir = aDir;
            vSeed = aSeed;
            vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform vec3  uCyan;
        uniform vec3  uCrimson;
        ${HASH}
        varying vec2  vUv;
        varying float vDir;
        varying float vSeed;
        varying vec3  vNormalW;
        varying vec3  vWorldPos;
        ${FOG.pars}
        void main() {
            vec3 N = normalize(vNormalW);
            /* vertical emissive gradient — architecture lit from within */
            float grad = mix(0.25, 1.0, vUv.y);
            float top = 1.0 - abs(N.y);
            vec3 base = mix(uCyan, uCrimson * 1.15, vDir);
            vec3 col = base * grad * (0.5 + 0.5 * top) * 1.2;

            /* horizontal price bands */
            float bands = smoothstep(0.46, 0.5, abs(fract(vUv.y * 7.0 + vSeed) - 0.5));
            col += base * bands * 0.35;

            /* slow data flicker */
            col *= 0.88 + 0.12 * sin(uTime * 1.3 + vSeed * 40.0);

            /* darker structural body underneath */
            col += vec3(0.010, 0.014, 0.024);

            gl_FragColor = vec4(col, 1.0);
            ${FOG.fragOpaque}
        }
    `,
};

/* ==========================================================================
   14. DEPTH WALL — large analytical market-depth displays (decorative)
   ========================================================================== */
export const DEPTHWALL = {
    vert: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            ${FOG.vert}
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    frag: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3  uCyan;
        uniform vec3  uCrimson;
        uniform vec3  uUV;
        ${HASH}
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${FOG.pars}
        void main() {
            vec2 uv = vUv;
            vec3 col = vec3(0.0);

            /* backdrop lattice */
            vec2 g = abs(fract(uv * vec2(30.0, 22.0)) - 0.5);
            col += uUV * smoothstep(0.46, 0.5, max(g.x, g.y)) * 0.10;

            /* mirrored depth histogram around the centre price */
            float rows = 26.0;
            float ri = floor(uv.y * rows);
            float r = hash11(ri);
            float t = uTime * 0.35 + r * 6.28;
            float bid = 0.10 + 0.34 * abs(sin(t)) * (0.4 + 0.6 * r);
            float ask = 0.10 + 0.34 * abs(sin(t * 1.19 + 1.7)) * (0.4 + 0.6 * hash11(ri + 5.0));
            float rf = fract(uv.y * rows);
            float inRow = smoothstep(0.1, 0.3, rf) * smoothstep(0.95, 0.72, rf);

            float bidBar = step(uv.x, 0.5) * step(0.5 - bid, uv.x);
            float askBar = step(0.5, uv.x) * step(uv.x, 0.5 + ask);
            col += uCyan * bidBar * inRow * 0.9;
            col += uCrimson * askBar * inRow * 0.9;

            /* centre price rail with a travelling marker */
            col += vec3(1.0) * smoothstep(0.004, 0.0, abs(uv.x - 0.5)) * 0.8;
            float my = fract(uv.y - uTime * 0.05);
            col += vec3(1.0) * exp(-pow((uv.y - my) * 60.0, 2.0)) * 0.6;

            /* executed prints blinking in the margin */
            float print = step(0.985, hash12(vec2(ri, floor(uTime * 2.0))));
            col += mix(uCyan, uCrimson, step(0.5, hash11(ri + floor(uTime * 2.0)))) * print * inRow * 0.5;

            float a = smoothstep(0.0, 0.05, uv.x) * smoothstep(1.0, 0.95, uv.x)
                    * smoothstep(0.0, 0.04, uv.y) * smoothstep(1.0, 0.96, uv.y);
            gl_FragColor = vec4(col * uOpacity, a * uOpacity);
            ${FOG.fragAdditive}
        }
    `,
};

/* ==========================================================================
   15. TOKEN DISSOLVE — injected into the GLB's standard materials
   Physical → digital translation: an inward luminous sweep with band glow
   ========================================================================== */
export const TOKEN_DISSOLVE = {
    parsVert: /* glsl */ `
        varying vec3 vDissolveWp;
    `,
    mainVert: /* glsl */ `
        vDissolveWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `,
    parsFrag: /* glsl */ `
        uniform float uDissolve;
        uniform vec3  uDissolveCenter;
        uniform vec3  uScanColor;
        varying vec3  vDissolveWp;
    `,
    /* injected after emissivemap_fragment */
    mainFragEmissive: /* glsl */ `
        {
            float dRad = length(vDissolveWp - uDissolveCenter);
            float front = mix(1.35, -0.05, uDissolve);          /* sweeps rim → centre */
            float band = exp(-pow((dRad - front) * 9.0, 2.0));
            totalEmissiveRadiance += uScanColor * band * 2.8;
        }
    `,
    /* injected at dithering_fragment — final alpha */
    mainFragAlpha: /* glsl */ `
        {
            float dRad = length(vDissolveWp - uDissolveCenter);
            float front = mix(1.35, -0.05, uDissolve);
            float visible = smoothstep(front + 0.05, front - 0.02, dRad);
            gl_FragColor.a *= visible;
        }
    `,
};
