#!/usr/bin/env python3
"""
Blender 4.0 Headless Script: Sculpts, UV-unwraps, rigs (hierarchical animated pivots),
and exports Hekomi-chan as a lightweight cel-shaded anime 3D GLB model.

Run via:
  blender --background --python scripts/build-hekomi-blender.py
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler

OUT_DIR = "/home/antigravity/Siharu/Hekomi/public/hekomi-chan"
OUT_GLB = os.path.join(OUT_DIR, "hekomi-3d.glb")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.72, tex_path=None, alpha_blend=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.15

    if tex_path and os.path.exists(tex_path):
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(tex_path)
        tex_node.image = img
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_blend:
            nt.links.new(tex_node.outputs["Alpha"], bsdf.inputs["Alpha"])
            mat.blend_method = "BLEND"
    return mat


def make_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if parent:
        obj.parent = parent
    return obj


def shade_smooth(obj):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def add_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), segs=28, rings=20, mat=None, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_curved_strand(name, points, radii, mat, parent=None, bevel_res=5):
    """Build a smooth tapered 3D anime hair strand along a NURBS curve."""
    curve_data = bpy.data.curves.new(name=f"{name}_curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 8
    curve_data.bevel_depth = 0.055
    curve_data.bevel_resolution = bevel_res
    curve_data.use_fill_caps = True

    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, (pt, rad) in enumerate(zip(points, radii)):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
        spline.points[i].radius = rad

    curve_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(curve_obj)
    bpy.context.view_layer.objects.active = curve_obj
    curve_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.active_object
    mesh_obj.name = name

    # Simple vertical UV projection for hair sheen gradient
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    uv_layer = bm.loops.layers.uv.verify()
    zs = [v.co.z for v in bm.verts]
    zmin, zmax = (min(zs), max(zs)) if zs else (0.0, 1.0)
    zspan = max(0.001, zmax - zmin)
    for f in bm.faces:
        for loop in f.loops:
            v = loop.vert.co
            u = (math.atan2(v.x, -v.y) / (2 * math.pi)) + 0.5
            vv = 1.0 - (v.z - zmin) / zspan
            loop[uv_layer].uv = (u, vv)
    bm.to_mesh(mesh_obj.data)
    bm.free()

    if mat:
        mesh_obj.data.materials.append(mat)
    shade_smooth(mesh_obj)
    if parent:
        mesh_obj.parent = parent
    return mesh_obj


def build_anime_head(parent, mat_skin, mat_face):
    """Sculpt a soft Nendoroid/VTuber anime chibi head + curved UV faceplate."""
    # Head centered at local (0, 0, 0.34) above NeckPivot
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=24, radius=0.33, location=(0, 0, 0.33))
    head = bpy.context.active_object
    head.name = "HeadMesh"

    # Sculpt subtle anime cheeks, tapered chin, and slightly flatter front face (-Y in Blender = +Z front in glTF)
    bm = bmesh.new()
    bm.from_mesh(head.data)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Slightly wider chibi head
        x *= 1.06
        y *= 0.98
        # Taper lower chin gently into cute anime jawline
        if z < 0.0:
            t = min(1.0, abs(z) / 0.33)
            chin_taper = 1.0 - 0.24 * (t ** 1.7)
            x *= chin_taper
            y *= (1.0 - 0.14 * (t ** 1.5))
            # Soft cheek fullness at z ~ -0.09
            cheek = math.exp(-((z + 0.09) / 0.10) ** 2) * (1.0 - abs(x) / 0.4)
            y -= 0.012 * cheek
        # Slightly flatten front face (-Y) for ultra-clean anime face shading
        if y < -0.18:
            y = -0.18 + (y + 0.18) * 0.86
        v.co = Vector((x, y, z))
    bm.to_mesh(head.data)
    bm.free()

    head.data.materials.append(mat_skin)
    shade_smooth(head)
    head.parent = parent

    # Cute subtle ears on sides
    for side, tag in ((-1, "L"), (1, "R")):
        add_sphere(
            f"Ear_{tag}",
            radius=0.055,
            loc=(side * 0.335, 0.02, 0.30),
            scale=(0.55, 0.85, 1.15),
            segs=14,
            rings=10,
            mat=mat_skin,
            parent=parent,
        )

    # Conformed curved UV Faceplate hugging the front of the sculpted head
    # Built by duplicating front-facing polygons of the head and pushing out by 0.006 along normal
    face_mesh = bpy.data.meshes.new("FaceMeshData")
    face_obj = bpy.data.objects.new("FaceMesh", face_mesh)
    bpy.context.collection.objects.link(face_obj)
    face_obj.location = (0, 0, 0.33)

    bm_src = bmesh.new()
    bm_src.from_mesh(head.data)
    bm_src.verts.ensure_lookup_table()

    # Keep front face region (-Y facing, generous oval for big expressive anime eyes + blush + smile)
    bm_face = bmesh.new()
    vert_map = {}
    for f in bm_src.faces:
        c = f.calc_center_median()
        if c.y < -0.10 and abs(c.x) < 0.29 and -0.27 < c.z < 0.22:
            new_verts = []
            for v in f.verts:
                if v.index not in vert_map:
                    pushed = v.co + v.normal * 0.008
                    vert_map[v.index] = bm_face.verts.new(pushed)
                new_verts.append(vert_map[v.index])
            try:
                bm_face.faces.new(new_verts)
            except ValueError:
                pass
    bm_src.free()

    # Exact Nendoroid/VTuber anime face UV projection (v=1 top of PNG, v=0 bottom of PNG):
    # Eyes (v=0.505) -> co.z = -0.052, Blush (v=0.375) -> co.z = -0.14, Mouth (v=0.275) -> co.z = -0.208
    # Eye centers (u=0.344, 0.656) -> co.x = ±0.112, each eye 0.125 wide x 0.136 tall!
    uv_layer = bm_face.loops.layers.uv.verify()
    for f in bm_face.faces:
        for loop in f.loops:
            co = loop.vert.co
            u = (co.x / 0.72) + 0.5
            v = ((co.z + 0.055) / 0.68) + 0.5
            loop[uv_layer].uv = (u, v)

    bm_face.to_mesh(face_mesh)
    bm_face.free()

    face_obj.data.materials.append(mat_face)
    shade_smooth(face_obj)
    face_obj.parent = parent
    return head, face_obj


def build_anime_hair(head_pivot, mat_hair, mat_mint, mat_crimson, mat_cyber_dark):
    """Build rich 3D sculpted anime bangs, cheek side-locks, layered back hair, ahoge, star clip, and outfit head accessories."""
    # Main hair crown dome (slightly larger than head, shifted slightly back + up)
    crown = add_sphere(
        "HairCrown",
        radius=0.355,
        loc=(0, 0.025, 0.355),
        scale=(1.08, 1.04, 1.03),
        segs=30,
        rings=20,
        mat=mat_hair,
        parent=head_pivot,
    )
    # Trim lower front of crown so it frames the face rather than covering eyes
    bm = bmesh.new()
    bm.from_mesh(crown.data)
    to_del = [f for f in bm.faces if f.calc_center_median().y < -0.10 and f.calc_center_median().z < 0.14]
    bmesh.ops.delete(bm, geom=to_del, context="FACES")
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for loop in f.loops:
            v = loop.vert.co
            loop[uv_layer].uv = ((math.atan2(v.x, -v.y) / (2 * math.pi)) + 0.5, 1.0 - (v.z + 0.38) / 0.76)
    bm.to_mesh(crown.data)
    bm.free()

    # 7 Sculpted curved front bangs (framing forehead cleanly right above her big anime eyes)
    bang_specs = [
        # (x_top, x_mid, x_tip, z_tip, y_front, width_scale)
        (-0.25, -0.27, -0.24, 0.30, -0.325, 0.95),
        (-0.16, -0.18, -0.15, 0.34, -0.355, 1.02),
        (-0.07, -0.09, -0.06, 0.36, -0.370, 1.08),
        (0.02, 0.01, 0.03, 0.35, -0.374, 1.08),
        (0.11, 0.12, 0.10, 0.34, -0.358, 1.02),
        (0.19, 0.21, 0.18, 0.32, -0.340, 0.95),
        (0.26, 0.28, 0.25, 0.29, -0.305, 0.90),
    ]
    for i, (xt, xm, xb, ztip, yf, ws) in enumerate(bang_specs):
        pts = [
            (xt * 0.72, -0.06, 0.67),
            (xm * 0.94, yf * 0.85, 0.56),
            (xm, yf, 0.47),
            (xb, yf * 0.98, ztip),
        ]
        rads = [0.65 * ws, 1.15 * ws, 0.85 * ws, 0.16 * ws]
        add_curved_strand(f"HairBang_{i}", pts, rads, mat_hair, parent=head_pivot)

    # Twin long cheek framing side-locks (signature Hekomi-chan silhouette)
    for side, tag in ((-1, "L"), (1, "R")):
        pts = [
            (side * 0.24, -0.04, 0.62),
            (side * 0.34, -0.18, 0.45),
            (side * 0.33, -0.22, 0.24),
            (side * 0.27, -0.21, 0.04),
            (side * 0.21, -0.17, -0.10),
        ]
        rads = [0.9, 1.35, 1.15, 0.72, 0.18]
        add_curved_strand(f"HairSideLock_{tag}", pts, rads, mat_hair, parent=head_pivot)

    # Layered flowing back hair (9 curved strands forming a cozy anime bob/long back canopy)
    for i in range(9):
        t = (i / 8.0) * 2.0 - 1.0  # -1..1
        ang = t * 1.18
        r_top = 0.28
        r_mid = 0.40
        r_low = 0.44
        r_tip = 0.38
        pts = [
            (math.sin(ang) * r_top, math.cos(ang) * r_top + 0.04, 0.62),
            (math.sin(ang) * r_mid, math.cos(ang) * r_mid + 0.04, 0.36),
            (math.sin(ang) * r_low, math.cos(ang) * r_low + 0.05, 0.08),
            (math.sin(ang) * r_tip, math.cos(ang) * r_tip + 0.04, -0.18 - (1.0 - abs(t)) * 0.08),
        ]
        rads = [1.2, 1.85, 1.55, 0.32]
        add_curved_strand(f"HairBack_{i}", pts, rads, mat_hair, parent=head_pivot)

    # Signature springy 3D Ahoge on its own physics pivot!
    ahoge_pivot = make_empty("AhogePivot", loc=(0.0, 0.0, 0.68), parent=head_pivot)
    add_curved_strand(
        "AhogeMesh",
        [
            (0.0, 0.0, 0.0),
            (0.03, -0.02, 0.09),
            (0.09, -0.05, 0.17),
            (0.15, -0.07, 0.13),
        ],
        [0.42, 0.56, 0.44, 0.10],
        mat_hair,
        parent=ahoge_pivot,
    )

    # Signature 3D Mint 4-Point Star Hairpin on left bangs
    star_bm = bmesh.new()
    r_out, r_in, thick = 0.068, 0.024, 0.018
    front_v = []
    back_v = []
    for k in range(8):
        a = k * (math.pi / 4.0)
        r = r_out if k % 2 == 0 else r_in
        front_v.append(star_bm.verts.new((math.cos(a) * r, -thick, math.sin(a) * r)))
        back_v.append(star_bm.verts.new((math.cos(a) * r, thick, math.sin(a) * r)))
    star_bm.faces.new(front_v)
    star_bm.faces.new(list(reversed(back_v)))
    for k in range(8):
        kn = (k + 1) % 8
        star_bm.faces.new([front_v[k], front_v[kn], back_v[kn], back_v[k]])
    star_mesh = bpy.data.meshes.new("StarClipData")
    star_bm.to_mesh(star_mesh)
    star_bm.free()
    star_obj = bpy.data.objects.new("StarClip", star_mesh)
    bpy.context.collection.objects.link(star_obj)
    star_obj.location = (0.185, -0.345, 0.47)
    star_obj.rotation_euler = Euler((0.18, 0.0, -0.48), "XYZ")
    star_obj.data.materials.append(mat_mint)
    star_obj.parent = head_pivot

    # Outfit Accessory 1: After-School Sailor Side Ponytail + Crimson Ribbon
    school_acc = make_empty("OutfitAcc_school", loc=(0, 0, 0), parent=head_pivot)
    add_curved_strand(
        "SailorPonytail",
        [
            (0.28, 0.14, 0.52),
            (0.42, 0.18, 0.38),
            (0.47, 0.20, 0.16),
            (0.42, 0.18, -0.06),
        ],
        [0.85, 1.45, 1.25, 0.25],
        mat_hair,
        parent=school_acc,
    )
    add_sphere("SailorRibbonKnot", 0.048, loc=(0.30, 0.14, 0.52), scale=(1.1, 0.8, 1.0), mat=mat_crimson, parent=school_acc)
    add_sphere("SailorRibbonLoopL", 0.065, loc=(0.26, 0.19, 0.55), scale=(1.2, 0.45, 0.7), mat=mat_crimson, parent=school_acc)
    add_sphere("SailorRibbonLoopR", 0.065, loc=(0.35, 0.10, 0.55), scale=(1.2, 0.45, 0.7), mat=mat_crimson, parent=school_acc)

    # Outfit Accessory 2: Midnight Cyber Studio Headphones with Mint Glow Rings
    cyber_acc = make_empty("OutfitAcc_cyber", loc=(0, 0, 0), parent=head_pivot)
    # Arch band over crown
    band_pts = []
    for i in range(13):
        a = math.pi * (i / 12.0)
        band_pts.append((math.cos(a) * 0.395, 0.0, 0.34 + math.sin(a) * 0.385))
    add_curved_strand("HeadphoneBand", band_pts, [0.52] * len(band_pts), mat_cyber_dark, parent=cyber_acc)
    for side, tag in ((-1, "L"), (1, "R")):
        add_sphere(f"HeadphoneCup_{tag}", 0.115, loc=(side * 0.385, 0.0, 0.33), scale=(0.58, 1.05, 1.15), mat=mat_cyber_dark, parent=cyber_acc)
        add_sphere(f"HeadphoneGlow_{tag}", 0.082, loc=(side * 0.435, 0.0, 0.33), scale=(0.24, 0.95, 1.05), mat=mat_mint, parent=cyber_acc)


def build_torso_and_limbs(root_pivot, mats):
    """Build articulated torso with wrapped 2D outfit UV, pleated skirt, cozy sleeves, legs, sneakers, and 3D props."""
    hips = make_empty("HipsPivot", loc=(0, 0, 0.58), parent=root_pivot)
    torso = make_empty("TorsoPivot", loc=(0, 0, 0.06), parent=hips)

    # Sculpted oversized hoodie/blouse torso (cylindrical UV projection for clean 2D fabric wrapping)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.22, depth=0.46, location=(0, 0, 0.23))
    body = bpy.context.active_object
    body.name = "TorsoMesh"
    bm = bmesh.new()
    bm.from_mesh(body.data)
    # Subdivide vertically for smooth bell silhouette
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.1], cuts=5, use_grid_fill=False)
    for v in bm.verts:
        t = max(0.0, min(1.0, (v.co.z + 0.23) / 0.46))  # 0 at bottom, 1 at shoulders
        # Cozy A-line oversized anime hoodie silhouette
        rad_scale = 1.18 - 0.36 * (t ** 1.25)
        if t > 0.88:
            rad_scale *= 0.78  # soft rounded shoulder slope
        v.co.x *= rad_scale * 1.08
        v.co.y *= rad_scale * 0.86
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for loop in f.loops:
            v = loop.vert.co
            # Center U = 0.5 straight on front (-Y); v=0 at collar top, v=1 at hem bottom
            ang = math.atan2(v.x, -v.y)  # 0 at front (-Y)
            u = (ang / (2 * math.pi)) + 0.5
            vv = max(0.0, min(1.0, (v.z + 0.23) / 0.46))
            loop[uv_layer].uv = (u, vv)
    bm.to_mesh(body.data)
    bm.free()
    body.data.materials.append(mats["outfit"])
    shade_smooth(body)
    body.parent = torso

    # Cozy 3D Hoodie Collar/Hood (shown on hoodie outfit)
    hood_acc = make_empty("OutfitCollar_hoodie", loc=(0, 0, 0.44), parent=torso)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.068, major_segments=28, minor_segments=14, location=(0, 0.03, 0.0))
    hood = bpy.context.active_object
    hood.name = "HoodCowl"
    hood.scale = (1.15, 1.05, 0.78)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    hood.data.materials.append(mats["hoodie_solid"])
    shade_smooth(hood)
    hood.parent = hood_acc

    # Sailor Collar Bow accent (shown on school outfit)
    school_col = make_empty("OutfitCollar_school", loc=(0, -0.18, 0.34), parent=torso)
    add_sphere("SailorBowKnot", 0.042, loc=(0, 0, 0), mat=mats["crimson"], parent=school_col)
    add_sphere("SailorBowL", 0.065, loc=(-0.055, -0.01, 0.01), scale=(1.1, 0.5, 0.75), mat=mats["crimson"], parent=school_col)
    add_sphere("SailorBowR", 0.065, loc=(0.055, -0.01, 0.01), scale=(1.1, 0.5, 0.75), mat=mats["crimson"], parent=school_col)

    # Neck cylinder
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.064, depth=0.14, location=(0, 0, 0.49))
    neck = bpy.context.active_object
    neck.name = "NeckMesh"
    neck.data.materials.append(mats["skin"])
    shade_smooth(neck)
    neck.parent = torso

    # Pleated 3D Anime Skirt (16 crisp pleats!)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.22, depth=0.26, location=(0, 0, -0.06))
    skirt = bpy.context.active_object
    skirt.name = "SkirtMesh"
    bm = bmesh.new()
    bm.from_mesh(skirt.data)
    for v in bm.verts:
        t = (v.co.z + 0.13) / 0.26  # 0 bottom hem, 1 waist
        ang = math.atan2(v.co.y, v.co.x)
        pleat = 1.0 + (0.08 * (1.0 - t)) * math.sin(ang * 16.0)
        flare = 1.24 - 0.32 * t
        v.co.x *= flare * pleat * 1.04
        v.co.y *= flare * pleat * 0.90
    bm.to_mesh(skirt.data)
    bm.free()
    skirt.data.materials.append(mats["skirt"])
    shade_smooth(skirt)
    skirt.parent = hips

    # Articulated Arms (oversized cozy sleeves + cute chibi hands)
    for side, tag in ((-1, "L"), (1, "R")):
        arm_pivot = make_empty(f"Arm{tag}Pivot", loc=(side * 0.23, 0.0, 0.39), parent=torso)
        # Shoulder round cap
        add_sphere(f"Shoulder_{tag}", 0.088, loc=(0, 0, 0), mat=mats["sleeve"], parent=arm_pivot)
        # Sleeve cone
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.078, depth=0.34, location=(side * 0.03, 0, -0.17))
        sleeve = bpy.context.active_object
        sleeve.name = f"Sleeve_{tag}"
        bm = bmesh.new()
        bm.from_mesh(sleeve.data)
        for v in bm.verts:
            t = (v.co.z + 0.17) / 0.34  # 0 wrist cuff, 1 shoulder
            s = 1.15 - 0.22 * t
            v.co.x *= s
            v.co.y *= s
        bm.to_mesh(sleeve.data)
        bm.free()
        sleeve.data.materials.append(mats["sleeve"])
        shade_smooth(sleeve)
        sleeve.parent = arm_pivot
        # Cute rounded chibi hand
        add_sphere(f"Hand_{tag}", 0.056, loc=(side * 0.035, -0.01, -0.36), scale=(0.95, 0.85, 1.12), mat=mats["skin"], parent=arm_pivot)

    # Articulated Legs (thighs, knee-high socks, cute anime sneakers with white soles!)
    for side, tag in ((-1, "L"), (1, "R")):
        leg_pivot = make_empty(f"Leg{tag}Pivot", loc=(side * 0.105, 0.0, -0.12), parent=hips)
        # Upper thigh (skin)
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.068, depth=0.22, location=(0, 0, -0.10))
        thigh = bpy.context.active_object
        thigh.name = f"Thigh_{tag}"
        thigh.data.materials.append(mats["skin"])
        shade_smooth(thigh)
        thigh.parent = leg_pivot

        # Knee-high sock
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.062, depth=0.26, location=(0, 0, -0.31))
        sock = bpy.context.active_object
        sock.name = f"Sock_{tag}"
        sock.data.materials.append(mats["sock"])
        shade_smooth(sock)
        sock.parent = leg_pivot

        # Sneaker body
        add_sphere(
            f"Shoe_{tag}",
            radius=0.088,
            loc=(0, -0.035, -0.43),
            scale=(0.82, 1.38, 0.65),
            segs=18,
            rings=12,
            mat=mats["shoe"],
            parent=leg_pivot,
        )
        # Crisp white sneaker sole
        add_sphere(
            f"ShoeSole_{tag}",
            radius=0.090,
            loc=(0, -0.035, -0.46),
            scale=(0.85, 1.42, 0.28),
            segs=18,
            rings=10,
            mat=mats["sole"],
            parent=leg_pivot,
        )

    # 3D Open Manga Book Prop (UV-mapped with manga pages!)
    prop_manga = make_empty("PropManga", loc=(0, -0.34, 0.20), parent=torso)
    # Book covers (mint)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.015, 0))
    cover = bpy.context.active_object
    cover.name = "MangaCover"
    cover.scale = (0.34, 0.016, 0.24)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cover.data.materials.append(mats["mint"])
    cover.parent = prop_manga

    # Manga pages plane facing her & viewer
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0.004, 0), rotation=(math.pi / 2, 0, 0))
    pages = bpy.context.active_object
    pages.name = "MangaPages"
    pages.scale = (0.32, 0.22, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    pages.data.materials.append(mats["manga"])
    pages.parent = prop_manga

    # 3D Cozy Lavender Pillow Prop (shown during nap)
    prop_pillow = make_empty("PropPillow", loc=(0, 0.14, 0.10), parent=root_pivot)
    add_sphere("PillowMesh", radius=0.38, loc=(0, 0, 0), scale=(1.35, 0.95, 0.42), segs=24, rings=14, mat=mats["pillow"], parent=prop_pillow)

    return hips, torso


def build_hekomi():
    clear_scene()

    mats = {
        "skin": make_mat("SkinMat", (0.996, 0.898, 0.835, 1.0), roughness=0.78),
        "face": make_mat("FaceMat", (1, 1, 1, 1), roughness=0.65, tex_path=os.path.join(OUT_DIR, "tex-face-idle.png"), alpha_blend=True),
        "hair": make_mat("HairMat", (0.34, 0.30, 0.52, 1.0), roughness=0.52, tex_path=os.path.join(OUT_DIR, "tex-hair.png")),
        "outfit": make_mat("OutfitMat", (1, 1, 1, 1), roughness=0.75, tex_path=os.path.join(OUT_DIR, "tex-outfit-hoodie.png")),
        "hoodie_solid": make_mat("HoodieSolidMat", (0.62, 0.83, 0.74, 1.0), roughness=0.78),
        "sleeve": make_mat("SleeveMat", (0.62, 0.83, 0.74, 1.0), roughness=0.78),
        "skirt": make_mat("SkirtMat", (0.19, 0.21, 0.29, 1.0), roughness=0.72),
        "sock": make_mat("SockMat", (0.20, 0.20, 0.28, 1.0), roughness=0.80),
        "shoe": make_mat("ShoeMat", (0.33, 0.29, 0.48, 1.0), roughness=0.62),
        "sole": make_mat("SoleMat", (0.95, 0.95, 0.96, 1.0), roughness=0.68),
        "mint": make_mat("MintAccentMat", (0.45, 0.83, 0.66, 1.0), roughness=0.35),
        "crimson": make_mat("CrimsonMat", (0.84, 0.21, 0.30, 1.0), roughness=0.52),
        "cyber_dark": make_mat("CyberDarkMat", (0.14, 0.16, 0.22, 1.0), roughness=0.38),
        "manga": make_mat("MangaMat", (1, 1, 1, 1), roughness=0.82, tex_path=os.path.join(OUT_DIR, "tex-manga.png")),
        "pillow": make_mat("PillowMat", (0.82, 0.78, 0.96, 1.0), roughness=0.85),
    }

    root = make_empty("HekomiRoot", loc=(0, 0, 0))
    hips, torso = build_torso_and_limbs(root, mats)
    neck_pivot = make_empty("NeckPivot", loc=(0, 0, 0.45), parent=torso)
    head_pivot = make_empty("HeadPivot", loc=(0, 0, 0.03), parent=neck_pivot)

    build_anime_head(head_pivot, mats["skin"], mats["face"])
    build_anime_hair(head_pivot, mats["hair"], mats["mint"], mats["crimson"], mats["cyber_dark"])

    # Export clean compact GLB (glTF 2.0 binary with Y-up standard for Three.js)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    print(f"Exported Blender 3D Hekomi-chan GLB -> {OUT_GLB} ({os.path.getsize(OUT_GLB):,} bytes)")


if __name__ == "__main__":
    build_hekomi()
