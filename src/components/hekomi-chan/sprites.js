/**
 * Hekomi-chan Multi-View VTuber Sprite, Expression & Blender 3D Showcase Manifest
 * All assets are optimized WebP/GLB served directly from Vercel Edge CDN (/hekomi-chan/*).
 */

export const VTUBER_OUTFITS = [
  {
    id: 'hoodie',
    name: 'Classic Hoodie',
    detail: 'Oversized mint hoodie · pleated skirt',
    src: '/hekomi-chan/idle.webp',
    thumb: '/hekomi-chan/sprites/hoodie-front.webp',
    line: 'Comfy mint hoodie back on! Best outfit for late-night anime~',
  },
  {
    id: 'school',
    name: 'After-School Sailor',
    detail: 'Navy sailor uniform · crimson bow',
    src: '/hekomi-chan/school.webp',
    thumb: '/hekomi-chan/sprites/school-front.webp',
    line: 'Class is out! Ready to see what’s airing tonight?',
  },
  {
    id: 'date',
    name: 'Sakura Date',
    detail: 'Pastel rose ribbon dress · knit cardigan',
    src: '/hekomi-chan/date.webp',
    thumb: '/hekomi-chan/sprites/date-front.webp',
    line: 'W-wait, does this dress look okay? Ehehe, thank you~',
  },
  {
    id: 'cyber',
    name: 'Midnight Cyber',
    detail: 'Matte-black tech jacket · headphones',
    src: '/hekomi-chan/cyber.webp',
    thumb: '/hekomi-chan/sprites/cyber-front.webp',
    line: 'Lo-fi anime OST queued up. Let’s explore the catalog!',
  },
  {
    id: 'pajama',
    name: 'Cozy Star Pajamas',
    detail: 'Lavender star-print PJs · sleep mask',
    src: '/hekomi-chan/sprites/pajama-front.webp',
    thumb: '/hekomi-chan/sprites/pajama-front.webp',
    line: 'Yaaawn~ Ready for a cozy anime marathon and a nap!',
  },
  {
    id: 'base',
    name: 'Anatomy Base',
    detail: 'Full 3D body reference · all angles',
    src: '/hekomi-chan/sprites/base-front.webp',
    thumb: '/hekomi-chan/sprites/base-front.webp',
    line: 'Clean orthographic model base — front, side, and back!',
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

export const FACE_DECAL_TEXTURES = {
  idle: '/hekomi-chan/sprites/face-decal-idle.webp',
  happy: '/hekomi-chan/sprites/face-decal-happy.webp',
  pout: '/hekomi-chan/sprites/face-decal-pout.webp',
  wink: '/hekomi-chan/sprites/face-decal-wink.webp',
  read: '/hekomi-chan/sprites/face-decal-read.webp',
  sleep: '/hekomi-chan/sprites/face-decal-sleep.webp',
};

export const SPRITE_GALLERY = [
  {
    category: 'Blender 3D Renders',
    items: [
      { id: 'clay', title: 'Clay Model Turnaround', desc: 'Front, 3/4, Side & Back quad sculpt', src: '/hekomi-chan/renders/clay-turnaround.webp' },
      { id: 'wire', title: 'Wireframe Topology', desc: 'Clean anatomical edge loops', src: '/hekomi-chan/renders/wireframe-turnaround.webp' },
      { id: 'tex', title: 'Wrapped Textured 3D', desc: 'Multi-view sprites baked onto UV mesh', src: '/hekomi-chan/renders/textured-turnaround.webp' },
      { id: 'outfits3d', title: 'Outfits & Sleep Pose 3D', desc: 'School, Date, Cyber & Pajamas w/ pillow', src: '/hekomi-chan/renders/outfits-and-sleep.webp' },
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
