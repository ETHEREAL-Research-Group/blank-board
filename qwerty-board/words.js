/* WORDS: what has been spelled, and how it looks above the keys.
   Nothing here corrects, suggests, scores or reacts to what is spelled. */
import * as THREE from 'three';
import {store, canvasTexture, clamp, FONT} from './util.js';

const KEY = 'holoboard-qwerty-words';

/* Lines are messages. Enter starts a new line at once. Speak finishes a message, so the next letter starts a new line. */
export class Words {
  constructor() {
    const s = store.get(KEY) || {};
    this.text = typeof s.text === 'string' ? s.text : '';
    this.said = !!s.said;
    this.old = Array.isArray(s.old) ? s.old.filter(o => typeof o?.text === 'string') : [];
    this.undo = typeof s.undo?.text === 'string' ? s.undo : null;
    this.on = () => {};
  }
  save() { store.set(KEY, {text: this.text, said: this.said, old: this.old, undo: this.undo}); this.on(); }
  message() { return this.text.slice(this.text.lastIndexOf('\n') + 1); }
  lastWord() { return this.message().trim().split(' ').at(-1); }

  type(ch) {
    if (ch === ' ' && (this.said || !this.message())) return;   // a new line does not start with a gap
    if (this.said) { this.text += '\n'; this.said = false; }
    this.text += ch; this.undo = null; this.save();
  }
  enter() {
    if (!this.message()) return;   // already on an empty line
    this.text += '\n'; this.said = false; this.save();
  }
  /* one press takes away one letter, or the new line that Enter made. Straight after clearing, it brings everything back. */
  del() {
    if (!this.text) { if (this.undo) this.restore(); return; }
    this.text = this.text.slice(0, -1); this.said = false; this.save();
  }
  /* what Speak says: the line being spelled, or the one just finished with Enter */
  toSay() { return this.message().trim() || this.text.trimEnd().split('\n').at(-1); }
  spoken() { if (this.message().trim()) { this.said = true; this.save(); } }
  /* clearing keeps the page in saved words */
  clear() {
    if (!this.text) return;   // a second press must not lose the way back
    const at = Date.now();
    this.undo = {text: this.text, said: this.said, at};
    if (this.text.trim()) this.old.unshift({at, text: this.text});
    this.text = ''; this.said = false; this.save();
  }
  restore() {
    const {text, said, at} = this.undo;
    if (this.old[0]?.at === at) this.old.shift();
    this.text = text; this.said = said; this.undo = null; this.save();
  }
  forget() { this.old = []; this.undo = null; this.save(); }
}

const BIG = .031, SMALL = .019, TALL = .092, PPM = 3600;   // metres, and canvas pixels per metre

export class WordsView {
  constructor(words) {
    this.words = words; this.prev = words.text; this.born = []; this.dirty = true;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true}));
    this.mesh.renderOrder = 2;
  }
  layout(W, H) {
    this.W = W; const m = this.mesh;
    m.geometry.dispose(); m.material.map?.dispose();
    m.geometry = new THREE.PlaneGeometry(W, TALL); m.position.set(0, H / 2 + .008 + TALL / 2, .004);
    const t = m.material.map = canvasTexture(Math.round(W * PPM), Math.round(TALL * PPM));
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.premultiplyAlpha = true;
    m.material.needsUpdate = true; this.dirty = true;
  }

  /* break messages into lines at one steady size. Returns [{from, text}] with positions in the full text. */
  lines(g, max, text) {
    const out = [];
    let at = 0;
    for (const msg of text.split('\n')) {
      let from = 0;
      if (!msg) out.push({from: at, text: ''});
      while (msg.length - from > 0) {
        let end = from, gap = -1;
        while (end < msg.length && (msg[end] === ' ' || g.measureText(msg.slice(from, end + 1)).width <= max)) { if (msg[end] === ' ') gap = end; end++; }
        if (end < msg.length && gap >= from) end = gap + 1;
        end = Math.max(end, from + 1);
        out.push({from: at + from, text: msg.slice(from, end)}); from = end;
      }
      at += msg.length + 1;
    }
    return out;
  }

  update(t, shown) {
    const now = this.words.text;
    if (now !== this.prev) {
      if (now.length > this.prev.length) for (let i = this.prev.length; i < now.length; i++) this.born[i] = t;
      this.born.length = now.length; this.prev = now; this.dirty = true;
    }
    this.mesh.material.opacity = shown;
    const last = this.born.at(-1), fading = last !== undefined && t - last < .35;
    if (!this.dirty && !this.fading) return;
    this.fading = fading; this.dirty = false;
    const tex = this.mesh.material.map, c = tex.image, g = c.getContext('2d'), pad = .007 * PPM, max = c.width - 2 * pad;
    g.clearRect(0, 0, c.width, c.height);
    const font = s => `600 ${s * PPM}px ${FONT}`;
    g.font = font(BIG);
    const lines = this.lines(g, max, now), cur = lines.at(-1);
    g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    /* white letters with a soft dark edge, so they read against a bright room without a box */
    const write = (s, x, y, a) => {
      g.globalAlpha = a; g.fillStyle = '#f6faff'; g.shadowColor = 'rgba(10,26,54,.8)';
      for (const blur of [22, 7]) { g.shadowBlur = blur; g.fillText(s, x, y); }
      g.shadowBlur = 0; g.globalAlpha = 1;
    };
    const base = c.height - .013 * PPM;
    let done = cur.text.length;
    while (done > 0 && t - (this.born[cur.from + done - 1] ?? -9) < .3) done--;
    if (done) write(cur.text.slice(0, done), pad, base, 1);
    for (let i = done; i < cur.text.length; i++) write(cur.text[i], pad + g.measureText(cur.text.slice(0, i)).width, base, clamp((t - this.born[cur.from + i]) / .28, 0, 1));
    const x = pad + g.measureText(cur.text).width + .002 * PPM;
    g.fillStyle = '#9fcbff'; g.shadowColor = 'rgba(6,16,36,.8)'; g.shadowBlur = 6;
    g.beginPath(); g.roundRect(x, base - BIG * .74 * PPM, .0018 * PPM, BIG * .88 * PPM, .0009 * PPM); g.fill(); g.shadowBlur = 0;
    g.font = font(SMALL);
    /* earlier words are smaller, and use the full width of the board too */
    const before = now.slice(0, cur.from).replace(/\n$/, '');
    if (before) this.lines(g, max, before).slice(-2).reverse().forEach((l, i) => write(l.text, pad, base - (BIG * 1.12 + SMALL * 1.22 * i) * PPM, i ? .7 : .9));
    tex.needsUpdate = true;
  }
}
