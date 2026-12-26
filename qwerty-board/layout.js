/* LAYOUT: where each key is and how big. Every key is built at its real size, so nothing is ever stretched. */
export const GAP = .005, EDGE = .013;
export const TOP = .008;        // height of a resting key top above the board's face
export const TRAVEL = .0062;    // how far a key can sink
export const PAD = .005;        // fingertip joint to skin
export const SIZES = {small: .030, medium: .035, large: .040};   // key width in metres

const FOOT = [.85, 1.4, 2.8, 1.5, 1.45, 2];   // Clear, Symbols, Space, Delete, Enter, Speak. Clear is the smallest and sits in the corner, in key widths

export function makeLayout(size, numbers) {
  const kw = SIZES[size], kh = kw * .91, px = kw + GAP, py = kh + GAP;
  const rows = numbers ? 5 : 4;
  const W = 10 * px - GAP + 2 * EDGE, H = rows * py - GAP + 2 * EDGE;
  const y = r => H / 2 - EDGE - kh / 2 - r * py, keys = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < 10; c++) keys.push({x: (c - 4.5) * px, y: y(r), w: kw, h: kh});
  let x = -5 * px;
  for (const n of FOOT) { const w = n * px - GAP; keys.push({x: x + n * px / 2, y: y(rows - 1), w, h: kh}); x += n * px; }
  return {keys, W, H, kw, kh, plain: keys.length - FOOT.length};
}

/* distance from a point on the board's face to a key's edge. 0 is on the key. */
export const offKey = (k, x, y) => Math.hypot(Math.max(0, Math.abs(x - k.x) - k.w / 2), Math.max(0, Math.abs(y - k.y) - k.h / 2));
