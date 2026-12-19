#!/usr/bin/env python3
"""Generate the Tesla Token Club token artwork SVGs.

Produces, from the SAME T-monogram geometry as the 3D model
(scripts/build_token.py):
  * public/assets/images/token-face.svg       — premium front face
  * public/assets/images/token-technical.svg  — annotated front elevation
  * public/assets/icons/favicon.svg           — club emblem favicon

Design: polished-titanium reeded ring, signal-red lacquer inlay, graphite
core with concentric milling, chrome T relief.
"""
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_token import (  # noqa: E402
    t_polygons, BAR_ARC_CENTER_Y, BAR_R_OUTER, STEM_TOP_Y, STEM_BOT_Y,
)

IMG = os.path.normpath(os.path.join(HERE, '..', 'public', 'assets', 'images'))
ICO = os.path.normpath(os.path.join(HERE, '..', 'public', 'assets', 'icons'))


# ----------------------------------------------------------------------------
# shared helpers
# ----------------------------------------------------------------------------
def fmt(v):
    """Round to 2 decimals, strip trailing zeros — compact path data."""
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s == '-0' else s


def poly_path(poly, sx, sy, dx, dy):
    """shapely polygon -> SVG path data, scaled (sx, sy) then offset (dx, dy).
    SVG y grows downward, so callers pass sy = -scale to flip."""
    pts = list(poly.exterior.coords)
    d = f'M {fmt(pts[0][0] * sx + dx)} {fmt(pts[0][1] * sy + dy)}'
    for x, y in pts[1:]:
        d += f' L {fmt(x * sx + dx)} {fmt(y * sy + dy)}'
    return d + ' Z'


def t_group(s, cx, cy, fill_ref, shadow=True, edge_stroke=True):
    """The T monogram (bar + stem) as SVG path elements.
    s = scale in px per unit; (cx, cy) = screen position of the emblem's
    vertical midpoint (the T's own centre, y-extent -0.575..0.47)."""
    # emblem visual centre in fin-local coords
    y_mid = (STEM_BOT_Y + (BAR_ARC_CENTER_Y + BAR_R_OUTER)) / 2.0
    paths = []
    for poly in t_polygons():
        paths.append(poly_path(poly, s, -s, cx, cy + y_mid * s))
    g = ['<g>']
    if shadow:
        g.append(f'<g fill="rgba(0,0,0,0.5)" transform="translate(0,{fmt(s*0.045)})" opacity="0.6">'
                 + ''.join(f'<path d="{p}"/>' for p in paths) + '</g>')
    body = ''.join(f'<path d="{p}" fill="url(#{fill_ref})"/>' for p in paths)
    if edge_stroke:
        body = f'<g fill="none" stroke="rgba(7,9,16,0.55)" stroke-width="{fmt(s*0.012)}">' \
               + ''.join(f'<path d="{p}"/>' for p in paths) + '</g>' + body
    g.append(body)
    g.append('</g>')
    return ''.join(g)


def polar(r, deg):
    a = np.radians(deg)
    return r * np.cos(a), r * np.sin(a)


