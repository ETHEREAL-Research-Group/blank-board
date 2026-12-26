/* MENU: one simple page for the partner, floating behind the board and pointed at with a controller. */
import * as THREE from 'three';
import {canvasTexture, FONT, V, clamp} from './util.js';
import {FIELDS, MAIN, MORE} from './settings.js';

const PX = 1100, PY = 1240, WIDE = .5, INK = '#eef5ff', SOFT = '#a9c0dd', ACT = '#8fc6ff', LINE = 'rgba(160,195,235,.22)';

export class Menu {
  constructor(settings, words, act) {
    Object.assign(this, {settings, words, act, open: false, page: 'main', hits: [], hover: -1, note: ''});
    this.tex = canvasTexture(PX, PY); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.group = new THREE.Group(); this.group.visible = false;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, WIDE * PY / PX), new THREE.MeshBasicMaterial({map: this.tex, transparent: true, toneMapped: false}));
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(.0055, 24), new THREE.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: .95, depthTest: false, toneMapped: false}));
    this.dot.position.z = .002; this.dot.renderOrder = 6; this.panel.renderOrder = 5; this.group.add(this.panel, this.dot);
    this.beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V(0, 0, -1)]), new THREE.LineBasicMaterial({color: ACT, transparent: true, opacity: .7}));
    this.beam.visible = false;
  }

  /* stand behind the board, just above its top edge, facing the wearer */
  show(head, board, H) {
    const d = board.pos.clone().sub(head.pos), yaw = Math.hypot(d.x, d.z) > .12 ? Math.atan2(-d.x, -d.z) : head.yaw;
    const top = board.pos.clone().add(V(0, H / 2 + .015, 0).applyQuaternion(board.quat)).sub(head.pos);
    const far = .85, tall = WIDE * PY / PX, low = far * clamp(top.y / Math.max(.15, Math.hypot(top.x, top.z)), -.45, .05);
    this.group.position.copy(head.pos).add(V(0, low + tall / 2, -far).applyAxisAngle(V(0, 1, 0), yaw));
    this.group.lookAt(head.pos.x, this.group.position.y * .5 + head.pos.y * .5, head.pos.z);
    Object.assign(this, {open: true, page: 'main', hover: -1}); this.group.visible = true; this.draw();
  }
  close() { this.open = false; this.group.visible = this.beam.visible = false; }

  /* point at the panel. Returns the item under the ray, or -1. */
  point(ray) {
    this.group.updateMatrixWorld();
    const hit = ray.intersectObject(this.panel)[0];
    this.dot.visible = !!hit;
    let h = -1;
    if (hit) {
      const p = this.group.worldToLocal(hit.point.clone()); this.dot.position.set(p.x, p.y, .002);
      const x = hit.uv.x * PX, y = (1 - hit.uv.y) * PY;
      h = this.hits.findIndex(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    }
    if (h !== this.hover) { this.hover = h; this.draw(); }
    return h;
  }
  choose() { const b = this.hits[this.hover]; if (b) { b.go(); if (this.open) this.draw(); } return !!b; }
  go(page) { this.page = page; this.hover = -1; }

  draw() {
    const g = this.tex.image.getContext('2d'), S = this.settings; this.hits = [];
    g.clearRect(0, 0, PX, PY); g.fillStyle = 'rgba(15,28,51,.97)'; g.beginPath(); g.roundRect(4, 4, PX - 8, PY - 8, 64); g.fill();
    g.textBaseline = 'middle';
    const M = 64, hot = () => this.hits.length === this.hover;
    const text = (s, x, y, size, col = INK, align = 'left', weight = 600, max) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.fillStyle = col; g.fillText(s, x, y, max); };
    const area = (x, y, w, h, go) => this.hits.push({x, y, w, h, go});
    const button = (x, y, w, h, label, go, {fill, size = 38, on = false} = {}) => {
      const over = hot();
      g.beginPath(); g.roundRect(x, y, w, h, Math.min(h / 2, 40));
      g.fillStyle = fill || (on ? ACT : over ? 'rgba(143,198,255,.2)' : 'rgba(143,198,255,.07)'); g.fill();
      g.lineWidth = over ? 6 : 3; g.strokeStyle = over ? '#ffffff' : on || fill ? 'transparent' : LINE; g.stroke();
      text(label, x + w / 2, y + h / 2 + 3, size, on || fill ? '#0d1f3a' : INK, 'center', on || fill ? 700 : 600, w - 24); area(x, y, w, h, go);
    };
    const field = (k, y, h) => {
      const f = FIELDS[k];
      g.strokeStyle = LINE; g.lineWidth = 2; g.beginPath(); g.moveTo(M, y); g.lineTo(PX - M, y); g.stroke();
      if (f.kind === 'switch') {
        const on = S.v[k] === 'on', over = hot(), w = 132, hh = 72, x = PX - M - w, yy = y + (h - hh) / 2;
        if (over) { g.fillStyle = 'rgba(143,198,255,.12)'; g.beginPath(); g.roundRect(M - 24, y + 6, PX - 2 * M + 48, h - 12, 28); g.fill(); }
        text(f.label, M, y + h / 2, 42); text(on ? 'On' : 'Off', x - 24, y + h / 2, 34, SOFT, 'right', 400);
        g.beginPath(); g.roundRect(x, yy, w, hh, hh / 2); g.fillStyle = on ? ACT : 'rgba(143,198,255,.1)'; g.fill(); g.lineWidth = 3; g.strokeStyle = on ? ACT : SOFT; g.stroke();
        g.beginPath(); g.arc(on ? x + w - hh / 2 : x + hh / 2, yy + hh / 2, hh / 2 - 12, 0, 7); g.fillStyle = on ? '#0d1f3a' : SOFT; g.fill();
        area(M - 24, y, PX - 2 * M + 48, h, () => S.toggle(k));
      } else {
        text(f.label, M, y + h / 2, 42);
        const left = 372, n = f.opts.length || 1, gap = 14, w = (PX - M - left - gap * (n - 1)) / n;
        if (!f.opts.length) text('Getting ready', PX - M, y + h / 2, 36, SOFT, 'right', 400);
        f.opts.forEach(([v, l], i) => button(left + i * (w + gap), y + (h - 88) / 2, w, 88, l, () => S.set(k, v), {on: S.v[k] === v, size: 34}));
      }
    };
    const foot = (a, goA) => { button(M, PY - 150, 300, 100, a, goA); button(PX - M - 300, PY - 150, 300, 100, 'Done', () => this.act('done'), {on: true}); };

    if (this.page === 'main') {
      button(M, 56, PX - 2 * M, 150, 'Put the board here', () => this.act('place'), {fill: ACT, size: 54});
      MAIN.forEach((k, i) => field(k, 238 + i * 136, 136));
      foot('More', () => this.go('more'));
    } else if (this.page === 'more') {
      text('More', M, 112, 58, INK, 'left', 700);
      MORE.forEach((k, i) => field(k, 200 + i * 150, 150));
      if (this.note) text(this.note, M, 690, 32, SOFT, 'left', 400, PX - 2 * M);
      button(M, 750, PX - 2 * M, 110, 'Saved words', () => this.go('saved'));
      button(M, 884, PX - 2 * M, 110, 'Clear the page', () => this.go('clear'));
      foot('Back', () => this.go('main'));
    } else if (this.page === 'saved') {
      text('Saved words', M, 112, 58, INK, 'left', 700);
      const all = [this.words.text, ...this.words.old.map(o => o.text)].filter(s => s.trim()).flatMap(s => s.split('\n').reverse()).slice(0, 9);
      if (!all.length) text('Nothing saved yet.', M, 240, 42, SOFT, 'left', 400);
      g.font = `400 42px ${FONT}`;
      all.forEach((s, i) => { while (g.measureText(s).width > PX - 2 * M) s = s.slice(0, -2).trimEnd() + '…'; text(s, M, 220 + i * 88, 42, INK, 'left', 400); g.font = `400 42px ${FONT}`; });
      foot('Back', () => this.go('more'));
    } else {
      text('Clear the page?', M, 112, 58, INK, 'left', 700);
      text('The board starts empty.', M, 220, 42, SOFT, 'left', 400); text('Delete brings it back. Saved words keeps it too.', M, 284, 42, SOFT, 'left', 400);
      button(M, 390, PX - 2 * M, 130, 'Keep the page', () => this.go('more'), {on: true, size: 46});
      button(M, 546, PX - 2 * M, 130, 'Clear the page', () => { this.act('clear'); this.go('main'); }, {size: 46});
      foot('Back', () => this.go('more'));
    }
    this.tex.needsUpdate = true;
  }
}
