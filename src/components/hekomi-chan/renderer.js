import { DEFAULT_LOOK, EYE_COLORS, HAIR_COLORS, SKIN_TONES } from './palettes.js';
import { PIXEL_H, PIXEL_W, rect } from './pixel.js';
import { drawArms, drawHeadBase, drawLegs } from './parts/body.js';
import { drawFaceFeatures } from './parts/eyes.js';
import { drawBackHair, drawFrontHair } from './parts/hair.js';
import { drawOutfitTorso, getSleeveColors } from './parts/outfits.js';
import { drawAccessory } from './parts/accessories.js';
import { drawEmote, drawHeldProp } from './parts/props.js';

export { PIXEL_W, PIXEL_H };

/**
 * Pure Modular Pixel Compositor for Hekomi-chan.
 * Assembles any combination of hair, hairColor, eyeStyle, eyeColor, skin, outfit, accessory
 * across all poses, expressions, and directions on a crisp 48×64 integer pixel grid.
 */
export function renderHekomiPixel(ctx, lookInput = {}, anim = {}) {
  const look = { ...DEFAULT_LOOK, ...lookInput };
  const hairColor = HAIR_COLORS[look.hairColor] || HAIR_COLORS.violet;
  const eyeColor = EYE_COLORS[look.eyeColor] || EYE_COLORS.amethyst;
  const skin = SKIN_TONES[look.skin] || SKIN_TONES.fair;
  const { sleeveColor, sleeveShade } = getSleeveColors(look.outfit, skin);

  const direction = anim.direction || 'south';
  const expression = anim.expression || 'normal';
  const dy = Math.round(anim.bob || 0);
  const time = anim.time || 0;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, PIXEL_W, PIXEL_H);

  // Layer 1: Crisp elliptical pixel ground shadow
  if (!anim.sleeping) {
    const shrink = anim.dangling ? 3 : Math.abs(dy) > 2 ? 2 : 0;
    ctx.fillStyle = 'rgba(10, 11, 20, 0.36)';
    rect(ctx, 14 + shrink, 59, 20 - shrink * 2, 2, 'rgba(10, 11, 20, 0.34)');
    rect(ctx, 16 + shrink, 58, 16 - shrink * 2, 4, 'rgba(10, 11, 20, 0.22)');
  }

  // Layer 2: Back hair behind body & head
  drawBackHair(ctx, {
    hair: look.hair,
    hairColor,
    direction,
    sway: anim.hairSway || 0,
    dy,
  });

  // Layer 3: Legs & shoes
  drawLegs(ctx, {
    skin,
    outfit: look.outfit,
    direction,
    walking: Boolean(anim.walking),
    walkFrame: anim.walkFrame || 0,
    dangling: Boolean(anim.dangling),
    sitting: Boolean(anim.sitting),
    sleeping: Boolean(anim.sleeping),
    dy,
    time,
  });

  // Layer 4: Modular outfit torso
  drawOutfitTorso(ctx, {
    outfit: look.outfit,
    direction,
    dy,
  });

  // Layer 5: Arms (normal, walk, wave, dangle, snack, reading, sleep)
  drawArms(ctx, {
    skin,
    sleeveColor,
    sleeveShade,
    direction,
    walking: Boolean(anim.walking),
    walkFrame: anim.walkFrame || 0,
    dangling: Boolean(anim.dangling),
    greeting: Boolean(anim.greeting),
    eating: Boolean(anim.eating),
    reading: Boolean(anim.reading),
    sleeping: Boolean(anim.sleeping),
    dy,
    time,
  });

  // Layer 6: Chibi head base
  drawHeadBase(ctx, skin, direction, dy);

  // Layer 7: Modular anime pixel eyes, blush & mouth
  drawFaceFeatures(ctx, {
    skin,
    eyeColor,
    eyeStyle: look.eyeStyle,
    direction,
    expression,
    blink: Boolean(anim.blink),
    gazeX: anim.gazeX || 0,
    gazeY: anim.gazeY || 0,
    dy,
    time,
  });

  // Layer 8: Front bangs + animated bouncing pixel ahoge
  drawFrontHair(ctx, {
    hairColor,
    direction,
    ahogeFrame: anim.ahogeFrame || 0,
    dy,
  });

  // Layer 9: Modular accessory (star clip, cat ears, glasses, headphones, ribbon, halo)
  drawAccessory(ctx, {
    accessory: look.accessory,
    direction,
    dy,
    time,
  });

  // Layer 10: Held pixel prop (onigiri / manga volume)
  drawHeldProp(ctx, {
    eating: Boolean(anim.eating),
    reading: Boolean(anim.reading),
    direction,
    dy,
    time,
  });

  // Layer 11: Floating anime pixel emote
  drawEmote(ctx, anim.emote, anim.emoteProgress ?? 1);
}
