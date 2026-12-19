#!/usr/bin/env python3
"""Rebuild public/assets/models/token-art.glb — Tesla Token Club collectible.

Design (v6): an original T monogram in Tesla's design language —
  * arc crossbar with swept end cuts, floating above a tapered blade stem
  * chrome standing fin (display mount) piercing the coin centre, as before
  * reeded polished-titanium outer ring (120 reeds)
  * signal-red enamel hairline between core and rim
  * graphite core disc with chamfered (machined) edge

Geometry conventions match the previous model exactly, so the landing film's
choreography (camera orbits at token height, dissolve shader, annotation
anchors at radius ~1.05, token floats at y=6.2) keeps working unchanged:
  * coin lies in the XZ plane, face normal +Y, outer radius 1.0
  * ring thickness +/-0.048, core face at +/-0.038, accent proud to +/-0.055
  * fin stands in the XY plane, extruded along Z from +0.038 to +0.062
"""
import os
import numpy as np
import trimesh
from shapely.geometry import Polygon
from trimesh.creation import extrude_polygon
from trimesh.visual.material import PBRMaterial
from trimesh.util import concatenate

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'public', 'assets', 'models', 'token-art.glb'))

# ----------------------------------------------------------------------------
# T MONOGRAM OUTLINE — shared by the 3D fin and the SVG artwork.
# Fin-local coords: origin at fin centre, +y up, +x right. Units: coin radii.
# ----------------------------------------------------------------------------
BAR_ARC_CENTER_Y = -0.55   # circle centre for the crossbar arc (below, so the arc bows up)
BAR_R_OUTER = 1.02          # outer radius of the arc band
BAR_R_INNER = 0.92          # inner radius -> band thickness 0.10
BAR_HALF_ANGLE = np.radians(21.0)  # angular half-span (ends near x +/- 0.365)
BAR_END_TILT = np.radians(12.0)     # swept end cuts, leaning back like a wing
STEM_TOP_Y = 0.34           # top of the stem (clears the arc's belly by ~0.03)
STEM_BOT_Y = -0.575         # bottom of the stem
STEM_HALF_TOP = 0.105       # stem half-width at top
STEM_HALF_BOT = 0.125       # stem half-width at base (tapered blade)


def _rot(v, a):
    c, s = np.cos(a), np.sin(a)
    return np.array([v[0] * c - v[1] * s, v[0] * s + v[1] * c])


def t_bar_polygon(n_arc=15):
    """Arc crossbar: outer arc (convex up), swept end cuts, inner arc."""
    cx, cy = 0.0, BAR_ARC_CENTER_Y
    outer, inner = [], []
    for i in range(n_arc + 1):
        t = i / n_arc
        a = BAR_HALF_ANGLE - 2 * BAR_HALF_ANGLE * t          # +angle -> -angle
        outer.append((cx + BAR_R_OUTER * np.sin(a), cy + BAR_R_OUTER * np.cos(a)))
        inner.append((cx + BAR_R_INNER * np.sin(a), cy + BAR_R_INNER * np.cos(a)))
    # end cut direction: radial, tilted by BAR_END_TILT (lean back from vertical)
    radial = np.array([-np.sin(BAR_HALF_ANGLE), -np.cos(BAR_HALF_ANGLE)])
    cut = _rot(radial, BAR_END_TILT)
    chord = BAR_R_OUTER - BAR_R_INNER
    right_o, left_o = outer[0], outer[-1]      # +angle end (right), -angle end (left)
    right_i = (right_o[0] + cut[0] * chord, right_o[1] + cut[1] * chord)
    left_cut = (-cut[0], cut[1])                # mirror across x=0
    left_i = (left_o[0] + left_cut[0] * chord, left_o[1] + left_cut[1] * chord)
    # closed ring: outer right->left, cut in at the left, inner left->right,
    # cut out at the right
    pts = ([tuple(p) for p in outer] + [left_i]
           + [tuple(p) for p in reversed(inner)] + [right_i])
    return Polygon(pts)


def t_stem_polygon():
    """Tapered blade stem floating below the crossbar."""
    return Polygon([
        (-STEM_HALF_TOP, STEM_TOP_Y), (STEM_HALF_TOP, STEM_TOP_Y),
        (STEM_HALF_BOT, STEM_BOT_Y), (-STEM_HALF_BOT, STEM_BOT_Y),
    ])


def t_polygons():
    return [t_bar_polygon(), t_stem_polygon()]


