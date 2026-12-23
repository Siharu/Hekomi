import { px, rect, stamp } from '../pixel.js';

/**
 * Modular Anime Pixel Hairstyles (6 styles × 6 colors × front/side/rear + animated ahoge)
 */

export const HAIR_STYLES = [
  { id: 'long', name: 'Long Waves', detail: 'Classic Hekomi waist-length' },
  { id: 'ponytail', name: 'Side Ponytail', detail: 'Bouncy anime side tail' },
  { id: 'twintails', name: 'Twin Tails', detail: 'Symmetrical long twin tails' },
  { id: 'buns', name: 'Twin Buns', detail: 'Cute odango double buns' },
  { id: 'messy', name: 'Messy Bun', detail: 'Cozy top bun + loose strands' },
  { id: 'bob', name: 'Hime Bob', detail: 'Crisp chin-length anime cut' },
];

const BACK_HAIR_LONG = [
  '.....oooooooooooooo.....',
  '...oommmmmmmmmmmmmmoo...',
  '..ombbbbbbbbbbbbbbbbmo..',
  '.ombbbbbbbbbbbbbbbbbbmo.',
  '.obbbbbbbbbbbbbbbbbbbbo.',
  'oobbbbbbbbbbbbbbbbbbbboo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obdbbbbbbbbbbbbbbbbbbddo',
  'obdbbbbbbbbbbbbbbbbbbddo',
  'obddbbbbbbbbbbbbbbbbdddo',
  'obddbbbbbbbbbbbbbbbbdddo',
  '.obddbbbbbbbbbbbbbbdddo.',
  '.obddbbbbbbbbbbbbbbdddo.',
  '.obdddbbbbbbbbbbbbddddo.',
  '.obdddbbbbbbbbbbbbddddo.',
  '..obdddbbbbbbbbbbddddo..',
  '..obddddbbbbbbbbdddddo..',
  '..obddddbbddbbbbdddddo..',
  '...obddo..oo..ooddddo...',
  '...oooo........oooooo...',
];

const BACK_HAIR_SHORT = [
  '.....oooooooooooooo.....',
  '...oommmmmmmmmmmmmmoo...',
  '..ombbbbbbbbbbbbbbbbmo..',
  '.ombbbbbbbbbbbbbbbbbbmo.',
  '.obbbbbbbbbbbbbbbbbbbbo.',
  'oobbbbbbbbbbbbbbbbbbbboo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbbbbbo',
  'obdbbbbbbbbbbbbbbbbbbddo',
  '.obddbbbbbbbbbbbbbbdddo.',
  '.oobdddbbbbbbbbbbddddoo.',
  '..oooodddddddddddddooo..',
  '.....oooooooooooooo.....',
];

const FRONT_BANGS = [
  '......oooooooooooo......',
  '....oommmmmmmmmmmmoo....',
  '...ombbbbbbbbbbbbbbmo...',
  '..ombbbbbbbbbbbbbbbbmo..',
  '..obbbssbbssssbbssbbbo..', // anime pixel angel-ring shine!
  '.oobbbbbbbbbbbbbbbbbboo.',
  '.obbbbbbbbbbbbbbbbbbbbo.',
  '.obbbbbbdbbbbbdbbbbbbbo.',
  '.obbbob.obbbbo.bobbbbbo.', // wispy parted bangs
  '.obbo...ob..bo...obbbbo.',
  '.obbo....o..o.....obbbo.',
  '.obbo.............obbbo.',
  '.obdo.............obddo.',
  '.obdo.............obddo.',
  '.obdo.............obddo.',
  '..odo.............oddo..',
  '..oo...............ooo..',
];

// Clean 3/4 side bangs framing the back of the head and forehead cleanly!
const SIDE_BANGS = [
  '....oooooooooooo....',
  '..oommmmmmmmmmmmoo..',
  '.ombbbbbbbbbbbbbbmo.',
  '.obbbssbbssssbbssbo.',
  'oobbbbbbbbbbbbbbbboo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbobbbbbo',
  'obbbbbbbbbbo..obbbbo',
  'obbbbbbbbbo....obbo.',
  'obbbbbbbbbo......oo.',
  'obbbbbbbbo..........',
  'obbbbbbddo..........',
  'obbbbbdddo..........',
  '.obbbdddo...........',
  '.oobdddoo...........',
  '..oooooo............',
];

