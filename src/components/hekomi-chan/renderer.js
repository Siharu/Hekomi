/**
 * Hekomi-chan 2.0 — Custom Cel-Shaded Anime Chibi Renderer
 * High-DPI smooth vector canvas rendering (200×250 logical units) with:
 *   - Multi-layered sparkling anime eyes with cursor tracking & smooth blinking
 *   - Spring-physics bouncing ahoge & swaying hair locks with angel-ring highlight
 *   - 5 complete outfits with matching hairstyles, accessories & makeup
 *   - Front, 3/4 side profile, and rear views
 *   - Full pose set: idle, walk, hop, dangle (picked up), headpat, eat onigiri, sleep, perch
 *   - Floating anime emote effects (♡, ♪, ✦, 💢, 💧, Zzz)
 */

export const CANVAS_W = 200;
export const CANVAS_H = 250;

export const WARDROBE = {
  lazy: {
    id: 'lazy',
    name: 'Comfy Hoodie',
    detail: 'Mint oversized hoodie · messy bun',
    hair: 'messy-bun',
    accent: '#7be4cc',
    swatch: 'linear-gradient(135deg, #2d5c55, #7be4cc)',
    line: 'Oversized hoodie and messy hair… peak late-night anime form!',
  },
  school: {
    id: 'school',
    name: 'Sailor Uniform',
    detail: 'Navy sailor collar · side ponytail',
    hair: 'side-ponytail',
    accent: '#e06c88',
    swatch: 'linear-gradient(135deg, #233252 0 48%, #f6f4f0 49% 68%, #d95b7a 69%)',
    line: 'Uniform on! I even tied my ribbon straight this morning~',
  },
  date: {
    id: 'date',
    name: 'Sakura Date',
    detail: 'Rose ribbon dress · half-up waves',
    hair: 'half-up',
    accent: '#f49fc2',
    swatch: 'linear-gradient(135deg, #753959, #f49fc2 58%, #ffe5ef)',
    line: 'W-wait, is this dress too fancy? No? Ehehe, okay let’s go!',
  },
  formal: {
    id: 'formal',
    name: 'Evening Blazer',
    detail: 'Plum tailored jacket · neat updo',
    hair: 'formal-bun',
    accent: '#f4cb77',
    swatch: 'linear-gradient(135deg, #322446 0 46%, #b9a2ff 47% 72%, #f4cb77 73%)',
    line: 'A little polished, a little refined. Ready for premiere night!',
  },
  swimsuit: {
    id: 'swimsuit',
    name: 'Beach Episode',
    detail: 'Aqua sporty suit · twin buns',
    hair: 'twin-buns',
    accent: '#63d2d6',
    swatch: 'linear-gradient(135deg, #1f6478, #63d2d6 58%, #ffd1dc)',
    line: 'Every good anime gets a beach episode! Did you bring sunscreen?',
  },
};

const PALETTE = {
  line: '#231936',
  skin: '#ffe5d8',
  skinShadow: '#f2bfae',
  skinLight: '#fff4ee',
  blush: '#ff8da8',
  hairBase: '#3c2859',
  hairDark: '#26183c',
  hairMid: '#5c3f87',
  hairShine: '#d4c1ff',
  eyeTop: '#311a54',
  eyeMid: '#7c54c7',
  eyeGlow: '#9ff2e0',
  mint: '#7be4cc',
  mintDark: '#3c9987',
  violet: '#b9a2ff',
  gold: '#f4cb77',
  rose: '#f27ea6',
  cream: '#fff9f5',
};

function strokeFill(ctx, fill, lineWidth = 2.4) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawStar(ctx, cx, cy, r, fill = PALETTE.mint) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  strokeFill(ctx, fill, 1.6);
  ctx.restore();
}

