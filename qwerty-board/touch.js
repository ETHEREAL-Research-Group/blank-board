/* TOUCH: which key was pressed.
   Works in board space: z = 0 is the board's face and key tops rest at TOP. Knows key numbers, not letters.
   Only a deliberate fingertip press counts. A flapping, sweeping or flat hand does nothing. */
import {V, clamp} from './util.js';
import {TOP, TRAVEL, PAD, offKey} from './layout.js';

export const DEPTH = {light: .002, medium: .0035, firm: .0053};
/* all in metres per second or seconds. Tune these from the log after trying it on a headset. */
export const GUARD = {
  swing: .9,        // a fingertip this fast is swinging, not pointing
  between: .5,      // opposite swings closer together than this are a flap
  flaps: 1,         // swings back that make a flap, for a loose or open hand
  flapsPoint: 5,    // and when the index finger clearly leads, because quick spelling also darts from key to key
  settle: .3,       // calm time needed after a flap
  point: 2.2,       // fastest press when the index finger clearly leads
  open: 1.1,        // fastest press for any other hand shape
  slow: .5,         // below this, an open hand may still press on purpose
  lead: .012,       // how far the index finger must be ahead to count as pointing
};

export class Touch {
  constructor() { this.need = DEPTH.medium; this.count = 0; this.on = this.onIgnored = () => {}; this.layout({keys: [], W: 0, H: 0}); }

  layout(L) {
    this.L = L; this.hands = {}; this.reaching = false;
    const n = L.keys.length;
    this.sink = Array(n).fill(0); this.near = Array(n).fill(0); this.last = Array(n).fill(-9);
  }
  reset() { this.hands = {}; this.sink.fill(0); this.near.fill(0); this.reaching = false; }

  keyAt(x, y) {
    let best = -1, bd = .004;
    this.L.keys.forEach((k, i) => { const d = offKey(k, x, y); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  /* is this hand flapping? True from its opposite swings until the hand has been calm for a moment. */
  flap(h, t, p, dt, pointing) {
    const v = p.clone().sub(h.p).divideScalar(dt);
    h.v.lerp(v, .6);
    const s = h.v.length();
    if (s > GUARD.swing) {
      const dir = h.v.clone().divideScalar(s);
      if (h.swing && dir.dot(h.swing) < -.3 && t - h.turnAt < GUARD.between) h.turns++;
      if (!h.swing || dir.dot(h.swing) < -.3) { h.swing = dir; h.turnAt = t; }
      h.swingAt = t;
    } else if (t - h.swingAt > GUARD.settle) { h.turns = 0; h.swing = null; }
    h.flapping = h.turns >= (pointing ? GUARD.flapsPoint : GUARD.flaps);
    return s;
  }

  /* why a finger going through the key tops is not a press, or '' when it is one */
  brush(h, tips, speed, pointing) {
    if (h.flapping) return 'flapping';
    if (!pointing && speed > GUARD.slow && tips.slice(2).filter(e => e.z - PAD < TOP).length >= 2) return 'flat hand';
    if (speed > (pointing ? GUARD.point : GUARD.open)) return 'too fast';
    if (speed > (pointing ? GUARD.swing : GUARD.slow) && Math.hypot(h.v.x, h.v.y) > 1.5 * Math.abs(h.v.z)) return 'sweeping';
    return '';
  }

  /* hands: [{id, tip, ends}] in board space. tip is the index fingertip, ends are all five. */
  update(t, hands) {
    const {keys, W, H} = this.L;
    this.near.fill(0); this.sink.fill(0);
    let close = false;
    for (const {id, tip: p, ends} of hands) {
      const c = p.z - PAD;
      let h = this.hands[id];
      if (!h || t - h.t > .25) h = this.hands[id] = {key: -1, armed: false, c, p: p.clone(), v: V(), swing: null, swingAt: -9, turnAt: -9, turns: 0, t: t - 1 / 72, flapping: false, d: 9, da: 0};
      const dt = Math.max(t - h.t, .001), pointing = ends.length < 5 || ends.slice(2).every(e => e.z > p.z + GUARD.lead), speed = this.flap(h, t, p, dt, pointing);   // ends: thumb, index, middle, ring, little

      const d = Math.min(...ends.map(e => Math.hypot(Math.max(0, Math.abs(e.x) - W / 2), Math.max(0, Math.abs(e.y) - H / 2), Math.max(0, Math.abs(e.z) - TOP))));
      h.da = h.da * .7 + (h.d === 9 ? 0 : (h.d - d) / dt) * .3; h.d = d;
      if (d < .12 || (d < .3 && h.da > .25)) close = true;

      if (h.key < 0) {
        if (h.armed && h.c >= TOP && c < TOP) {
          const u = (h.c - TOP) / (h.c - c), k = this.keyAt(h.p.x + (p.x - h.p.x) * u, h.p.y + (p.y - h.p.y) * u);
          h.armed = false;
          if (k >= 0) {
            const why = this.brush(h, ends, speed, pointing), other = Object.values(this.hands).some(o => o !== h && o.key >= 0 && t - o.t < .25);
            if (why) this.onIgnored(why, speed);
            else if (!other) { h.key = k; h.done = false; h.speed = speed; }
          }
        } else if (c > TOP + .004) h.armed = true;
      }
      if (h.key >= 0) {
        const k = h.key, deep = TOP - c, off = offKey(keys[k], p.x, p.y);
        if (deep < -.002 || off > .03 || deep > .12) { h.key = -1; h.armed = c > TOP + .004; }
        else {
          this.sink[k] = clamp(deep, 0, TRAVEL);
          if (!h.done && deep > this.need) { h.done = true; if (t - this.last[k] > .3) { this.last[k] = t; this.count++; this.on(k, h.speed); } }
        }
      }
      if (c > -.03 && !h.flapping && speed < GUARD.swing) keys.forEach((k, i) => {
        if (h.key >= 0 && h.key !== i) return;
        this.near[i] = Math.max(this.near[i], clamp(1 - offKey(k, p.x, p.y) / .014, 0, 1) * clamp(1 - Math.max(0, c - TOP) / .06, 0, 1));
      });
      h.c = c; h.p.copy(p); h.t = t;
    }
    this.reaching = close;
  }
}