# ----------------------------------------------------------------------------
# MATERIALS (PBR, linear baseColorFactor)
# ----------------------------------------------------------------------------
def _lin(c):
    """sRGB 0..1 triplet -> linear."""
    c = np.asarray(c, dtype=float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


MATERIALS = {
    'PolishedTitanium': dict(color=(0.82, 0.84, 0.87), metallic=1.0, roughness=0.18),
    'RedEnamel':        dict(color=(0.78, 0.07, 0.09), metallic=0.90, roughness=0.28),
    'GraphiteCore':     dict(color=(0.16, 0.17, 0.19), metallic=0.85, roughness=0.42),
    'ChromeEmblem':     dict(color=(0.94, 0.95, 0.97), metallic=1.0, roughness=0.10),
}


def pbr(name):
    m = MATERIALS[name]
    return PBRMaterial(
        name=name,
        baseColorFactor=[*np.round(_lin(m['color']), 5).tolist(), 1.0],
        metallicFactor=m['metallic'],
        roughnessFactor=m['roughness'],
    )


def with_material(mesh, name):
    mesh.visual = trimesh.visual.TextureVisuals(material=pbr(name))
    return mesh


# ----------------------------------------------------------------------------
# PART BUILDERS
# ----------------------------------------------------------------------------
RING_R_IN, RING_R_OUT = 0.855, 1.0
RING_HALF_T = 0.048
REEDS, REED_DEPTH = 120, 0.012

ACCENT_R_IN, ACCENT_R_OUT = 0.812, 0.862
ACCENT_HALF_T = 0.055

CORE_R, CORE_HALF_T = 0.828, 0.038
CORE_CHAMFER = 0.018

FIN_Z0, FIN_Z1 = 0.038, 0.062   # matches the previous model exactly


def ring_mesh():
    """Reeded outer ring: corrugated-annulus extrusion along +Z, then laid
    flat (rotate -90deg about X so thickness becomes Y)."""
    crest_r, valley_r = RING_R_OUT, RING_R_OUT - REED_DEPTH
    pts = []
    steps = REEDS * 2
    for i in range(steps):
        a = 2 * np.pi * i / steps
        r = crest_r if i % 2 == 0 else valley_r
        pts.append((r * np.cos(a), r * np.sin(a)))
    outer = Polygon(pts)
    hole = Polygon([(RING_R_IN * np.cos(a), RING_R_IN * np.sin(a))
                    for a in np.linspace(0, 2 * np.pi, 96, endpoint=False)])
    band = Polygon(outer.exterior.coords, [hole.exterior.coords])
    m = extrude_polygon(band, RING_HALF_T * 2)
    m.apply_translation([0, 0, -RING_HALF_T])
    m.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0]))
    return m


def accent_mesh():
    """Signal-red enamel hairline ring, slightly proud of the ring faces."""
    outer = Polygon([(ACCENT_R_OUT * np.cos(a), ACCENT_R_OUT * np.sin(a))
                     for a in np.linspace(0, 2 * np.pi, 96, endpoint=False)])
    hole = Polygon([(ACCENT_R_IN * np.cos(a), ACCENT_R_IN * np.sin(a))
                    for a in np.linspace(0, 2 * np.pi, 96, endpoint=False)])
    m = extrude_polygon(Polygon(outer.exterior.coords, [hole.exterior.coords]),
                        ACCENT_HALF_T * 2)
    m.apply_translation([0, 0, -ACCENT_HALF_T])
    m.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0]))
    return m


def core_mesh(seg=128):
    """Graphite core disc with a 45-degree chamfered (machined) edge.
    Custom revolve: profile in (r, y), revolve about Y."""
    prof = [
        (0.0, CORE_HALF_T),
        (CORE_R - CORE_CHAMFER, CORE_HALF_T),
        (CORE_R, CORE_HALF_T - CORE_CHAMFER),
        (CORE_R, -(CORE_HALF_T - CORE_CHAMFER)),
        (CORE_R - CORE_CHAMFER, -CORE_HALF_T),
        (0.0, -CORE_HALF_T),
    ]
    rings = []
    for (r, y) in prof[1:-1]:  # skip axis endpoints
        a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
        rings.append(np.stack([r * np.cos(a), np.full(seg, y), r * np.sin(a)], axis=1))
    verts, faces = [], []
    top_c = np.array([[0.0, CORE_HALF_T, 0.0]])
    bot_c = np.array([[0.0, -CORE_HALF_T, 0.0]])
    verts.append(top_c)
    verts.extend(rings)
    verts.append(bot_c)
    nv = [len(v) for v in verts]
    off = np.cumsum([0] + nv[:-1])
    for k in range(len(verts)):
        pass
    # top fan: centre 0 -> ring 1
    for i in range(seg):
        a, b = off[1] + i, off[1] + (i + 1) % seg
        faces.append([0, a, b])
    # profile quads
    for k in range(1, len(verts) - 2):
        for i in range(seg):
            a0 = off[k] + i
            b0 = off[k] + (i + 1) % seg
            a1 = off[k + 1] + i
            b1 = off[k + 1] + (i + 1) % seg
            faces.append([a0, a1, b1])
            faces.append([a0, b1, b0])
    # bottom fan: last ring -> centre
    last = off[-2]
    for i in range(seg):
        a, b = last + i, last + (i + 1) % seg
        faces.append([a, len(verts) - 1, b])
    m = trimesh.Trimesh(vertices=np.vstack(verts), faces=np.array(faces), process=False)
    m.merge_vertices()
    m.fix_normals()
    return m


