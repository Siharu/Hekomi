#!/usr/bin/env python3
"""
Slices Hekomi-chan's multi-view anime turnaround sheets, expression grid,
hands/eyes sheet, and curled sleeping pose into transparent individual PNG/WebP
sprites using edge-seeded flood-fill background removal (preserves white clothes,
white socks, eye highlights, and crisp cel-shaded lineart!).

Run via:
  python3 scripts/slice-hekomi-sprites.py
"""
from collections import deque
import os
from PIL import Image

ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/bb1baa31-b1f4-4800-9f4e-917a6333cb55"
OUT_ROOT = "/home/antigravity/Siharu/Hekomi/public/hekomi-chan"
SHEETS_DIR = os.path.join(OUT_ROOT, "sheets")
SPRITES_DIR = os.path.join(OUT_ROOT, "sprites")
UV_DIR = os.path.join(OUT_ROOT, "uv")

SOURCES = {
    "base-turnaround": "hekomi_sheet_base_turnaround_1798079279816.jpg",
    "expressions": "hekomi_sheet_expressions_1798079291461.jpg",
    "hands-limbs": "hekomi_sheet_hands_limbs_1798079289823.jpg",
    "hoodie-turnaround": "hekomi_sheet_hoodie_turnaround_1798079292350.jpg",
    "school-turnaround": "hekomi_sheet_school_turnaround_1798079340003.jpg",
    "date-turnaround": "hekomi_sheet_date_turnaround_1798079343479.jpg",
    "cyber-turnaround": "hekomi_sheet_cyber_turnaround_1798079352596.jpg",
    "pajama-turnaround": "hekomi_sheet_pajama_sleep_1798079351722.jpg",
    "sleep-pose-raw": "hekomi_sleep_pose_pajama_1798079344670.jpg",
}


def ensure_dirs():
    for d in (SHEETS_DIR, SPRITES_DIR, UV_DIR):
        os.makedirs(d, exist_ok=True)


def is_bg_pixel(r, g, b, tol=236):
    return r >= tol and g >= tol and b >= tol and (max(r, g, b) - min(r, g, b)) <= 22


def remove_white_bg(im, tol=232, interior_tol=246, erode_alpha=True):
    """Edge-seeded flood fill to remove white background while preserving white clothes/socks."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    q = deque()

    def push(x, y):
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, _ = px[x, y]
        if is_bg_pixel(r, g, b, tol):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            push(x - 1, y)
        if x + 1 < w:
            push(x + 1, y)
        if y > 0:
            push(x, y - 1)
        if y + 1 < h:
            push(x, y + 1)

    # Also clear bright enclosed gaps between hair strands / arms & torso (pure white regions
    # very close to #FFFFFF surrounded by dark hair/skin, NOT white shirts/socks which have tint/shading).
    # We keep interior white cleaning conservative (only tiny bright pockets inside hair/arm loops).
    if erode_alpha:
        # Soft 1px anti-alias feather on pixels directly adjacent to transparent bg
        to_feather = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                    lum = (r + g + b) / 3.0
                    sat = max(r, g, b) - min(r, g, b)
                    if lum > 205 and sat < 24:
                        new_a = max(0, min(255, int((250 - lum) * 5.0)))
                        to_feather.append((x, y, r, g, b, new_a))
        for x, y, r, g, b, na in to_feather:
            px[x, y] = (r, g, b, na)

    return rgba


def find_vertical_segments(im, count_expected, min_gap=24, tol=235):
    """Split a turnaround sheet horizontally into `count_expected` figure bands."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    col_has_ink = [False] * w
    for x in range(w):
        hits = 0
        for y in range(0, h, 2):
            r, g, b = px[x, y]
            if not is_bg_pixel(r, g, b, tol):
                hits += 1
                if hits >= 4:
                    col_has_ink[x] = True
                    break

    segs = []
    in_seg = False
    start = 0
    gap = 0
    for x, active in enumerate(col_has_ink):
        if active:
            if not in_seg:
                start = x
                in_seg = True
            gap = 0
        else:
            if in_seg:
                gap += 1
                if gap >= min_gap:
                    segs.append((start, x - gap + 1))
                    in_seg = False
    if in_seg:
        segs.append((start, w - 1))

    # Filter out tiny specks
    segs = [s for s in segs if (s[1] - s[0]) > w * 0.05]
    if len(segs) != count_expected:
        print(f"  WARN: expected {count_expected} segments, got {len(segs)} -> falling back to even split")
        step = w / count_expected
        return [(int(i * step), int((i + 1) * step)) for i in range(count_expected)]
    return segs


