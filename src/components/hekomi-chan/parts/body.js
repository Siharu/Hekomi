import { rect, stamp } from '../pixel.js';

/**
 * Modular Chibi Anime Pixel Body (48×64 grid)
 * Center X = 24. Head spans x:12..35, y:10..31. Torso spans y:32..49. Legs y:50..60.
 */

const HEAD_FRONT = [
  '.....oooooooooo.....',
  '...oooollllllmooo...',
  '..oobllllllllllboo..',
  '.oobbbbbbbbbbbbbboo.',
  '.obbbbbbbbbbbbbbbbo.',
  'oobbbbbbbbbbbbbbbboo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'osbbbbbbbbbbbbbbbbso',
  'osbbbbbbbbbbbbbbbbso',
  '.osbbbbbbbbbbbbbbso.',
  '.oosbbbbbbbbbbbbsoo.',
  '..oosssbbbbbbsssoo..',
  '....ooossssssooo....',
  '......oooooooo......',
];

// Clean cute 3/4 side-facing anime chibi head (facing right -> East; West flips canvas!)
const HEAD_SIDE = [
  '....oooooooooo....',
  '..ooollllllllooo..',
  '.oobllllllllllboo.',
  '.obbbbbbbbbbbbbbo.',
  'oobbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbboo', // tiny cute anime nose tip!
  'obbbbbbbbbbbbbbbbo',
  'osbbbbbbbbbbbbbbbo',
  'osbbbbbbbbbbbbbbso',
  '.osbbbbbbbbbbbbso.',
  '.oosbbbbbbbbbbsoo.',
  '..oosssbbbbsssoo..',
  '....oooooooooo....',
];

export function drawHeadBase(ctx, skin, direction, dy) {
  const map = { o: skin.o, s: skin.s, b: skin.b, l: skin.l, m: skin.l };
  if (direction === 'north') {
    // Neck only for rear view (back hair covers skull)
    rect(ctx, 21, 31 + dy, 6, 4, skin.o);
    rect(ctx, 22, 31 + dy, 4, 3, skin.s);
    return;
  }
  if (direction === 'east' || direction === 'west') {
    // Neck
    rect(ctx, 21, 31 + dy, 5, 4, skin.o);
    rect(ctx, 22, 31 + dy, 3, 3, skin.s);
    stamp(ctx, HEAD_SIDE, 15, 14 + dy, map);
    return;
  }
  // Front neck + ears + head
  rect(ctx, 21, 31 + dy, 6, 4, skin.o);
  rect(ctx, 22, 31 + dy, 4, 3, skin.s);
  rect(ctx, 22, 33 + dy, 4, 1, skin.b);
  // Subtle ears peeking under hair
  rect(ctx, 12, 22 + dy, 2, 4, skin.o);
  rect(ctx, 13, 23 + dy, 1, 2, skin.s);
  rect(ctx, 34, 22 + dy, 2, 4, skin.o);
  rect(ctx, 34, 23 + dy, 1, 2, skin.s);
  stamp(ctx, HEAD_FRONT, 14, 14 + dy, map);
}

export function drawLegs(ctx, { skin, outfit, direction, walking, walkFrame, dangling, sitting, sleeping, dy, time }) {
  const isBare = ['school', 'date', 'swimsuit', 'formal'].includes(outfit);
  const legColor = isBare ? skin.b : '#26293d';
  const legShade = isBare ? skin.s : '#1a1c2b';
  const sock = outfit === 'school' ? '#f5f2eb' : outfit === 'date' ? '#ffe6f0' : outfit === 'formal' ? '#2c223b' : null;
  const shoe =
    outfit === 'school' ? '#3d2431' : outfit === 'date' ? '#8c3b5e' : outfit === 'swimsuit' ? '#3daab0' : '#242038';
  const shoeLight =
    outfit === 'school' ? '#633c50' : outfit === 'date' ? '#b85680' : outfit === 'swimsuit' ? '#7de3e0' : '#433d61';
  const o = '#191424';

  if (sleeping) {
    // Tucked feet visible slightly
    rect(ctx, 18, 51 + dy, 5, 6, o);
    rect(ctx, 19, 51 + dy, 3, 5, legColor);
    rect(ctx, 25, 51 + dy, 5, 6, o);
    rect(ctx, 26, 51 + dy, 3, 5, legColor);
    return;
  }

  let ldx = 0;
  let ldy = 0;
  let rdx = 0;
  let rdy = 0;

  if (dangling) {
    const kick = Math.floor(time / 85) % 4;
    ldy = [0, -2, 0, 1][kick];
    rdy = [0, 1, 0, -2][kick];
    ldx = [-1, -2, -1, 0][kick];
    rdx = [1, 0, 1, 2][kick];
  } else if (sitting) {
    const sw = Math.floor(time / 450) % 2;
    ldy = sw ? -1 : 0;
    rdy = sw ? 0 : -1;
    ldx = -1;
    rdx = 1;
  } else if (walking) {
    const f = walkFrame % 4;
    if (direction === 'east' || direction === 'west') {
      ldx = [-2, 0, 2, 0][f];
      rdx = [2, 0, -2, 0][f];
      ldy = [0, -1, 0, 0][f];
      rdy = [0, 0, 0, -1][f];
    } else {
      ldy = [0, -2, 0, 0][f];
      rdy = [0, 0, 0, -2][f];
    }
  }

  for (const [bx, dx, offY] of [
    [18, ldx, ldy],
    [25, rdx, rdy],
  ]) {
    const x = bx + dx;
    const y = 49 + dy + offY;
    // Leg column
    rect(ctx, x, y, 5, 9, o);
    rect(ctx, x + 1, y, 3, 8, legColor);
    rect(ctx, x + 1, y, 1, 8, legShade);
    if (sock) {
      rect(ctx, x + 1, y + 3, 3, 5, sock);
    }
    // Cute rounded pixel shoe
    rect(ctx, x - 1, y + 7, 7, 4, o);
    rect(ctx, x, y + 8, 5, 2, shoe);
    rect(ctx, x + 1, y + 8, 2, 1, shoeLight);
  }
}

