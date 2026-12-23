import { px, rect } from '../pixel.js';

/**
 * Modular Pixel Accessories (mix & match independently of hair and outfit!)
 */

export const ACCESSORIES = [
  { id: 'starclip', name: 'Mint Star Clip', detail: 'Classic Hekomi sparkle pin' },
  { id: 'catears', name: 'Nekomimi Ears', detail: 'Cute twitching pixel cat ears' },
  { id: 'glasses', name: 'Round Glasses', detail: 'Scholarly late-night frames' },
  { id: 'headphones', name: 'Studio Cans', detail: 'Cozy mint over-ear headphones' },
  { id: 'ribbon', name: 'Sakura Bow', detail: 'Oversized pink hair ribbon' },
  { id: 'halo', name: 'Pixel Halo', detail: 'Floating golden ring' },
  { id: 'none', name: 'None', detail: 'Clean minimal look' },
];

export function drawAccessory(ctx, { accessory, direction, dy, time }) {
  if (!accessory || accessory === 'none') return;
  const o = '#191424';
  const isRear = direction === 'north';
  const isSide = direction === 'east' || direction === 'west';

  if (accessory === 'starclip') {
    if (isRear) return;
    const cx = isSide ? 26 : 31;
    const cy = 16 + dy;
    rect(ctx, cx - 1, cy, 3, 1, '#7be4cc');
    rect(ctx, cx, cy - 1, 1, 3, '#7be4cc');
    px(ctx, cx, cy, '#ffffff');
    return;
  }

  if (accessory === 'catears') {
    const twitch = Math.floor(time / 1800) % 6 === 0 ? 1 : 0;
    const positions = isSide ? [17, 25] : [14, 28];
    for (const ex of positions) {
      rect(ctx, ex, 8 + dy + twitch, 6, 5, o);
      rect(ctx, ex + 1, 7 + dy + twitch, 4, 5, '#3b2b54');
      rect(ctx, ex + 2, 9 + dy + twitch, 2, 3, '#f49fc2');
    }
    return;
  }

  if (accessory === 'glasses') {
    if (isRear) return;
    const frame = '#d8c9a8';
    const lens = 'rgba(180, 235, 255, 0.28)';
    if (isSide) {
      rect(ctx, 24, 20 + dy, 7, 5, frame);
      rect(ctx, 25, 21 + dy, 5, 3, lens);
      rect(ctx, 18, 22 + dy, 6, 1, frame);
      return;
    }
    // Twin thin frames + bridge
    rect(ctx, 15, 20 + dy, 7, 1, frame);
    rect(ctx, 15, 25 + dy, 7, 1, frame);
    rect(ctx, 15, 20 + dy, 1, 6, frame);
    rect(ctx, 21, 20 + dy, 1, 6, frame);
    rect(ctx, 16, 21 + dy, 5, 4, lens);

    rect(ctx, 22, 22 + dy, 4, 1, frame);

    rect(ctx, 26, 20 + dy, 7, 1, frame);
    rect(ctx, 26, 25 + dy, 7, 1, frame);
    rect(ctx, 26, 20 + dy, 1, 6, frame);
    rect(ctx, 32, 20 + dy, 1, 6, frame);
    rect(ctx, 27, 21 + dy, 5, 4, lens);
    return;
  }

  if (accessory === 'headphones') {
    // Headband over crown
    rect(ctx, 13, 9 + dy, 22, 2, o);
    rect(ctx, 14, 9 + dy, 20, 1, '#555c78');
    if (isSide) {
      rect(ctx, 19, 19 + dy, 6, 8, o);
      rect(ctx, 20, 20 + dy, 4, 6, '#2b3045');
      rect(ctx, 21, 21 + dy, 2, 4, '#6ec4b0');
      return;
    }
    for (const hx of [10, 34]) {
      rect(ctx, hx, 18 + dy, 4, 8, o);
      rect(ctx, hx + 1, 19 + dy, 2, 6, '#2b3045');
      rect(ctx, hx + 1, 20 + dy, 2, 3, '#6ec4b0');
    }
    return;
  }

  if (accessory === 'ribbon') {
    const rx = isSide ? 13 : isRear ? 19 : 29;
    const ry = isRear ? 13 + dy : 11 + dy;
    rect(ctx, rx, ry, 9, 5, o);
    rect(ctx, rx + 1, ry + 1, 3, 3, '#e8688c');
    rect(ctx, rx + 5, ry + 1, 3, 3, '#e8688c');
    rect(ctx, rx + 4, ry + 2, 1, 2, '#ffd4e2');
    return;
  }

  if (accessory === 'halo') {
    const floatY = Math.round(Math.sin(time / 400));
    rect(ctx, 17, 3 + floatY + dy, 14, 3, '#e2b45d');
    rect(ctx, 19, 4 + floatY + dy, 10, 1, '#fff4c2');
  }
}
