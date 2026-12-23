import { px, rect } from '../pixel.js';

/**
 * Modular Pixel Outfits (6 outfits × front/side/rear + sleeve palette export)
 */

export const OUTFITS = [
  { id: 'hoodie', name: 'Mint Hoodie', detail: 'Cozy oversized sage hoodie', swatch: 'linear-gradient(135deg, #2d5c55, #7be4cc)' },
  { id: 'school', name: 'Sailor Uniform', detail: 'Navy collar + pleated skirt', swatch: 'linear-gradient(135deg, #233252 50%, #f5f2eb 50%)' },
  { id: 'date', name: 'Sakura Dress', detail: 'Rose ribbon layered dress', swatch: 'linear-gradient(135deg, #8c3b5e, #f49fc2)' },
  { id: 'formal', name: 'Evening Blazer', detail: 'Plum tailored jacket + gold', swatch: 'linear-gradient(135deg, #2e2042, #a894f9)' },
  { id: 'cyber', name: 'Cyber Street', detail: 'Obsidian tech jacket + mint', swatch: 'linear-gradient(135deg, #191d2b, #6ec4b0)' },
  { id: 'swimsuit', name: 'Beach Episode', detail: 'Sporty aqua one-piece', swatch: 'linear-gradient(135deg, #1d5d6e, #63d2d6)' },
];

export function getSleeveColors(outfit, skin) {
  if (outfit === 'school') return { sleeveColor: '#f5f2eb', sleeveShade: '#d8d3c8' };
  if (outfit === 'date') return { sleeveColor: '#ffd9e8', sleeveShade: '#e3a8c0' };
  if (outfit === 'formal') return { sleeveColor: '#3a2952', sleeveShade: '#261a38' };
  if (outfit === 'cyber') return { sleeveColor: '#23283b', sleeveShade: '#161a29' };
  if (outfit === 'swimsuit') return { sleeveColor: skin.b, sleeveShade: skin.s };
  return { sleeveColor: '#4c877c', sleeveShade: '#34635b' };
}

