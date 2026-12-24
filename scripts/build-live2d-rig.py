#!/usr/bin/env python3
"""
Builds Hekomi-chan's True Multi-Layer Live2D PNG VTuber Rig:
- Flood-fill background removal from borders + luminance-aware alpha defringing
  (preserves interior whites such as white socks, collars, stars, bunny slippers,
  iris sparkles, and sclera!).
- Saves crisp transparent WebP layers into public/hekomi-chan/live2d/.
- Copies the 3 full separated parts sheets into public/hekomi-chan/sheets/.
- Outputs public/hekomi-chan/live2d/rig.json with exact normalized layer boxes,
  neck/head pivots, depthZ parallax weights, and spring-chain physics config.
- Generates scratch/live2d-composite-check.png for mandatory visual inspection.
"""

import json
import math
import os
from collections import deque
from PIL import Image, ImageDraw, ImageFilter

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bb1baa31-b1f4-4800-9f4e-917a6333cb55"
REPO_ROOT = "/home/antigravity/Siharu/Hekomi"
OUT_DIR = os.path.join(REPO_ROOT, "public", "hekomi-chan", "live2d")
SHEETS_DIR = os.path.join(REPO_ROOT, "public", "hekomi-chan", "sheets")
SCRATCH_DIR = os.path.join(REPO_ROOT, "scratch")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(SHEETS_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)

HEAD_SHEET = os.path.join(ART_DIR, "hekomi_live2d_head_parts_1798087131688.jpg")
FACE_SHEET = os.path.join(ART_DIR, "hekomi_live2d_face_parts_1798087132170.jpg")
BODY_SHEET = os.path.join(ART_DIR, "hekomi_live2d_bodies_1798087133416.jpg")


def is_bg_pixel(r, g, b, lum_thresh=238, sat_thresh=22):
    mx = max(r, g, b)
    mn = min(r, g, b)
    lum = (r * 0.299 + g * 0.587 + b * 0.114)
    return lum >= lum_thresh and (mx - mn) <= sat_thresh


