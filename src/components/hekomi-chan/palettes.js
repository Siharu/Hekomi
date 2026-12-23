/**
 * Modular Anime Pixel Color Ramps & Character Presets for Hekomi-chan
 * Uses hue-shifted pixel shading (cooler shadows, warmer highlights) for authentic JRPG pixel art.
 */

export const HAIR_COLORS = {
  violet: {
    id: 'violet',
    name: 'Twilight Violet',
    swatch: '#593b82',
    o: '#1a1126', // outline
    d: '#2c1d42', // deep shadow
    b: '#442d66', // base
    m: '#664694', // mid light
    s: '#b699eb', // angel-ring shine
  },
  obsidian: {
    id: 'obsidian',
    name: 'Midnight Ink',
    swatch: '#272c40',
    o: '#0e1018',
    d: '#1b1f2e',
    b: '#2b3045',
    m: '#444c69',
    s: '#8f9ec4',
  },
  sakura: {
    id: 'sakura',
    name: 'Sakura Pink',
    swatch: '#df7fa4',
    o: '#3d192b',
    d: '#8a3e60',
    b: '#c96890',
    m: '#e895b7',
    s: '#ffd6e7',
  },
  silver: {
    id: 'silver',
    name: 'Moon Silver',
    swatch: '#aeb6cc',
    o: '#232638',
    d: '#59607a',
    b: '#8c94b0',
    m: '#bcc4dc',
    s: '#eef2ff',
  },
  matcha: {
    id: 'matcha',
    name: 'Matcha Mint',
    swatch: '#5ab59f',
    o: '#142d29',
    d: '#285e54',
    b: '#428c7d',
    m: '#6fc2ae',
    s: '#bef5e6',
  },
  chestnut: {
    id: 'chestnut',
    name: 'Warm Chestnut',
    swatch: '#8f553c',
    o: '#29150e',
    d: '#522c1d',
    b: '#7a452e',
    m: '#a86747',
    s: '#e3b38d',
  },
};

export const EYE_COLORS = {
  amethyst: { id: 'amethyst', name: 'Amethyst', swatch: '#8b62d9', lash: '#1e1330', dark: '#3c2169', mid: '#8057cf', glow: '#98f0dc' },
  ruby: { id: 'ruby', name: 'Crimson', swatch: '#d94c68', lash: '#2b1019', dark: '#6e1b30', mid: '#cc3f5c', glow: '#ffa6b8' },
  aqua: { id: 'aqua', name: 'Aqua', swatch: '#47b8c9', lash: '#10242b', dark: '#1a5a6e', mid: '#3fa9bd', glow: '#aef7f5' },
  amber: { id: 'amber', name: 'Honey Gold', swatch: '#dfa13b', lash: '#2b1c0c', dark: '#734510', mid: '#cf8b25', glow: '#ffe794' },
  emerald: { id: 'emerald', name: 'Emerald', swatch: '#47b380', lash: '#10261c', dark: '#1c5e41', mid: '#3da674', glow: '#a9f7cf' },
  rose: { id: 'rose', name: 'Sakura', swatch: '#e37aa5', lash: '#2b1220', dark: '#75294c', mid: '#d16493', glow: '#ffc7df' },
};

export const SKIN_TONES = {
  fair: { id: 'fair', name: 'Porcelain', swatch: '#ffe3d6', o: '#3a222b', s: '#ebb7a7', b: '#ffe1d4', l: '#fff3ec', blush: '#f78ca6' },
  peach: { id: 'peach', name: 'Warm Peach', swatch: '#f7ceb8', o: '#3d2224', s: '#db9f88', b: '#f7cbb6', l: '#ffe5d6', blush: '#f28098' },
  honey: { id: 'honey', name: 'Honey', swatch: '#e5b293', o: '#381e1a', s: '#bf8265', b: '#e3ae8d', l: '#f5ccb0', blush: '#e07285' },
  cocoa: { id: 'cocoa', name: 'Warm Tan', swatch: '#c48a6b', o: '#291511', s: '#965d43', b: '#c28667', l: '#dba384', blush: '#d4667a' },
};

export const DEFAULT_LOOK = {
  hair: 'long',
  hairColor: 'violet',
  eyeStyle: 'classic',
  eyeColor: 'amethyst',
  skin: 'fair',
  outfit: 'hoodie',
  accessory: 'starclip',
};

export const PRESETS = [
  {
    id: 'classic',
    name: 'Classic Hekomi',
    detail: 'Mint hoodie · violet waves · star clip',
    line: 'Comfy hoodie back on! This is my true pixel form~',
    look: { hair: 'long', hairColor: 'violet', eyeStyle: 'classic', eyeColor: 'amethyst', skin: 'fair', outfit: 'hoodie', accessory: 'starclip' },
  },
  {
    id: 'school',
    name: 'After-School',
    detail: 'Sailor uniform · side ponytail · ribbon',
    line: 'Class is over! Ready to watch tonight’s airing episodes?',
    look: { hair: 'ponytail', hairColor: 'violet', eyeStyle: 'classic', eyeColor: 'amethyst', skin: 'fair', outfit: 'school', accessory: 'ribbon' },
  },
  {
    id: 'date',
    name: 'Sakura Evening',
    detail: 'Rose dress · twin tails · cat eyes',
    line: 'E-eh? You like this outfit? I picked it myself!',
    look: { hair: 'twintails', hairColor: 'sakura', eyeStyle: 'cat', eyeColor: 'rose', skin: 'fair', outfit: 'date', accessory: 'ribbon' },
  },
  {
    id: 'cyber',
    name: 'Midnight Cyber',
    detail: 'Streetwear jacket · silver bob · headphones',
    line: 'Lo-fi anime OST playing. Let’s dive into the catalog.',
    look: { hair: 'bob', hairColor: 'silver', eyeStyle: 'sleepy', eyeColor: 'aqua', skin: 'fair', outfit: 'cyber', accessory: 'headphones' },
  },
  {
    id: 'formal',
    name: 'Premiere Night',
    detail: 'Plum blazer · messy bun · glasses',
    line: 'A little refined for movie night. What are we rating 10/10?',
    look: { hair: 'messy', hairColor: 'obsidian', eyeStyle: 'classic', eyeColor: 'amber', skin: 'peach', outfit: 'formal', accessory: 'glasses' },
  },
  {
    id: 'beach',
    name: 'Beach Episode',
    detail: 'Aqua swimsuit · twin buns · nekomimi',
    line: 'Every proper anime needs a beach episode! Nya~',
    look: { hair: 'buns', hairColor: 'matcha', eyeStyle: 'starry', eyeColor: 'emerald', skin: 'peach', outfit: 'swimsuit', accessory: 'catears' },
  },
];