export function drawOutfitTorso(ctx, { outfit, direction, dy }) {
  const o = '#191424';
  const isRear = direction === 'north';
  const isSide = direction === 'east' || direction === 'west';
  const x = isSide ? 18 : 16;
  const w = isSide ? 12 : 16;

  if (outfit === 'school') {
    // White sailor blouse
    rect(ctx, x, 34 + dy, w, 10, o);
    rect(ctx, x + 1, 35 + dy, w - 2, 8, '#f5f2eb');
    // Navy sailor collar
    rect(ctx, x + 1, 35 + dy, w - 2, isRear ? 5 : 4, '#243454');
    rect(ctx, x + 2, 38 + dy, w - 4, 1, '#e8edf5');
    if (!isRear && !isSide) {
      // Crisp crimson bow
      rect(ctx, 22, 38 + dy, 4, 3, '#d94c6d');
      px(ctx, 23, 39 + dy, '#ff94ae');
      px(ctx, 22, 41 + dy, '#b53654');
      px(ctx, 25, 41 + dy, '#b53654');
    }
    // Pleated navy skirt
    rect(ctx, x - 1, 43 + dy, w + 2, 8, o);
    rect(ctx, x, 44 + dy, w, 6, '#22314f');
    for (let px0 = x + 2; px0 < x + w - 1; px0 += 3) {
      rect(ctx, px0, 44 + dy, 1, 6, '#394f7a');
    }
    return;
  }

  if (outfit === 'date') {
    // Sakura rose bodice + flared skirt
    rect(ctx, x, 34 + dy, w, 10, o);
    rect(ctx, x + 1, 35 + dy, w - 2, 8, '#ffd9e8');
    rect(ctx, x + 1, 41 + dy, w - 2, 2, '#91385e');
    // Flared layered rose skirt
    rect(ctx, x - 1, 43 + dy, w + 2, 8, o);
    rect(ctx, x, 44 + dy, w, 6, '#d96c98');
    rect(ctx, x, 48 + dy, w, 2, '#b34b76');
    if (!isRear && !isSide) {
      rect(ctx, 23, 37 + dy, 2, 2, '#f4cb77');
    } else if (isRear) {
      rect(ctx, 21, 41 + dy, 6, 3, '#ffd9e8');
      rect(ctx, 23, 42 + dy, 2, 2, '#d96c98');
    }
    return;
  }

  if (outfit === 'formal') {
    // Tailored plum blazer
    rect(ctx, x, 34 + dy, w, 11, o);
    rect(ctx, x + 1, 35 + dy, w - 2, 9, '#3a2952');
    rect(ctx, x + 1, 35 + dy, 2, 9, '#281b3b');
    if (!isRear && !isSide) {
      rect(ctx, 22, 35 + dy, 4, 6, '#f5eff2');
      rect(ctx, 23, 37 + dy, 2, 3, '#e2b45d');
      px(ctx, 21, 41 + dy, '#e2b45d');
      px(ctx, 26, 41 + dy, '#e2b45d');
    } else if (isRear) {
      rect(ctx, 23, 36 + dy, 2, 7, '#584178');
    }
    // Dark formal skirt
    rect(ctx, x, 44 + dy, w, 7, o);
    rect(ctx, x + 1, 45 + dy, w - 2, 5, '#271c38');
    return;
  }

  if (outfit === 'cyber') {
    // Obsidian streetwear cropped tech jacket + mint accents
    rect(ctx, x, 34 + dy, w, 16, o);
    rect(ctx, x + 1, 35 + dy, w - 2, 14, '#212638');
    rect(ctx, x + 1, 35 + dy, w - 2, 2, '#6ec4b0'); // tech collar trim
    if (!isRear && !isSide) {
      rect(ctx, 22, 37 + dy, 4, 9, '#141724');
      rect(ctx, 23, 38 + dy, 2, 5, '#a894f9'); // inner graphic
      rect(ctx, x + 1, 46 + dy, w - 2, 1, '#6ec4b0');
    } else if (isRear) {
      rect(ctx, 20, 39 + dy, 8, 5, '#6ec4b0');
      rect(ctx, 21, 40 + dy, 6, 3, '#212638');
    }
    return;
  }

  if (outfit === 'swimsuit') {
    rect(ctx, x + 1, 34 + dy, w - 2, 16, o);
    rect(ctx, x + 2, 35 + dy, w - 4, 14, '#298391');
    rect(ctx, x + 2, 35 + dy, 2, 14, '#1b5a69');
    rect(ctx, x + 2, 42 + dy, w - 4, 2, '#baf2eb');
    if (!isRear && !isSide) {
      px(ctx, 23, 38 + dy, '#ffd1dc');
      px(ctx, 24, 38 + dy, '#ffd1dc');
    }
    return;
  }

  // Default: Classic Hekomi cozy sage-mint oversized hoodie!
  rect(ctx, x - 1, 34 + dy, w + 2, 17, o);
  rect(ctx, x, 35 + dy, w, 15, '#4c877c');
  rect(ctx, x, 35 + dy, 2, 15, '#34635b');
  rect(ctx, x + w - 2, 35 + dy, 2, 15, '#34635b');
  // Bottom ribbing
  rect(ctx, x, 48 + dy, w, 2, '#2d5750');
  if (!isRear && !isSide) {
    // Hood drawstrings + kangaroo pocket + tiny violet star patch
    rect(ctx, 21, 35 + dy, 1, 5, '#e8faf5');
    rect(ctx, 26, 35 + dy, 1, 5, '#e8faf5');
    rect(ctx, 19, 43 + dy, 10, 5, '#3b6e64');
    rect(ctx, 20, 44 + dy, 8, 3, '#4c877c');
    px(ctx, 28, 38 + dy, '#b9a2ff');
  } else if (isRear) {
    // Cozy draped hood resting across upper back
    rect(ctx, 18, 35 + dy, 12, 6, '#396b61');
    rect(ctx, 19, 36 + dy, 10, 4, '#5fa396');
  }
}