function drawBackHair(ctx, hairStyle, sway, isRear) {
  ctx.save();

  // Extra style shapes behind the head
  if (hairStyle === 'side-ponytail') {
    ctx.beginPath();
    ctx.moveTo(132, 66);
    ctx.bezierCurveTo(164 + sway * 1.4, 70, 174 + sway * 1.8, 118, 158 + sway * 2.1, 156);
    ctx.bezierCurveTo(148 + sway * 1.6, 165, 134 + sway, 152, 138 + sway * 0.8, 132);
    ctx.bezierCurveTo(142 + sway * 0.6, 108, 136, 86, 128, 76);
    ctx.closePath();
    strokeFill(ctx, PALETTE.hairBase, 2.5);
    // Ponytail ribbon
    ctx.beginPath();
    ctx.ellipse(142, 74, 9, 5, 0.4, 0, Math.PI * 2);
    strokeFill(ctx, '#e0587c', 2);
  } else if (hairStyle === 'twin-buns') {
    for (const side of [-1, 1]) {
      const bx = 100 + side * 48;
      const by = 52;
      ctx.beginPath();
      ctx.arc(bx, by, 17, 0, Math.PI * 2);
      strokeFill(ctx, PALETTE.hairBase, 2.4);
      // Aqua ribbon ring
      ctx.beginPath();
      ctx.arc(bx - side * 4, by + 5, 11, 0, Math.PI * 2);
      ctx.strokeStyle = '#63d2d6';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (hairStyle === 'formal-bun') {
    ctx.beginPath();
    ctx.ellipse(100, 34, 24, 17, 0, 0, Math.PI * 2);
    strokeFill(ctx, PALETTE.hairBase, 2.5);
    // Gold hairpin
    ctx.beginPath();
    ctx.moveTo(74, 34);
    ctx.lineTo(132, 26);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(133, 26, 4.5, 0, Math.PI * 2);
    strokeFill(ctx, PALETTE.gold, 1.5);
  } else if (hairStyle === 'messy-bun') {
    ctx.beginPath();
    ctx.ellipse(100 + sway * 0.4, 35, 22, 15, -0.06, 0, Math.PI * 2);
    strokeFill(ctx, PALETTE.hairBase, 2.4);
    // Cute messy loose strand
    ctx.beginPath();
    ctx.moveTo(116, 32);
    ctx.quadraticCurveTo(132 + sway, 26, 127 + sway, 42);
    ctx.strokeStyle = PALETTE.hairBase;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Main voluminous anime back hair silhouette
  const shortBack = hairStyle === 'formal-bun' || hairStyle === 'twin-buns';
  const bottomY = shortBack ? 156 : 186;
  ctx.beginPath();
  ctx.moveTo(48, 88);
  ctx.bezierCurveTo(44, 42, 70, 28, 100, 28);
  ctx.bezierCurveTo(130, 28, 156, 42, 152, 88);
  ctx.bezierCurveTo(156 + sway * 0.7, 128, 158 + sway * 1.4, bottomY - 14, 144 + sway * 1.5, bottomY);
  // Wispy notched anime hair tips along the bottom
  ctx.quadraticCurveTo(126 + sway, bottomY - 8, 114 + sway * 0.9, bottomY + 3);
  ctx.quadraticCurveTo(100 + sway * 0.8, bottomY - 6, 86 + sway * 0.9, bottomY + 3);
  ctx.quadraticCurveTo(72 + sway, bottomY - 8, 56 + sway * 1.3, bottomY);
  ctx.bezierCurveTo(42 + sway * 1.1, bottomY - 14, 44 + sway * 0.6, 128, 48, 88);
  ctx.closePath();

  const hairGrad = ctx.createLinearGradient(100, 30, 100, bottomY);
  hairGrad.addColorStop(0, PALETTE.hairMid);
  hairGrad.addColorStop(0.45, PALETTE.hairBase);
  hairGrad.addColorStop(1, PALETTE.hairDark);
  strokeFill(ctx, hairGrad, 2.6);

  // Subtle back-hair inner sheen when viewed from behind
  if (isRear) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.moveTo(64, 72);
    ctx.quadraticCurveTo(82, 62, 98, 69);
    ctx.quadraticCurveTo(116, 62, 136, 72);
    ctx.quadraticCurveTo(116, 74, 100, 77);
    ctx.quadraticCurveTo(82, 74, 64, 72);
    ctx.fillStyle = PALETTE.hairShine;
    ctx.fill();
    ctx.restore();

    // Cute half-up bow visible from behind
    if (hairStyle === 'half-up') {
      ctx.beginPath();
      ctx.ellipse(88, 92, 11, 6, -0.3, 0, Math.PI * 2);
      ctx.ellipse(112, 92, 11, 6, 0.3, 0, Math.PI * 2);
      strokeFill(ctx, PALETTE.rose, 2);
      ctx.beginPath();
      ctx.arc(100, 92, 4.5, 0, Math.PI * 2);
      strokeFill(ctx, '#ffd8e8', 1.8);
    }
  }

  ctx.restore();
}

function drawLegs(ctx, state) {
  const { walking, walkPhase, dangling, sitting, outfit, time } = state;
  const kick = dangling ? Math.sin(time / 65) * 14 : 0;
  const swingL = sitting ? Math.sin(time / 420) * 6 : walking ? Math.sin(walkPhase) * 10 : kick;
  const swingR = sitting ? -Math.sin(time / 420) * 6 : walking ? -Math.sin(walkPhase) * 10 : -kick;

  const isBareLeg = outfit === 'school' || outfit === 'date' || outfit === 'swimsuit' || outfit === 'formal';
  const sockColor = outfit === 'school' ? '#f7f5f2' : outfit === 'date' ? '#ffeaf2' : outfit === 'formal' ? '#2c233c' : null;
  const shoeColor =
    outfit === 'school' ? '#3d2834' : outfit === 'date' ? '#9e436a' : outfit === 'swimsuit' ? '#49b8bd' : '#25213a';

  for (const [idx, baseX, swing] of [
    [0, 84, swingL],
    [1, 116, swingR],
  ]) {
    ctx.save();
    ctx.translate(baseX, 188);
    ctx.rotate((swing * Math.PI) / 180);

    // Upper leg
    ctx.beginPath();
    ctx.roundRect(-8, -4, 16, 30, 8);
    strokeFill(ctx, isBareLeg ? PALETTE.skin : '#2b2c44', 2.3);

    // Socks for school / date / formal
    if (sockColor) {
      ctx.beginPath();
      ctx.roundRect(-8, 12, 16, 16, 4);
      strokeFill(ctx, sockColor, 2);
    }

    // Cute rounded chibi shoe
    ctx.beginPath();
    ctx.ellipse(idx === 0 ? -2 : 2, 31, 12, 7.5, 0, 0, Math.PI * 2);
    strokeFill(ctx, shoeColor, 2.3);
    // Shoe strap / highlight
    ctx.beginPath();
    ctx.ellipse(idx === 0 ? -4 : 0, 29, 4.5, 2, -0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();

    ctx.restore();
  }
}

function drawOutfitTorso(ctx, outfit, isRear) {
  ctx.save();

  // Neck
  ctx.beginPath();
  ctx.roundRect(92, 124, 16, 17, 6);
  strokeFill(ctx, PALETTE.skin, 2.1);
  // Chin cast shadow on neck
  ctx.beginPath();
  ctx.ellipse(100, 130, 7, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.skinShadow;
  ctx.fill();

  if (outfit === 'school') {
    // Sailor blouse
    ctx.beginPath();
    ctx.moveTo(76, 138);
    ctx.lineTo(124, 138);
    ctx.lineTo(128, 174);
    ctx.lineTo(72, 174);
    ctx.closePath();
    strokeFill(ctx, '#f7f5f2', 2.4);

    // Sailor collar
    ctx.beginPath();
    ctx.moveTo(74, 137);
    ctx.lineTo(126, 137);
    ctx.lineTo(isRear ? 122 : 100, isRear ? 156 : 161);
    if (isRear) ctx.lineTo(78, 156);
    ctx.closePath();
    strokeFill(ctx, '#263759', 2.2);

    // Crisp collar stripe
    ctx.strokeStyle = '#e7edf5';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (isRear) {
      ctx.moveTo(81, 152);
      ctx.lineTo(119, 152);
    } else {
      ctx.moveTo(80, 140);
      ctx.lineTo(100, 156);
      ctx.lineTo(120, 140);
    }
    ctx.stroke();

    // Red sailor bow on front
    if (!isRear) {
      ctx.beginPath();
      ctx.moveTo(100, 156);
      ctx.lineTo(90, 167);
      ctx.lineTo(97, 169);
      ctx.lineTo(100, 160);
      ctx.lineTo(103, 169);
      ctx.lineTo(110, 167);
      ctx.closePath();
      strokeFill(ctx, '#e0587c', 1.8);
      ctx.beginPath();
      ctx.arc(100, 157, 4, 0, Math.PI * 2);
      strokeFill(ctx, '#ff85a3', 1.6);
    }

    // Pleated navy skirt
    ctx.beginPath();
    ctx.moveTo(73, 171);
    ctx.lineTo(127, 171);
    ctx.lineTo(136, 198);
    ctx.lineTo(64, 198);
    ctx.closePath();
    strokeFill(ctx, '#233252', 2.4);
    // Skirt pleats
    ctx.strokeStyle = '#3c537f';
    ctx.lineWidth = 1.7;
    for (const px of [82, 94, 106, 118]) {
      ctx.beginPath();
      ctx.moveTo(px, 174);
      ctx.lineTo(px + (px - 100) * 0.25, 196);
      ctx.stroke();
    }
  } else if (outfit === 'date') {
    // Sakura rose blouse + flared dress
    ctx.beginPath();
    ctx.moveTo(76, 138);
    ctx.lineTo(124, 138);
    ctx.lineTo(138, 198);
    ctx.quadraticCurveTo(100, 205, 62, 198);
    ctx.closePath();
    const g = ctx.createLinearGradient(100, 138, 100, 200);
    g.addColorStop(0, '#ffdbe9');
    g.addColorStop(0.45, '#f29bc0');
    g.addColorStop(1, '#c65c8a');
    strokeFill(ctx, g, 2.4);

    // Waist ribbon
    ctx.beginPath();
    ctx.roundRect(72, 168, 56, 8, 4);
    strokeFill(ctx, '#8d3b62', 1.8);

    // Center bow or gold brooch
    if (!isRear) {
      ctx.beginPath();
      ctx.ellipse(100, 150, 8, 5, 0, 0, Math.PI * 2);
      strokeFill(ctx, '#fff5f9', 1.6);
      ctx.beginPath();
      ctx.arc(100, 150, 3.2, 0, Math.PI * 2);
      strokeFill(ctx, PALETTE.gold, 1.4);
    } else {
      ctx.beginPath();
      ctx.ellipse(91, 172, 9, 5, -0.25, 0, Math.PI * 2);
      ctx.ellipse(109, 172, 9, 5, 0.25, 0, Math.PI * 2);
      strokeFill(ctx, '#ffdbe9', 1.8);
    }
  } else if (outfit === 'formal') {
    // Tailored plum blazer + cream shirt + pleated skirt
    ctx.beginPath();
    ctx.moveTo(73, 137);
    ctx.lineTo(127, 137);
    ctx.lineTo(132, 178);
    ctx.lineTo(68, 178);
    ctx.closePath();
    strokeFill(ctx, '#39284f', 2.4);

    if (!isRear) {
      // Cream V-neck blouse + gold brooch
      ctx.beginPath();
      ctx.moveTo(88, 137);
      ctx.lineTo(112, 137);
      ctx.lineTo(100, 164);
      ctx.closePath();
      strokeFill(ctx, '#f8f1f5', 1.8);
      ctx.beginPath();
      ctx.arc(100, 154, 3.5, 0, Math.PI * 2);
      strokeFill(ctx, PALETTE.gold, 1.4);
      // Blazer gold buttons
      for (const by of [165, 172]) {
        ctx.beginPath();
        ctx.arc(95, by, 2.1, 0, Math.PI * 2);
        ctx.arc(105, by, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.gold;
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#6f558f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(100, 140);
      ctx.lineTo(100, 176);
      ctx.stroke();
    }

    // Matching skirt
    ctx.beginPath();
    ctx.moveTo(72, 176);
    ctx.lineTo(128, 176);
    ctx.lineTo(133, 198);
    ctx.lineTo(67, 198);
    ctx.closePath();
    strokeFill(ctx, '#2a1d3d', 2.3);
  } else if (outfit === 'swimsuit') {
    // Sporty aqua one-piece swimsuit
    ctx.beginPath();
    ctx.moveTo(80, 138);
    ctx.lineTo(120, 138);
    ctx.lineTo(124, 186);
    ctx.quadraticCurveTo(100, 198, 76, 186);
    ctx.closePath();
    const g = ctx.createLinearGradient(100, 138, 100, 196);
    g.addColorStop(0, '#369ca6');
    g.addColorStop(1, '#1e5b6e');
    strokeFill(ctx, g, 2.4);

    // Sporty pastel stripes
    ctx.strokeStyle = '#c8f7ee';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(81, 165);
    ctx.lineTo(119, 165);
    ctx.stroke();
    if (!isRear) {
      drawStar(ctx, 100, 153, 5.5, '#ffd4e0');
    }
  } else {
    // Default: Comfy oversized sage-mint hoodie
    ctx.beginPath();
    ctx.moveTo(72, 138);
    ctx.bezierCurveTo(66, 152, 65, 176, 68, 192);
    ctx.quadraticCurveTo(100, 198, 132, 192);
    ctx.bezierCurveTo(135, 176, 134, 152, 128, 138);
    ctx.closePath();
    const g = ctx.createLinearGradient(100, 138, 100, 196);
    g.addColorStop(0, '#5a998c');
    g.addColorStop(1, '#34635b');
    strokeFill(ctx, g, 2.5);

    // Hood collar / kangaroo pocket
    if (!isRear) {
      ctx.beginPath();
      ctx.roundRect(81, 168, 38, 17, 7);
      strokeFill(ctx, '#477f75', 1.8);
      // Hoodie drawstrings
      ctx.strokeStyle = '#e7faf5';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(93, 141);
      ctx.lineTo(92, 160);
      ctx.moveTo(107, 141);
      ctx.lineTo(108, 160);
      ctx.stroke();
      // Tiny mint emblem
      drawStar(ctx, 114, 152, 4.5, PALETTE.violet);
    } else {
      // Draped hood on back
      ctx.beginPath();
      ctx.moveTo(76, 137);
      ctx.quadraticCurveTo(100, 166, 124, 137);
      ctx.closePath();
      strokeFill(ctx, '#477f75', 2);
    }
  }

  ctx.restore();
}

function drawArms(ctx, state) {
  const { outfit, walking, walkPhase, dangling, greeting, eating, time } = state;
  const sleeveColor =
    outfit === 'school'
      ? '#f7f5f2'
      : outfit === 'date'
        ? '#ffdbe9'
        : outfit === 'formal'
          ? '#39284f'
          : outfit === 'swimsuit'
            ? PALETTE.skin
            : '#4d877c';

  const leftAngle = dangling
    ? -0.95 + Math.sin(time / 80) * 0.25
    : walking
      ? Math.sin(walkPhase) * 0.35
      : 0.12 + Math.sin(time / 900) * 0.04;

  const rightAngle = dangling
    ? 0.95 - Math.sin(time / 80) * 0.25
    : greeting
      ? -2.3 + Math.sin(time / 120) * 0.32
      : eating
        ? -1.65 + Math.sin(time / 220) * 0.1
        : walking
          ? -Math.sin(walkPhase) * 0.35
          : -0.12 - Math.sin(time / 900) * 0.04;

  // Left arm
  ctx.save();
  ctx.translate(72, 144);
  ctx.rotate(leftAngle);
  ctx.beginPath();
  ctx.roundRect(-8, -3, 15, 30, 8);
  strokeFill(ctx, sleeveColor, 2.3);
  ctx.beginPath();
  ctx.arc(0, 29, 6.2, 0, Math.PI * 2);
  strokeFill(ctx, PALETTE.skin, 2);
  ctx.restore();

  // Right arm
  ctx.save();
  ctx.translate(128, 144);
  ctx.rotate(rightAngle);
  ctx.beginPath();
  ctx.roundRect(-7, -3, 15, 30, 8);
  strokeFill(ctx, sleeveColor, 2.3);
  ctx.beginPath();
  ctx.arc(0, 29, 6.2, 0, Math.PI * 2);
  strokeFill(ctx, PALETTE.skin, 2);

  // Cute cel-shaded onigiri when eating!
  if (eating) {
    ctx.save();
    ctx.translate(2, 34);
    ctx.rotate(1.4);
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(13, 2, 10, 10);
    ctx.quadraticCurveTo(0, 13, -10, 10);
    ctx.quadraticCurveTo(-13, 2, 0, -12);
    ctx.closePath();
    strokeFill(ctx, '#fffdf9', 2);
    // Nori seaweed strip
    ctx.beginPath();
    ctx.roundRect(-5, 2, 10, 9, 2);
    strokeFill(ctx, '#22382f', 1.5);
    ctx.restore();
  }
  ctx.restore();
}

function drawAnimeEye(ctx, cx, cy, state, isSide = false) {
  const { expression, blinkAmount, gazeX, gazeY, time } = state;
  const rx = isSide ? 11.5 : 14.5;
  const ry = 16.5;

  ctx.save();
  ctx.translate(cx, cy);

  if (expression === 'happy' || expression === 'headpat') {
    // Joyful anime curved smiling eyes (^ ^)
    ctx.beginPath();
    ctx.moveTo(-rx + 1, 3);
    ctx.quadraticCurveTo(0, -11, rx - 1, 3);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (expression === 'dizzy') {
    // Cute cartoon spiral eyes (@ @)
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const spin = time / 180;
    for (let t = 0; t < Math.PI * 5; t += 0.25) {
      const rad = t * 0.72;
      const x = Math.cos(t + spin) * rad;
      const y = Math.sin(t + spin) * rad;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (expression === 'sleepy' || blinkAmount > 0.82) {
    // Peaceful resting eyelashes
    ctx.beginPath();
    ctx.moveTo(-rx, 3);
    ctx.quadraticCurveTo(0, 9, rx, 2);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    // Little outer lash flick
    ctx.beginPath();
    ctx.moveTo(rx - 2, 2);
    ctx.lineTo(rx + 3, -1);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }

  const openScale = Math.max(0.15, 1 - blinkAmount * 0.9);
  const panic = expression === 'panic' || expression === 'surprised';
  const annoyed = expression === 'annoyed';

  ctx.scale(1, openScale);

  // Sclera white
  ctx.beginPath();
  ctx.ellipse(0, 1, rx, ry * 0.92, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fffdfc';
  ctx.fill();

  // Clip inside eye shape for iris & shadows
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 1, rx, ry * 0.92, 0, 0, Math.PI * 2);
  ctx.clip();

  // Upper eyelid soft shadow on sclera
  ctx.fillStyle = 'rgba(130, 108, 178, 0.22)';
  ctx.fillRect(-rx - 2, -ry, rx * 2 + 4, ry * 0.58);

  // Cursor-tracked iris position
  const ix = Math.max(-4.5, Math.min(4.5, gazeX * 4.5));
  const iy = Math.max(-3.5, Math.min(3.5, gazeY * 3.5));
  const irisR = panic ? rx * 0.58 : rx * 0.78;
  const irisRy = panic ? ry * 0.62 : ry * 0.82;

  // Gradient anime iris
  const irisGrad = ctx.createLinearGradient(ix, iy - irisRy, ix, iy + irisRy);
  irisGrad.addColorStop(0, PALETTE.eyeTop);
  irisGrad.addColorStop(0.48, PALETTE.eyeMid);
  irisGrad.addColorStop(0.84, '#b89eff');
  irisGrad.addColorStop(1, PALETTE.eyeGlow);

  ctx.beginPath();
  ctx.ellipse(ix, iy + 1.5, irisR, irisRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();
  ctx.strokeStyle = PALETTE.eyeTop;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Luminous lower-iris crescent reflection
  ctx.beginPath();
  ctx.ellipse(ix, iy + irisRy * 0.52, irisR * 0.65, irisRy * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(159, 242, 224, 0.72)';
  ctx.fill();

  // Deep pupil
  ctx.beginPath();
  ctx.ellipse(ix, iy + 0.5, panic ? 2.5 : irisR * 0.42, panic ? 2.8 : irisRy * 0.44, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1b0f33';
  ctx.fill();

  // Dual anime sparkle catchlights!
  if (expression === 'starry') {
    drawStar(ctx, ix - 3, iy - 4, 5.2, '#ffffff');
    ctx.beginPath();
    ctx.arc(ix + 4.2, iy + 5, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(ix - irisR * 0.38, iy - irisRy * 0.38, 4.1, 3.3, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ix + irisR * 0.36, iy + irisRy * 0.36, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
  }

  // Half-lidded top cover when annoyed / pouting
  if (annoyed) {
    ctx.fillStyle = PALETTE.skin;
    ctx.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 0.62);
    ctx.beginPath();
    ctx.moveTo(-rx - 1, -ry * 0.38);
    ctx.lineTo(rx + 1, -ry * 0.38);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.restore(); // end eye clip

  // Thick curved upper anime eyelash + wing
  ctx.beginPath();
  ctx.moveTo(-rx - 1, -1);
  ctx.bezierCurveTo(-rx + 2, -ry - 2, rx - 2, -ry - 2, rx + 2.5, -2);
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 4.1;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Delicate lower lash accent
  ctx.beginPath();
  ctx.moveTo(-rx * 0.55, ry * 0.92);
  ctx.quadraticCurveTo(0, ry * 1.04, rx * 0.55, ry * 0.92);
  ctx.strokeStyle = 'rgba(35, 25, 54, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.restore();
}

function drawFaceAndFrontHair(ctx, state) {
  const { expression, direction, ahogeAngle, hairSway, outfit, time } = state;
  const isSide = direction === 'east' || direction === 'west';

  ctx.save();

  // Ears
  if (!isSide) {
    for (const ex of [55, 145]) {
      ctx.beginPath();
      ctx.ellipse(ex, 100, 6.5, 9, 0, 0, Math.PI * 2);
      strokeFill(ctx, PALETTE.skin, 2.2);
    }
  }

  // Soft chibi anime head contour (rounded cheeks, gentle tapered chin)
  ctx.beginPath();
  if (isSide) {
    ctx.moveTo(60, 74);
    ctx.bezierCurveTo(60, 42, 136, 40, 142, 82);
    // Cute anime profile nose & cheek
    ctx.lineTo(147, 99);
    ctx.quadraticCurveTo(144, 104, 141, 106);
    ctx.bezierCurveTo(140, 124, 124, 134, 98, 133);
    ctx.bezierCurveTo(68, 132, 58, 110, 60, 74);
  } else {
    ctx.moveTo(57, 84);
    ctx.bezierCurveTo(57, 42, 143, 42, 143, 84);
    ctx.bezierCurveTo(145, 112, 128, 132, 100, 134);
    ctx.bezierCurveTo(72, 132, 55, 112, 57, 84);
  }
  ctx.closePath();

  const skinGrad = ctx.createRadialGradient(96, 86, 12, 100, 96, 56);
  skinGrad.addColorStop(0, PALETTE.skinLight);
  skinGrad.addColorStop(0.68, PALETTE.skin);
  skinGrad.addColorStop(1, '#f7cfc0');
  strokeFill(ctx, skinGrad, 2.5);

  // Soft anime rosy cheeks + subtle diagonal blush hatch lines
  const highBlush = expression === 'happy' || expression === 'headpat' || expression === 'annoyed' || outfit === 'date';
  const cheekAlpha = highBlush ? 0.56 : 0.32;
  const cheeks = isSide ? [[123, 109]] : [[72, 109], [128, 109]];
  for (const [bx, by] of cheeks) {
    const bg = ctx.createRadialGradient(bx, by, 1, bx, by, 12);
    bg.addColorStop(0, `rgba(255, 135, 168, ${cheekAlpha})`);
    bg.addColorStop(1, 'rgba(255, 135, 168, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(bx, by, 12, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (highBlush) {
      ctx.strokeStyle = 'rgba(235, 92, 134, 0.55)';
      ctx.lineWidth = 1.4;
      for (const ox of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.moveTo(bx + ox - 2, by + 2.5);
        ctx.lineTo(bx + ox + 1.5, by - 2.5);
        ctx.stroke();
      }
    }
  }

  // Eyes
  if (isSide) {
    drawAnimeEye(ctx, 119, 95, state, true);
  } else {
    drawAnimeEye(ctx, 79, 95, state, false);
    drawAnimeEye(ctx, 121, 95, state, false);
  }

  // Tiny anime nose dot (front view)
  if (!isSide) {
    ctx.fillStyle = 'rgba(180, 118, 104, 0.65)';
    ctx.beginPath();
    ctx.arc(100, 106, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive anime mouth
  const mx = isSide ? 128 : 100;
  const my = 117;
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (expression === 'happy' || expression === 'headpat') {
    // Cute cat-smile (:3)
    ctx.moveTo(mx - 7, my - 1);
    ctx.quadraticCurveTo(mx - 3.5, my + 4.5, mx, my);
    ctx.quadraticCurveTo(mx + 3.5, my + 4.5, mx + 7, my - 1);
    ctx.stroke();
  } else if (expression === 'panic' || expression === 'surprised') {
    ctx.ellipse(mx, my + 1, 5.2, 6, 0, 0, Math.PI * 2);
    strokeFill(ctx, '#e67c92', 2);
  } else if (expression === 'annoyed') {
    // Pouty wavy mouth
    ctx.moveTo(mx - 6, my + 2);
    ctx.quadraticCurveTo(mx, my - 3.5, mx + 6, my + 2);
    ctx.stroke();
  } else if (expression === 'eating') {
    const open = Math.sin(time / 140) > 0;
    if (open) {
      ctx.ellipse(mx, my + 1, 5.5, 4.5, 0, 0, Math.PI * 2);
      strokeFill(ctx, '#e67c92', 2);
    } else {
      ctx.moveTo(mx - 5, my + 1);
      ctx.quadraticCurveTo(mx, my + 4, mx + 5, my + 1);
      ctx.stroke();
    }
  } else if (expression === 'sleepy') {
    ctx.arc(mx, my + 1, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#cf8592';
    ctx.fill();
  } else {
    // Warm subtle anime smile
    ctx.moveTo(mx - 5.5, my);
    ctx.quadraticCurveTo(mx, my + 4.2, mx + 5.5, my);
    ctx.stroke();
  }

  // Eyebrows (drawn cleanly above eyes)
  const browTilt = expression === 'annoyed' ? 4 : expression === 'panic' ? -4 : 0;
  ctx.strokeStyle = PALETTE.hairDark;
  ctx.lineWidth = 2.1;
  if (isSide) {
    ctx.beginPath();
    ctx.moveTo(110, 75 + browTilt * 0.4);
    ctx.quadraticCurveTo(119, 71 - browTilt * 0.5, 128, 74);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(68, 74 - browTilt);
    ctx.quadraticCurveTo(79, 70, 90, 74 + browTilt);
    ctx.moveTo(110, 74 + browTilt);
    ctx.quadraticCurveTo(121, 70, 132, 74 - browTilt);
    ctx.stroke();
  }

  // ── Layered Front Bangs & Framing Side Locks ──
  ctx.beginPath();
  ctx.moveTo(50, 94);
  ctx.bezierCurveTo(46, 48, 72, 28, 100, 28);
  ctx.bezierCurveTo(128, 28, 154, 48, 150, 94);
  // Right cheek framing lock
  ctx.bezierCurveTo(154 + hairSway * 0.6, 120, 148 + hairSway, 144, 138 + hairSway, 154);
  ctx.quadraticCurveTo(135 + hairSway * 0.6, 134, 138, 106);
  // Sweeping wispy anime bangs across forehead
  ctx.quadraticCurveTo(132, 74, 122, 86);
  ctx.quadraticCurveTo(116, 70, 107, 89);
  ctx.quadraticCurveTo(100, 68, 92, 88);
  ctx.quadraticCurveTo(83, 70, 77, 86);
  ctx.quadraticCurveTo(68, 74, 62, 106);
  // Left cheek framing lock
  ctx.quadraticCurveTo(65 + hairSway * 0.6, 134, 62 + hairSway, 154);
  ctx.bezierCurveTo(52 + hairSway, 144, 46 + hairSway * 0.6, 120, 50, 94);
  ctx.closePath();

  const bangGrad = ctx.createLinearGradient(100, 28, 100, 145);
  bangGrad.addColorStop(0, PALETTE.hairMid);
  bangGrad.addColorStop(0.55, PALETTE.hairBase);
  bangGrad.addColorStop(1, PALETTE.hairDark);
  strokeFill(ctx, bangGrad, 2.5);

  // Iconic Anime "Angel-Ring" Hair Highlight Halo!
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(64, 59);
  ctx.quadraticCurveTo(81, 49, 96, 57);
  ctx.quadraticCurveTo(100, 52, 105, 57);
  ctx.quadraticCurveTo(120, 49, 136, 59);
  ctx.quadraticCurveTo(120, 58, 104, 64);
  ctx.quadraticCurveTo(99, 60, 94, 64);
  ctx.quadraticCurveTo(80, 58, 64, 59);
  ctx.closePath();
  ctx.fillStyle = PALETTE.hairShine;
  ctx.fill();
  ctx.restore();

  // Signature Mint Star Hair Clip (on her right temple)
  drawStar(ctx, isSide ? 131 : 132, 73, 8.5, outfit === 'date' ? PALETTE.rose : PALETTE.mint);

  // Bouncing Spring-Physics Ahoge!
  ctx.save();
  ctx.translate(100, 30);
  ctx.rotate(ahogeAngle);
  ctx.beginPath();
  ctx.moveTo(-2, 2);
  ctx.bezierCurveTo(-6, -16, 10, -24, 18, -12);
  ctx.bezierCurveTo(11, -14, 3, -9, 3, 2);
  ctx.closePath();
  strokeFill(ctx, PALETTE.hairMid, 2.2);
  ctx.restore();

  ctx.restore();
}

function drawEmote(ctx, emote, emoteProgress) {
  if (!emote || emoteProgress >= 1) return;
  const alpha = emoteProgress < 0.2 ? emoteProgress / 0.2 : emoteProgress > 0.72 ? (1 - emoteProgress) / 0.28 : 1;
  const rise = emoteProgress * 22;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(154, 46 - rise);

  if (emote === 'heart') {
    ctx.fillStyle = PALETTE.rose;
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-12, -2, -10, -13, 0, -5);
    ctx.bezierCurveTo(10, -13, 12, -2, 0, 7);
    ctx.fill();
    ctx.stroke();
  } else if (emote === 'anger') {
    // Classic anime cross-vein 💢
    ctx.strokeStyle = '#ff5a7a';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(sx * 9, sy * 3);
      ctx.quadraticCurveTo(sx * 3, sy * 3, sx * 3, sy * 9);
      ctx.stroke();
    }
  } else if (emote === 'sweat') {
    // Anime panic sweatdrop 💧
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(7, -1, 7, 8, 0, 9);
    ctx.bezierCurveTo(-7, 8, -7, -1, 0, -10);
    strokeFill(ctx, '#8ee8ff', 1.8);
  } else if (emote === 'note') {
    ctx.fillStyle = PALETTE.mint;
    ctx.strokeStyle = PALETTE.line;
    ctx.font = '700 22px sans-serif';
    ctx.fillText('♪', -6, 6);
  } else if (emote === 'sparkle') {
    drawStar(ctx, 0, 0, 9.5, PALETTE.gold);
  }
  ctx.restore();
}

export function drawHekomiChan(ctx, state) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  const {
    direction = 'south',
    outfit = 'lazy',
    bob = 0,
    tilt = 0,
    hairSway = 0,
    sleeping = false,
    dangling = false,
    emote = null,
    emoteProgress = 1,
  } = state;

  const hairStyle = WARDROBE[outfit]?.hair || 'messy-bun';
  const isRear = direction === 'north';

  // Soft ground shadow (shrinks while dangling or hopping)
  if (!sleeping) {
    const shadowScale = dangling ? 0.55 : Math.max(0.65, 1 - Math.abs(bob) * 0.04);
    ctx.save();
    ctx.fillStyle = 'rgba(8, 9, 22, 0.34)';
    ctx.beginPath();
    ctx.ellipse(100, 228, 36 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(100, 140 + bob);
  ctx.rotate(tilt);
  ctx.translate(-100, -140);

  // Layer 1: Back hair
  drawBackHair(ctx, hairStyle, hairSway, isRear);

  // Layer 2: Legs & shoes
  drawLegs(ctx, state);

  // Layer 3: Torso / outfit
  drawOutfitTorso(ctx, outfit, isRear);

  // Layer 4: Arms (& onigiri prop if eating)
  drawArms(ctx, state);

  // Layer 5: Head (front / 3-4 side / rear)
  if (!isRear) {
    drawFaceAndFrontHair(ctx, state);
  } else {
    // Ahoge still bounces proudly from behind!
    ctx.save();
    ctx.translate(100, 30);
    ctx.rotate(state.ahogeAngle || 0);
    ctx.beginPath();
    ctx.moveTo(-2, 2);
    ctx.bezierCurveTo(-6, -16, 10, -24, 18, -12);
    ctx.bezierCurveTo(11, -14, 3, -9, 3, 2);
    ctx.closePath();
    strokeFill(ctx, PALETTE.hairMid, 2.2);
    ctx.restore();
  }

  ctx.restore();

  // Layer 6: Floating anime emote particle
  drawEmote(ctx, emote, emoteProgress);
}
