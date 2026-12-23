#!/usr/bin/env python3
"""
Generates high-resolution 2D illustrated anime UV textures wrapped individually
onto the 3D Blender Hekomi-chan model, plus PWA PNG app icons.
Rendered at 4x supersampling (2048 -> 512) for silk-smooth anime lineart.
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = "/home/antigravity/Siharu/Hekomi/public/hekomi-chan"
PUBLIC_DIR = "/home/antigravity/Siharu/Hekomi/public"
os.makedirs(OUT_DIR, exist_ok=True)


def draw_anime_eye(draw, cx, cy, s, flip=1, mood="idle"):
    """Draw a studio-grade glossy anime eye centered at (cx, cy) with scale s."""
    if mood == "happy":
        # Joyful curved ^ ^ smile eyes
        pts = []
        for i in range(25):
            t = i / 24.0
            x = cx + (t - 0.5) * 2.15 * s
            y = cy - math.sin(t * math.pi) * 0.52 * s + 0.12 * s
            pts.append((x, y))
        draw.line(pts, fill=(48, 36, 68, 255), width=max(4, int(0.22 * s)), joint="curve")
        # Cute corner lash accent
        lx = cx + flip * 0.98 * s
        ly = cy + 0.08 * s
        draw.line([(lx, ly), (lx + flip * 0.2 * s, ly - 0.14 * s)], fill=(48, 36, 68, 255), width=max(3, int(0.14 * s)))
        return

    if mood == "sleep":
        # Soft peaceful U U closed eyelids
        pts = []
        for i in range(25):
            t = i / 24.0
            x = cx + (t - 0.5) * 2.0 * s
            y = cy + math.sin(t * math.pi) * 0.36 * s
            pts.append((x, y))
        draw.line(pts, fill=(58, 45, 78, 255), width=max(4, int(0.18 * s)), joint="curve")
        # Delicate downward lashes
        for off in (-0.55, 0.0, 0.55):
            px = cx + off * s
            py = cy + math.sin(((off + 1.0) / 2.0) * math.pi) * 0.34 * s
            draw.line([(px, py), (px + off * 0.14 * s, py + 0.2 * s)], fill=(58, 45, 78, 230), width=max(2, int(0.08 * s)))
        return

    # Open detailed anime eye (idle, pout, read)
    ew = 1.02 * s
    eh = 1.15 * s if mood != "pout" else 0.92 * s
    y_shift = 0.06 * s if mood == "pout" else 0.0

    # Sclera (white of eye)
    draw.ellipse((cx - ew, cy - eh * 0.88 + y_shift, cx + ew, cy + eh * 0.95 + y_shift), fill=(255, 252, 255, 255))
    # Soft top sclera shadow (gives depth under upper lashes)
    draw.pieslice(
        (cx - ew, cy - eh * 0.88 + y_shift, cx + ew, cy + eh * 0.4 + y_shift),
        start=180,
        end=360,
        fill=(226, 222, 240, 255),
    )

    # Multi-layer twilight-violet to soft lavender-mint gradient iris
    iw = 0.78 * s
    ih = 0.94 * s if mood != "pout" else 0.8 * s
    icx = cx - flip * 0.04 * s
    icy = cy + 0.06 * s + y_shift

    # Outer dark indigo ring
    draw.ellipse((icx - iw, icy - ih, icx + iw, icy + ih), fill=(52, 42, 86, 255))
    # Mid twilight violet
    draw.ellipse((icx - iw * 0.88, icy - ih * 0.86, icx + iw * 0.88, icy + ih * 0.88), fill=(86, 72, 138, 255))
    # Lower glowing lavender-cyan bounce crescent
    draw.ellipse((icx - iw * 0.72, icy - ih * 0.08, icx + iw * 0.72, icy + ih * 0.80), fill=(154, 146, 214, 255))
    draw.ellipse((icx - iw * 0.48, icy + ih * 0.25, icx + iw * 0.48, icy + ih * 0.74), fill=(170, 224, 206, 255))

    # Deep pupil
    pw = 0.34 * s
    ph = 0.42 * s
    draw.ellipse((icx - pw, icy - ph * 0.9, icx + pw, icy + ph * 0.8), fill=(36, 26, 62, 255))

    # Upper dark iris shadow band
    draw.pieslice((icx - iw, icy - ih, icx + iw, icy + ih * 0.12), start=180, end=360, fill=(44, 34, 74, 215))

    # Glossy anime catchlights (large upper-left + small lower-right + star sparkle for read)
    draw.ellipse((icx - 0.56 * s, icy - 0.62 * s, icx - 0.14 * s, icy - 0.18 * s), fill=(255, 255, 255, 255))
    draw.ellipse((icx + 0.24 * s, icy + 0.22 * s, icx + 0.46 * s, icy + 0.44 * s), fill=(255, 255, 255, 240))
    if mood == "read":
        # Excited 4-point anime star sparkle inside eye!
        sx, sy = icx + 0.02 * s, icy + 0.04 * s
        r_out, r_in = 0.32 * s, 0.10 * s
        star = [
            (sx, sy - r_out), (sx + r_in, sy - r_in),
            (sx + r_out, sy), (sx + r_in, sy + r_in),
            (sx, sy + r_out), (sx - r_in, sy + r_in),
            (sx - r_out, sy), (sx - r_in, sy - r_in),
        ]
        draw.polygon(star, fill=(255, 250, 214, 255))

    # Thick sculpted upper eyelash arch
    lash_pts = []
    for i in range(25):
        t = i / 24.0
        x = cx + (t - 0.5) * 2.28 * s
        arch = math.sin(t * math.pi)
        y = cy - (0.94 * eh if mood != "pout" else 0.72 * eh) * (0.45 + 0.55 * arch) + y_shift
        lash_pts.append((x, y))
    draw.line(lash_pts, fill=(38, 28, 56, 255), width=max(5, int(0.24 * s)), joint="curve")

    # Winged outer eyelash flick
    wx = cx + flip * 1.08 * s
    wy = cy - 0.42 * eh + y_shift
    draw.polygon([
        (wx - flip * 0.14 * s, wy - 0.08 * s),
        (wx + flip * 0.24 * s, wy - 0.22 * s),
        (wx + flip * 0.06 * s, wy + 0.14 * s),
    ], fill=(38, 28, 56, 255))

    # Delicate double eyelid crease line
    crease_pts = [(x, y - 0.26 * s) for (x, y) in lash_pts[4:-4]]
    draw.line(crease_pts, fill=(138, 102, 118, 170), width=max(2, int(0.06 * s)), joint="curve")

    # Subtle lower rim line
    low_pts = []
    for i in range(15):
        t = i / 14.0
        x = cx + (t - 0.5) * 1.45 * s
        y = cy + eh * 0.94 * (0.78 + 0.22 * math.sin(t * math.pi)) + y_shift
        low_pts.append((x, y))
    draw.line(low_pts, fill=(88, 66, 98, 160), width=max(2, int(0.06 * s)), joint="curve")


def generate_face_texture(mood):
    """Create a 512x512 transparent anime face UV texture for a given expression."""
    W = 2048
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    blush_layer = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(blush_layer)

    # Soft rosy anime cheek blush
    blush_alpha = 130 if mood in ("happy", "pout") else 86
    for side in (-1, 1):
        bx = W * 0.5 + side * W * 0.23
        by = W * 0.625
        bdraw.ellipse((bx - 165, by - 88, bx + 165, by + 88), fill=(246, 134, 152, blush_alpha))
    blush_layer = blush_layer.filter(ImageFilter.GaussianBlur(radius=46))
    img = Image.alpha_composite(img, blush_layer)

    draw = ImageDraw.Draw(img)

    # Diagonal anime blush hash lines on cheeks
    if mood in ("happy", "pout", "read"):
        for side in (-1, 1):
            bx = W * 0.5 + side * W * 0.23
            by = W * 0.635
            for k in (-1, 0, 1):
                ox = bx + k * 34
                draw.line([(ox - 12, by + 22), (ox + 14, by - 22)], fill=(238, 108, 132, 165), width=8)

    # Left & Right Anime Eyes
    eye_scale = 178
    draw_anime_eye(draw, W * 0.5 - 320, W * 0.495, eye_scale, flip=-1, mood=mood)
    draw_anime_eye(draw, W * 0.5 + 320, W * 0.495, eye_scale, flip=1, mood=mood)

    # Eyebrows
    brow_col = (72, 60, 104, 240)
    for side in (-1, 1):
        bcx = W * 0.5 + side * 310
        bcy = W * 0.305
        if mood == "pout":
            # Furrowed tsundere eyebrows angled inward
            draw.line(
                [(bcx - side * 125, bcy + 42), (bcx + side * 110, bcy - 28)],
                fill=brow_col,
                width=22,
                joint="curve",
            )
        elif mood == "happy":
            draw.arc((bcx - 120, bcy - 45, bcx + 120, bcy + 65), start=200, end=340, fill=brow_col, width=18)
        elif mood == "sleep":
            draw.arc((bcx - 115, bcy - 10, bcx + 115, bcy + 70), start=195, end=345, fill=brow_col, width=16)
        else:
            draw.arc((bcx - 125, bcy - 32, bcx + 125, bcy + 65), start=198, end=342, fill=brow_col, width=18)

    # Subtle anime nose dot
    draw.ellipse((W * 0.5 - 10, W * 0.602, W * 0.5 + 10, W * 0.620), fill=(196, 140, 134, 175))

    # Expressive anime mouth
    mx, my = W * 0.5, W * 0.725
    mouth_col = (94, 52, 68, 255)
    if mood == "idle":
        # Gentle cute anime smile
        draw.arc((mx - 76, my - 46, mx + 76, my + 42), start=20, end=160, fill=mouth_col, width=18)
    elif mood == "happy":
        # Open joyful anime D-smile with coral tongue
        draw.pieslice((mx - 88, my - 38, mx + 88, my + 92), start=0, end=180, fill=(226, 108, 124, 255), outline=mouth_col, width=14)
        draw.pieslice((mx - 58, my + 24, mx + 58, my + 86), start=0, end=180, fill=(252, 166, 174, 255))
    elif mood == "pout":
        # Puffed tsundere cat-frown / wavy pout
        draw.arc((mx - 58, my - 12, mx + 58, my + 58), start=200, end=340, fill=mouth_col, width=20)
        # Cute puffed cheek highlight line
        draw.arc((mx + 140, my - 58, mx + 230, my + 48), start=300, end=60, fill=(198, 120, 130, 145), width=12)
    elif mood == "read":
        # Small excited "o" / ":3" smile
        draw.ellipse((mx - 38, my - 18, mx + 38, my + 52), fill=(230, 118, 132, 255), outline=mouth_col, width=14)
    elif mood == "sleep":
        # Tiny peaceful sleeping "o" mouth
        draw.ellipse((mx - 26, my - 12, mx + 26, my + 32), fill=(224, 132, 144, 220), outline=mouth_col, width=12)

    out = img.resize((512, 512), Image.Resampling.LANCZOS)
    path = os.path.join(OUT_DIR, f"tex-face-{mood}.png")
    out.save(path, "PNG", optimize=True)
    return path


def generate_outfit_texture(outfit):
    """Create 512x512 wrapped 2D fabric UV texture for each 3D outfit torso."""
    W = 1024
    img = Image.new("RGBA", (W, W), (255, 255, 255, 255))
    d = ImageDraw.Draw(img)

    if outfit == "hoodie":
        # Sage-mint cozy hoodie fabric
        base = (158, 212, 189, 255)
        shade = (130, 184, 162, 255)
        d.rectangle((0, 0, W, W), fill=base)
        # Soft vertical cel shading seams
        for x in (140, 320, 704, 884):
            d.rectangle((x, 0, x + 26, W), fill=shade)
        # Ribbed bottom cuff band
        d.rectangle((0, int(W * 0.84), W, W), fill=(138, 192, 170, 255))
        for x in range(0, W, 24):
            d.line([(x, int(W * 0.84)), (x, W)], fill=(116, 170, 148, 180), width=4)
        # Front center (U = 0.5) kangaroo pocket + drawstrings
        cx = W // 2
        d.rounded_rectangle((cx - 140, int(W * 0.56), cx + 140, int(W * 0.82)), radius=28, fill=(146, 200, 177, 255), outline=(104, 154, 134, 255), width=6)
        # Hoodie drawstrings
        d.line([(cx - 42, int(W * 0.14)), (cx - 48, int(W * 0.44))], fill=(246, 245, 240, 255), width=14)
        d.line([(cx + 42, int(W * 0.14)), (cx + 48, int(W * 0.44))], fill=(246, 245, 240, 255), width=14)
        d.ellipse((cx - 58, int(W * 0.43), cx - 38, int(W * 0.48)), fill=(224, 224, 230, 255))
        d.ellipse((cx + 38, int(W * 0.43), cx + 58, int(W * 0.48)), fill=(224, 224, 230, 255))
        # Subtle mint star patch on chest
        sx, sy = cx + 88, int(W * 0.34)
        d.polygon([(sx, sy - 22), (sx + 7, sy - 7), (sx + 22, sy), (sx + 7, sy + 7), (sx, sy + 22), (sx - 7, sy + 7), (sx - 22, sy), (sx - 7, sy - 7)], fill=(245, 248, 244, 235))

    elif outfit == "school":
        # Crisp white Japanese sailor blouse + navy V-collar + crimson ribbon
        d.rectangle((0, 0, W, W), fill=(246, 247, 252, 255))
        # Subtle shadow folds
        for x in (160, 840):
            d.rectangle((x, 0, x + 28, W), fill=(226, 230, 242, 255))
        # Sailor navy collar band around top & V-front
        d.rectangle((0, 0, W, int(W * 0.24)), fill=(34, 44, 78, 255))
        cx = W // 2
        d.polygon([(cx - 190, int(W * 0.20)), (cx + 190, int(W * 0.20)), (cx, int(W * 0.50))], fill=(34, 44, 78, 255))
        # White double sailor stripes
        d.line([(0, int(W * 0.19)), (W, int(W * 0.19))], fill=(244, 246, 252, 255), width=8)
        d.line([(cx - 170, int(W * 0.21)), (cx, int(W * 0.45)), (cx + 170, int(W * 0.21))], fill=(244, 246, 252, 255), width=8)
        # Crimson silk scarf/ribbon tails
        d.polygon([(cx - 22, int(W * 0.42)), (cx + 22, int(W * 0.42)), (cx + 58, int(W * 0.68)), (cx + 14, int(W * 0.64)), (cx, int(W * 0.52)), (cx - 14, int(W * 0.64)), (cx - 58, int(W * 0.68))], fill=(214, 52, 74, 255))
        d.rounded_rectangle((cx - 32, int(W * 0.39), cx + 32, int(W * 0.47)), radius=14, fill=(186, 38, 58, 255))

    elif outfit == "date":
        # Pastel sakura-pink dress + white knit cardigan
        d.rectangle((0, 0, W, W), fill=(250, 245, 246, 255))
        cx = W // 2
        # Soft pink dress center panel visible through open cardigan
        d.rectangle((cx - 110, int(W * 0.14), cx + 110, W), fill=(246, 186, 204, 255))
        # Cardigan lapels & pearl buttons
        d.line([(cx - 110, int(W * 0.14)), (cx - 110, W)], fill=(224, 212, 218, 255), width=10)
        d.line([(cx + 110, int(W * 0.14)), (cx + 110, W)], fill=(224, 212, 218, 255), width=10)
        for y in (0.34, 0.50, 0.66):
            d.ellipse((cx - 142, int(W * y) - 10, cx - 122, int(W * y) + 10), fill=(242, 162, 184, 255))
        # Lace trim along waist
        d.rectangle((0, int(W * 0.80), W, int(W * 0.87)), fill=(238, 152, 178, 255))
        # Rose chest ribbon
        d.polygon([(cx - 64, int(W * 0.28)), (cx, int(W * 0.34)), (cx + 64, int(W * 0.28)), (cx + 56, int(W * 0.40)), (cx, int(W * 0.36)), (cx - 56, int(W * 0.40))], fill=(232, 108, 140, 255))

    elif outfit == "cyber":
        # Matte obsidian techwear jacket + glowing mint seams
        d.rectangle((0, 0, W, W), fill=(30, 33, 46, 255))
        cx = W // 2
        # Inner dark graphite shirt
        d.rectangle((cx - 64, int(W * 0.12), cx + 64, W), fill=(20, 22, 32, 255))
        # Glowing mint neon zipper & cyber seams
        mint = (115, 212, 168, 255)
        d.line([(cx - 66, int(W * 0.10)), (cx - 66, W)], fill=mint, width=10)
        d.line([(cx + 66, int(W * 0.10)), (cx + 66, W)], fill=mint, width=10)
        d.rectangle((0, int(W * 0.82), W, int(W * 0.86)), fill=mint)
        # Tech chest strap & badge
        d.rectangle((cx + 88, int(W * 0.30), cx + 196, int(W * 0.42)), fill=(44, 50, 68, 255), outline=mint, width=5)
        d.rectangle((cx - 196, int(W * 0.56), cx - 96, int(W * 0.76)), fill=(40, 46, 62, 255), outline=(88, 100, 128, 255), width=4)

    out = img.resize((512, 512), Image.Resampling.LANCZOS)
    path = os.path.join(OUT_DIR, f"tex-outfit-{outfit}.png")
    out.save(path, "PNG", optimize=True)
    return path


def generate_hair_and_manga_textures():
    # Hair twilight-violet gradient with anime angel-ring specular highlight band
    W = 512
    hair = Image.new("RGBA", (W, W), (86, 76, 132, 255))
    hd = ImageDraw.Draw(hair)
    for y in range(W):
        t = y / (W - 1)
        # Rich deep twilight violet at top/bottom, soft luminous lavender highlight band around 35%
        ring = math.exp(-((t - 0.34) / 0.085) ** 2)
        r = int(76 + 24 * t + 74 * ring)
        g = int(66 + 22 * t + 68 * ring)
        b = int(122 + 34 * t + 72 * ring)
        hd.line([(0, y), (W, y)], fill=(min(255, r), min(255, g), min(255, b), 255))
    # Subtle anime strand lines
    for x in range(0, W, 14):
        hd.line([(x, 0), (x, W)], fill=(60, 50, 96, 42), width=3)
    hair.save(os.path.join(OUT_DIR, "tex-hair.png"), "PNG", optimize=True)

    # Open Manga page panel texture
    manga = Image.new("RGBA", (512, 512), (248, 246, 238, 255))
    md = ImageDraw.Draw(manga)
    # Center spine crease
    md.rectangle((248, 0, 264, 512), fill=(214, 210, 200, 255))
    # Left page comic panels
    md.rectangle((26, 28, 232, 210), outline=(28, 28, 34, 255), width=6, fill=(238, 238, 244, 255))
    md.ellipse((68, 56, 190, 178), fill=(110, 102, 152, 255), outline=(28, 28, 34, 255), width=5)
    md.rectangle((26, 230, 232, 480), outline=(28, 28, 34, 255), width=6, fill=(246, 244, 238, 255))
    md.polygon([(40, 470), (130, 290), (220, 470)], fill=(42, 44, 58, 255))
    # Right page comic panels
    md.rectangle((280, 28, 486, 160), outline=(28, 28, 34, 255), width=6, fill=(244, 242, 236, 255))
    md.ellipse((300, 46, 412, 136), fill=(255, 255, 255, 255), outline=(28, 28, 34, 255), width=4)
    md.rectangle((280, 180, 486, 330), outline=(28, 28, 34, 255), width=6, fill=(232, 244, 238, 255))
    md.rectangle((280, 350, 486, 480), outline=(28, 28, 34, 255), width=6, fill=(244, 242, 236, 255))
    manga.save(os.path.join(OUT_DIR, "tex-manga.png"), "PNG", optimize=True)


def generate_pwa_icons():
    """Generate crisp 192x192 and 512x512 PWA PNG icons using Hekomi's palette + Hekomi-chan."""
    idle_path = os.path.join(OUT_DIR, "idle.webp")
    sprite = Image.open(idle_path).convert("RGBA") if os.path.exists(idle_path) else None
    for size in (192, 512):
        icon = Image.new("RGBA", (size, size), (12, 13, 17, 255))
        d = ImageDraw.Draw(icon)
        # Subtle editorial frame & crimson-mint glow corner
        pad = int(size * 0.06)
        d.rounded_rectangle((pad, pad, size - pad, size - pad), radius=int(size * 0.18), fill=(22, 24, 34, 255), outline=(232, 72, 85, 220), width=max(3, size // 64))
        if sprite:
            # Frame her upper portrait cleanly in the icon
            crop_h = int(sprite.height * 0.62)
            head_crop = sprite.crop((0, 0, sprite.width, crop_h))
            scale = (size * 0.82) / max(head_crop.width, head_crop.height)
            nw, nh = int(head_crop.width * scale), int(head_crop.height * scale)
            resized = head_crop.resize((nw, nh), Image.Resampling.LANCZOS)
            icon.alpha_composite(resized, ((size - nw) // 2, size - nh - pad))
        icon.save(os.path.join(PUBLIC_DIR, f"icon-{size}.png"), "PNG", optimize=True)


if __name__ == "__main__":
    for m in ("idle", "happy", "pout", "read", "sleep"):
        print("Face UV:", generate_face_texture(m))
    for o in ("hoodie", "school", "date", "cyber"):
        print("Outfit UV:", generate_outfit_texture(o))
    generate_hair_and_manga_textures()
    generate_pwa_icons()
    print("All 2D UV textures & PWA icons generated!")