# ----------------------------------------------------------------------------
# token-face.svg — the premium front face
# ----------------------------------------------------------------------------
def token_face():
    C = 256.0
    S = 240.0          # px per unit for the emblem
    p = []
    p.append('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" '
             'role="img" aria-label="Tesla Token Club collectible token — front face, '
             'placeholder reconstruction">')
    p.append('''  <defs>
    <radialGradient id="tfCore" cx="0.38" cy="0.30" r="0.95">
      <stop offset="0" stop-color="#232E3D"/>
      <stop offset="0.55" stop-color="#141B26"/>
      <stop offset="1" stop-color="#0A0E16"/>
    </radialGradient>
    <linearGradient id="tfRing" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#F4F8FC"/>
      <stop offset="0.45" stop-color="#AAB6C4"/>
      <stop offset="0.75" stop-color="#7E8B9B"/>
      <stop offset="1" stop-color="#C7D1DC"/>
    </linearGradient>
    <linearGradient id="tfReed" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#E9EEF5"/>
      <stop offset="1" stop-color="#59667A"/>
    </linearGradient>
    <linearGradient id="tfRed" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#F04451"/>
      <stop offset="0.5" stop-color="#C00D24"/>
      <stop offset="1" stop-color="#8E0A1D"/>
    </linearGradient>
    <linearGradient id="tfChrome" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="0.35" stop-color="#D3DCE6"/>
      <stop offset="0.62" stop-color="#96A3B3"/>
      <stop offset="0.82" stop-color="#E6EDF4"/>
      <stop offset="1" stop-color="#74808F"/>
    </linearGradient>
    <radialGradient id="tfSheen" cx="0.36" cy="0.28" r="0.55">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.14"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <path id="tfArcTop" fill="none"
          d="M 25 256 A 231 231 0 0 1 487 256"/>
    <path id="tfArcBot" fill="none"
          d="M 11.5 256 A 244.5 244.5 0 0 0 500.5 256"/>
  </defs>''')

    # ---- struck outer ring (polished band + reeded edge) ----
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="242" fill="none" stroke="url(#tfRing)" stroke-width="28"/>')
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="242" fill="none" stroke="rgba(7,9,16,0.28)" stroke-width="28" stroke-dasharray="1.5 46.5" opacity="0.65"/>')
    # reeding — 120 machined ridges on the outermost edge
    reeds = []
    for i in range(120):
        a = i * 3.0
        x0, y0 = polar(247.5, a)
        x1, y1 = polar(255.8, a)
        op = '0.85' if i % 2 == 0 else '0.38'
        reeds.append(f'<line x1="{fmt(C + x0)}" y1="{fmt(C + y0)}" x2="{fmt(C + x1)}" y2="{fmt(C + y1)}" stroke="url(#tfReed)" stroke-width="2.6" opacity="{op}"/>')
    p.append('  <g>' + ''.join(reeds) + '</g>')
    # rim lettering — engraved on the polished band
    p.append('  <g font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13.5" '
             'font-weight="600" letter-spacing="3.4" fill="#66727F">')
    p.append('    <text><textPath href="#tfArcTop" startOffset="50%" text-anchor="middle">TESLA TOKEN CLUB</textPath></text>')
    p.append('    <text><textPath href="#tfArcBot" startOffset="50%" text-anchor="middle" fill="#5F6B78">TOKEN ART OBJECT</textPath></text>')
    p.append('  </g>')
    # side separators on the lettering band (3 and 9 o'clock)
    for ang in (0, 180):
        x, y = polar(237, ang)
        p.append(f'  <circle cx="{fmt(C + x)}" cy="{fmt(C + y)}" r="2.2" fill="#76828F"/>')

    # ---- signal-red lacquer inlay ----
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="210" fill="none" stroke="url(#tfRed)" stroke-width="7.5"/>')
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="213.6" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>')

    # ---- graphite core with concentric milling ----
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="204" fill="url(#tfCore)" stroke="rgba(255,255,255,0.07)" stroke-width="1"/>')
    rings = ''.join(
        f'<circle cx="{C:g}" cy="{C:g}" r="{r}" fill="none" stroke="rgba(255,255,255,0.035)" stroke-width="1"/>'
        for r in range(24, 200, 13))
    p.append('  <g>' + rings + '</g>')
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="204" fill="url(#tfSheen)"/>')

    # ---- chrome T relief ----
    p.append('  ' + t_group(S, C, C, 'tfChrome'))

    p.append('</svg>')
    return '\n'.join(p)


