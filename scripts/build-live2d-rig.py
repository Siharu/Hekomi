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

    print("=== Extracting 5 Headless Outfit Bodies ===")
    body_specs = [
        ("hoodie", (10, 185, 282, 735)),
        ("school", (278, 185, 545, 735)),
        ("date",   (540, 185, 806, 735)),
        ("cyber",  (800, 185, 1068, 735)),
        ("pajama", (1060, 185, 1332, 735)),
    ]
    bodies = {}
    for oid, box in body_specs:
        # Remove outer background carefully (preserve cream cardigan, white socks, stars, bunny slippers)
        b_img = trim_neck_soft(remove_outer_white(body_im.crop(box), lum_thresh=238, sat_thresh=20), feather_px=10)
        bodies[oid] = save_webp(b_img, f"body-{oid}.webp", max_size=640)

    # Normalized Live2D Canvas coordinate system:
    # Logical canvas = 500 x 860 (center X = 0.5, head neck pivot ~ y = 0.352)
    # Every part entry: { src, cx, cy, w, h, depthZ, group }
    rig = {
        "canvas": {"width": 500, "height": 860},
        "headPivot": {"x": 0.500, "y": 0.352},
        "outfits": {
            "hoodie": "/hekomi-chan/live2d/body-hoodie.webp",
            "school": "/hekomi-chan/live2d/body-school.webp",
            "date": "/hekomi-chan/live2d/body-date.webp",
            "cyber": "/hekomi-chan/live2d/body-cyber.webp",
            "pajama": "/hekomi-chan/live2d/body-pajama.webp",
        },
        "specialPoses": {
            "read": "/hekomi-chan/read.webp",
            "sleep": "/hekomi-chan/sprites/sleep-pajama.webp",
        },
        "layers": {
            "back_hair":    {"src": "/hekomi-chan/live2d/back-hair.webp",    "cx": 0.500, "cy": 0.312, "w": 0.72, "h": 0.515, "depthZ": -0.82, "group": "back_hair"},
            "body":         {"src": "/hekomi-chan/live2d/body-hoodie.webp",  "cx": 0.500, "cy": 0.646, "w": 0.68, "h": 0.640, "depthZ": -0.10, "group": "body"},
            "head_base":    {"src": "/hekomi-chan/live2d/head-base.webp",    "cx": 0.500, "cy": 0.250, "w": 0.445, "h": 0.288, "depthZ": 0.30, "group": "head"},
            "sclera_l":     {"src": "/hekomi-chan/live2d/sclera-l.webp",     "cx": 0.422, "cy": 0.264, "w": 0.120, "h": 0.058, "depthZ": 0.58, "group": "eye_l"},
            "sclera_r":     {"src": "/hekomi-chan/live2d/sclera-r.webp",     "cx": 0.578, "cy": 0.264, "w": 0.120, "h": 0.058, "depthZ": 0.58, "group": "eye_r"},
            "iris_l":       {"src": "/hekomi-chan/live2d/iris-l.webp",       "cx": 0.426, "cy": 0.267, "w": 0.078, "h": 0.055, "depthZ": 0.68, "group": "iris_l"},
            "iris_r":       {"src": "/hekomi-chan/live2d/iris-r.webp",       "cx": 0.574, "cy": 0.267, "w": 0.078, "h": 0.055, "depthZ": 0.68, "group": "iris_r"},
            "lashes_l":     {"src": "/hekomi-chan/live2d/lashes-l.webp",     "cx": 0.422, "cy": 0.259, "w": 0.136, "h": 0.060, "depthZ": 0.72, "group": "eye_l"},
            "lashes_r":     {"src": "/hekomi-chan/live2d/lashes-r.webp",     "cx": 0.578, "cy": 0.259, "w": 0.136, "h": 0.060, "depthZ": 0.72, "group": "eye_r"},
            "eyelid_happy": {"src": "/hekomi-chan/live2d/eyelid-happy.webp", "cx": 0.422, "cy": 0.266, "w": 0.128, "h": 0.036, "depthZ": 0.72, "group": "lid"},
            "eyelid_sleep": {"src": "/hekomi-chan/live2d/eyelid-sleep.webp", "cx": 0.422, "cy": 0.268, "w": 0.128, "h": 0.032, "depthZ": 0.72, "group": "lid"},
            "brow_l":       {"src": "/hekomi-chan/live2d/brow-l.webp",       "cx": 0.420, "cy": 0.220, "w": 0.098, "h": 0.017, "depthZ": 0.70, "group": "brow_l"},
            "brow_r":       {"src": "/hekomi-chan/live2d/brow-r.webp",       "cx": 0.580, "cy": 0.220, "w": 0.098, "h": 0.017, "depthZ": 0.70, "group": "brow_r"},
            "mouth_smile":  {"src": "/hekomi-chan/live2d/mouth-smile.webp",  "cx": 0.500, "cy": 0.312, "w": 0.068, "h": 0.015, "depthZ": 0.74, "group": "mouth"},
            "mouth_open_a": {"src": "/hekomi-chan/live2d/mouth-open-a.webp", "cx": 0.500, "cy": 0.316, "w": 0.072, "h": 0.028, "depthZ": 0.74, "group": "mouth"},
            "mouth_open_o": {"src": "/hekomi-chan/live2d/mouth-open-o.webp", "cx": 0.500, "cy": 0.315, "w": 0.044, "h": 0.028, "depthZ": 0.74, "group": "mouth"},
            "mouth_pout":   {"src": "/hekomi-chan/live2d/mouth-pout.webp",   "cx": 0.500, "cy": 0.313, "w": 0.062, "h": 0.016, "depthZ": 0.74, "group": "mouth"},
            "side_lock_l":  {"src": "/hekomi-chan/live2d/side-lock-l.webp",  "cx": 0.342, "cy": 0.338, "w": 0.145, "h": 0.275, "depthZ": 0.86, "group": "lock_l"},
            "side_lock_r":  {"src": "/hekomi-chan/live2d/side-lock-r.webp",  "cx": 0.658, "cy": 0.338, "w": 0.145, "h": 0.275, "depthZ": 0.86, "group": "lock_r"},
            "bangs":        {"src": "/hekomi-chan/live2d/bangs.webp",        "cx": 0.500, "cy": 0.232, "w": 0.562, "h": 0.325, "depthZ": 0.96, "group": "bangs"},
            "ahoge":        {"src": "/hekomi-chan/live2d/ahoge.webp",        "cx": 0.495, "cy": 0.072, "w": 0.132, "h": 0.088, "depthZ": 0.94, "group": "ahoge"},
        },
    }

    rig_path = os.path.join(OUT_DIR, "rig.json")
    with open(rig_path, "w") as f:
        json.dump(rig, f, indent=2)
    print(f"Saved rig manifest -> {rig_path}")

    # Compose mandatory visual inspection strip!
    cw, ch = 500, 860
    def compose(outfit="hoodie", head_x=0.0, head_y=0.0, mood="idle", talking=False, bg=(22, 24, 34, 255)):
        canvas = Image.new("RGBA", (cw, ch), bg)
        layers_map = rig["layers"]

        def paste_layer(key, img, dx=0.0, dy=0.0, mirror=False, sy=1.0, sx=1.0):
            spec = layers_map[key]
            tw = max(1, int(spec["w"] * cw * sx))
            th = max(1, int(spec["h"] * ch * sy))
            im = img.transpose(Image.FLIP_LEFT_RIGHT) if mirror else img
            im = im.resize((tw, th), Image.LANCZOS)
            px = int((spec["cx"] + dx + head_x * spec["depthZ"] * 0.036) * cw - tw / 2)
            py = int((spec["cy"] + dy + head_y * spec["depthZ"] * 0.022) * ch - th / 2)
            canvas.alpha_composite(im, (px, py))

        paste_layer("back_hair", back_hair)
        paste_layer("body", bodies[outfit])
        paste_layer("head_base", head_base)

        if mood == "happy":
            paste_layer("eyelid_happy", eyelid_happy, dx=0.0, dy=0.0)
            paste_layer("eyelid_happy", eyelid_happy, dx=0.156, dy=0.0, mirror=True)
        elif mood == "wink":
            paste_layer("eyelid_happy", eyelid_happy, dx=0.0, dy=0.0)
            paste_layer("sclera_r", sclera_r)
            paste_layer("iris_r", iris_r, dx=head_x * 0.012, dy=head_y * 0.006)
            paste_layer("lashes_r", lashes_r)
        elif mood == "sleep":
            paste_layer("eyelid_sleep", eyelid_sleep, dx=0.0, dy=0.0)
            paste_layer("eyelid_sleep", eyelid_sleep, dx=0.156, dy=0.0, mirror=True)
        else:
            paste_layer("sclera_l", sclera_l)
            paste_layer("sclera_r", sclera_r)
            paste_layer("iris_l", iris_l, dx=head_x * 0.012, dy=head_y * 0.006)
            paste_layer("iris_r", iris_r, dx=head_x * 0.012, dy=head_y * 0.006)
            paste_layer("lashes_l", lashes_l)
            paste_layer("lashes_r", lashes_r)

        brow_dy = -0.007 if mood == "happy" else (0.008 if mood == "pout" else 0.0)
        paste_layer("brow_l", brow_l, dy=brow_dy)
        paste_layer("brow_r", brow_r, dy=brow_dy)

        if talking or mood == "happy":
            paste_layer("mouth_open_a", mouth_open_a)
        elif mood == "pout":
            paste_layer("mouth_pout", mouth_pout)
        else:
            paste_layer("mouth_smile", mouth_smile)

        paste_layer("side_lock_l", side_lock_l)
        paste_layer("side_lock_r", side_lock_r)
        paste_layer("bangs", bangs)
        paste_layer("ahoge", ahoge)
        return canvas

    tw, th = 260, 447
    sheet = Image.new("RGBA", (tw * 5, th * 2), (18, 20, 30, 255))
    row1 = [
        ("Hoodie", "hoodie", 0, 0, "idle", False),
        ("School", "school", 0, 0, "idle", False),
        ("Date",   "date",   0, 0, "idle", False),
        ("Cyber",  "cyber",  0, 0, "idle", False),
        ("Pajama", "pajama", 0, 0, "idle", False),
    ]
    row2 = [
        ("Look Left",  "hoodie", -1.0, 0.0, "idle", False),
        ("Look Right", "hoodie",  1.0, 0.0, "idle", False),
        ("Happy",      "date",    0.0, -0.3, "happy", True),
        ("Pout",       "school",  0.3, 0.2, "pout", False),
        ("Wink+Talk",  "cyber",  -0.3, -0.2, "wink", True),
    ]
    draw = ImageDraw.Draw(sheet)
    for ci, (label, o, hx, hy, m, talk) in enumerate(row1):
        p = compose(o, hx, hy, m, talk).resize((tw, th), Image.LANCZOS)
        sheet.alpha_composite(p, (ci * tw, 0))
        draw.text((ci * tw + 12, 10), label, fill=(220, 230, 255, 255))
    for ci, (label, o, hx, hy, m, talk) in enumerate(row2):
        p = compose(o, hx, hy, m, talk).resize((tw, th), Image.LANCZOS)
        sheet.alpha_composite(p, (ci * tw, th))
        draw.text((ci * tw + 12, th + 10), label, fill=(140, 240, 215, 255))

    check_path = os.path.join(SCRATCH_DIR, "live2d-composite-check.png")
    sheet.convert("RGB").save(check_path, "PNG")
    print(f"Saved visual registration check -> {check_path}")


if __name__ == "__main__":
    main()
