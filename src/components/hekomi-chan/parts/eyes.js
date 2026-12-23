import { px, rect } from '../pixel.js';

/**
 * Modular Anime Pixel Eyes, Brows, Blush & Mouth
 * Supports 4 eye styles × 6 eye colors × 9 live expressions + cursor-tracked pixel pupils.
 */

export const EYE_STYLES = [
  { id: 'classic', name: 'Sparkling', detail: 'Big glossy anime eyes' },
  { id: 'sleepy', name: 'Kuudere', detail: 'Cool half-lidded gaze' },
  { id: 'cat', name: 'Tsundere', detail: 'Cheeky winged lashes' },
  { id: 'starry', name: 'Genki', detail: 'Bright starry highlights' },
];

function drawOneFrontEye(ctx, x, y, eyeColor, eyeStyle, gazeX, gazeY, expression, blink) {
  const { lash, dark, mid, glow } = eyeColor;

  if (blink || expression === 'sleepy') {
    rect(ctx, x, y + 3, 5, 1, lash);
    px(ctx, x - 1, y + 2, lash);
    px(ctx, x + 5, y + 2, lash);
    return;
  }

  if (expression === 'happy' || expression === 'headpat') {
    // Joyful curved pixel ^ arch
    px(ctx, x, y + 3, lash);
    rect(ctx, x + 1, y + 2, 3, 1, lash);
    px(ctx, x + 4, y + 3, lash);
    return;
  }

  if (expression === 'dizzy') {
    // Pixel @ spiral
    rect(ctx, x, y + 1, 5, 5, lash);
    rect(ctx, x + 1, y + 2, 3, 3, '#fff7f2');
    px(ctx, x + 2, y + 3, lash);
    px(ctx, x + 3, y + 2, lash);
    return;
  }

  const gx = Math.max(-1, Math.min(1, Math.round(gazeX)));
  const gy = Math.max(-1, Math.min(1, Math.round(gazeY)));

  // Top thick curved eyelash
  rect(ctx, x, y, 5, 1, lash);
  if (eyeStyle === 'cat') {
    px(ctx, x - 1, y - 1, lash);
    px(ctx, x + 5, y - 1, lash);
  } else {
    px(ctx, x - 1, y + 1, lash);
    px(ctx, x + 5, y + 1, lash);
  }

  // Sclera white (5×5 eye area)
  const topOffset = eyeStyle === 'sleepy' || expression === 'annoyed' ? 2 : 1;
  rect(ctx, x, y + topOffset, 5, 6 - topOffset, '#fffaf7');

  // If annoyed, draw strong flat upper lid line
  if (expression === 'annoyed') {
    rect(ctx, x - 1, y + 1, 7, 1, lash);
  }

  if (expression === 'panic') {
    // Classic anime wide shock eyes with tiny shrunk pupil
    rect(ctx, x, y + 1, 5, 5, '#fffaf7');
    rect(ctx, x + 1 + gx, y + 2 + gy, 3, 3, mid);
    px(ctx, x + 2 + gx, y + 3 + gy, lash);
    px(ctx, x + 1, y + 2, '#ffffff');
    return;
  }

  // Colored layered anime iris (3×4 inside sclera, shifted by cursor gaze!)
  const ix = x + 1 + Math.max(-1, Math.min(1, gx));
  const iy = y + topOffset;
  const ih = 6 - topOffset;
  rect(ctx, ix, iy, 3, ih, mid);
  rect(ctx, ix, iy, 3, Math.min(2, ih), dark);
  // Luminous lower iris crescent
  rect(ctx, ix, y + 5, 3, 1, glow);
  // Crisp pupil center
  px(ctx, ix + 1, Math.min(y + 4, iy + 1 + Math.max(0, gy)), lash);
  // Iconic dual white anime catchlights!
  px(ctx, ix, iy, '#ffffff');
  if (eyeStyle === 'starry' || expression === 'starry') {
    px(ctx, ix + 2, y + 4, '#ffffff');
    px(ctx, ix + 1, y + 5, '#ffffff');
  } else {
    px(ctx, ix + 2, y + 4, '#ffffff');
  }
}

export function drawFaceFeatures(ctx, { skin, eyeColor, eyeStyle, direction, expression, blink, gazeX, gazeY, dy, time }) {
  if (direction === 'north') return;
  const isSide = direction === 'east' || direction === 'west';

  const highBlush = ['happy', 'headpat', 'annoyed'].includes(expression);

  if (isSide) {
    // Cute 3/4 anime profile eye placed cleanly on the forward cheek (x:25..29)
    drawOneFrontEye(ctx, 25, 20 + dy, eyeColor, eyeStyle, Math.max(0, gazeX), gazeY, expression, blink);
    // Cheek blush
    rect(ctx, 25, 26 + dy, highBlush ? 4 : 3, 1, skin.blush);
    if (highBlush) px(ctx, 26, 27 + dy, skin.blush);
    // Cute small anime side mouth
    if (expression === 'panic') {
      rect(ctx, 28, 28 + dy, 2, 2, '#d16b82');
    } else if (expression === 'happy' || expression === 'headpat') {
      rect(ctx, 28, 28 + dy, 2, 1, skin.o);
      px(ctx, 30, 27 + dy, skin.o);
    } else {
      rect(ctx, 28, 28 + dy, 2, 1, skin.o);
    }
    return;
  }

  // Front view: symmetrical large anime eyes at x=16 and x=27
  drawOneFrontEye(ctx, 16, 20 + dy, eyeColor, eyeStyle, gazeX, gazeY, expression, blink);
  drawOneFrontEye(ctx, 27, 20 + dy, eyeColor, eyeStyle, gazeX, gazeY, expression, blink);

  // Rosy anime blush under outer cheeks
  rect(ctx, 15, 26 + dy, highBlush ? 4 : 3, 1, skin.blush);
  rect(ctx, 29, 26 + dy, highBlush ? 4 : 3, 1, skin.blush);
  if (highBlush) {
    px(ctx, 16, 27 + dy, skin.blush);
    px(ctx, 31, 27 + dy, skin.blush);
  }

  // Expressive anime mouth (center x=24, y=28)
  const my = 28 + dy;
  if (expression === 'happy' || expression === 'headpat') {
    // Cute anime :3 cat-smile
    px(ctx, 22, my, skin.o);
    px(ctx, 23, my + 1, skin.o);
    px(ctx, 24, my, skin.o);
    px(ctx, 25, my + 1, skin.o);
    px(ctx, 26, my, skin.o);
  } else if (expression === 'panic' || expression === 'surprised') {
    rect(ctx, 23, my - 1, 2, 3, skin.o);
    px(ctx, 23, my, '#e87690');
    px(ctx, 24, my, '#e87690');
  } else if (expression === 'annoyed') {
    // Pouty ^ mouth
    px(ctx, 22, my + 1, skin.o);
    rect(ctx, 23, my, 2, 1, skin.o);
    px(ctx, 25, my + 1, skin.o);
  } else if (expression === 'eating') {
    const chew = Math.floor(time / 200) % 2;
    if (chew === 0) {
      rect(ctx, 23, my, 2, 2, '#d96c85');
    } else {
      rect(ctx, 23, my, 2, 1, skin.o);
    }
  } else if (expression === 'sleepy') {
    px(ctx, 24, my, '#cc8492');
  } else {
    // Gentle warm smile
    px(ctx, 22, my, skin.o);
    rect(ctx, 23, my + 1, 2, 1, skin.o);
    px(ctx, 25, my, skin.o);
  }
}
