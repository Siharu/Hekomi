/**
 * Hekomi-chan Multi-Layer Live2D PNG VTuber Rig & Sprite Gallery Manifest
 * All assets are optimized transparent WebP served from Vercel Edge CDN (/hekomi-chan/*).
 */

export const VTUBER_OUTFITS = [
  {
    id: 'hoodie',
    name: 'Classic Hoodie',
    detail: 'Oversized mint hoodie · pleated skirt',
    src: '/hekomi-chan/idle.webp',
    thumb: '/hekomi-chan/live2d/body-hoodie.webp',
    line: 'Comfy mint hoodie back on! Best outfit for late-night anime~',
  },
  {
    id: 'school',
    name: 'After-School Sailor',
    detail: 'Navy sailor uniform · crimson bow',
    src: '/hekomi-chan/school.webp',
    thumb: '/hekomi-chan/live2d/body-school.webp',
    line: 'Class is out! Ready to see what’s airing tonight?',
  },
  {
    id: 'date',
    name: 'Sakura Date',
    detail: 'Pastel rose ribbon dress · knit cardigan',
    src: '/hekomi-chan/date.webp',
    thumb: '/hekomi-chan/live2d/body-date.webp',
    line: 'W-wait, does this dress look okay? Ehehe, thank you~',
  },
  {
    id: 'cyber',
    name: 'Midnight Cyber',
    detail: 'Matte-black tech jacket · headphones',
    src: '/hekomi-chan/cyber.webp',
    thumb: '/hekomi-chan/live2d/body-cyber.webp',
    line: 'Lo-fi anime OST queued up. Let’s explore the catalog!',
  },
  {
    id: 'pajama',
    name: 'Cozy Star Pajamas',
    detail: 'Lavender star-print PJs · bunny slippers',
    src: '/hekomi-chan/sprites/pajama-front.webp',
    thumb: '/hekomi-chan/live2d/body-pajama.webp',
    line: 'Yaaawn~ Ready for a cozy anime marathon and a nap!',
  },
];

export const VTUBER_EXPRESSIONS = {
  idle: '/hekomi-chan/idle.webp',
  happy: '/hekomi-chan/happy.webp',
  pout: '/hekomi-chan/pout.webp',
  wink: '/hekomi-chan/sprites/head-wink.webp',
  read: '/hekomi-chan/read.webp',
  sleep: '/hekomi-chan/sprites/sleep-pajama.webp',
};

export const LIVE2D_ASSET_URLS = [
  '/hekomi-chan/live2d/rig.json',
  '/hekomi-chan/live2d/back-hair.webp',
  '/hekomi-chan/live2d/head-base.webp',
  '/hekomi-chan/live2d/bangs.webp',
  '/hekomi-chan/live2d/side-lock-l.webp',
  '/hekomi-chan/live2d/side-lock-r.webp',
  '/hekomi-chan/live2d/ahoge.webp',
  '/hekomi-chan/live2d/sclera-l.webp',
  '/hekomi-chan/live2d/sclera-r.webp',
  '/hekomi-chan/live2d/iris-l.webp',
  '/hekomi-chan/live2d/iris-r.webp',
  '/hekomi-chan/live2d/lashes-l.webp',
  '/hekomi-chan/live2d/lashes-r.webp',
  '/hekomi-chan/live2d/eyelid-happy.webp',
  '/hekomi-chan/live2d/eyelid-sleep.webp',
  '/hekomi-chan/live2d/brow-l.webp',
  '/hekomi-chan/live2d/brow-r.webp',
  '/hekomi-chan/live2d/mouth-smile.webp',
  '/hekomi-chan/live2d/mouth-open-a.webp',
  '/hekomi-chan/live2d/mouth-open-o.webp',
  '/hekomi-chan/live2d/mouth-pout.webp',
  '/hekomi-chan/live2d/body-hoodie.webp',
  '/hekomi-chan/live2d/body-school.webp',
  '/hekomi-chan/live2d/body-date.webp',
  '/hekomi-chan/live2d/body-cyber.webp',
  '/hekomi-chan/live2d/body-pajama.webp',
  ...['hoodie', 'school', 'date', 'cyber', 'pajama'].flatMap((oid) => [
    `/hekomi-chan/live2d/body-${oid}-torso.webp`,
    `/hekomi-chan/live2d/body-${oid}-arm-l.webp`,
    `/hekomi-chan/live2d/body-${oid}-arm-r.webp`,
    `/hekomi-chan/live2d/body-${oid}-leg-l.webp`,
    `/hekomi-chan/live2d/body-${oid}-leg-r.webp`,
  ]),
];