export function drawBackHair(ctx, { hair, hairColor, direction, sway, dy }) {
  const map = { o: hairColor.o, d: hairColor.d, b: hairColor.b, m: hairColor.m, s: hairColor.s };
  const s = Math.round(sway || 0);
  const shortBase = ['bob', 'buns', 'messy'].includes(hair);

  // Extra volumetric hair attachments behind the silhouette
  if (hair === 'ponytail') {
    const px0 = direction === 'east' || direction === 'west' ? 11 + s : 33 + s;
    rect(ctx, px0, 15 + dy, 7, 19, hairColor.o);
    rect(ctx, px0 + 1, 16 + dy, 5, 17, hairColor.b);
    rect(ctx, px0 + 2, 17 + dy, 2, 12, hairColor.m);
    rect(ctx, px0 + 1, 30 + dy, 4, 4, hairColor.d);
    rect(ctx, px0 + 1, 34 + dy, 3, 2, hairColor.o);
  } else if (hair === 'twintails') {
    for (const tx of direction === 'east' || direction === 'west' ? [9 + s] : [6 + s, 35 + s]) {
      rect(ctx, tx, 16 + dy, 7, 25, hairColor.o);
      rect(ctx, tx + 1, 17 + dy, 5, 23, hairColor.b);
      rect(ctx, tx + 2, 18 + dy, 2, 15, hairColor.m);
      rect(ctx, tx + 1, 34 + dy, 4, 6, hairColor.d);
      // Hair tie dot
      rect(ctx, tx + 1, 16 + dy, 5, 2, '#f0789c');
    }
  } else if (hair === 'buns') {
    for (const bx of direction === 'east' || direction === 'west' ? [13] : [9, 32]) {
      rect(ctx, bx, 8 + dy, 7, 7, hairColor.o);
      rect(ctx, bx + 1, 9 + dy, 5, 5, hairColor.b);
      rect(ctx, bx + 2, 10 + dy, 2, 2, hairColor.m);
      px(ctx, bx + 2, 10 + dy, hairColor.s);
    }
  } else if (hair === 'messy') {
    rect(ctx, 19, 5 + dy, 10, 6, hairColor.o);
    rect(ctx, 20, 6 + dy, 8, 4, hairColor.b);
    rect(ctx, 21, 7 + dy, 5, 2, hairColor.m);
    px(ctx, 29, 7 + dy, hairColor.b);
    px(ctx, 30, 8 + dy, hairColor.o);
  }

  // Main back hair silhouette
  if (direction === 'east' || direction === 'west') {
    const sideBack = shortBase
      ? [
          '....oooooooo..',
          '..oommmmmmmmo.',
          '.ombbbbbbbbbo.',
          '.obbbbbbbbbbo.',
          'oobbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obdbbbbbbbbbo.',
          'obddbbbbbbbbo.',
          '.obddbbbbbbbo.',
          '.oobdddbbbbbo.',
          '..oooodddddoo.',
          '.....ooooooo..',
        ]
      : [
          '....oooooooo..',
          '..oommmmmmmmo.',
          '.ombbbbbbbbbo.',
          '.obbbbbbbbbbo.',
          'oobbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obbbbbbbbbbbo.',
          'obdbbbbbbbbbo.',
          'obdbbbbbbbbbo.',
          'obddbbbbbbbbo.',
          'obddbbbbbbbbo.',
          'obddbbbbbbbbo.',
          'obdddbbbbbbbo.',
          '.obdddbbbbbbo.',
          '.obddddbbbbbo.',
          '.obddddbbbbbo.',
          '..obdddbbbbbo.',
          '..oobdddbbbbo.',
          '...oobdddooo..',
          '....oooooo....',
        ];
    stamp(ctx, sideBack, 11 + s, 10 + dy, map);
  } else {
    stamp(ctx, shortBase ? BACK_HAIR_SHORT : BACK_HAIR_LONG, 12 + Math.round(s * 0.4), 10 + dy, map);
  }
}

const REAR_CROWN = [
  '.....oooooooooo.....',
  '...oommmmmmmmmmoo...',
  '..ombbbbbbbbbbbbmo..',
  '.ombbbbbbbbbbbbbbmo.',
  '.obbbssbbssssbbssbo.',
  'oobbbbbbbbbbbbbbbboo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbbbbbo',
  'obdbbbbbbbbbbbbbbddo',
  'obddbbbbbbbbbbbbdddo',
  '.obdddbbbbbbbbbdddo.',
  '.oobddddbbbbbbddddo.',
  '..oooodddddddddooo..',
  '.....oooooooooo.....',
];

export function drawFrontHair(ctx, { hairColor, direction, ahogeFrame, dy }) {
  const map = { o: hairColor.o, d: hairColor.d, b: hairColor.b, m: hairColor.m, s: hairColor.s };

  if (direction === 'north') {
    stamp(ctx, REAR_CROWN, 14, 10 + dy, map);
  } else if (direction === 'east' || direction === 'west') {
    stamp(ctx, SIDE_BANGS, 14, 10 + dy, map);
  } else {
    stamp(ctx, FRONT_BANGS, 12, 10 + dy, map);
  }

  // Animated bouncing pixel ahoge cowlick!
  const aTilt = [0, 1, 0, -1][ahogeFrame % 4];
  px(ctx, 23, 9 + dy, hairColor.o);
  px(ctx, 24, 9 + dy, hairColor.m);
  px(ctx, 23 + aTilt, 8 + dy, hairColor.m);
  px(ctx, 24 + aTilt, 7 + dy, hairColor.s);
  px(ctx, 25 + aTilt, 7 + dy, hairColor.m);
  px(ctx, 26 + aTilt, 8 + dy, hairColor.o);
}