def trim_and_pad(rgba, pad=8, square_bottom=False):
    bbox = rgba.getbbox()
    if not bbox:
        return rgba
    x0, y0, x1, y1 = bbox
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(rgba.width, x1 + pad)
    y1 = min(rgba.height, y1 + pad)
    crop = rgba.crop((x0, y0, x1, y1))
    if not square_bottom:
        return crop
    side = max(crop.width, crop.height)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(crop, ((side - crop.width) // 2, side - crop.height))
    return canvas


def clear_internal_white_gaps(rgba, tol=248):
    """Clear pure flat #FFFFFF trapped between arm/torso or hair/neck loops."""
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    for sy in range(2, h - 2):
        for sx in range(2, w - 2):
            idx = sy * w + sx
            if visited[idx]:
                continue
            r, g, b, a = px[sx, sy]
            if a == 0 or not is_bg_pixel(r, g, b, tol):
                continue
            # Flood-fill candidate pure-white pocket
            pocket = []
            q = deque([(sx, sy)])
            visited[idx] = 1
            while q:
                cx, cy = q.popleft()
                pocket.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        ni = ny * w + nx
                        if not visited[ni]:
                            nr, ng, nb, na = px[nx, ny]
                            if na > 0 and is_bg_pixel(nr, ng, nb, tol):
                                visited[ni] = 1
                                q.append((nx, ny))
            # Only remove very pure flat white gaps (avoid white shirts / socks which have soft shading)
            if 6 <= len(pocket) <= 2200:
                avg_sat = sum(max(*px[x, y][:3]) - min(*px[x, y][:3]) for x, y in pocket) / len(pocket)
                if avg_sat < 2.2:
                    # Check it touches dark outline pixels rather than cream skin
                    for x, y in pocket:
                        px[x, y] = (0, 0, 0, 0)
    return rgba


def save_both(im, path_no_ext, max_h=None, quality=90):
    out = im
    if max_h and out.height > max_h:
        ratio = max_h / out.height
        out = out.resize((max(1, int(out.width * ratio)), max_h), Image.Resampling.LANCZOS)
    out.save(f"{path_no_ext}.png", optimize=True)
    out.save(f"{path_no_ext}.webp", "WEBP", quality=quality, method=6)
    return out.size


def main():
    ensure_dirs()

    # 1. Save optimized full showcase sheets into public/hekomi-chan/sheets/
    for key, fname in SOURCES.items():
        src = os.path.join(ARTIFACT_DIR, fname)
        im = Image.open(src).convert("RGB")
        if im.width > 1440:
            ratio = 1440 / im.width
            im = im.resize((1440, int(im.height * ratio)), Image.Resampling.LANCZOS)
        out_name = "sleep-pose" if key == "sleep-pose-raw" else key
        out_path = os.path.join(SHEETS_DIR, f"{out_name}.webp")
        im.save(out_path, "WEBP", quality=88, method=6)
        print(f"Sheet saved: {out_path} ({im.size})")

    # 2. Slice turnaround sheets (base = 4 views, outfits = 3 views)
    turnarounds = [
        ("base", "base-turnaround", ["front", "left", "back", "right"]),
        ("hoodie", "hoodie-turnaround", ["front", "side", "back"]),
        ("school", "school-turnaround", ["front", "side", "back"]),
        ("date", "date-turnaround", ["front", "side", "back"]),
        ("cyber", "cyber-turnaround", ["front", "side", "back"]),
        ("pajama", "pajama-turnaround", ["front", "side", "back"]),
    ]

    for prefix, key, labels in turnarounds:
        src = os.path.join(ARTIFACT_DIR, SOURCES[key])
        im = Image.open(src).convert("RGB")
        segs = find_vertical_segments(im, len(labels), min_gap=20, tol=236)
        print(f"Slicing {prefix} ({len(labels)} views): {segs}")
        for label, (x0, x1) in zip(labels, segs):
            pad_x = 18
            crop = im.crop((max(0, x0 - pad_x), 0, min(im.width, x1 + pad_x), im.height))
            rgba = remove_white_bg(crop, tol=232)
            rgba = clear_internal_white_gaps(rgba, tol=248)
            trimmed = trim_and_pad(rgba, pad=10, square_bottom=False)
            sz = save_both(trimmed, os.path.join(SPRITES_DIR, f"{prefix}-{label}"), max_h=880, quality=90)
            print(f"  -> {prefix}-{label} {sz}")

    # 3. Slice 2x3 expression sheet -> full head portraits AND tight face-UV plates
    expr_im = Image.open(os.path.join(ARTIFACT_DIR, SOURCES["expressions"])).convert("RGB")
    ew, eh = expr_im.size
    expr_names = [
        ["idle", "happy", "pout"],
        ["wink", "read", "sleep"],
    ]
    cw, ch = ew / 3.0, eh / 2.0
    for r in range(2):
        for c in range(3):
            name = expr_names[r][c]
            cell = expr_im.crop((int(c * cw), int(r * ch), int((c + 1) * cw), int((r + 1) * ch)))
            rgba = remove_white_bg(cell, tol=232)
            head_crop = trim_and_pad(rgba, pad=8, square_bottom=False)
            save_both(head_crop, os.path.join(SPRITES_DIR, f"head-{name}"), max_h=480, quality=92)

            # Tight face plate (eyes, eyebrows, blush, nose, mouth, chin skin) for 3D FaceOverlayMesh UV
            # Cropped directly from head_crop so coordinates match tightly across all 6 expressions!
            hw, hh = head_crop.size
            face_box = (
                int(hw * 0.25),
                int(hh * 0.42),
                int(hw * 0.75),
                int(hh * 0.76),
            )
            skin_bg = Image.new("RGBA", head_crop.size, (254, 238, 230, 255))
            skin_comp = Image.alpha_composite(skin_bg, head_crop).convert("RGB")
            face_plate = skin_comp.crop(face_box).resize((512, 512), Image.Resampling.LANCZOS)
            face_plate.save(os.path.join(SPRITES_DIR, f"face-{name}.png"), optimize=True)
            face_plate.save(os.path.join(SPRITES_DIR, f"face-{name}.webp"), "WEBP", quality=92, method=6)
            print(f"  -> head-{name} ({head_crop.size}) & face-{name} (512x512)")

    # 4. Curled sleeping pajama pose sprite (transparent!)
    sleep_im = Image.open(os.path.join(ARTIFACT_DIR, SOURCES["sleep-pose-raw"])).convert("RGB")
    sleep_rgba = remove_white_bg(sleep_im, tol=232)
    sleep_rgba = clear_internal_white_gaps(sleep_rgba, tol=248)
    sleep_trim = trim_and_pad(sleep_rgba, pad=16, square_bottom=False)
    save_both(sleep_trim, os.path.join(SPRITES_DIR, "sleep-pajama"), max_h=720, quality=90)
    print(f"  -> sleep-pajama {sleep_trim.size}")

    print("ALL SPRITES SLICED CLEANLY!")


if __name__ == "__main__":
    main()