export function drawArms(ctx, { skin, sleeveColor, sleeveShade, direction, walking, walkFrame, dangling, greeting, eating, reading, sleeping, dy, time }) {
  const o = '#191424';
  const isSide = direction === 'east' || direction === 'west';

  if (sleeping) {
    // Hands tucked near chest
    rect(ctx, 14, 37 + dy, 5, 7, o);
    rect(ctx, 15, 38 + dy, 3, 5, sleeveColor);
    rect(ctx, 29, 37 + dy, 5, 7, o);
    rect(ctx, 30, 38 + dy, 3, 5, sleeveColor);
    return;
  }

  if (dangling) {
    // Arms lifted in cute panic!
    const wig = Math.floor(time / 110) % 2;
    // Left raised arm
    rect(ctx, 10, 32 - wig + dy, 6, 5, o);
    rect(ctx, 11, 33 - wig + dy, 4, 3, sleeveColor);
    rect(ctx, 9, 31 - wig + dy, 3, 3, skin.b);
    // Right raised arm
    rect(ctx, 32, 32 + wig + dy, 6, 5, o);
    rect(ctx, 33, 33 + wig + dy, 4, 3, sleeveColor);
    rect(ctx, 36, 31 + wig + dy, 3, 3, skin.b);
    return;
  }

  if (reading && !isSide) {
    // Both arms angled inward holding a tiny manga book
    rect(ctx, 13, 36 + dy, 5, 9, o);
    rect(ctx, 14, 37 + dy, 3, 6, sleeveColor);
    rect(ctx, 16, 42 + dy, 4, 3, skin.b);
    rect(ctx, 30, 36 + dy, 5, 9, o);
    rect(ctx, 31, 37 + dy, 3, 6, sleeveColor);
    rect(ctx, 28, 42 + dy, 4, 3, skin.b);
    return;
  }

  const f = walkFrame % 4;
  const lSwing = walking ? [-2, 0, 2, 0][f] : Math.floor(time / 650) % 2 === 0 ? 0 : 1;
  const rSwing = walking ? [2, 0, -2, 0][f] : Math.floor(time / 650) % 2 === 0 ? 1 : 0;

  if (isSide) {
    // Side view: one visible arm swinging cleanly along side of torso
    const sx = 21 + lSwing;
    rect(ctx, sx, 36 + dy, 5, 11, o);
    rect(ctx, sx + 1, 37 + dy, 3, 7, sleeveColor);
    rect(ctx, sx + 1, 37 + dy, 1, 7, sleeveShade);
    rect(ctx, sx + 1, 44 + dy, 3, 2, skin.b);
    return;
  }

  // Left arm (normal / walking)
  rect(ctx, 12, 36 + lSwing + dy, 5, 11, o);
  rect(ctx, 13, 37 + lSwing + dy, 3, 7, sleeveColor);
  rect(ctx, 13, 37 + lSwing + dy, 1, 7, sleeveShade);
  rect(ctx, 13, 44 + lSwing + dy, 3, 2, skin.b);

  // Right arm (greeting wave, eating onigiri, or normal/walking)
  if (greeting) {
    const wave = [0, -1, -2, -1][Math.floor(time / 130) % 4];
    rect(ctx, 31, 35 + dy, 5, 7, o);
    rect(ctx, 32, 36 + dy, 3, 5, sleeveColor);
    rect(ctx, 34, 29 + wave + dy, 5, 8, o);
    rect(ctx, 35, 30 + wave + dy, 3, 6, skin.b);
    rect(ctx, 36, 28 + wave + dy, 3, 3, skin.l);
  } else if (eating) {
    const chew = Math.floor(time / 220) % 2;
    rect(ctx, 31, 36 + dy, 5, 7, o);
    rect(ctx, 32, 37 + dy, 3, 5, sleeveColor);
    rect(ctx, 29, 32 - chew + dy, 5, 6, o);
    rect(ctx, 30, 33 - chew + dy, 3, 4, skin.b);
  } else {
    rect(ctx, 31, 36 + rSwing + dy, 5, 11, o);
    rect(ctx, 32, 37 + rSwing + dy, 3, 7, sleeveColor);
    rect(ctx, 34, 37 + rSwing + dy, 1, 7, sleeveShade);
    rect(ctx, 32, 44 + rSwing + dy, 3, 2, skin.b);
  }
}