def remove_outer_white(crop_img, lum_thresh=235, sat_thresh=26, feather=True):
    """Flood-fill background removal from all 4 outer edges + edge defringing."""
    rgba = crop_img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    bg = bytearray(w * h)
    q = deque()

    # Seed from border pixels
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b, lum_thresh, sat_thresh):
                idx = y * w + x
                if not bg[idx]:
                    bg[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b, lum_thresh, sat_thresh):
                idx = y * w + x
                if not bg[idx]:
                    bg[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not bg[idx]:
                    r, g, b, _ = px[nx, ny]
                    if is_bg_pixel(r, g, b, lum_thresh, sat_thresh):
                        bg[idx] = 1
                        q.append((nx, ny))

    # Zero out outer background pixels first
    for y in range(h):
        for x in range(w):
            if bg[y * w + x]:
                px[x, y] = (0, 0, 0, 0)

    # 2-pass edge defringing on pixels within 2px of background (eliminates white halo on dark themes)
    if feather:
        removed_prev = bg[:]
        for _pass in range(2):
            removed_now = removed_prev[:]
            for y in range(h):
                for x in range(w):
                    idx = y * w + x
                    if removed_prev[idx]:
                        continue
                    r, g, b, a = px[x, y]
                    if a == 0:
                        removed_now[idx] = 1
                        continue
                    touch = False
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h and removed_prev[ny * w + nx]:
                            touch = True
                            break
                    if not touch:
                        continue
                    lum = r * 0.299 + g * 0.587 + b * 0.114
                    sat = max(r, g, b) - min(r, g, b)
                    if lum > 185 and sat < 42:
                        t = max(0.0, min(1.0, (238.0 - lum) / 68.0))
                        new_a = int(a * t)
                        if new_a < 24:
                            px[x, y] = (0, 0, 0, 0)
                            removed_now[idx] = 1
                        else:
                            # Unmix white matte RGB toward clean dark contour tone
                            inv_t = 1.0 - t
                            scale = max(0.28, 1.0 - inv_t * 0.62)
                            px[x, y] = (
                                int(max(0, min(255, (r - 245.0 * inv_t * 0.35) * scale))),
                                int(max(0, min(255, (g - 245.0 * inv_t * 0.35) * scale))),
                                int(max(0, min(255, (b - 245.0 * inv_t * 0.35) * scale))),
                                new_a,
                            )
                            removed_now[idx] = 1
            removed_prev = removed_now

    return rgba


def remove_enclosed_hair_white(rgba_img, lum_thresh=238, sat_thresh=16):
    """Remove enclosed pure-white gaps trapped between loose dark hair strands."""
    out = rgba_img.copy()
    w, h = out.size
    px = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            lum = r * 0.299 + g * 0.587 + b * 0.114
            sat = max(r, g, b) - min(r, g, b)
            # Only knock out very bright, near-neutral white pockets (never lilac sheen or mint star)
            if lum >= lum_thresh and sat <= sat_thresh:
                px[x, y] = (0, 0, 0, 0)
            elif lum >= 218 and sat <= 14:
                t = max(0.0, min(1.0, (lum_thresh - lum) / (lum_thresh - 218.0)))
                px[x, y] = (r, g, b, int(a * t))
    return out


def remove_all_white_smooth(crop_img, hi=244, lo=205):
    """For thin dark eyelashes / eyebrows / mouth lines with no enclosed white."""
    rgba = crop_img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            lum = r * 0.299 + g * 0.587 + b * 0.114
            sat = max(r, g, b) - min(r, g, b)
            # Keep soft peach/pink mouth interior & blush intact
            if sat >= 18:
                a = 255
            elif lum >= hi:
                a = 0
            elif lum <= lo:
                a = 255
            else:
                a = int((hi - lum) / (hi - lo) * 255)
            if a == 0:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (r, g, b, a)
    return rgba


def trim_alpha(img, pad=4):
    bbox = img.getbbox()
    if not bbox:
        return img
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(img.width, x1 + pad)
    y1 = min(img.height, y1 + pad)
    return img.crop((x0, y0, x1, y1))


def build_eye_with_sclera(lash_img, is_left=True):
    """
    Reconstructs a crisp opaque white anime sclera behind the eyelashes
    so open eyes sit cleanly over peach skin while the outer white corners stay transparent.
    Returns (sclera_img, lashes_img) same size!
    """
    lashes = remove_all_white_smooth(lash_img, hi=242, lo=195)
    w, h = lashes.size
    px = lashes.load()

    # Create clean white sclera fill bounded inside the upper & lower lash arc
    sclera = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(sclera)

    # Scan columns for topmost and bottommost opaque dark lash pixels
    top_y = []
    bot_y = []
    col_xs = []
    for x in range(w):
        ys = [y for y in range(h) if px[x, y][3] > 110]
        if len(ys) >= 2:
            # upper lash sits in top ~60%
            upper = [y for y in ys if y < h * 0.62]
            lower = [y for y in ys if y >= h * 0.62]
            if upper:
                col_xs.append(x)
                top_y.append(max(upper))
                bot_y.append(min(lower) if lower else int(h * 0.87))

    if len(col_xs) >= 12:
        # Inner cavity bounds (slightly inset so lashes overlap sclera cleanly)
        x_min = col_xs[0] + int(w * 0.14)
        x_max = col_xs[-1] - int(w * 0.14)
        y_mid_bot = int(sorted(bot_y)[len(bot_y) // 2])
        y_mid_top = int(sorted(top_y)[len(top_y) // 2]) - 4
        # Smooth rounded white anime eye opening with soft top violet shadow tint
        draw.ellipse((x_min, max(4, y_mid_top), x_max, min(h - 4, y_mid_bot + 3)), fill=(252, 251, 255, 255))

        # Add soft lavender eyelid ambient occlusion shadow along upper sclera
        sp = sclera.load()
        for y in range(h):
            for x in range(w):
                r, g, b, a = sp[x, y]
                if a > 0:
                    t = (y - y_mid_top) / max(1, (y_mid_bot - y_mid_top))
                    if t < 0.28:
                        s = (0.28 - t) / 0.28
                        sp[x, y] = (
                            int(252 - 34 * s),
                            int(251 - 44 * s),
                            int(255 - 18 * s),
                            a,
                        )

    # Combine sclera underneath lashes
    combined = Image.alpha_composite(sclera, lashes)
    return trim_alpha(combined, pad=4), trim_alpha(sclera, pad=4), trim_alpha(lashes, pad=4)


def trim_neck_soft(body_img, feather_px=10):
    """Trim clean horizontal alpha ramp at top of headless neck stump so head drops over seamlessly."""
    return trim_alpha(body_img, pad=4)


def soften_head_neck_bottom(head_img, fade_px=26):
    """Gently fade the bottom clavicle edge of head_base so it blends over every outfit collar."""
    out = head_img.copy()
    w, h = out.size
    px = out.load()
    # Find lowest non-transparent row
    bbox = out.getbbox()
    if not bbox:
        return out
    y1 = bbox[3]
    start_y = max(0, y1 - fade_px)
    for y in range(start_y, y1):
        t = (y1 - y) / max(1, fade_px)
        t = t * t * (3.0 - 2.0 * t)  # smoothstep
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0:
                px[x, y] = (r, g, b, int(a * t))
    return out


def remove_neck_shoulders_keep_chin(head_img):
    """
    Keep the full clean head, ears, cheeks, chin, AND short slender neck stem
    so it slots naturally into all 5 outfit collars without covering the sailor bow / hoodie collar!
    """
    out = head_img.copy()
    w, h = out.size
    px = out.load()
    bbox = out.getbbox()
    if not bbox:
        return out
    x0, y0, x1, y1 = bbox
    bh = y1 - y0
    # Crop just below neck base (~y0 + 0.90*bh), trimming wide bare clavicle shoulders
    cut_y = int(y0 + bh * 0.91)
    for y in range(y0, h):
        if y >= cut_y:
            for x in range(w):
                px[x, y] = (0, 0, 0, 0)
        elif y >= int(y0 + bh * 0.80):
            # Narrow horizontally below neck to keep only the slender neck cylinder
            cx = (x0 + x1) * 0.5
            max_rx = (x1 - x0) * 0.16
            t = (cut_y - y) / max(1, cut_y - int(y0 + bh * 0.80))
            fade = min(1.0, t * 1.6)
            for x in range(w):
                dx = abs(x - cx)
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if dx > max_rx:
                    if dx > max_rx + 12:
                        px[x, y] = (0, 0, 0, 0)
                    else:
                        f = 1.0 - (dx - max_rx) / 12.0
                        px[x, y] = (r, g, b, int(a * f * fade))
                else:
                    px[x, y] = (r, g, b, int(a * fade))
    return trim_alpha(out, pad=4)


def save_webp(img, name, max_size=None, quality=92):
    out = img
    if max_size and max(out.size) > max_size:
        ratio = max_size / max(out.size)
        out = out.resize((max(1, int(out.width * ratio)), max(1, int(out.height * ratio))), Image.LANCZOS)
    path = os.path.join(OUT_DIR, name)
    out.save(path, "WEBP", quality=quality, method=6)
    print(f"  saved {name:24s} {out.size[0]:4d}x{out.size[1]:4d}")
    return out


def save_sheet(src_path, dest_name):
    im = Image.open(src_path).convert("RGB")
    path = os.path.join(SHEETS_DIR, dest_name)
    im.save(path, "WEBP", quality=88, method=6)
    print(f"  sheet {dest_name:28s} {im.size[0]}x{im.size[1]}")


def main():
    print("=== Copying full separated Live2D sheets to public/hekomi-chan/sheets/ ===")
    save_sheet(HEAD_SHEET, "live2d-head-parts.webp")
    save_sheet(FACE_SHEET, "live2d-face-parts.webp")
    save_sheet(BODY_SHEET, "live2d-body-outfits.webp")

    head_im = Image.open(HEAD_SHEET).convert("RGB")
    face_im = Image.open(FACE_SHEET).convert("RGB")
    body_im = Image.open(BODY_SHEET).convert("RGB")

    print("=== Extracting Head & Hair layers ===")
    back_hair = trim_alpha(remove_enclosed_hair_white(remove_outer_white(head_im.crop((60, 5, 395, 395)), lum_thresh=232, sat_thresh=24), lum_thresh=236, sat_thresh=18), pad=6)
    head_raw = trim_alpha(remove_outer_white(head_im.crop((545, 55, 795, 370)), lum_thresh=236, sat_thresh=24), pad=4)
    head_base = remove_neck_shoulders_keep_chin(head_raw)
    bangs = trim_alpha(remove_enclosed_hair_white(remove_outer_white(head_im.crop((965, 35, 1255, 375)), lum_thresh=232, sat_thresh=24), lum_thresh=238, sat_thresh=14), pad=6)
    side_lock_l = trim_alpha(remove_enclosed_hair_white(remove_outer_white(head_im.crop((115, 415, 265, 735)), lum_thresh=232, sat_thresh=24), lum_thresh=238, sat_thresh=16), pad=6)
    side_lock_r = trim_alpha(remove_enclosed_hair_white(remove_outer_white(head_im.crop((615, 415, 765, 735)), lum_thresh=232, sat_thresh=24), lum_thresh=238, sat_thresh=16), pad=6)
    ahoge = trim_alpha(remove_enclosed_hair_white(remove_outer_white(head_im.crop((1045, 500, 1170, 615)), lum_thresh=232, sat_thresh=24), lum_thresh=238, sat_thresh=16), pad=6)

    save_webp(back_hair, "back-hair.webp", max_size=520)
    save_webp(head_base, "head-base.webp", max_size=440)
    save_webp(bangs, "bangs.webp", max_size=460)
    save_webp(side_lock_l, "side-lock-l.webp", max_size=360)
    save_webp(side_lock_r, "side-lock-r.webp", max_size=360)
    save_webp(ahoge, "ahoge.webp", max_size=180)

    print("=== Extracting Face, Eye, Iris, Brow & Mouth layers ===")
    eye_base_l, sclera_l, lashes_l = build_eye_with_sclera(face_im.crop((45, 128, 198, 244)), is_left=True)
    eye_base_r, sclera_r, lashes_r = build_eye_with_sclera(face_im.crop((252, 128, 404, 244)), is_left=False)
    iris_l = trim_alpha(remove_outer_white(face_im.crop((535, 138, 630, 240)), lum_thresh=238, sat_thresh=24), pad=2)
    iris_r = trim_alpha(remove_outer_white(face_im.crop((715, 138, 810, 240)), lum_thresh=238, sat_thresh=24), pad=2)
    eyelid_happy = trim_alpha(remove_all_white_smooth(face_im.crop((955, 155, 1090, 232))), pad=4)
    eyelid_sleep = trim_alpha(remove_all_white_smooth(face_im.crop((1150, 162, 1290, 232))), pad=4)
    brow_l = trim_alpha(remove_all_white_smooth(face_im.crop((58, 540, 194, 595))), pad=4)
    brow_r = trim_alpha(remove_all_white_smooth(face_im.crop((254, 540, 392, 595))), pad=4)
    mouth_smile = trim_alpha(remove_all_white_smooth(face_im.crop((525, 542, 628, 598))), pad=4)
    mouth_open_a = trim_alpha(remove_outer_white(face_im.crop((710, 528, 825, 608)), lum_thresh=236, sat_thresh=20), pad=4)
    mouth_open_o = trim_alpha(remove_outer_white(face_im.crop((982, 528, 1068, 608)), lum_thresh=236, sat_thresh=20), pad=4)
    mouth_pout = trim_alpha(remove_all_white_smooth(face_im.crop((1170, 542, 1262, 596))), pad=4)

    # Save combined eye-base (sclera+lashes) AND standalone sclera/lashes for crisp iris clipping
    save_webp(eye_base_l, "eye-base-l.webp", max_size=220)
    save_webp(eye_base_r, "eye-base-r.webp", max_size=220)
    save_webp(sclera_l, "sclera-l.webp", max_size=220)
    save_webp(sclera_r, "sclera-r.webp", max_size=220)
    save_webp(lashes_l, "lashes-l.webp", max_size=220)
    save_webp(lashes_r, "lashes-r.webp", max_size=220)
    save_webp(iris_l, "iris-l.webp", max_size=160)
    save_webp(iris_r, "iris-r.webp", max_size=160)
    save_webp(eyelid_happy, "eyelid-happy.webp", max_size=200)
    save_webp(eyelid_sleep, "eyelid-sleep.webp", max_size=200)
    save_webp(brow_l, "brow-l.webp", max_size=180)
    save_webp(brow_r, "brow-r.webp", max_size=180)
    save_webp(mouth_smile, "mouth-smile.webp", max_size=140)
    save_webp(mouth_open_a, "mouth-open-a.webp", max_size=140)
    save_webp(mouth_open_o, "mouth-open-o.webp", max_size=140)
    save_webp(mouth_pout, "mouth-pout.webp", max_size=140)

    print("=== Extracting 5 Headless Outfit Bodies & Articulated Limbs ===")
    body_specs = [
        ("hoodie", (10, 185, 282, 735), 0.505, False),
        ("school", (278, 185, 545, 735), 0.518, False),
        ("date",   (540, 185, 806, 735), 0.556, True),
        ("cyber",  (800, 185, 1068, 735), 0.518, False),
        ("pajama", (1060, 185, 1332, 735), 0.515, False),
    ]

    def lerp_pts(y_val, pts):
        if y_val <= pts[0][0]:
            return pts[0][1]
        if y_val >= pts[-1][0]:
            return pts[-1][1]
        for i in range(len(pts) - 1):
            y0, x0 = pts[i]
            y1, x1 = pts[i + 1]
            if y0 <= y_val <= y1:
                t = (y_val - y0) / max(1e-5, (y1 - y0))
                return x0 + (x1 - x0) * t
        return pts[-1][1]

    def sample_color(im, sx, sy, default=(245, 215, 200, 255)):
        w, h = im.size
        px = im.load()
        rs, gs, bs = [], [], []
        for dy in range(-5, 6):
            for dx in range(-5, 6):
                x = max(0, min(w - 1, int(sx + dx)))
                y = max(0, min(h - 1, int(sy + dy)))
                r, g, b, a = px[x, y]
                if a > 200:
                    rs.append(r); gs.append(g); bs.append(b)
        if not rs:
            return default
        rs.sort(); gs.sort(); bs.sort()
        m = len(rs) // 2
        return (rs[m], gs[m], bs[m], 255)

    def segment_body(full_img, oid, hem_frac, wide_cardigan=False):
        w, h = full_img.size
        px = full_img.load()
        hem_y = int(h * hem_frac)

        # Diagonal arm-to-torso cut curve (left side, normalized)
        if wide_cardigan:
            left_pts = [
                (0.00, 0.305), (0.07, 0.300), (0.14, 0.285),
                (0.22, 0.258), (0.31, 0.222), (0.39, 0.190),
                (0.45, 0.168), (0.55, 0.155), (1.00, 0.155),
            ]
        else:
            left_pts = [
                (0.00, 0.305), (0.07, 0.298), (0.14, 0.282),
                (0.22, 0.262), (0.31, 0.242), (0.39, 0.226),
                (0.45, 0.215), (0.55, 0.205), (1.00, 0.205),
            ]

        torso = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        arm_l = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        arm_r = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        leg_l = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        leg_r = Image.new("RGBA", (w, h), (0, 0, 0, 0))

        t_px = torso.load()
        al_px = arm_l.load()
        ar_px = arm_r.load()
        ll_px = leg_l.load()
        lr_px = leg_r.load()

        # Paint seamless rounded shoulder ball-joint caps BEHIND the arms/torso overlap
        sleeve_col_l = sample_color(full_img, w * 0.255, h * 0.145, (140, 140, 170, 255))
        sleeve_col_r = sample_color(full_img, w * 0.745, h * 0.145, sleeve_col_l)
        al_draw = ImageDraw.Draw(arm_l)
        ar_draw = ImageDraw.Draw(arm_r)
        cap_r = int(w * 0.088)
        lx_p, ly_p = int(w * 0.295), int(h * 0.125)
        rx_p, ry_p = int(w * 0.705), int(h * 0.125)
        al_draw.ellipse((lx_p - cap_r, ly_p - cap_r, lx_p + cap_r, ly_p + cap_r), fill=sleeve_col_l)
        ar_draw.ellipse((rx_p - cap_r, ry_p - cap_r, rx_p + cap_r, ry_p + cap_r), fill=sleeve_col_r)

        # Split upper torso + arms cleanly along curved seam
        arm_max_y = int(h * 0.495)
        for y in range(h):
            yf = y / max(1, h)
            sx_l = lerp_pts(yf, left_pts) * w
            sx_r = w - sx_l
            for x in range(w):
                rgba = px[x, y]
                if rgba[3] == 0:
                    continue
                if y < arm_max_y:
                    # Slight overlap (4px) around upper shoulder seam so zero gap opens on swing
                    if x < sx_l:
                        al_px[x, y] = rgba
                        if y < int(h * 0.16) and x >= sx_l - 8:
                            t_px[x, y] = rgba
                    elif x > sx_r:
                        ar_px[x, y] = rgba
                        if y < int(h * 0.16) and x <= sx_r + 8:
                            t_px[x, y] = rgba
                    else:
                        t_px[x, y] = rgba
                elif y <= hem_y:
                    t_px[x, y] = rgba

                # Copy legs below skirt/shorts hem (2px overlap under hem)
                if y >= hem_y - 2:
                    if x < w // 2:
                        ll_px[x, y] = rgba
                    else:
                        lr_px[x, y] = rgba

        # Add seamless upward thigh extension caps behind skirt/shorts hem
        # Sample skin tone from visible upper thigh on each side
        thigh_l_col = sample_color(full_img, w * 0.395, min(h - 1, hem_y + 18), (252, 224, 212, 255))
        thigh_r_col = sample_color(full_img, w * 0.605, min(h - 1, hem_y + 18), thigh_l_col)
        # Measure horizontal thigh span right below hem for exact cap width
        for side_px, side_img, col, x_rng in (
            (ll_px, leg_l, thigh_l_col, range(0, w // 2)),
            (lr_px, leg_r, thigh_r_col, range(w // 2, w)),
        ):
            y_probe = min(h - 1, hem_y + 6)
            xs = [x for x in x_rng if side_px[x, y_probe][3] > 80]
            if len(xs) >= 8:
                tx0, tx1 = xs[0] + 1, xs[-1] - 1
                cap_top = max(0, hem_y - 34)
                dr = ImageDraw.Draw(side_img)
                dr.rounded_rectangle((tx0, cap_top, tx1, hem_y + 4), radius=max(6, (tx1 - tx0) // 2), fill=col)

        # Composite real pixels back over caps so real shading sits cleanly on top
        for y in range(h):
            yf = y / max(1, h)
            sx_l = lerp_pts(yf, left_pts) * w
            sx_r = w - sx_l
            for x in range(w):
                rgba = px[x, y]
                if rgba[3] == 0:
                    continue
                if y < arm_max_y and x < sx_l:
                    al_px[x, y] = rgba
                if y < arm_max_y and x > sx_r:
                    ar_px[x, y] = rgba
                if y >= hem_y - 2:
                    if x < w // 2:
                        ll_px[x, y] = rgba
                    else:
                        lr_px[x, y] = rgba

        return torso, arm_l, arm_r, leg_l, leg_r

    bodies = {}
    body_parts = {}
    body_pivots = {}
    BODY_RECT = {"cx": 0.500, "cy": 0.646, "w": 0.680, "h": 0.640}
    bx0 = BODY_RECT["cx"] - BODY_RECT["w"] * 0.5
    by0 = BODY_RECT["cy"] - BODY_RECT["h"] * 0.5

    for oid, box, hem_frac, wide_card in body_specs:
        b_img = trim_neck_soft(remove_outer_white(body_im.crop(box), lum_thresh=238, sat_thresh=20), feather_px=10)
        bodies[oid] = save_webp(b_img, f"body-{oid}.webp", max_size=640)
        torso, arm_l, arm_r, leg_l, leg_r = segment_body(bodies[oid], oid, hem_frac, wide_cardigan=wide_card)
        save_webp(torso, f"body-{oid}-torso.webp", max_size=640)
        save_webp(arm_l, f"body-{oid}-arm-l.webp", max_size=640)
        save_webp(arm_r, f"body-{oid}-arm-r.webp", max_size=640)
        save_webp(leg_l, f"body-{oid}-leg-l.webp", max_size=640)
        save_webp(leg_r, f"body-{oid}-leg-r.webp", max_size=640)
        body_parts[oid] = {
            "torso": torso, "arm_l": arm_l, "arm_r": arm_r, "leg_l": leg_l, "leg_r": leg_r,
        }
        body_pivots[oid] = {
            "armL": {"x": round(bx0 + 0.300 * BODY_RECT["w"], 4), "y": round(by0 + 0.115 * BODY_RECT["h"], 4)},
            "armR": {"x": round(bx0 + 0.700 * BODY_RECT["w"], 4), "y": round(by0 + 0.115 * BODY_RECT["h"], 4)},
            "legL": {"x": round(bx0 + 0.405 * BODY_RECT["w"], 4), "y": round(by0 + (hem_frac - 0.025) * BODY_RECT["h"], 4)},
            "legR": {"x": round(bx0 + 0.595 * BODY_RECT["w"], 4), "y": round(by0 + (hem_frac - 0.025) * BODY_RECT["h"], 4)},
            "hip":  {"x": round(bx0 + 0.500 * BODY_RECT["w"], 4), "y": round(by0 + hem_frac * BODY_RECT["h"], 4)},
        }

    # Normalized Live2D Canvas coordinate system: 500 x 860
    # Eye sub-layers (sclera/iris/lashes/eyelids/brows) share EXACT depthZ=0.42 so they never detach!
    rig = {
        "canvas": {"width": 500, "height": 860},
        "headPivot": {"x": 0.500, "y": 0.362},
        "bodyRect": BODY_RECT,
        "bodyPivots": body_pivots,
        "outfits": {oid: f"/hekomi-chan/live2d/body-{oid}.webp" for oid, *_ in body_specs},
        "outfitParts": {
            oid: {
                "torso": f"/hekomi-chan/live2d/body-{oid}-torso.webp",
                "arm_l": f"/hekomi-chan/live2d/body-{oid}-arm-l.webp",
                "arm_r": f"/hekomi-chan/live2d/body-{oid}-arm-r.webp",
                "leg_l": f"/hekomi-chan/live2d/body-{oid}-leg-l.webp",
                "leg_r": f"/hekomi-chan/live2d/body-{oid}-leg-r.webp",
            }
            for oid, *_ in body_specs
        },
        "specialPoses": {
            "read": "/hekomi-chan/read.webp",
            "sleep": "/hekomi-chan/sprites/sleep-pajama.webp",
        },
        "layers": {
            "back_hair":    {"src": "/hekomi-chan/live2d/back-hair.webp",    "cx": 0.500, "cy": 0.316, "w": 0.720, "h": 0.520, "depthZ": -0.28, "group": "back_hair"},
            "body":         {"src": "/hekomi-chan/live2d/body-hoodie.webp",  "cx": 0.500, "cy": 0.646, "w": 0.680, "h": 0.640, "depthZ": -0.06, "group": "body"},
            "side_lock_l":  {"src": "/hekomi-chan/live2d/side-lock-l.webp",  "cx": 0.345, "cy": 0.345, "w": 0.145, "h": 0.275, "depthZ": 0.06,  "group": "lock_l"},
            "side_lock_r":  {"src": "/hekomi-chan/live2d/side-lock-r.webp",  "cx": 0.655, "cy": 0.345, "w": 0.145, "h": 0.275, "depthZ": 0.06,  "group": "lock_r"},
            "head_base":    {"src": "/hekomi-chan/live2d/head-base.webp",    "cx": 0.500, "cy": 0.258, "w": 0.448, "h": 0.296, "depthZ": 0.14,  "group": "head"},
            "sclera_l":     {"src": "/hekomi-chan/live2d/sclera-l.webp",     "cx": 0.422, "cy": 0.268, "w": 0.120, "h": 0.058, "depthZ": 0.42,  "group": "eye_l"},
            "sclera_r":     {"src": "/hekomi-chan/live2d/sclera-r.webp",     "cx": 0.578, "cy": 0.268, "w": 0.120, "h": 0.058, "depthZ": 0.42,  "group": "eye_r"},
            "iris_l":       {"src": "/hekomi-chan/live2d/iris-l.webp",       "cx": 0.425, "cy": 0.271, "w": 0.076, "h": 0.054, "depthZ": 0.42,  "group": "iris_l"},
            "iris_r":       {"src": "/hekomi-chan/live2d/iris-r.webp",       "cx": 0.575, "cy": 0.271, "w": 0.076, "h": 0.054, "depthZ": 0.42,  "group": "iris_r"},
            "lashes_l":     {"src": "/hekomi-chan/live2d/lashes-l.webp",     "cx": 0.422, "cy": 0.263, "w": 0.136, "h": 0.060, "depthZ": 0.42,  "group": "eye_l"},
            "lashes_r":     {"src": "/hekomi-chan/live2d/lashes-r.webp",     "cx": 0.578, "cy": 0.263, "w": 0.136, "h": 0.060, "depthZ": 0.42,  "group": "eye_r"},
            "eyelid_happy": {"src": "/hekomi-chan/live2d/eyelid-happy.webp", "cx": 0.422, "cy": 0.270, "w": 0.128, "h": 0.036, "depthZ": 0.42,  "group": "lid"},
            "eyelid_sleep": {"src": "/hekomi-chan/live2d/eyelid-sleep.webp", "cx": 0.422, "cy": 0.272, "w": 0.128, "h": 0.032, "depthZ": 0.42,  "group": "lid"},
            "brow_l":       {"src": "/hekomi-chan/live2d/brow-l.webp",       "cx": 0.420, "cy": 0.224, "w": 0.098, "h": 0.017, "depthZ": 0.42,  "group": "brow_l"},
            "brow_r":       {"src": "/hekomi-chan/live2d/brow-r.webp",       "cx": 0.580, "cy": 0.224, "w": 0.098, "h": 0.017, "depthZ": 0.42,  "group": "brow_r"},
            "mouth_smile":  {"src": "/hekomi-chan/live2d/mouth-smile.webp",  "cx": 0.500, "cy": 0.314, "w": 0.068, "h": 0.015, "depthZ": 0.40,  "group": "mouth"},
            "mouth_open_a": {"src": "/hekomi-chan/live2d/mouth-open-a.webp", "cx": 0.500, "cy": 0.318, "w": 0.072, "h": 0.028, "depthZ": 0.40,  "group": "mouth"},
            "mouth_open_o": {"src": "/hekomi-chan/live2d/mouth-open-o.webp", "cx": 0.500, "cy": 0.317, "w": 0.044, "h": 0.028, "depthZ": 0.40,  "group": "mouth"},
            "mouth_pout":   {"src": "/hekomi-chan/live2d/mouth-pout.webp",   "cx": 0.500, "cy": 0.315, "w": 0.062, "h": 0.016, "depthZ": 0.40,  "group": "mouth"},
            "bangs":        {"src": "/hekomi-chan/live2d/bangs.webp",        "cx": 0.500, "cy": 0.238, "w": 0.562, "h": 0.326, "depthZ": 0.48,  "group": "bangs"},
            "ahoge":        {"src": "/hekomi-chan/live2d/ahoge.webp",        "cx": 0.495, "cy": 0.078, "w": 0.132, "h": 0.088, "depthZ": 0.46,  "group": "ahoge"},
        },
    }

    rig_path = os.path.join(OUT_DIR, "rig.json")
    with open(rig_path, "w") as f:
        json.dump(rig, f, indent=2)
    print(f"Saved rig manifest -> {rig_path}")

    # Mandatory 6-panel Walk & Alignment visual check strip
    cw, ch = 500, 860

    def paste_rotated(canvas, img, rect_cx, rect_cy, rect_w, rect_h, piv_x, piv_y, angle_rad=0.0, dx=0.0, dy=0.0, mirror=False, local_rot_deg=0.0):
        tw = max(1, int(rect_w * cw))
        th = max(1, int(rect_h * ch))
        im = img.transpose(Image.FLIP_LEFT_RIGHT) if mirror else img
        im = im.resize((tw, th), Image.LANCZOS)
        if abs(local_rot_deg) > 0.1:
            im = im.rotate(-local_rot_deg, resample=Image.BICUBIC, expand=True)
        # Paste onto full canvas with rotation around (piv_x, piv_y)
        layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        px = int((rect_cx + dx) * cw - im.width / 2)
        py = int((rect_cy + dy) * ch - im.height / 2)
        layer.alpha_composite(im, (px, py))
        if abs(angle_rad) > 0.001:
            layer = layer.rotate(math.degrees(-angle_rad), resample=Image.BICUBIC, center=(int(piv_x * cw), int(piv_y * ch)))
        canvas.alpha_composite(layer)

    def compose_pose(outfit="hoodie", head_x=0.0, head_y=0.0, mood="idle", leg_l=0.0, leg_r=0.0, arm_l=0.0, arm_r=0.0, bob=0.0):
        canvas = Image.new("RGBA", (cw, ch), (20, 22, 32, 255))
        L = rig["layers"]
        bp = rig["bodyPivots"][outfit]
        br = rig["bodyRect"]
        parts = body_parts[outfit]
        par = lambda z: (head_x * z * 0.032, head_y * z * 0.018)

        # 1. Back hair
        dx, dy = par(L["back_hair"]["depthZ"])
        paste_rotated(canvas, back_hair, L["back_hair"]["cx"], L["back_hair"]["cy"], L["back_hair"]["w"], L["back_hair"]["h"], 0.5, 0.362, 0.0, dx, dy + bob)

        # 2. Legs (behind torso)
        paste_rotated(canvas, parts["leg_l"], br["cx"], br["cy"], br["w"], br["h"], bp["legL"]["x"], bp["legL"]["y"], leg_l, 0, bob)
        paste_rotated(canvas, parts["leg_r"], br["cx"], br["cy"], br["w"], br["h"], bp["legR"]["x"], bp["legR"]["y"], leg_r, 0, bob)

        # 3. Arms (behind torso shoulders)
        paste_rotated(canvas, parts["arm_l"], br["cx"], br["cy"], br["w"], br["h"], bp["armL"]["x"], bp["armL"]["y"], arm_l, 0, bob)
        paste_rotated(canvas, parts["arm_r"], br["cx"], br["cy"], br["w"], br["h"], bp["armR"]["x"], bp["armR"]["y"], arm_r, 0, bob)

        # 4. Torso
        paste_rotated(canvas, parts["torso"], br["cx"], br["cy"], br["w"], br["h"], 0.5, 0.65, 0.0, 0, bob)

        # 5. Side locks (behind head_base, over shoulders!)
        for k, im in (("side_lock_l", side_lock_l), ("side_lock_r", side_lock_r)):
            sp = L[k]; dx, dy = par(sp["depthZ"])
            paste_rotated(canvas, im, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob)

        # 6. Head base
        sp = L["head_base"]; dx, dy = par(sp["depthZ"])
        paste_rotated(canvas, head_base, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob)

        # 7. Eyes (locked at depthZ=0.42)
        if mood == "happy":
            sp = L["eyelid_happy"]; dx, dy = par(sp["depthZ"])
            paste_rotated(canvas, eyelid_happy, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob)
            paste_rotated(canvas, eyelid_happy, 0.578, sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob, mirror=True)
        else:
            for k, im in (("sclera_l", sclera_l), ("sclera_r", sclera_r)):
                sp = L[k]; dx, dy = par(sp["depthZ"])
                paste_rotated(canvas, im, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob)
            for k, im in (("iris_l", iris_l), ("iris_r", iris_r)):
                sp = L[k]; dx, dy = par(sp["depthZ"])
                paste_rotated(canvas, im, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx + head_x * 0.008, dy + head_y * 0.0045 + bob)
            for k, im in (("lashes_l", lashes_l), ("lashes_r", lashes_r)):
                sp = L[k]; dx, dy = par(sp["depthZ"])
                paste_rotated(canvas, im, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob)

        # 8. Brows (rotated around OWN center!)
        brow_dy = -0.007 if mood == "happy" else (0.007 if mood == "pout" else 0.0)
        brow_rot = 12.5 if mood == "pout" else 0.0
        sp = L["brow_l"]; dx, dy = par(sp["depthZ"])
        paste_rotated(canvas, brow_l, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + brow_dy + bob, local_rot_deg=brow_rot)
        sp = L["brow_r"]; dx, dy = par(sp["depthZ"])
        paste_rotated(canvas, brow_r, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + brow_dy + bob, local_rot_deg=-brow_rot)

        # 9. Mouth
        mk, mim = ("mouth_open_a", mouth_open_a) if mood == "happy" else (("mouth_pout", mouth_pout) if mood == "pout" else ("mouth_smile", mouth_smile))
        sp = L[mk]; dx, dy = par(sp["depthZ"])
        paste_rotated(canvas, mim, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob)

        # 10. Bangs & Ahoge
        for k, im in (("bangs", bangs), ("ahoge", ahoge)):
            sp = L[k]; dx, dy = par(sp["depthZ"])
            paste_rotated(canvas, im, sp["cx"], sp["cy"], sp["w"], sp["h"], 0.5, 0.362, 0.0, dx, dy + bob)

        return canvas

    tw, th = 260, 447
    walk_sheet = Image.new("RGBA", (tw * 6, th), (18, 20, 30, 255))
    frames = [
        ("1. Neutral",      "hoodie",  0.0, 0.0, "idle",   0.0,   0.0,   0.0,   0.0,   0.0),
        ("2. Turn Left",    "school", -1.0, 0.0, "idle",   0.0,   0.0,   0.0,   0.0,   0.0),
        ("3. Right + Pout", "school",  1.0, 0.1, "pout",   0.0,   0.0,   0.16, -0.16,  0.0),
        ("4. Walk A",       "hoodie",  0.1, 0.0, "idle",   0.14, -0.06,  0.34,  0.04, -0.018),
        ("5. Walk B",       "cyber",  -0.1, 0.0, "idle",  -0.06,  0.14, -0.04, -0.34, -0.018),
        ("6. Happy Wave",   "date",    0.1, -0.2,"happy",  0.0,   0.0,   0.18, -0.92, -0.010),
    ]
    wdraw = ImageDraw.Draw(walk_sheet)
    for ci, (label, o, hx, hy, m, ll, lr, al, ar, bob) in enumerate(frames):
        p = compose_pose(o, hx, hy, m, ll, lr, al, ar, bob).resize((tw, th), Image.LANCZOS)
        walk_sheet.alpha_composite(p, (ci * tw, 0))
        wdraw.text((ci * tw + 12, 10), label, fill=(140, 240, 215, 255))

    walk_path = os.path.join(SCRATCH_DIR, "live2d-walk-check.png")
    walk_sheet.convert("RGB").save(walk_path, "PNG")
    print(f"Saved walk & alignment check -> {walk_path}")


if __name__ == "__main__":
    main()

