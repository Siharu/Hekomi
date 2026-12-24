#!/usr/bin/env python3
"""
Blender 4.0.2 Headless Script:
Builds Hekomi-chan as a properly sculpted, anatomically contoured QUAD-TOPOLOGY
anime 3D character with hierarchical animation pivots, articulated 5-finger hands,
crescent-ribbon layered anime hair, 6 swappable clothing sets (Base, Hoodie,
School Sailor, Sakura Date, Midnight Cyber, Cozy Star Pajamas), 3D props
(open Manga Book, Plush Star Pillow, Sleep Mask, Cyber Headphones), and
multi-view orthographic sprite-to-UV texture wrapping from Front/Side/Back sprites!

Outputs:
  - public/hekomi-chan/hekomi-v2.glb
  - public/hekomi-chan/uv/{hoodie,school,date,cyber,pajama,base,hair}-uv.png/.webp
  - public/hekomi-chan/renders/clay-turnaround.png/.webp
  - public/hekomi-chan/renders/wireframe-turnaround.png/.webp
  - public/hekomi-chan/renders/textured-turnaround.png/.webp
  - public/hekomi-chan/renders/outfits-and-sleep.png/.webp

Run via:
  blender --background --python scripts/build-hekomi-3d-v2.py
"""
import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

ROOT_DIR = "/home/antigravity/Siharu/Hekomi/public/hekomi-chan"
SPRITES_DIR = os.path.join(ROOT_DIR, "sprites")
UV_DIR = os.path.join(ROOT_DIR, "uv")
RENDERS_DIR = os.path.join(ROOT_DIR, "renders")
OUT_GLB = os.path.join(ROOT_DIR, "hekomi-v2.glb")

os.makedirs(UV_DIR, exist_ok=True)
os.makedirs(RENDERS_DIR, exist_ok=True)

# ── Exact anime color palette sampled from Hekomi-chan's sheets ────────
COL_SKIN = (0.992, 0.914, 0.878, 1.0)       # matching #FEEBE0 face atlas BG
COL_SKIN_SH = (0.945, 0.785, 0.745, 1.0)
COL_HAIR = (0.310, 0.278, 0.404, 1.0)       # dark lavender-violet
COL_HAIR_HI = (0.486, 0.443, 0.592, 1.0)
COL_HAIR_IN = (0.215, 0.190, 0.305, 1.0)
COL_STAR = (0.455, 0.910, 0.765, 1.0)       # mint star hairpin

# Base
COL_BASE_TANK = (0.965, 0.972, 0.985, 1.0)
COL_BASE_SHORTS = (0.21, 0.22, 0.26, 1.0)
COL_SOCK_WHITE = (0.96, 0.965, 0.98, 1.0)

# Hoodie
COL_HOODIE_MINT = (0.645, 0.835, 0.745, 1.0)
COL_HOODIE_RIB = (0.555, 0.755, 0.660, 1.0)
COL_SKIRT_DARK = (0.215, 0.225, 0.285, 1.0)
COL_SNEAKER_PURP = (0.425, 0.360, 0.535, 1.0)
COL_WHITE = (0.97, 0.97, 0.985, 1.0)

# School
COL_SAILOR_NAVY = (0.175, 0.215, 0.325, 1.0)
COL_SAILOR_RED = (0.775, 0.205, 0.245, 1.0)
COL_LOAFER = (0.275, 0.175, 0.135, 1.0)

# Date
COL_DATE_PINK = (0.955, 0.725, 0.765, 1.0)
COL_DATE_RIBBON = (0.895, 0.525, 0.605, 1.0)
COL_CARDIGAN = (0.968, 0.955, 0.928, 1.0)

# Cyber
COL_CYBER_BLK = (0.155, 0.170, 0.205, 1.0)
COL_CYBER_MINT = (0.380, 0.895, 0.790, 1.0)

# Pajama
COL_PAJAMA_LAV = (0.805, 0.760, 0.910, 1.0)
COL_PAJAMA_MINT = (0.725, 0.935, 0.855, 1.0)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def lin(rgba):
    return (srgb_to_linear(rgba[0]), srgb_to_linear(rgba[1]), srgb_to_linear(rgba[2]), rgba[3])