export const SPRITE_GALLERY = [
  {
    category: 'Live2D Cubism Rig Parts',
    items: [
      { id: 'l2d-head', title: 'Head & Hair Layer Sheet', desc: 'Amodal back hair, blank face, bangs, side locks & ahoge', src: '/hekomi-chan/sheets/live2d-head-parts.webp' },
      { id: 'l2d-face', title: 'Eyes, Irises & Mouth Sheet', desc: 'Isolated scleras, jewelled irises, lids, brows & visemes', src: '/hekomi-chan/sheets/live2d-face-parts.webp' },
      { id: 'l2d-bodies', title: '5 Headless Live2D Outfits', desc: 'Identical-scale neck-pivoted outfits for seamless swaps', src: '/hekomi-chan/sheets/live2d-body-outfits.webp' },
    ],
  },
  {
    category: 'Anatomy & Modular Parts',
    items: [
      { id: 'base', title: '4-View Anatomy Turnaround', desc: 'Front, Left, Back & Right A-pose', src: '/hekomi-chan/sheets/base-turnaround.webp' },
      { id: 'faces', title: 'Face UV Decal Atlas', desc: '6 hair-free anime eye/mouth expressions', src: '/hekomi-chan/sheets/face-uv-atlas.webp' },
      { id: 'expr', title: 'Expression Head Sheet', desc: 'Idle, Happy, Pout, Wink, Read & Sleep', src: '/hekomi-chan/sheets/expressions.webp' },
      { id: 'hands', title: 'Hands & Eye Iris Sheet', desc: '6 five-finger poses + iris detail sprites', src: '/hekomi-chan/sheets/hands-limbs.webp' },
    ],
  },
  {
    category: 'Clothing Turnarounds (Front · Side · Back)',
    items: [
      { id: 'hoodie', title: 'Classic Mint Hoodie', desc: 'Front, Side & Back views', src: '/hekomi-chan/sheets/hoodie-turnaround.webp' },
      { id: 'school', title: 'After-School Sailor Uniform', desc: 'Front, Side & Back views', src: '/hekomi-chan/sheets/school-turnaround.webp' },
      { id: 'date', title: 'Sakura Date Dress', desc: 'Front, Side & Back views', src: '/hekomi-chan/sheets/date-turnaround.webp' },
      { id: 'cyber', title: 'Midnight Cyber Techwear', desc: 'Front, Side & Back views', src: '/hekomi-chan/sheets/cyber-turnaround.webp' },
      { id: 'pajama', title: 'Cozy Star Pajamas', desc: 'Front, Side & Back + sleep mask', src: '/hekomi-chan/sheets/pajama-turnaround.webp' },
      { id: 'sleep-pose', title: 'Curled Sleeping Pose', desc: 'Full-body hugging mint star pillow', src: '/hekomi-chan/sheets/sleep-pose.webp' },
    ],
  },
];

export const ALL_SPRITE_URLS = [
  ...VTUBER_OUTFITS.map((o) => o.src),
  ...Object.values(VTUBER_EXPRESSIONS),
];

export function resolveSpriteSrc(outfitId, mood) {
  if (mood === 'happy' || mood === 'headpat') return VTUBER_EXPRESSIONS.happy;
  if (mood === 'pout' || mood === 'annoyed') return VTUBER_EXPRESSIONS.pout;
  if (mood === 'wink') return VTUBER_EXPRESSIONS.wink;
  if (mood === 'read') return VTUBER_EXPRESSIONS.read;
  if (mood === 'sleep') return VTUBER_EXPRESSIONS.sleep;
  const outfit = VTUBER_OUTFITS.find((o) => o.id === outfitId) || VTUBER_OUTFITS[0];
  return outfit.src;
}
