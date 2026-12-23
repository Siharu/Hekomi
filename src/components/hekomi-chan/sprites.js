/**
 * 2D VTuber Hekomi-chan Sprite Manifest
 * Transparent retina WebP sprites served directly from Vercel Edge CDN (/hekomi-chan/*.webp).
 */

export const VTUBER_OUTFITS = [
  {
    id: 'hoodie',
    name: 'Classic Hoodie',
    detail: 'Oversized mint hoodie · signature look',
    src: '/hekomi-chan/idle.webp',
    line: 'Comfy mint hoodie back on! Best outfit for late-night anime~',
  },
  {
    id: 'school',
    name: 'After-School Sailor',
    detail: 'Navy sailor uniform · crimson ponytail',
    src: '/hekomi-chan/school.webp',
    line: 'Class is out! Ready to see what’s airing tonight?',
  },
  {
    id: 'date',
    name: 'Sakura Date',
    detail: 'Pastel rose ribbon dress · white cardigan',
    src: '/hekomi-chan/date.webp',
    line: 'W-wait, does this dress look okay? Ehehe, thank you~',
  },
  {
    id: 'cyber',
    name: 'Midnight Cyber',
    detail: 'Black & mint tech jacket · headphones',
    src: '/hekomi-chan/cyber.webp',
    line: 'Lo-fi anime OST queued up. Let’s explore the catalog!',
  },
];

export const VTUBER_EXPRESSIONS = {
  idle: '/hekomi-chan/idle.webp',
  happy: '/hekomi-chan/happy.webp',
  pout: '/hekomi-chan/pout.webp',
  read: '/hekomi-chan/read.webp',
  sleep: '/hekomi-chan/sleep.webp',
};

export const ALL_SPRITE_URLS = [
  ...VTUBER_OUTFITS.map((o) => o.src),
  ...Object.values(VTUBER_EXPRESSIONS),
];

export function resolveSpriteSrc(outfitId, mood) {
  if (mood === 'happy' || mood === 'headpat') return VTUBER_EXPRESSIONS.happy;
  if (mood === 'pout' || mood === 'annoyed') return VTUBER_EXPRESSIONS.pout;
  if (mood === 'read') return VTUBER_EXPRESSIONS.read;
  if (mood === 'sleep') return VTUBER_EXPRESSIONS.sleep;
  const outfit = VTUBER_OUTFITS.find((o) => o.id === outfitId) || VTUBER_OUTFITS[0];
  return outfit.src;
}