def make_mat(name, rgba, roughness=0.72, specular=0.14, emission=0.0, tex_img=None, alpha_blend=False, double_sided=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    col = lin(rgba)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if emission > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = col
        bsdf.inputs["Emission Strength"].default_value = emission
    if tex_img is not None:
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = tex_img
        tex_node.extension = "CLIP" if alpha_blend else "REPEAT"
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_blend:
            nt.links.new(tex_node.outputs["Alpha"], bsdf.inputs["Alpha"])
            if "Emission Color" in bsdf.inputs:
                nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission Color"])
                bsdf.inputs["Emission Strength"].default_value = 0.22
            mat.blend_method = "BLEND"
    mat.use_backface_culling = not double_sided
    return mat


def make_pivot(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.04
    bpy.context.collection.objects.link(obj)
    # Keep world location convenient by subtracting parent world loc if needed
    obj.location = Vector(loc)
    if parent:
        obj.parent = parent
        obj.location = Vector(loc) - parent.matrix_world.translation
    bpy.context.view_layer.update()
    return obj


def attach_to_pivot(obj, pivot):
    """Attach object keeping its current world-space transform intact."""
    bpy.context.view_layer.update()
    mw = obj.matrix_world.copy()
    obj.parent = pivot
    obj.matrix_parent_inverse = pivot.matrix_world.inverted()
    obj.matrix_world = mw


def set_smooth(obj):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def apply_subsurf(obj, levels=1):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    set_smooth(obj)


def loft_stations(name, stations, segs=28, cap_bottom=True, cap_top=True, mat=None, u_mode="cyl"):
    """
    Build a smooth closed quad mesh by lofting contoured anatomical cross-section stations.
    Each station is a dict or tuple: (cx, cy, cz, rx, ry_front, ry_back, shape_fn=None)
    where ry_front expands in -Y (front) and ry_back expands in +Y (back).
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    n_st = len(stations)

    for si, st in enumerate(stations):
        cx, cy, cz, rx, ry_f, ry_b = st[:6]
        fn = st[6] if len(st) > 6 else None
        ring = []
        for k in range(segs):
            # theta=0 -> front (-Y), pi/2 -> +X, pi -> back (+Y), 3pi/2 -> -X
            th = (k / segs) * math.tau
            sx = math.sin(th)
            sy = -math.cos(th)
            ry = ry_f if sy < 0 else ry_b
            px = cx + sx * rx
            py = cy + sy * ry
            pz = cz
            if fn is not None:
                px, py, pz = fn(th, sx, sy, px, py, pz)
            ring.append(bm.verts.new((px, py, pz)))
        rings.append(ring)

    # Connect rings with quads
    for si in range(n_st - 1):
        r0 = rings[si]
        r1 = rings[si + 1]
        v0 = si / max(1, n_st - 1)
        v1 = (si + 1) / max(1, n_st - 1)
        for k in range(segs):
            kn = (k + 1) % segs
            face = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
            u0 = k / segs
            u1 = (k + 1) / segs
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv

    if cap_bottom and n_st > 0:
        c0 = bm.verts.new((stations[0][0], stations[0][1], stations[0][2]))
        r0 = rings[0]
        for k in range(segs):
            kn = (k + 1) % segs
            f = bm.faces.new((r0[kn], r0[k], c0))
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, 0.0)

    if cap_top and n_st > 0:
        ct = bm.verts.new((stations[-1][0], stations[-1][1], stations[-1][2]))
        rt = rings[-1]
        for k in range(segs):
            kn = (k + 1) % segs
            f = bm.faces.new((rt[k], rt[kn], ct))
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def loft_along_axis(name, spine_pts, radii, segs=16, mat=None, cap_start=True, cap_end=True, flatten_axis=None, flatten_amt=1.0):
    """Loft a smooth organic tube/limb/finger along an arbitrary 3D polyline with parallel-transport frames."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    n = len(spine_pts)
    pts = [Vector(p) for p in spine_pts]

    prev_t = None
    prev_n = Vector((0, -1, 0))
    for i in range(n):
        if i == 0:
            tang = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            tang = (pts[-1] - pts[-2]).normalized()
        else:
            tang = (pts[i + 1] - pts[i - 1]).normalized()
        if prev_t is None:
            ref = Vector((0, -1, 0)) if abs(tang.dot(Vector((0, -1, 0)))) < 0.92 else Vector((1, 0, 0))
            norm = (ref - tang * ref.dot(tang)).normalized()
        else:
            rot = prev_t.rotation_difference(tang)
            norm = (rot @ prev_n).normalized()
        bino = tang.cross(norm).normalized()
        prev_t, prev_n = tang, norm

        rad = radii[i]
        rx, ry = (rad[0], rad[1]) if isinstance(rad, (tuple, list)) else (rad, rad)
        ring = []
        for k in range(segs):
            th = (k / segs) * math.tau
            offset = bino * (math.sin(th) * rx) + norm * (math.cos(th) * ry)
            if flatten_axis is not None:
                offset = offset - flatten_axis * (offset.dot(flatten_axis) * (1.0 - flatten_amt))
            ring.append(bm.verts.new(pts[i] + offset))
        rings.append(ring)

    for i in range(n - 1):
        v0, v1 = i / max(1, n - 1), (i + 1) / max(1, n - 1)
        for k in range(segs):
            kn = (k + 1) % segs
            f = bm.faces.new((rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]))
            uvs = [(k / segs, v0), ((k + 1) / segs, v0), ((k + 1) / segs, v1), (k / segs, v1)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    if cap_start:
        c = bm.verts.new(pts[0])
        for k in range(segs):
            kn = (k + 1) % segs
            bm.faces.new((rings[0][kn], rings[0][k], c))
    if cap_end:
        c = bm.verts.new(pts[-1])
        for k in range(segs):
            kn = (k + 1) % segs
            bm.faces.new((rings[-1][k], rings[-1][kn], c))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def make_hair_ribbon(name, pts, widths, thicknesses, mat, segs=10, normal_hint=Vector((0, -1, 0))):
    """
    Create a true ANIME CRESCENT-RIBBON hair strand (flat curved almond/diamond cross-section
    tapered smoothly to a razor point at the tip — NOT round sausage tubes!).
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    pvecs = [Vector(p) for p in pts]
    n = len(pvecs)
    rings = []

    for i in range(n):
        if i == 0:
            tang = (pvecs[1] - pvecs[0]).normalized()
        elif i == n - 1:
            tang = (pvecs[-1] - pvecs[-2]).normalized()
        else:
            tang = (pvecs[i + 1] - pvecs[i - 1]).normalized()

        # Keep outer face oriented toward normal_hint (radial outward from head)
        out = (normal_hint - tang * normal_hint.dot(tang))
        if out.length < 1e-4:
            out = Vector((0, 0, 1))
        out.normalize()
        side = tang.cross(out).normalized()

        w = widths[i]
        th = thicknesses[i]
        ring = []
        for k in range(segs):
            ang = (k / segs) * math.tau
            sx = math.cos(ang)       # -1..1 across ribbon width
            sy = math.sin(ang)       # -1..1 inner..outer thickness
            # Crisp anime ridge along front outer face, pinched sharp side edges, slight inward cup
            pinch = abs(sx) ** 1.35
            cup = -0.22 * (sx * sx) * w
            thickness_mod = (1.0 - 0.85 * pinch) * (1.28 if sy > 0 else 0.72)
            pos = pvecs[i] + side * (sx * w) + out * (sy * th * thickness_mod + cup)
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    for i in range(n - 1):
        v0, v1 = 1.0 - i / max(1, n - 1), 1.0 - (i + 1) / max(1, n - 1)
        for k in range(segs):
            kn = (k + 1) % segs
            f = bm.faces.new((rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]))
            for loop, uv in zip(f.loops, [(k / segs, v0), ((k + 1) / segs, v0), ((k + 1) / segs, v1), (k / segs, v1)]):
                loop[uv_layer].uv = uv

    # Sharp pointed tip cap
    tip_pt = pvecs[-1] + (pvecs[-1] - pvecs[-2]).normalized() * 0.015
    tip_v = bm.verts.new(tip_pt)
    for k in range(segs):
        kn = (k + 1) % segs
        bm.faces.new((rings[-1][k], rings[-1][kn], tip_v))
    root_v = bm.verts.new(pvecs[0])
    for k in range(segs):
        kn = (k + 1) % segs
        bm.faces.new((rings[0][kn], rings[0][k], root_v))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


# ── Build Anatomically Sculpted Anime Head + Face UV Plate ──────────────
def build_anime_head(skin_mat, face_mat, hair_mat):
    def head_shape(th, sx, sy, px, py, pz):
        # Soft cheeks, slight brow flattening, subtle cute anime nose bump on exact front centerline
        if sy < -0.25 and 1.24 <= pz <= 1.36:
            # Slightly fuller cheeks around Z=1.27, gentle nose peak at Z=1.292
            front_f = max(0.0, -sy)
            cheek_f = math.exp(-((pz - 1.265) / 0.048) ** 2) * math.exp(-((abs(sx) - 0.58) / 0.28) ** 2)
            nose_f = math.exp(-((pz - 1.290) / 0.018) ** 2) * math.exp(-(sx / 0.14) ** 2)
            py -= front_f * (cheek_f * 0.012 + nose_f * 0.011)
        # Flatten back of chin slightly into graceful anime jawline
        if sy > 0.1 and pz < 1.265:
            py -= sy * 0.015 * ((1.265 - pz) / 0.065)
        return px, py, pz

    # Z from chin tip (1.202) to crown (1.505)
    head_stations = [
        (0.0, -0.022, 1.202, 0.012, 0.012, 0.010, head_shape),  # chin tip
        (0.0, -0.018, 1.216, 0.048, 0.048, 0.042, head_shape),  # lower jaw
        (0.0, -0.012, 1.240, 0.082, 0.076, 0.068, head_shape),  # jaw angle
        (0.0, -0.008, 1.268, 0.106, 0.096, 0.088, head_shape),  # cheeks
        (0.0, -0.004, 1.300, 0.118, 0.106, 0.102, head_shape),  # mid face
        (0.0, -0.002, 1.335, 0.123, 0.111, 0.112, head_shape),  # eye line
        (0.0,  0.002, 1.372, 0.124, 0.111, 0.119, head_shape),  # brow
        (0.0,  0.006, 1.410, 0.120, 0.106, 0.121, head_shape),  # forehead
        (0.0,  0.008, 1.448, 0.108, 0.094, 0.112, head_shape),  # upper skull
        (0.0,  0.006, 1.480, 0.082, 0.072, 0.088, head_shape),  # top
        (0.0,  0.004, 1.500, 0.045, 0.040, 0.050, head_shape),  # crown
        (0.0,  0.002, 1.508, 0.008, 0.008, 0.009, head_shape),  # apex
    ]
    head = loft_stations("HeadMesh", head_stations, segs=32, mat=skin_mat)

    # Cute anime ears tucked under side hair
    ears = []
    for side_sign, sname in ((-1, "EarR"), (1, "EarL")):
        ep = [
            (side_sign * 0.112, 0.008, 1.298),
            (side_sign * 0.130, 0.014, 1.314),
            (side_sign * 0.134, 0.018, 1.334),
            (side_sign * 0.120, 0.014, 1.348),
        ]
        er = [(0.012, 0.008), (0.018, 0.009), (0.017, 0.008), (0.010, 0.006)]
        ear = loft_along_axis(sname, ep, er, segs=12, mat=skin_mat)
        ears.append(ear)

    # Dedicated conforming curved FaceOverlayMesh mapped cleanly to face-decal-*.png!
    # Conforms smoothly 0.003m outside the front head surface so ZERO z-fighting & crisp anime eyes!
    cols, rows = 24, 22
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    grid = []
    for r in range(rows + 1):
        vf = r / rows  # 0 bottom .. 1 top
        pz = 1.224 + vf * 0.172  # 1.224 (chin) .. 1.396 (brows) — generous big anime eyes!
        row_v = []
        for c in range(cols + 1):
            uf = c / cols  # 0 left .. 1 right (from viewer front)
            ang = (uf - 0.5) * math.radians(108.0)  # wraps gently across cheeks
            rx = np.interp(pz, [s[2] for s in head_stations], [s[3] for s in head_stations])
            ry_f = np.interp(pz, [s[2] for s in head_stations], [s[4] for s in head_stations])
            cy = np.interp(pz, [s[2] for s in head_stations], [s[1] for s in head_stations])
            sx = math.sin(ang)
            sy = -math.cos(ang)
            px = sx * (rx + 0.0024)
            py = cy + sy * (ry_f + 0.0028)
            front_f = max(0.0, -sy)
            cheek_f = math.exp(-((pz - 1.265) / 0.048) ** 2) * math.exp(-((abs(sx) - 0.58) / 0.28) ** 2)
            nose_f = math.exp(-((pz - 1.290) / 0.018) ** 2) * math.exp(-(sx / 0.14) ** 2)
            py -= front_f * (cheek_f * 0.012 + nose_f * 0.011)
            row_v.append(bm.verts.new((px, py, pz)))
        grid.append(row_v)

    for r in range(rows):
        v0 = r / rows
        v1 = (r + 1) / rows
        for c in range(cols):
            u0 = c / cols
            u1 = (c + 1) / cols
            f = bm.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    fmesh = bpy.data.meshes.new("FaceOverlayMesh")
    bm.to_mesh(fmesh)
    bm.free()
    face_obj = bpy.data.objects.new("FaceOverlayMesh", fmesh)
    bpy.context.collection.objects.link(face_obj)
    face_obj.data.materials.append(face_mat)
    set_smooth(face_obj)

    # Smooth anime spherized normals on FaceOverlay & Head front to avoid nose shadow bands
    return head, ears, face_obj


# ── Build Layered Crescent-Ribbon Anime Hair ────────────────────────────
def build_anime_hair(hair_mat, hair_inner_mat, star_mat):
    # Inner fitted scalp dome (slightly behind forehead so bangs emerge cleanly)
    cap_stations = [
        (0.0, 0.018, 1.285, 0.129, 0.088, 0.125),
        (0.0, 0.016, 1.335, 0.137, 0.106, 0.133),
        (0.0, 0.012, 1.385, 0.140, 0.118, 0.138),
        (0.0, 0.009, 1.430, 0.134, 0.117, 0.134),
        (0.0, 0.006, 1.472, 0.116, 0.102, 0.118),
        (0.0, 0.004, 1.506, 0.078, 0.070, 0.082),
        (0.0, 0.002, 1.522, 0.022, 0.020, 0.024),
    ]
    cap = loft_stations("HairCap", cap_stations, segs=32, mat=hair_inner_mat)

    # 9 sculpted layered front bangs sweeping lightly above eyes (never blocking irises!)
    bang_objs = []
    bang_specs = [
        (0.000, -0.012, -0.142, 1.366, 0.029),
        (-0.028, -0.036, -0.138, 1.362, 0.026),
        (0.028,  0.036, -0.138, 1.364, 0.026),
        (-0.056, -0.068, -0.130, 1.356, 0.028),
        (0.056,  0.068, -0.130, 1.358, 0.028),
        (-0.084, -0.098, -0.112, 1.332, 0.029),
        (0.084,  0.098, -0.112, 1.334, 0.029),
        (-0.104, -0.124, -0.088, 1.285, 0.030),
        (0.104,  0.124, -0.088, 1.288, 0.030),
    ]
    for i, (xt, xb, yb, zb, wb) in enumerate(bang_specs):
        xm = (xt + xb) * 0.5
        pts = [
            (xt * 0.85, -0.025, 1.508),
            (xm * 0.96, yb * 0.72, 1.466),
            (xm, yb * 1.00, 1.422),
            (xb, yb * 0.98, (1.422 + zb) * 0.5),
            (xb * 1.02, yb * 0.92, zb),
        ]
        widths = [wb * 0.65, wb * 1.08, wb * 0.94, wb * 0.58, 0.005]
        thicks = [0.015, 0.020, 0.017, 0.012, 0.003]
        nh = Vector((xb * 0.55, -1.0, 0.15)).normalized()
        bang_objs.append(make_hair_ribbon(f"HairBang_{i}", pts, widths, thicks, hair_mat, normal_hint=nh))

    # 4 graceful hime side locks framing cheeks down past shoulders
    side_objs = []
    for side_sign, sname in ((-1, "R"), (1, "L")):
        for j, (y_off, z_end, flare, w0) in enumerate([(-0.070, 1.05, 0.140, 0.036), (-0.030, 0.94, 0.165, 0.042)]):
            pts = [
                (side_sign * 0.108, y_off * 0.45, 1.478),
                (side_sign * 0.142, y_off * 0.82, 1.388),
                (side_sign * 0.142, y_off * 0.92, 1.265),
                (side_sign * 0.138, y_off * 0.85, 1.150),
                (side_sign * flare * 0.98, y_off * 0.70, (1.150 + z_end) * 0.5),
                (side_sign * flare, y_off * 0.56, z_end),
            ]
            widths = [w0 * 0.75, w0 * 1.08, w0 * 1.00, w0 * 0.78, w0 * 0.45, 0.006]
            thicks = [0.018, 0.024, 0.022, 0.018, 0.012, 0.004]
            nh = Vector((side_sign * 0.92, -0.35, 0.05)).normalized()
            side_objs.append(make_hair_ribbon(f"HairSide_{sname}_{j}", pts, widths, thicks, hair_mat, normal_hint=nh))

    # Flowing silky layered back hair (curved gently inward like real anime hair, no sawtooth spikes!)
    back_groups = {"L": [], "C": [], "R": []}
    # Solid inner hair veil so zero gaps show between strands from any angle
    veil_pts = np.linspace(-1.0, 1.0, 13)
    for i, a in enumerate(veil_pts):
        is_outer = abs(a) > 0.68
        # Natural curved V/U-contour hem matching base-back.png!
        z_end = 0.82 + 0.14 * (a * a) + (0.025 if i % 2 == 0 else -0.018)
        sx = math.sin(a * 1.05)
        sy = math.cos(a * 1.05)
        pts = [
            (sx * 0.090, sy * 0.084 + 0.010, 1.495),
            (sx * 0.144, sy * 0.140 + 0.016, 1.395),
            (sx * 0.168, sy * 0.156 + 0.024, 1.255),
            (sx * 0.194, sy * 0.166 + 0.032, 1.115),
            (sx * 0.214, sy * 0.162 + 0.034, 0.980),
            (sx * 0.200, sy * 0.142 + 0.024, z_end),  # soft inward curl!
        ]
        wb = 0.062 if not is_outer else 0.052
        widths = [wb * 0.72, wb * 1.18, wb * 1.26, wb * 1.12, wb * 0.76, 0.009]
        thicks = [0.022, 0.028, 0.026, 0.022, 0.016, 0.006]
        nh = Vector((sx * 0.62, sy, 0.06)).normalized()
        grp = "L" if a > 0.30 else ("R" if a < -0.30 else "C")
        back_groups[grp].append(make_hair_ribbon(f"HairBack_{grp}_{i}", pts, widths, thicks, hair_mat, normal_hint=nh))

    # Signature curled Ahoge cowlick
    ahoge_pts = [
        (0.002, -0.005, 1.506),
        (-0.012, -0.010, 1.552),
        (-0.002, -0.012, 1.594),
        (0.030, -0.008, 1.612),
        (0.058, -0.004, 1.592),
        (0.052, -0.002, 1.564),
    ]
    ahoge_r = [(0.011, 0.010), (0.013, 0.010), (0.011, 0.008), (0.008, 0.006), (0.005, 0.004), (0.002, 0.002)]
    ahoge = loft_along_axis("AhogeMesh", ahoge_pts, ahoge_r, segs=10, mat=hair_mat)

    # Faceted glowing mint 4-point Star Hairpin (on character's left bangs = +X side)
    bm = bmesh.new()
    outer_r, inner_r, depth = 0.026, 0.009, 0.007
    v_front = bm.verts.new((0, -depth, 0))
    v_back = bm.verts.new((0, depth, 0))
    ring = []
    for k in range(8):
        ang = k * (math.pi / 4.0)
        r = outer_r if k % 2 == 0 else inner_r
        ring.append(bm.verts.new((math.sin(ang) * r, 0, math.cos(ang) * r)))
    for k in range(8):
        kn = (k + 1) % 8
        bm.faces.new((ring[k], ring[kn], v_front))
        bm.faces.new((ring[kn], ring[k], v_back))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    smesh = bpy.data.meshes.new("StarHairpin")
    bm.to_mesh(smesh)
    bm.free()
    star = bpy.data.objects.new("StarHairpin", smesh)
    bpy.context.collection.objects.link(star)
    star.data.materials.append(star_mat)
    star.location = (0.088, -0.112, 1.402)
    star.rotation_euler = Euler((math.radians(10), math.radians(-12), math.radians(24)))

    return cap, bang_objs, side_objs, back_groups, ahoge, star


# ── Build Continuous Anatomically Sculpted Body & 5-Finger Hands ────────
def build_anime_body(skin_mat):
    def torso_shape(th, sx, sy, px, py, pz):
        # Natural gentle rounded anime bust curve centered around Z=1.032
        if sy < -0.10 and 0.94 <= pz <= 1.12:
            v_f = math.exp(-((pz - 1.032) / 0.068) ** 2)
            cup_f = math.exp(-((abs(sx) - 0.40) / 0.38) ** 2)
            py -= max(0.0, -sy) * (v_f * cup_f * 0.017 + v_f * 0.011)
        # Subtle lower-back lordosis & rounded glute contour matching base-left.png!
        if sy > 0.15 and 0.72 <= pz <= 0.92:
            glute_f = math.exp(-((pz - 0.785) / 0.068) ** 2) * (0.7 + 0.3 * math.exp(-((abs(sx) - 0.45) / 0.32) ** 2))
            waist_in = math.exp(-((pz - 0.905) / 0.045) ** 2)
            py += sy * (glute_f * 0.022 - waist_in * 0.012)
        return px, py, pz

    # Continuous loft: Pelvis/Hip bottom (0.705) -> Waist (0.90) -> Chest (1.03) -> Shoulders (1.13) -> Neck (1.22)
    torso_stations = [
        (0.0,  0.008, 0.705, 0.062, 0.048, 0.052, torso_shape),
        (0.0,  0.006, 0.742, 0.118, 0.068, 0.082, torso_shape),
        (0.0,  0.004, 0.788, 0.126, 0.070, 0.086, torso_shape),  # hips
        (0.0,  0.002, 0.840, 0.108, 0.064, 0.072, torso_shape),  # lower waist
        (0.0,  0.000, 0.900, 0.092, 0.060, 0.062, torso_shape),  # slim waist
        (0.0, -0.002, 0.960, 0.104, 0.066, 0.066, torso_shape),  # ribcage
        (0.0, -0.004, 1.030, 0.118, 0.076, 0.070, torso_shape),  # chest/bust
        (0.0, -0.004, 1.092, 0.126, 0.068, 0.066, torso_shape),  # collarbone
        (0.0, -0.002, 1.132, 0.132, 0.054, 0.056, torso_shape),  # shoulder line
        (0.0,  0.000, 1.152, 0.054, 0.044, 0.045, torso_shape),  # neck base
        (0.0,  0.000, 1.190, 0.042, 0.040, 0.040, torso_shape),  # neck mid
        (0.0, -0.002, 1.228, 0.044, 0.042, 0.040, torso_shape),  # neck socket inside head
    ]
    torso = loft_stations("BodyTorso", torso_stations, segs=32, mat=skin_mat)

    # Legs (smooth thigh -> knee -> graceful calf -> slender ankle -> sculpted foot!)
    legs = {}
    for side_sign, sname in ((-1, "R"), (1, "L")):
        hip_x = side_sign * 0.072
        leg_stations = [
            (hip_x * 0.94, 0.004, 0.072, 0.029, 0.030, 0.032),  # ankle
            (hip_x * 0.94, 0.008, 0.165, 0.038, 0.034, 0.044),  # lower calf
            (hip_x * 0.95, 0.014, 0.270, 0.050, 0.042, 0.056),  # calf bulge
            (hip_x * 0.96, 0.004, 0.365, 0.046, 0.044, 0.048),  # below knee
            (hip_x * 0.96, -0.004, 0.435, 0.048, 0.050, 0.046), # knee
            (hip_x * 0.98, -0.002, 0.525, 0.058, 0.056, 0.058), # lower thigh
            (hip_x * 1.00,  0.004, 0.625, 0.068, 0.064, 0.072), # mid thigh
            (hip_x * 0.96,  0.006, 0.725, 0.072, 0.068, 0.078), # upper thigh
            (hip_x * 0.88,  0.006, 0.770, 0.058, 0.056, 0.062), # hip blend
        ]
        # Remove hard interior caps at knee joint and overlap slightly for seamless anime legs!
        thigh_stations = [(hip_x * 0.96, -0.004, 0.415, 0.046, 0.047, 0.044)] + leg_stations[4:]
        shin_stations = leg_stations[:5] + [(hip_x * 0.965, -0.004, 0.455, 0.046, 0.048, 0.044)]
        thigh_mesh = loft_stations(f"Thigh_{sname}", thigh_stations, segs=24, cap_bottom=False, cap_top=True, mat=skin_mat)
        shin_mesh = loft_stations(f"Shin_{sname}", shin_stations, segs=24, cap_bottom=True, cap_top=False, mat=skin_mat)

        # Sculpted foot (heel -> arch -> forefoot -> tapered toe box)
        fx = hip_x * 0.94
        foot_pts = [
            (fx,  0.034, 0.032),  # heel back
            (fx,  0.008, 0.034),  # ankle heel
            (fx, -0.038, 0.028),  # arch
            (fx, -0.088, 0.024),  # ball of foot
            (fx, -0.126, 0.017),  # toes
        ]
        foot_r = [(0.026, 0.028), (0.030, 0.034), (0.032, 0.027), (0.036, 0.022), (0.024, 0.015)]
        foot_mesh = loft_along_axis(f"Foot_{sname}", foot_pts, foot_r, segs=16, mat=skin_mat)
        legs[sname] = (thigh_mesh, shin_mesh, foot_mesh, Vector((hip_x, 0.0, 0.74)), Vector((hip_x * 0.96, 0.0, 0.435)), Vector((fx, 0.004, 0.068)))

    # Arms + Articulated 5-Finger Anime Hands! (A-pose angled down & slightly outward)
    arms = {}
    for side_sign, sname in ((-1, "R"), (1, "L")):
        sh = Vector((side_sign * 0.132, 0.000, 1.098))
        el = Vector((side_sign * 0.232, 0.008, 0.945))
        wr = Vector((side_sign * 0.326, -0.014, 0.790))

        u_pts = [
            sh + Vector((-side_sign * 0.018, 0, 0.008)),
            sh.lerp(el, 0.18),
            sh.lerp(el, 0.55),
            el,
        ]
        u_rad = [0.038, 0.041, 0.035, 0.030]
        upper = loft_along_axis(f"UpperArm_{sname}", u_pts, u_rad, segs=18, mat=skin_mat)

        f_pts = [
            el,
            el.lerp(wr, 0.35),
            el.lerp(wr, 0.72),
            wr,
        ]
        f_rad = [0.030, 0.031, 0.024, 0.019]
        fore = loft_along_axis(f"Forearm_{sname}", f_pts, f_rad, segs=16, mat=skin_mat)

        # Articulated 5-finger anime hand!
        arm_dir = (wr - el).normalized()
        # Local basis for open palm facing slightly inward/downward matching base-front.png
        hand_out = Vector((side_sign, 0.08, -0.15)).normalized()
        palm_norm = arm_dir.cross(hand_out).normalized() * (-side_sign)
        palm_side = arm_dir.cross(palm_norm).normalized()
        if palm_side.y > 0:
            palm_side = -palm_side

        palm_pts = [
            wr,
            wr + arm_dir * 0.022,
            wr + arm_dir * 0.050,
            wr + arm_dir * 0.068,
        ]
        palm_rad = [(0.020, 0.012), (0.028, 0.012), (0.031, 0.010), (0.024, 0.008)]
        palm = loft_along_axis(f"Palm_{sname}", palm_pts, palm_rad, segs=14, mat=skin_mat)

        # Join 5 individual tapered 3-segment fingers onto the palm!
        finger_objs = [palm]
        # (name, lateral_off, forward_off, length, radius, spread_deg, curl_deg)
        fspecs = [
            ("Thumb",  0.022, -0.006, 0.036, 0.0072, -38.0, 14.0),
            ("Index",  0.018, -0.002, 0.044, 0.0056, -12.0, 10.0),
            ("Middle", 0.006, -0.001, 0.048, 0.0057,  -2.0, 11.0),
            ("Ring",  -0.006,  0.000, 0.043, 0.0054,   8.0, 14.0),
            ("Pinky", -0.017,  0.001, 0.034, 0.0047,  18.0, 17.0),
        ]
        for fname, lat, fwd, flen, frad, spr_deg, curl_deg in fspecs:
            base_dist = 0.024 if fname == "Thumb" else 0.061
            f_base = wr + arm_dir * base_dist + palm_side * lat + palm_norm * (fwd * -side_sign)
            rot_spr = Matrix.Rotation(math.radians(spr_deg * (-1 if fname == "Thumb" else 1)), 3, palm_norm)
            dir0 = (rot_spr @ arm_dir).normalized()
            # Natural relaxed gentle finger curl inward toward palm
            curl_axis = palm_side
            p0 = f_base
            p1 = p0 + dir0 * (flen * 0.42)
            dir1 = (Matrix.Rotation(math.radians(curl_deg * side_sign * 0.7), 3, curl_axis) @ dir0).normalized()
            p2 = p1 + dir1 * (flen * 0.34)
            dir2 = (Matrix.Rotation(math.radians(curl_deg * side_sign * 1.4), 3, curl_axis) @ dir1).normalized()
            p3 = p2 + dir2 * (flen * 0.24)
            fobj = loft_along_axis(
                f"Finger_{sname}_{fname}",
                [p0, p1, p2, p3],
                [frad * 1.15, frad * 0.96, frad * 0.78, frad * 0.48],
                segs=8,
                mat=skin_mat,
            )
            finger_objs.append(fobj)

        # Join palm + 5 fingers into a single clean Hand_{sname} mesh
        bpy.ops.object.select_all(action="DESELECT")
        for o in finger_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = palm
        bpy.ops.object.join()
        hand = bpy.context.active_object
        hand.name = f"Hand_{sname}"
        arms[sname] = (upper, fore, hand, sh, el, wr)

    return torso, legs, arms


# ── Helpers for Swappable Clothing Meshes ───────────────────────────────
def make_pleated_skirt(name, z_top, z_bot, r_top_x, r_top_y, r_bot_x, r_bot_y, pleats=16, amp=0.011, mat=None):
    """Build a crisp anime pleated skirt using sinusoidal radial pleat waves."""
    def pleat_fn(th, sx, sy, px, py, pz):
        t = max(0.0, min(1.0, (z_top - pz) / max(0.001, z_top - z_bot)))
        wave = math.sin(th * pleats) * (amp * (0.25 + 0.75 * t))
        return px + sx * wave, py + sy * wave, pz

    stations = [
        (0.0, 0.004, z_bot, r_bot_x, r_bot_y, r_bot_y * 1.06, pleat_fn),
        (0.0, 0.004, (z_top * 0.35 + z_bot * 0.65), r_top_x * 0.35 + r_bot_x * 0.65, r_top_y * 0.35 + r_bot_y * 0.65, (r_top_y * 0.35 + r_bot_y * 0.65) * 1.06, pleat_fn),
        (0.0, 0.002, (z_top * 0.75 + z_bot * 0.25), r_top_x * 0.75 + r_bot_x * 0.25, r_top_y * 0.75 + r_bot_y * 0.25, (r_top_y * 0.75 + r_bot_y * 0.25) * 1.04, pleat_fn),
        (0.0, 0.002, z_top, r_top_x, r_top_y, r_top_y * 1.04, pleat_fn),
    ]
    return loft_stations(name, stations, segs=64, cap_bottom=False, cap_top=True, mat=mat)


def make_shoe_pair(prefix, mat_upper, mat_sole, style="sneaker"):
    objs = []
    for side_sign, sname in ((-1, "R"), (1, "L")):
        fx = side_sign * 0.068
        h_mul = 1.35 if style == "platform" else (0.95 if style == "loafer" else 1.05)
        w_mul = 1.12 if style in ("sneaker", "platform", "slipper") else 1.00
        # Sole
        s_pts = [(fx, 0.042, 0.014 * h_mul), (fx, 0.0, 0.014 * h_mul), (fx, -0.065, 0.012 * h_mul), (fx, -0.132, 0.010 * h_mul)]
        s_rad = [(0.032 * w_mul, 0.014 * h_mul), (0.036 * w_mul, 0.014 * h_mul), (0.040 * w_mul, 0.013 * h_mul), (0.028 * w_mul, 0.010 * h_mul)]
        sole = loft_along_axis(f"{prefix}_Sole_{sname}", s_pts, s_rad, segs=16, mat=mat_sole)
        # Upper
        u_pts = [(fx, 0.038, 0.040 * h_mul), (fx, 0.004, 0.056 * h_mul), (fx, -0.055, 0.040 * h_mul), (fx, -0.128, 0.024 * h_mul)]
        u_rad = [(0.031 * w_mul, 0.034 * h_mul), (0.035 * w_mul, 0.042 * h_mul), (0.038 * w_mul, 0.028 * h_mul), (0.026 * w_mul, 0.016 * h_mul)]
        upper = loft_along_axis(f"{prefix}_Shoe_{sname}", u_pts, u_rad, segs=16, mat=mat_upper)
        objs.extend([(sole, sname), (upper, sname)])
    return objs


def make_sleeve_pair(prefix, arms_info, mat, puff=1.22, wrist_t=0.92, cuff_mat=None):
    objs = []
    for sname in ("L", "R"):
        _, _, _, sh, el, wr = arms_info[sname]
        end = el.lerp(wr, wrist_t)
        u_pts = [sh, sh.lerp(el, 0.45), el]
        u_rad = [0.046 * puff, 0.048 * puff, 0.044 * puff]
        u = loft_along_axis(f"{prefix}_USleeve_{sname}", u_pts, u_rad, segs=18, mat=mat)
        objs.append((u, sname, "upper"))
        if wrist_t > 0.15:
            f_pts = [el, el.lerp(end, 0.5), end]
            f_rad = [0.042 * puff, 0.040 * puff, 0.028 * puff]
            f = loft_along_axis(f"{prefix}_FSleeve_{sname}", f_pts, f_rad, segs=16, mat=mat)
            objs.append((f, sname, "fore"))
            if cuff_mat is not None:
                c_pts = [el.lerp(end, 0.86), end]
                c_rad = [0.027 * puff, 0.024 * puff]
                cuff = loft_along_axis(f"{prefix}_Cuff_{sname}", c_pts, c_rad, segs=16, mat=cuff_mat)
                objs.append((cuff, sname, "fore"))
    return objs


def make_sock_pair(prefix, mat, z_top=0.33, z_bot=0.055, thick=0.006):
    objs = []
    leg_zs = [0.072, 0.165, 0.270, 0.365, 0.435, 0.525, 0.625]
    for side_sign, sname in ((-1, "R"), (1, "L")):
        hip_x = side_sign * 0.072
        xs = [hip_x * 0.94, hip_x * 0.94, hip_x * 0.95, hip_x * 0.96, hip_x * 0.96, hip_x * 0.98, hip_x * 1.00]
        cys = [0.004, 0.008, 0.014, 0.004, -0.004, -0.002, 0.004]
        rxs = [0.029, 0.038, 0.050, 0.046, 0.048, 0.058, 0.068]
        ryfs = [0.030, 0.034, 0.042, 0.044, 0.050, 0.056, 0.064]
        rybs = [0.032, 0.044, 0.056, 0.048, 0.046, 0.058, 0.072]
        zs = np.linspace(z_bot, z_top, 6)
        sts = [
            (
                float(np.interp(z, leg_zs, xs)),
                float(np.interp(z, leg_zs, cys)),
                float(z),
                float(np.interp(z, leg_zs, rxs)) + thick,
                float(np.interp(z, leg_zs, ryfs)) + thick,
                float(np.interp(z, leg_zs, rybs)) + thick,
            )
            for z in zs
        ]
        s = loft_stations(f"{prefix}_Sock_{sname}", sts, segs=24, cap_bottom=False, cap_top=False, mat=mat)
        objs.append((s, sname))
    return objs


# ── Multi-View Orthographic Sprite-to-UV Texture Baker (NumPy!) ─────────
def load_sprite_rgba(filename):
    path = os.path.join(SPRITES_DIR, filename)
    if not os.path.exists(path):
        print(f"  WARN: missing sprite {path}")
        return None
    img = bpy.data.images.load(path)
    w, h = img.size
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    bpy.data.images.remove(img)
    return arr  # bottom-up (row 0 = bottom)


def get_opaque_bbox_norm(arr):
    """Return (xmin, xmax, ymin, ymax) in [0..1] of non-transparent pixels."""
    ys, xs = np.where(arr[:, :, 3] > 0.35)
    if len(xs) == 0:
        return (0.0, 1.0, 0.0, 1.0)
    h, w = arr.shape[:2]
    return (xs.min() / w, xs.max() / w, ys.min() / h, ys.max() / h)


def bake_multiview_uv_for_mesh(obj, front_arr, side_arr, back_arr, out_name, res=512, z_min=0.0, z_max=1.60, fallback_rgb=(0.65, 0.82, 0.74)):
    """
    Bake orthographic Front / Side / Back sprites directly onto the object's UV map!
    Uses triangle rasterization in UV space with interpolated world position & normal weights.
    """
    if front_arr is None or back_arr is None or side_arr is None:
        return None

    tex = np.zeros((res, res, 4), dtype=np.float32)
    tex[:, :, :3] = fallback_rgb
    tex[:, :, 3] = 1.0
    written = np.zeros((res, res), dtype=bool)

    fb = get_opaque_bbox_norm(front_arr)
    bb = get_opaque_bbox_norm(back_arr)
    sb = get_opaque_bbox_norm(side_arr)

    mesh = obj.data
    uv_layer = mesh.uv_layers.active.data if mesh.uv_layers.active else None
    if uv_layer is None:
        return None

    mw = obj.matrix_world
    nmw = mw.to_3x3().inverted_safe().transposed()
    fh, fw = front_arr.shape[:2]
    bh, bw = back_arr.shape[:2]
    sh, sw = side_arr.shape[:2]

    # Sample character span for orthographic projection (-0.36..0.36 X for front/back, -0.22..0.22 Y for side)
    x_span = 0.72
    y_span = 0.44

    for poly in mesh.polygons:
        l_idxs = poly.loop_indices
        if len(l_idxs) < 3:
            continue
        tris = [(l_idxs[0], l_idxs[k], l_idxs[k + 1]) for k in range(1, len(l_idxs) - 1)]
        for i0, i1, i2 in tris:
            uv0 = np.array(uv_layer[i0].uv)
            uv1 = np.array(uv_layer[i1].uv)
            uv2 = np.array(uv_layer[i2].uv)
            p0 = np.array(mw @ mesh.vertices[mesh.loops[i0].vertex_index].co)
            p1 = np.array(mw @ mesh.vertices[mesh.loops[i1].vertex_index].co)
            p2 = np.array(mw @ mesh.vertices[mesh.loops[i2].vertex_index].co)
            n0 = np.array((nmw @ mesh.vertices[mesh.loops[i0].vertex_index].normal).normalized())
            n1 = np.array((nmw @ mesh.vertices[mesh.loops[i1].vertex_index].normal).normalized())
            n2 = np.array((nmw @ mesh.vertices[mesh.loops[i2].vertex_index].normal).normalized())

            # Rasterize bounding box in texels
            xs = np.array([uv0[0], uv1[0], uv2[0]]) * (res - 1)
            ys = np.array([uv0[1], uv1[1], uv2[1]]) * (res - 1)
            x0, x1 = max(0, int(np.floor(xs.min()))), min(res - 1, int(np.ceil(xs.max())))
            y0, y1 = max(0, int(np.floor(ys.min()))), min(res - 1, int(np.ceil(ys.max())))
            if x1 < x0 or y1 < y0:
                continue
            denom = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
            if abs(denom) < 1e-6:
                continue

            gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            w0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / denom
            w1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / denom
            w2 = 1.0 - w0 - w1
            inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
            if not np.any(inside):
                continue

            w0i, w1i, w2i = w0[inside], w1[inside], w2[inside]
            py_idx, px_idx = gy[inside], gx[inside]
            wp = w0i[:, None] * p0 + w1i[:, None] * p1 + w2i[:, None] * p2
            wn = w0i[:, None] * n0 + w1i[:, None] * n1 + w2i[:, None] * n2
            wn_len = np.maximum(1e-6, np.linalg.norm(wn, axis=1, keepdims=True))
            wn = wn / wn_len

            # Normal-squared view blending weights
            wf = np.maximum(0.0, -wn[:, 1]) ** 2.2
            wb = np.maximum(0.0,  wn[:, 1]) ** 2.2
            ws = np.abs(wn[:, 0]) ** 2.2

            z_norm = np.clip((wp[:, 2] - z_min) / max(1e-4, z_max - z_min), 0.0, 1.0)
            xf_norm = np.clip(0.5 + wp[:, 0] / x_span, 0.0, 1.0)
            xb_norm = np.clip(0.5 - wp[:, 0] / x_span, 0.0, 1.0)
            ys_norm = np.clip(0.5 + wp[:, 1] / y_span, 0.0, 1.0)

            # Map normalized coords into each sprite's opaque bounding box
            fu = np.clip(((fb[0] + xf_norm * (fb[1] - fb[0])) * (fw - 1)).astype(np.int32), 0, fw - 1)
            fv = np.clip(((fb[2] + z_norm * (fb[3] - fb[2])) * (fh - 1)).astype(np.int32), 0, fh - 1)
            bu = np.clip(((bb[0] + xb_norm * (bb[1] - bb[0])) * (bw - 1)).astype(np.int32), 0, bw - 1)
            bv = np.clip(((bb[2] + z_norm * (bb[3] - bb[2])) * (bh - 1)).astype(np.int32), 0, bh - 1)
            su = np.clip(((sb[0] + ys_norm * (sb[1] - sb[0])) * (sw - 1)).astype(np.int32), 0, sw - 1)
            sv = np.clip(((sb[2] + z_norm * (sb[3] - sb[2])) * (sh - 1)).astype(np.int32), 0, sh - 1)

            cf = front_arr[fv, fu]
            cb = back_arr[bv, bu]
            cs = side_arr[sv, su]

            # Ignore transparent pixels & weight strictly by opaque samples
            af = (cf[:, 3] > 0.65).astype(np.float32) * wf
            ab = (cb[:, 3] > 0.65).astype(np.float32) * wb
            a_s = (cs[:, 3] > 0.65).astype(np.float32) * ws
            wsum = af + ab + a_s

            col = np.broadcast_to(np.array(fallback_rgb, dtype=np.float32), (len(w0i), 3)).copy()
            valid = wsum > 1e-4
            if np.any(valid):
                col[valid] = (
                    af[valid, None] * cf[valid, :3]
                    + ab[valid, None] * cb[valid, :3]
                    + a_s[valid, None] * cs[valid, :3]
                ) / wsum[valid, None]

            tex[py_idx, px_idx, :3] = col
            written[py_idx, px_idx] = True

    # 3-pass neighbor dilation to eliminate UV seam lines
    rgb = tex[:, :, :3].copy()
    mask = written.copy()
    for _ in range(3):
        next_mask = mask.copy()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            shifted_m = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
            shifted_c = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            fill = (~next_mask) & shifted_m
            rgb[fill] = shifted_c[fill]
            next_mask |= fill
        mask = next_mask
    tex[:, :, :3] = rgb

    out_path = os.path.join(UV_DIR, f"{out_name}.png")
    img = bpy.data.images.new(f"baked_{out_name}", width=res, height=res, alpha=False)
    img.pixels.foreach_set(tex.ravel())
    img.filepath_raw = out_path
    img.file_format = "PNG"
    img.save()
    return img


# ── Build Complete Scene, Outfits, Props, Renders & Export GLB ──────────
def build_scene():
    clear_scene()

    # Load pristine hair-free face-decal-idle.png
    face_img_path = os.path.join(SPRITES_DIR, "face-decal-idle.png")
    face_img = bpy.data.images.load(face_img_path)

    # Core materials
    mat_skin = make_mat("Mat_Skin", COL_SKIN, roughness=0.78, specular=0.10)
    mat_face = make_mat("Mat_FaceDecal", COL_SKIN, roughness=0.76, specular=0.08, tex_img=face_img, alpha_blend=True, double_sided=True)
    mat_hair = make_mat("Mat_Hair", COL_HAIR, roughness=0.58, specular=0.22)
    mat_hair_in = make_mat("Mat_HairInner", COL_HAIR_IN, roughness=0.68, specular=0.12)
    mat_star = make_mat("Mat_StarPin", COL_STAR, roughness=0.32, specular=0.45, emission=0.28)

    # Outfit materials
    mat_hoodie = make_mat("Mat_Hoodie", COL_HOODIE_MINT, roughness=0.80)
    mat_hoodie_rib = make_mat("Mat_HoodieRib", COL_HOODIE_RIB, roughness=0.82)
    mat_skirt_dark = make_mat("Mat_SkirtDark", COL_SKIRT_DARK, roughness=0.76)
    mat_sneaker = make_mat("Mat_SneakerPurp", COL_SNEAKER_PURP, roughness=0.62)
    mat_white = make_mat("Mat_White", COL_WHITE, roughness=0.76)

    mat_sailor_navy = make_mat("Mat_SailorNavy", COL_SAILOR_NAVY, roughness=0.74)
    mat_sailor_red = make_mat("Mat_SailorRed", COL_SAILOR_RED, roughness=0.58)
    mat_loafer = make_mat("Mat_Loafer", COL_LOAFER, roughness=0.45, specular=0.32)

    mat_date_pink = make_mat("Mat_DatePink", COL_DATE_PINK, roughness=0.72)
    mat_date_rib = make_mat("Mat_DateRibbon", COL_DATE_RIBBON, roughness=0.60)
    mat_cardigan = make_mat("Mat_Cardigan", COL_CARDIGAN, roughness=0.86)

    mat_cyber_blk = make_mat("Mat_CyberBlk", COL_CYBER_BLK, roughness=0.48, specular=0.35)
    mat_cyber_mint = make_mat("Mat_CyberMint", COL_CYBER_MINT, roughness=0.30, emission=0.42)

    mat_pajama_lav = make_mat("Mat_PajamaLav", COL_PAJAMA_LAV, roughness=0.84)
    mat_pajama_mint = make_mat("Mat_PajamaMint", COL_PAJAMA_MINT, roughness=0.84, emission=0.05)

    # Create hierarchical animation rig pivots
    root = make_pivot("HekomiRoot", (0, 0, 0))
    pelvis = make_pivot("PelvisPivot", (0, 0, 0.78), root)
    torso_pv = make_pivot("TorsoPivot", (0, 0, 0.88), pelvis)
    chest_pv = make_pivot("ChestPivot", (0, 0, 1.02), torso_pv)
    neck_pv = make_pivot("NeckPivot", (0, 0, 1.15), chest_pv)
    head_pv = make_pivot("HeadPivot", (0, 0, 1.22), neck_pv)
    ahoge_pv = make_pivot("AhogePivot", (0, -0.005, 1.506), head_pv)
    hb_l_pv = make_pivot("HairBackLPivot", (0.10, 0.12, 1.38), head_pv)
    hb_c_pv = make_pivot("HairBackCPivot", (0.0, 0.14, 1.38), head_pv)
    hb_r_pv = make_pivot("HairBackRPivot", (-0.10, 0.12, 1.38), head_pv)
    skirt_pv = make_pivot("SkirtPivot", (0, 0, 0.86), pelvis)

    # Sculpt core anatomy
    head_mesh, ears, face_obj = build_anime_head(mat_skin, mat_face, mat_hair)
    attach_to_pivot(head_mesh, head_pv)
    for e in ears:
        attach_to_pivot(e, head_pv)
    attach_to_pivot(face_obj, head_pv)

    h_cap, h_bangs, h_sides, h_back, ahoge, star = build_anime_hair(mat_hair, mat_hair_in, mat_star)
    attach_to_pivot(h_cap, head_pv)
    for o in h_bangs + h_sides + [star]:
        attach_to_pivot(o, head_pv)
    for o in h_back["L"]:
        attach_to_pivot(o, hb_l_pv)
    for o in h_back["C"]:
        attach_to_pivot(o, hb_c_pv)
    for o in h_back["R"]:
        attach_to_pivot(o, hb_r_pv)
    attach_to_pivot(ahoge, ahoge_pv)

    body_torso, legs, arms = build_anime_body(mat_skin)
    attach_to_pivot(body_torso, torso_pv)

    leg_pivots = {}
    for sname, (th, sh, ft, hip_p, knee_p, ank_p) in legs.items():
        tp = make_pivot(f"Thigh{sname}Pivot", hip_p, pelvis)
        sp = make_pivot(f"Shin{sname}Pivot", knee_p, tp)
        fp = make_pivot(f"Foot{sname}Pivot", ank_p, sp)
        attach_to_pivot(th, tp)
        attach_to_pivot(sh, sp)
        attach_to_pivot(ft, fp)
        leg_pivots[sname] = (tp, sp, fp)

    arm_pivots = {}
    for sname, (ua, fa, ha, sh_p, el_p, wr_p) in arms.items():
        ap = make_pivot(f"Arm{sname}Pivot", sh_p, chest_pv)
        ep = make_pivot(f"Forearm{sname}Pivot", el_p, ap)
        hp = make_pivot(f"Hand{sname}Pivot", wr_p, ep)
        attach_to_pivot(ua, ap)
        attach_to_pivot(fa, ep)
        attach_to_pivot(ha, hp)
        arm_pivots[sname] = (ap, ep, hp)

    # ── Wrap Base Anatomy sprites onto BodyTorso & HairBack for UV inspection ──
    base_f = load_sprite_rgba("base-front.png")
    base_s = load_sprite_rgba("base-left.png")
    base_b = load_sprite_rgba("base-back.png")

    hood_f = load_sprite_rgba("hoodie-front.png")
    hood_s = load_sprite_rgba("hoodie-side.png")
    hood_b = load_sprite_rgba("hoodie-back.png")

    # Bake base camisole/shorts sprite onto BodyTorso so Base mode looks illustrated!
    body_uv_img = bake_multiview_uv_for_mesh(
        body_torso, base_f, base_s, base_b, "base-torso-uv", res=512, z_min=0.0, z_max=1.56, fallback_rgb=COL_SKIN[:3]
    )
    if body_uv_img is not None:
        mat_body_tex = make_mat("Mat_BodyBaseTex", COL_SKIN, roughness=0.76, tex_img=body_uv_img)
        body_torso.data.materials[0] = mat_body_tex

    # ── Build All 5 Swappable 3D Outfits! ──────────────────────────────
    outfit_objs = {"hoodie": [], "school": [], "date": [], "cyber": [], "pajama": []}

    # 1. OUTFIT: HOODIE (Signature oversized mint hoodie + drawstrings + hood + kangaroo pocket + pleated skirt + knee socks + sneakers)
    hoodie_body_st = [
        (0.0, 0.004, 0.805, 0.148, 0.098, 0.108),  # ribbed bottom hem
        (0.0, 0.002, 0.840, 0.156, 0.106, 0.114),
        (0.0, 0.000, 0.925, 0.150, 0.108, 0.112),
        (0.0, -0.002, 1.020, 0.146, 0.110, 0.106),
        (0.0, -0.002, 1.110, 0.142, 0.092, 0.095),
        (0.0,  0.002, 1.148, 0.092, 0.068, 0.075),
    ]
    hoodie_top = loft_stations("Outfit_Hoodie_Top", hoodie_body_st, segs=32, mat=mat_hoodie)
    # Bake real multi-view hoodie sprite onto hoodie_top!
    hoodie_uv_img = bake_multiview_uv_for_mesh(
        hoodie_top, hood_f, hood_s, hood_b, "hoodie-uv", res=512, z_min=0.0, z_max=1.56, fallback_rgb=COL_HOODIE_MINT[:3]
    )
    if hoodie_uv_img is not None:
        hoodie_top.data.materials[0] = make_mat("Mat_HoodieTex", COL_HOODIE_MINT, roughness=0.80, tex_img=hoodie_uv_img)
    attach_to_pivot(hoodie_top, torso_pv)
    outfit_objs["hoodie"].append(hoodie_top)

    # Folded hood resting on upper back + kangaroo pocket + drawstrings
    hood_back = loft_stations("Outfit_Hoodie_BackHood", [
        (0.0, 0.098, 1.055, 0.095, 0.036, 0.056),
        (0.0, 0.106, 1.112, 0.112, 0.044, 0.066),
        (0.0, 0.076, 1.158, 0.092, 0.042, 0.058),
    ], segs=20, mat=mat_hoodie_rib)
    attach_to_pivot(hood_back, chest_pv)
    outfit_objs["hoodie"].append(hood_back)

    pocket = loft_stations("Outfit_Hoodie_Pocket", [
        (0.0, -0.101, 0.858, 0.088, 0.011, 0.008),
        (0.0, -0.105, 0.902, 0.084, 0.012, 0.008),
        (0.0, -0.103, 0.938, 0.064, 0.010, 0.008),
    ], segs=18, mat=mat_hoodie_rib)
    attach_to_pivot(pocket, torso_pv)
    outfit_objs["hoodie"].append(pocket)

    for sgn, sn in ((-1, "R"), (1, "L")):
        ds = loft_along_axis(
            f"Outfit_Hoodie_String_{sn}",
            [(sgn * 0.032, -0.092, 1.125), (sgn * 0.036, -0.114, 1.058), (sgn * 0.036, -0.116, 0.992)],
            [0.005, 0.0045, 0.006],
            segs=8,
            mat=mat_white,
        )
        attach_to_pivot(ds, chest_pv)
        outfit_objs["hoodie"].append(ds)

    for o, sn, part in make_sleeve_pair("Outfit_Hoodie", arms, mat_hoodie, puff=1.28, wrist_t=0.90, cuff_mat=mat_hoodie_rib):
        attach_to_pivot(o, arm_pivots[sn][0 if part == "upper" else 1])
        outfit_objs["hoodie"].append(o)

    h_skirt = make_pleated_skirt("Outfit_Hoodie_Skirt", 0.835, 0.655, 0.140, 0.098, 0.194, 0.148, pleats=16, amp=0.012, mat=mat_skirt_dark)
    attach_to_pivot(h_skirt, skirt_pv)
    outfit_objs["hoodie"].append(h_skirt)

    for o, sn in make_sock_pair("Outfit_Hoodie", mat_skirt_dark, z_top=0.335, z_bot=0.048):
        attach_to_pivot(o, leg_pivots[sn][1])
        outfit_objs["hoodie"].append(o)
    for o, sn in make_shoe_pair("Outfit_Hoodie", mat_sneaker, mat_white, "sneaker"):
        attach_to_pivot(o, leg_pivots[sn][2])
        outfit_objs["hoodie"].append(o)

    # 2. OUTFIT: SCHOOL SAILOR UNIFORM
    school_f, school_s, school_b = load_sprite_rgba("school-front.png"), load_sprite_rgba("school-side.png"), load_sprite_rgba("school-back.png")
    school_top = loft_stations("Outfit_School_Blouse", [
        (0.0, 0.002, 0.840, 0.128, 0.078, 0.082),
        (0.0, -0.002, 0.940, 0.120, 0.078, 0.078),
        (0.0, -0.004, 1.032, 0.130, 0.096, 0.082),
        (0.0, -0.002, 1.122, 0.138, 0.068, 0.068),
    ], segs=30, mat=mat_white)
    s_uv = bake_multiview_uv_for_mesh(school_top, school_f, school_s, school_b, "school-uv", res=512, z_min=0.0, z_max=1.56, fallback_rgb=COL_WHITE[:3])
    if s_uv is not None:
        school_top.data.materials[0] = make_mat("Mat_SchoolTex", COL_WHITE, roughness=0.76, tex_img=s_uv)
    attach_to_pivot(school_top, torso_pv)
    outfit_objs["school"].append(school_top)

    # Navy sailor back flap & V-collar + bright crimson chest bow!
    collar = loft_stations("Outfit_School_Collar", [
        (0.0, 0.025, 0.995, 0.124, 0.056, 0.076),
        (0.0, 0.012, 1.075, 0.142, 0.074, 0.088),
        (0.0, 0.002, 1.132, 0.140, 0.070, 0.076),
    ], segs=26, mat=mat_sailor_navy)
    attach_to_pivot(collar, chest_pv)
    outfit_objs["school"].append(collar)

    # Crimson bow knot + two loops + two tails
    for b_name, pts, rad in [
        ("Knot", [(0, -0.104, 1.062), (0, -0.114, 1.044)], [0.016, 0.015]),
        ("TailL", [(0.006, -0.112, 1.044), (0.028, -0.116, 0.985), (0.038, -0.112, 0.935)], [0.012, 0.018, 0.014]),
        ("TailR", [(-0.006, -0.112, 1.044), (-0.028, -0.116, 0.985), (-0.038, -0.112, 0.935)], [0.012, 0.018, 0.014]),
        ("LoopL", [(0.012, -0.110, 1.055), (0.054, -0.112, 1.070), (0.056, -0.106, 1.042)], [0.011, 0.020, 0.010]),
        ("LoopR", [(-0.012, -0.110, 1.055), (-0.054, -0.112, 1.070), (-0.056, -0.106, 1.042)], [0.011, 0.020, 0.010]),
    ]:
        bow = loft_along_axis(f"Outfit_School_Bow_{b_name}", pts, rad, segs=10, mat=mat_sailor_red)
        attach_to_pivot(bow, chest_pv)
        outfit_objs["school"].append(bow)

    for o, sn, part in make_sleeve_pair("Outfit_School", arms, mat_white, puff=1.08, wrist_t=0.0):
        attach_to_pivot(o, arm_pivots[sn][0])
        outfit_objs["school"].append(o)
    s_skirt = make_pleated_skirt("Outfit_School_Skirt", 0.855, 0.615, 0.132, 0.088, 0.212, 0.160, pleats=18, amp=0.014, mat=mat_sailor_navy)
    attach_to_pivot(s_skirt, skirt_pv)
    outfit_objs["school"].append(s_skirt)
    for o, sn in make_sock_pair("Outfit_School", mat_white, z_top=0.310, z_bot=0.045):
        attach_to_pivot(o, leg_pivots[sn][1])
        outfit_objs["school"].append(o)
    for o, sn in make_shoe_pair("Outfit_School", mat_loafer, mat_cyber_blk, "loafer"):
        attach_to_pivot(o, leg_pivots[sn][2])
        outfit_objs["school"].append(o)

    # 3. OUTFIT: SAKURA DATE DRESS + WHITE KNIT CARDIGAN
    date_f, date_s, date_b = load_sprite_rgba("date-front.png"), load_sprite_rgba("date-side.png"), load_sprite_rgba("date-back.png")
    date_bodice = loft_stations("Outfit_Date_Bodice", [
        (0.0, 0.002, 0.865, 0.112, 0.072, 0.078),
        (0.0, -0.002, 0.960, 0.114, 0.078, 0.076),
        (0.0, -0.004, 1.032, 0.126, 0.094, 0.080),
        (0.0, -0.002, 1.115, 0.132, 0.068, 0.072),
    ], segs=30, mat=mat_date_pink)
    d_uv = bake_multiview_uv_for_mesh(date_bodice, date_f, date_s, date_b, "date-uv", res=512, z_min=0.0, z_max=1.56, fallback_rgb=COL_DATE_PINK[:3])
    if d_uv is not None:
        date_bodice.data.materials[0] = make_mat("Mat_DateTex", COL_DATE_PINK, roughness=0.72, tex_img=d_uv)
    attach_to_pivot(date_bodice, torso_pv)
    outfit_objs["date"].append(date_bodice)

    d_skirt = make_pleated_skirt("Outfit_Date_Skirt", 0.885, 0.560, 0.122, 0.086, 0.258, 0.205, pleats=14, amp=0.014, mat=mat_date_pink)
    attach_to_pivot(d_skirt, skirt_pv)
    outfit_objs["date"].append(d_skirt)
    d_ruffle = make_pleated_skirt("Outfit_Date_Ruffle", 0.590, 0.535, 0.244, 0.194, 0.278, 0.220, pleats=24, amp=0.009, mat=mat_white)
    attach_to_pivot(d_ruffle, skirt_pv)
    outfit_objs["date"].append(d_ruffle)
    # Cropped white cardigan sleeves + shoulder shrug
    for o, sn, part in make_sleeve_pair("Outfit_Date", arms, mat_cardigan, puff=1.18, wrist_t=0.88, cuff_mat=mat_white):
        attach_to_pivot(o, arm_pivots[sn][0 if part == "upper" else 1])
        outfit_objs["date"].append(o)
    for o, sn in make_sock_pair("Outfit_Date", mat_white, z_top=0.175, z_bot=0.042):
        attach_to_pivot(o, leg_pivots[sn][1])
        outfit_objs["date"].append(o)
    for o, sn in make_shoe_pair("Outfit_Date", mat_date_rib, mat_cardigan, "loafer"):
        attach_to_pivot(o, leg_pivots[sn][2])
        outfit_objs["date"].append(o)

    # 4. OUTFIT: MIDNIGHT CYBER TECHWEAR + HEADPHONES
    cyber_top = loft_stations("Outfit_Cyber_Jacket", [
        (0.0, 0.002, 0.880, 0.138, 0.088, 0.094),
        (0.0, -0.002, 0.990, 0.142, 0.104, 0.096),
        (0.0, -0.004, 1.095, 0.146, 0.092, 0.092),
        (0.0,  0.000, 1.158, 0.072, 0.058, 0.062),  # high tech collar
    ], segs=30, mat=mat_cyber_blk)
    attach_to_pivot(cyber_top, torso_pv)
    outfit_objs["cyber"].append(cyber_top)

    # Crisp glowing mint techwear zipper & shoulder stripe accents!
    c_zip = loft_along_axis("Outfit_Cyber_Zip", [(0, -0.090, 0.885), (0, -0.106, 0.990), (0, -0.094, 1.100), (0, -0.060, 1.158)], [0.007, 0.007, 0.007, 0.006], segs=8, mat=mat_cyber_mint)
    attach_to_pivot(c_zip, chest_pv)
    outfit_objs["cyber"].append(c_zip)
    for sgn, sn in ((-1, "R"), (1, "L")):
        c_trim = loft_along_axis(
            f"Outfit_Cyber_Trim_{sn}",
            [(sgn * 0.125, -0.032, 1.102), (sgn * 0.175, -0.018, 1.032), (sgn * 0.228, 0.002, 0.950)],
            [0.007, 0.006, 0.005],
            segs=8,
            mat=mat_cyber_mint,
        )
        attach_to_pivot(c_trim, arm_pivots[sn][0])
        outfit_objs["cyber"].append(c_trim)

    for o, sn, part in make_sleeve_pair("Outfit_Cyber", arms, mat_cyber_blk, puff=1.24, wrist_t=0.92, cuff_mat=mat_cyber_mint):
        attach_to_pivot(o, arm_pivots[sn][0 if part == "upper" else 1])
        outfit_objs["cyber"].append(o)
    c_skirt = make_pleated_skirt("Outfit_Cyber_Skirt", 0.855, 0.625, 0.134, 0.090, 0.212, 0.162, pleats=16, amp=0.013, mat=mat_skirt_dark)
    attach_to_pivot(c_skirt, skirt_pv)
    outfit_objs["cyber"].append(c_skirt)
    for o, sn in make_sock_pair("Outfit_Cyber", mat_cyber_blk, z_top=0.415, z_bot=0.052, thick=0.007):
        attach_to_pivot(o, leg_pivots[sn][1])
        outfit_objs["cyber"].append(o)
    # Mint thigh-high top ring
    for o, sn in make_sock_pair("Outfit_Cyber_Band", mat_cyber_mint, z_top=0.416, z_bot=0.398, thick=0.009):
        attach_to_pivot(o, leg_pivots[sn][1])
        outfit_objs["cyber"].append(o)
    for o, sn in make_shoe_pair("Outfit_Cyber", mat_cyber_blk, mat_cyber_mint, "platform"):
        attach_to_pivot(o, leg_pivots[sn][2])
        outfit_objs["cyber"].append(o)

    # 3D Cyber Headphones over HeadPivot
    hp_pts = [(-0.146, 0.008, 1.336), (-0.142, 0.008, 1.430), (-0.090, 0.008, 1.504), (0.0, 0.008, 1.528), (0.090, 0.008, 1.504), (0.142, 0.008, 1.430), (0.146, 0.008, 1.336)]
    hp_band = loft_along_axis("Outfit_Cyber_Headband", hp_pts, [(0.016, 0.024)] * len(hp_pts), segs=12, mat=mat_cyber_blk)
    attach_to_pivot(hp_band, head_pv)
    outfit_objs["cyber"].append(hp_band)
    for sgn, sn in ((-1, "R"), (1, "L")):
        earcup = loft_along_axis(
            f"Outfit_Cyber_Cup_{sn}",
            [(sgn * 0.136, 0.008, 1.335), (sgn * 0.172, 0.008, 1.335)],
            [0.046, 0.042],
            segs=20,
            mat=mat_cyber_blk,
        )
        glowring = loft_along_axis(
            f"Outfit_Cyber_Ring_{sn}",
            [(sgn * 0.168, 0.008, 1.335), (sgn * 0.178, 0.008, 1.335)],
            [0.032, 0.024],
            segs=20,
            mat=mat_cyber_mint,
        )
        attach_to_pivot(earcup, head_pv)
        attach_to_pivot(glowring, head_pv)
        outfit_objs["cyber"].extend([earcup, glowring])

    # 5. OUTFIT: COZY STAR PAJAMAS + SLEEP MASK + FUZZY SLIPPERS
    paj_f, paj_s, paj_b = load_sprite_rgba("pajama-front.png"), load_sprite_rgba("pajama-side.png"), load_sprite_rgba("pajama-back.png")
    paj_top = loft_stations("Outfit_Pajama_Top", [
        (0.0, 0.004, 0.785, 0.148, 0.098, 0.106),
        (0.0, 0.000, 0.920, 0.144, 0.102, 0.108),
        (0.0, -0.002, 1.030, 0.142, 0.104, 0.102),
        (0.0,  0.000, 1.125, 0.136, 0.082, 0.084),
    ], segs=30, mat=mat_pajama_lav)
    p_uv = bake_multiview_uv_for_mesh(paj_top, paj_f, paj_s, paj_b, "pajama-uv", res=512, z_min=0.0, z_max=1.56, fallback_rgb=COL_PAJAMA_LAV[:3])
    if p_uv is not None:
        paj_top.data.materials[0] = make_mat("Mat_PajamaTex", COL_PAJAMA_LAV, roughness=0.84, tex_img=p_uv)
    attach_to_pivot(paj_top, torso_pv)
    outfit_objs["pajama"].append(paj_top)

    paj_shorts = make_pleated_skirt("Outfit_Pajama_Shorts", 0.805, 0.650, 0.140, 0.096, 0.158, 0.118, pleats=12, amp=0.008, mat=mat_pajama_lav)
    attach_to_pivot(paj_shorts, skirt_pv)
    outfit_objs["pajama"].append(paj_shorts)
    for o, sn, part in make_sleeve_pair("Outfit_Pajama", arms, mat_pajama_lav, puff=1.24, wrist_t=0.88, cuff_mat=mat_pajama_mint):
        attach_to_pivot(o, arm_pivots[sn][0 if part == "upper" else 1])
        outfit_objs["pajama"].append(o)
    for o, sn in make_sock_pair("Outfit_Pajama", mat_white, z_top=0.175, z_bot=0.042, thick=0.012):
        attach_to_pivot(o, leg_pivots[sn][1])
        outfit_objs["pajama"].append(o)
    for o, sn in make_shoe_pair("Outfit_Pajama", mat_white, mat_white, "slipper"):
        attach_to_pivot(o, leg_pivots[sn][2])
        outfit_objs["pajama"].append(o)

    # Cute plush mint cat-ear Sleep Mask resting on forehead
    mask_pts = [(-0.088, -0.072, 1.430), (-0.044, -0.118, 1.440), (0.0, -0.128, 1.442), (0.044, -0.118, 1.440), (0.088, -0.072, 1.430)]
    sleep_mask = loft_along_axis("Outfit_Pajama_SleepMask", mask_pts, [(0.012, 0.036)] * len(mask_pts), segs=12, mat=mat_pajama_mint)
    attach_to_pivot(sleep_mask, head_pv)
    outfit_objs["pajama"].append(sleep_mask)

    # ── PROPS: Open Manga Book + Plush Pastel Star Pillow ──────────────
    # Open Manga Book (toggled in Reading mode)
    bm = bmesh.new()
    for sgn in (-1, 1):
        v0 = bm.verts.new((0.0, 0.0, -0.08))
        v1 = bm.verts.new((0.0, 0.0,  0.08))
        v2 = bm.verts.new((sgn * 0.11, -0.025,  0.08))
        v3 = bm.verts.new((sgn * 0.11, -0.025, -0.08))
        bm.faces.new((v0, v1, v2, v3) if sgn > 0 else (v1, v0, v3, v2))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.012)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mm = bpy.data.meshes.new("Prop_MangaBook")
    bm.to_mesh(mm)
    bm.free()
    manga_prop = bpy.data.objects.new("Prop_MangaBook", mm)
    bpy.context.collection.objects.link(manga_prop)
    manga_prop.data.materials.append(mat_white)
    manga_prop.location = (0.0, -0.24, 0.96)
    manga_prop.rotation_euler = Euler((math.radians(-42), 0, 0))
    attach_to_pivot(manga_prop, chest_pv)

    # Plush Mint Star Pillow (toggled in Sleeping mode!)
    bm = bmesh.new()
    or_, ir_, pd = 0.24, 0.125, 0.072
    vf = bm.verts.new((0, -pd, 0))
    vb = bm.verts.new((0,  pd, 0))
    ring_m = []
    ring_mb = []
    ring_o = []
    for k in range(10):
        ang = k * (math.tau / 10.0)
        r = or_ if k % 2 == 0 else ir_
        ring_m.append(bm.verts.new((math.sin(ang) * r * 0.62, -pd * 0.68, math.cos(ang) * r * 0.62)))
        ring_mb.append(bm.verts.new((math.sin(ang) * r * 0.62,  pd * 0.68, math.cos(ang) * r * 0.62)))
        ring_o.append(bm.verts.new((math.sin(ang) * r, 0, math.cos(ang) * r)))
    for k in range(10):
        kn = (k + 1) % 10
        bm.faces.new((ring_m[k], ring_m[kn], vf))
        bm.faces.new((ring_o[k], ring_o[kn], ring_m[kn], ring_m[k]))
        bm.faces.new((ring_mb[k], ring_mb[kn], ring_o[kn], ring_o[k]))
        bm.faces.new((ring_mb[kn], ring_mb[k], vb))
    # Smooth pillow puff
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    pm = bpy.data.meshes.new("Prop_SleepPillow")
    bm.to_mesh(pm)
    bm.free()
    pillow_prop = bpy.data.objects.new("Prop_SleepPillow", pm)
    bpy.context.collection.objects.link(pillow_prop)
    pillow_prop.data.materials.append(mat_pajama_mint)
    apply_subsurf(pillow_prop, levels=2)
    pillow_prop.location = (0.0, -0.17, 0.94)
    pillow_prop.scale = (0.95, 0.78, 0.95)
    attach_to_pivot(pillow_prop, chest_pv)

    # Set default visible outfit = hoodie (hide others & props in default GLB view)
    def set_visible_outfit(active_id, show_manga=False, show_pillow=False):
        for oid, objs in outfit_objs.items():
            vis = (oid == active_id)
            for o in objs:
                o.hide_render = not vis
                o.hide_viewport = not vis
        manga_prop.hide_render = not show_manga
        manga_prop.hide_viewport = not show_manga
        pillow_prop.hide_render = not show_pillow
        pillow_prop.hide_viewport = not show_pillow

    set_visible_outfit("hoodie")

    # ── Export Clean Binary GLB (ALL 5 outfits + props + rig pivots included!) ──
    # Temporarily make everything visible so glTF exporter includes every outfit mesh!
    for oid, objs in outfit_objs.items():
        for o in objs:
            o.hide_viewport = False
            o.hide_render = False
    manga_prop.hide_viewport = False
    pillow_prop.hide_viewport = False

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_yup=True,
        export_apply=False,
    )
    print(f"Exported GLB: {OUT_GLB} ({os.path.getsize(OUT_GLB) // 1024} KB)")

    # ── Render 4 Studio Showcase Composites via Blender Cycles CPU ─────
    render_showcases(outfit_objs, manga_prop, pillow_prop, face_obj, head_pv, torso_pv, chest_pv, leg_pivots, arm_pivots, set_visible_outfit, mat_face)


def setup_studio_cycles():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False  # VM Blender build lacks OpenImageDenoiser
    scene.cycles.samples = 24
    scene.render.resolution_x = 420
    scene.render.resolution_y = 560
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"

    # Soft studio warm-slate background
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.045, 0.048, 0.072, 1.0)
    bg.inputs["Strength"].default_value = 1.15

    # 3-point soft balanced anime lighting (no blowout on fair skin or eyes!)
    lights = [
        ("Key", (2.2, -2.8, 2.5), 145.0, (1.0, 0.96, 0.93), 1.8),
        ("Fill", (-2.6, -1.8, 1.7), 68.0, (0.88, 0.92, 1.0), 2.4),
        ("Rim", (0.2, 2.8, 2.2), 115.0, (0.90, 0.95, 1.0), 1.6),
    ]
    for lname, loc, energy, col, size in lights:
        ld = bpy.data.lights.new(lname, type="AREA")
        ld.energy = energy
        ld.color = col
        ld.size = size
        lo = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        direction = Vector((0, 0, 0.85)) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Camera
    cd = bpy.data.cameras.new("Cam")
    cd.lens = 58
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


def set_camera_angle(cam, yaw_deg, dist=3.25, target_z=0.80):
    rad = math.radians(yaw_deg)
    loc = Vector((math.sin(rad) * dist, -math.cos(rad) * dist, target_z + 0.14))
    cam.location = loc
    d = Vector((0, 0, target_z)) - loc
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def stitch_strip(paths, out_no_ext):
    try:
        from PIL import Image
    except ImportError:
        import json
        manifest = out_no_ext + ".frames.json"
        with open(manifest, "w") as f:
            json.dump(paths, f)
        print(f"Queued stitch manifest: {manifest}")
        return
    imgs = [Image.open(p).convert("RGB") for p in paths]
    w = sum(i.width for i in imgs)
    h = max(i.height for i in imgs)
    canvas = Image.new("RGB", (w, h), (20, 22, 32))
    x = 0
    for im in imgs:
        canvas.paste(im, (x, 0))
        x += im.width
    canvas.save(f"{out_no_ext}.png", optimize=True)
    canvas.save(f"{out_no_ext}.webp", "WEBP", quality=88, method=6)
    print(f"Rendered strip: {out_no_ext}.webp ({canvas.size})")


def render_showcases(outfit_objs, manga_prop, pillow_prop, face_obj, head_pv, torso_pv, chest_pv, leg_pivots, arm_pivots, set_visible_outfit, mat_face):
    scene, cam = setup_studio_cycles()
    tmp_dir = "/tmp/hekomi_renders"
    os.makedirs(tmp_dir, exist_ok=True)
    angles = [("front", 0), ("threeq", 38), ("side", 90), ("back", 180)]

    # 1. TEXTURED (hoodie wrapped with real multi-view sprites!)
    set_visible_outfit("hoodie")
    t_paths = []
    for lbl, yaw in angles:
        set_camera_angle(cam, yaw)
        p = os.path.join(tmp_dir, f"tex_{lbl}.png")
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        t_paths.append(p)
    stitch_strip(t_paths, os.path.join(RENDERS_DIR, "textured-turnaround"))

    # Save original materials
    orig_mats = {}
    for o in bpy.data.objects:
        if o.type == "MESH" and len(o.data.materials) > 0:
            orig_mats[o.name] = [m for m in o.data.materials]

    # 2. CLAY (warm matte studio sculpting clay — BASE anatomy so user sees full limbs/torso/hands!)
    clay_mat = make_mat("Mat_Clay", (0.86, 0.82, 0.78, 1.0), roughness=0.76, specular=0.14)
    set_visible_outfit("none")  # Pure anatomy base!
    face_obj.hide_render = True
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.data.materials.clear()
            o.data.materials.append(clay_mat)
    c_paths = []
    for lbl, yaw in angles:
        set_camera_angle(cam, yaw)
        p = os.path.join(tmp_dir, f"clay_{lbl}.png")
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        c_paths.append(p)
    stitch_strip(c_paths, os.path.join(RENDERS_DIR, "clay-turnaround"))

    # 3. WIREFRAME (clean quad topology wireframe lines over matte dark-slate clay!)
    wire_mat = bpy.data.materials.new("Mat_WireOverlay")
    wire_mat.use_nodes = True
    nt = wire_mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    base_bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    base_bsdf.inputs["Base Color"].default_value = (0.14, 0.16, 0.24, 1.0)
    base_bsdf.inputs["Roughness"].default_value = 0.80
    wire_emit = nt.nodes.new("ShaderNodeEmission")
    wire_emit.inputs["Color"].default_value = (0.36, 0.84, 0.72, 1.0)
    wire_emit.inputs["Strength"].default_value = 1.15
    wf = nt.nodes.new("ShaderNodeWireframe")
    wf.use_pixel_size = True
    wf.inputs["Size"].default_value = 1.1
    nt.links.new(wf.outputs["Fac"], mix.inputs["Fac"])
    nt.links.new(base_bsdf.outputs["BSDF"], mix.inputs[1])
    nt.links.new(wire_emit.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out_n.inputs["Surface"])

    set_visible_outfit("none")
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.data.materials.clear()
            o.data.materials.append(wire_mat)
    w_paths = []
    for lbl, yaw in angles:
        set_camera_angle(cam, yaw)
        p = os.path.join(tmp_dir, f"wire_{lbl}.png")
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        w_paths.append(p)
    stitch_strip(w_paths, os.path.join(RENDERS_DIR, "wireframe-turnaround"))

    # Restore original materials & face for outfit lineup + sleeping render!
    face_obj.hide_render = False
    for o in bpy.data.objects:
        if o.name in orig_mats:
            o.data.materials.clear()
            for m in orig_mats[o.name]:
                o.data.materials.append(m)

    # 4. OUTFITS + SLEEPING LINEUP (School, Date, Cyber, Pajama Sleeping w/ pillow!)
    o_paths = []
    for oid, yaw in [("school", 18), ("date", -18), ("cyber", 22)]:
        set_visible_outfit(oid)
        set_camera_angle(cam, yaw)
        p = os.path.join(tmp_dir, f"outfit_{oid}.png")
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        o_paths.append(p)

    # Sleeping pajama pose with closed eyelashes + pillow!
    set_visible_outfit("pajama", show_pillow=True)
    sleep_img = bpy.data.images.load(os.path.join(SPRITES_DIR, "face-decal-sleep.png"))
    for node in mat_face.node_tree.nodes:
        if node.type == "TEX_IMAGE":
            node.image = sleep_img
    head_pv.rotation_euler = Euler((math.radians(16), math.radians(-10), math.radians(8)))
    for sgn, sn in ((1, "L"), (-1, "R")):
        arm_pivots[sn][0].rotation_euler = Euler((math.radians(-52), 0, math.radians(-sgn * 28)))
        arm_pivots[sn][1].rotation_euler = Euler((math.radians(-42), 0, 0))
    set_camera_angle(cam, 26)
    p = os.path.join(tmp_dir, "outfit_sleep.png")
    scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    o_paths.append(p)
    stitch_strip(o_paths, os.path.join(RENDERS_DIR, "outfits-and-sleep"))


if __name__ == "__main__":
    build_scene()