def emblem_mesh():
    """Chrome T fin: stepped-bevel extrusion along +Z.

    Layers from outermost outline inward grow in thickness, so the rim reads
    as a chamfered bevel that catches light:
      full outline   z 0.046..0.054 (0.008)
      inset 0.004    z 0.042..0.058 (0.016)
      inset 0.008    z 0.038..0.062 (0.024)  <- central plateau
    """
    layers = [
        (0.000, 0.046, 0.054),
        (0.010, 0.042, 0.058),
        (0.020, FIN_Z0, FIN_Z1),
    ]
    parts = []
    for inset, z0, z1 in layers:
        for poly in t_polygons():
            p = poly.buffer(-inset, join_style=2) if inset > 0 else poly
            if p.is_empty:
                continue
            polys = [p] if p.geom_type == 'Polygon' else list(p.geoms)
            for g in polys:
                m = extrude_polygon(g, z1 - z0)
                m.apply_translation([0, 0, z0])
                parts.append(m)
    m = concatenate(parts)
    return m


# ----------------------------------------------------------------------------
# BUILD + EXPORT
# ----------------------------------------------------------------------------
def build():
    parts = {
        'TokenRing': with_material(ring_mesh(), 'PolishedTitanium'),
        'TokenAccent': with_material(accent_mesh(), 'RedEnamel'),
        'TokenCore': with_material(core_mesh(), 'GraphiteCore'),
        'TokenEmblem': with_material(emblem_mesh(), 'ChromeEmblem'),
    }
    scene = trimesh.Scene()
    for name, mesh in parts.items():
        scene.add_geometry(mesh, node_name=name, geom_name=name)
    # crisp machined facets: per-face normals on ring + emblem
    for n in ('TokenRing', 'TokenEmblem'):
        g = scene.geometry[n].copy()
        g.unmerge_vertices()
        g.fix_normals()
        scene.geometry[n] = g
    blob = scene.export(file_type='glb')
    with open(OUT, 'wb') as f:
        f.write(blob)
    return parts


if __name__ == '__main__':
    parts = build()
    print(f'wrote {OUT} ({os.path.getsize(OUT)} bytes)')
    # ---- verification ----
    for name, m in parts.items():
        print(f'{name:12s} tris={len(m.faces):5d} watertight={m.is_watertight} '
              f'bounds={np.round(m.bounds, 3).tolist()}')
    s = trimesh.load(OUT)
    print('reload geometry keys:', list(s.geometry.keys()))
    for name, g in s.geometry.items():
        mat = g.visual.material
        print(f'{name:12s} mat={mat.name} baseColor={np.round(mat.baseColorFactor, 4).tolist()} '
              f'metal={mat.metallicFactor} rough={mat.roughnessFactor} '
              f'winding_ok={g.is_winding_consistent} vol={g.volume:.4f}')
    # emblem silhouette sanity: top should be the crossbar (wide), stem below
    emb = parts['TokenEmblem']
    v = emb.vertices
    top = v[v[:, 1] > 0.36]
    stem = v[(v[:, 1] < 0.3) & (np.abs(v[:, 0]) < 0.1)]
    print(f'emblem: top band x-extent ~ {top[:, 0].min():.3f}..{top[:, 0].max():.3f} '
          f'(wide crossbar), stem half-width ~ {stem[:, 0].max():.3f}')
    print('overall token bounds:', np.round(
        np.vstack([m.bounds for m in parts.values()]).reshape(-1, 2), 3).tolist())