# ----------------------------------------------------------------------------
# token-technical.svg — annotated front elevation
# ----------------------------------------------------------------------------
def token_technical():
    C = 320.0
    S = 258.0
    p = []
    p.append('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" role="img" '
             'aria-label="Technical front elevation of the Tesla Token Club collectible token — placeholder reconstruction">')
    p.append('''  <defs>
    <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(135,147,162,0.10)" stroke-width="1"/>
    </pattern>
    <radialGradient id="ttCore" cx="0.38" cy="0.32" r="0.9">
      <stop offset="0" stop-color="#232E3D"/>
      <stop offset="0.55" stop-color="#141B26"/>
      <stop offset="1" stop-color="#0A0E16"/>
    </radialGradient>
    <linearGradient id="ttRing" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#F4F8FC"/>
      <stop offset="0.45" stop-color="#AAB6C4"/>
      <stop offset="0.75" stop-color="#7E8B9B"/>
      <stop offset="1" stop-color="#C7D1DC"/>
    </linearGradient>
    <linearGradient id="ttRed" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#F04451"/>
      <stop offset="0.5" stop-color="#C00D24"/>
      <stop offset="1" stop-color="#8E0A1D"/>
    </linearGradient>
    <linearGradient id="ttChrome" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="0.35" stop-color="#D3DCE6"/>
      <stop offset="0.62" stop-color="#96A3B3"/>
      <stop offset="0.82" stop-color="#E6EDF4"/>
      <stop offset="1" stop-color="#74808F"/>
    </linearGradient>
  </defs>''')
    p.append('  <rect width="640" height="640" fill="url(#grid)"/>')

    # struck ring + reeded edge
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="235" fill="none" stroke="url(#ttRing)" stroke-width="26"/>')
    reeds = []
    for i in range(120):
        a = i * 3.0
        x0, y0 = polar(238, a)
        x1, y1 = polar(250, a)
        op = '0.8' if i % 2 == 0 else '0.35'
        reeds.append(f'<line x1="{fmt(C + x0)}" y1="{fmt(C + y0)}" x2="{fmt(C + x1)}" y2="{fmt(C + y1)}" stroke="rgba(89,102,122,0.9)" stroke-width="2.4" opacity="{op}"/>')
    p.append('  <g>' + ''.join(reeds) + '</g>')

    # red lacquer inlay + core
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="206" fill="none" stroke="url(#ttRed)" stroke-width="7"/>')
    p.append(f'  <circle cx="{C:g}" cy="{C:g}" r="200" fill="url(#ttCore)" stroke="rgba(255,255,255,0.12)"/>')
    p.append('  <g>' + ''.join(
        f'<circle cx="{C:g}" cy="{C:g}" r="{r}" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>'
        for r in range(26, 196, 13)) + '</g>')

    # chrome T relief
    p.append('  ' + t_group(S, C, C, 'ttChrome', shadow=False))

    # technical annotations
    p.append('''  <g stroke="#36D9FF" stroke-width="1.4" fill="none">
    <line x1="70" y1="320" x2="570" y2="320" stroke-dasharray="6 5" opacity="0.7"/>
    <path d="M 70 313 v 14 M 570 313 v 14" opacity="0.7"/>
    <line x1="320" y1="70" x2="320" y2="570" stroke-dasharray="6 5" opacity="0.35"/>
    <path d="M 468 214 L 540 150 H 616" />
    <path d="M 474 344 L 556 398 H 618" />
    <path d="M 428 262 L 540 74 H 586" />
    <path d="M 252 400 L 108 486 H 36" />
    <path d="M 148 356 L 60 420 H 20" />
  </g>
  <g font-family="IBM Plex Mono, ui-monospace, monospace" font-size="12.5" fill="#8793A2">
    <text x="330" y="312" fill="#36D9FF">Ø TBC</text>
    <text x="300" y="600" text-anchor="middle">FRONT ELEVATION — PLACEHOLDER RECONSTRUCTION</text>
    <text x="544" y="144" fill="#D7DEE8">POLISHED TITANIUM RING</text>
    <text x="544" y="128" fill="#8793A2">120-REEDED EDGE</text>
    <text x="548" y="66" fill="#D7DEE8">CHROME T RELIEF</text>
    <text x="560" y="394" fill="#F04451">SIGNAL-RED LACQUER INLAY</text>
    <text x="40" y="480" fill="#D7DEE8">GRAPHITE CORE</text>
    <text x="40" y="496" fill="#8793A2">CONCENTRIC MILLING</text>
    <text x="24" y="414" fill="#D7DEE8">Ø 44 MM — PROVISIONAL</text>
    <text x="24" y="620" fill="#8793A2">REV. FACE — NEUTRAL / PROVISIONAL</text>
  </g>''')
    p.append('</svg>')
    return '\n'.join(p)


# ----------------------------------------------------------------------------
# favicon.svg — the club emblem
# ----------------------------------------------------------------------------
def favicon():
    p = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" '
         'aria-label="Tesla Token Club emblem">']
    p.append('''  <defs>
    <linearGradient id="fvBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#141C29"/>
      <stop offset="1" stop-color="#070A11"/>
    </linearGradient>
    <linearGradient id="fvChrome" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="0.45" stop-color="#C6D0DB"/>
      <stop offset="0.75" stop-color="#8D99A8"/>
      <stop offset="1" stop-color="#DDE5EC"/>
    </linearGradient>
    <linearGradient id="fvRed" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#F04451"/>
      <stop offset="1" stop-color="#9E0B1F"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#fvBg)"/>''')
    # red lacquer ring + chrome T
    p.append('  <circle cx="32" cy="32" r="27.5" fill="none" stroke="url(#fvRed)" stroke-width="2.2"/>')
    p.append('  ' + t_group(33.0, 32, 32, 'fvChrome', shadow=False, edge_stroke=False))
    p.append('</svg>')
    return '\n'.join(p)


if __name__ == '__main__':
    for path, svg in [
        (os.path.join(IMG, 'token-face.svg'), token_face()),
        (os.path.join(IMG, 'token-technical.svg'), token_technical()),
        (os.path.join(ICO, 'favicon.svg'), favicon()),
    ]:
        with open(path, 'w') as f:
            f.write(svg + '\n')
        print(f'wrote {path} ({os.path.getsize(path)} bytes)')
