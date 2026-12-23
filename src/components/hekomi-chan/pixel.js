/**
 * Crisp integer-aligned pixel canvas primitives for 48×64 anime sprites.
 */

export const PIXEL_W = 48;
export const PIXEL_H = 64;

export function px(ctx, x, y, color) {
  if (!color) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

export function rect(ctx, x, y, w, h, color) {
  if (!color || w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Stamps an ASCII pixel art grid onto the canvas at integer coordinates (ox, oy).
 * '.' and ' ' are transparent.
 */
export function stamp(ctx, rows, ox, oy, colorMap) {
  const bx = Math.round(ox);
  const by = Math.round(oy);
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.' || ch === ' ') continue;
      const col = colorMap[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(bx + c, by + r, 1, 1);
    }
  }
}
