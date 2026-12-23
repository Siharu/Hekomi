import { px, rect, stamp } from '../pixel.js';

/**
 * Modular Pixel Props (Onigiri, Manga Book, Cozy Futon) & Floating Anime Pixel Emotes
 */

export function drawHeldProp(ctx, { eating, reading, direction, dy, time }) {
  if (direction === 'north') return;
  const o = '#191424';

  if (eating) {
    const chew = Math.floor(time / 220) % 2;
    const ox = 27;
    const oy = 30 - chew + dy;
    // Crisp triangular pixel onigiri with nori seaweed wrap!
    stamp(ctx, [
      '..oo..',
      '.owwo.',
      'owwwwo',
      'ownnwo',
      'ooonoo',
    ], ox, oy, { o, w: '#fffbf5', n: '#1f3b31' });
    return;
  }

  if (reading && direction === 'south') {
    const pageFlip = Math.floor(time / 1200) % 2;
    // Cute open pixel manga volume held in front!
    rect(ctx, 16, 39 + dy, 16, 9, o);
    rect(ctx, 17, 40 + dy, 6, 7, '#f7f3eb');
    rect(ctx, 25, 40 + dy, 6, 7, '#f7f3eb');
    rect(ctx, 23, 40 + dy, 2, 7, '#a894f9'); // spine
    // Tiny comic panel ink lines
    rect(ctx, 18, 41 + dy, 4, 2, '#9c9ab0');
    rect(ctx, 18, 44 + dy, 4, 2, '#c5c3d4');
    rect(ctx, 26, 41 + dy, 4, 2, pageFlip ? '#c5c3d4' : '#9c9ab0');
    rect(ctx, 26, 44 + dy, 4, 2, '#9c9ab0');
  }
}

export function drawEmote(ctx, emote, progress) {
  if (!emote || progress >= 1) return;
  const rise = Math.round(progress * 8);
  const ox = 37;
  const oy = 10 - rise;
  const o = '#191424';

  if (emote === 'heart') {
    stamp(ctx, [
      '.oo.oo.',
      'orrorro',
      'orrrrro',
      '.orrro.',
      '..oro..',
      '...o...',
    ], ox, oy, { o, r: '#f26b8f' });
  } else if (emote === 'anger') {
    // Classic anime 💢 pixel vein
    stamp(ctx, [
      '.r...r.',
      'rr...rr',
      '.......',
      'rr...rr',
      '.r...r.',
    ], ox, oy, { r: '#ff5274' });
  } else if (emote === 'sweat') {
    stamp(ctx, [
      '..o..',
      '.obo.',
      'obbbo',
      'obwbo',
      '.ooo.',
    ], ox + 1, oy, { o, b: '#78dfff', w: '#ffffff' });
  } else if (emote === 'note') {
    stamp(ctx, [
      '...ooo',
      '...o.o',
      '...o..',
      '.ooo..',
      'oooo..',
    ], ox, oy, { o: '#6ec4b0' });
  } else if (emote === 'sparkle') {
    stamp(ctx, [
      '..y..',
      '..y..',
      'yywyy',
      '..y..',
      '..y..',
    ], ox + 1, oy, { y: '#f4cb77', w: '#ffffff' });
  } else if (emote === 'zzz') {
    px(ctx, ox, oy, '#a894f9');
    rect(ctx, ox, oy, 4, 1, '#a894f9');
    px(ctx, ox + 2, oy + 1, '#a894f9');
    px(ctx, ox + 1, oy + 2, '#a894f9');
    rect(ctx, ox, oy + 3, 4, 1, '#a894f9');
  }
}
