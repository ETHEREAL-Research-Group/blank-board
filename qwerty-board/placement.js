/* PLACEMENT: where the board is.
   Sees head, hand-is-close and asked-for positions. It never sees keys, letters or presses, and head movement never moves the board. */
import * as THREE from 'three';
import {V, wrap} from './util.js';

const REACH = 1.0;      // metres from the head. Further than this is out of the speller's reach
const HOLD = .7;        // seconds a hand must be away before the board may move
const MIDDLE = {x: 0, y: -.17, z: -.38, yaw: 0};

export class Placement {
  constructor() { this.lean = 12; this.on = () => {}; this.start(null); }

  start(rel) {
    this.rel = this.ok(rel) ? rel : null;
    Object.assign(this, {pose: null, placed: false, pending: null, before: null, hist: [], t0: null, clear: HOLD, checkAt: null, carrying: false});
  }

  ok(r) {
    if (!r || !['x', 'y', 'z', 'yaw'].every(k => Number.isFinite(r[k]))) return false;
    const d = Math.hypot(r.x, r.y, r.z);
    return d > .15 && d < REACH;
  }

  /* the wearer's usual facing over the last two seconds, so a glance sideways is not saved as "forward" */
  person() {
    const h = this.hist, p = h.at(-1);
    const s = h.reduce((a, o) => a + wrap(o.yaw - p.yaw), 0);
    return {pos: p.pos, yaw: p.yaw + s / h.length};
  }

  turn(yaw) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(-this.lean * Math.PI / 180, yaw, 0, 'YXZ')); }

  fromPerson(r) {
    const h = this.person();
    return {pos: V(r.x, r.y, r.z).applyAxisAngle(V(0, 1, 0), h.yaw).add(h.pos), yaw: h.yaw + r.yaw};
  }

  put(pos, yaw, why) {
    if (this.pose && why !== 'undo') this.before = {pos: this.pose.pos.clone(), yaw: this.yaw};
    this.yaw = yaw;
    this.pose = {pos: pos.clone(), quat: this.turn(yaw)};
    this.on('put', why);
  }

  remember() {
    const h = this.person(), d = this.pose.pos.clone().sub(h.pos).applyAxisAngle(V(0, 1, 0), -h.yaw);
    const r = {x: d.x, y: d.y, z: d.z, yaw: wrap(this.yaw - h.yaw)};
    if (this.ok(r)) { this.rel = r; this.on('remember', r); }
  }

  facing(pos) { const h = this.hist.at(-1).pos; return Math.atan2(h.x - pos.x, h.z - pos.z); }

  /* "Put it here": the position is exactly what was asked for. The board only turns to face the speller. */
  ask(pos) {
    if (!this.hist.length || pos.distanceTo(this.hist.at(-1).pos) > REACH) return 'far';
    this.pending = {pos: pos.clone(), yaw: this.facing(pos), why: 'asked'};
    return this.flush() ? 'put' : 'waiting';
  }

  undo() {
    if (!this.before) return 'none';
    this.pending = {...this.before, why: 'undo'};
    this.before = null;
    return this.flush() ? 'put' : 'waiting';
  }

  flush() {
    if (!this.pending || this.clear < HOLD) return false;
    const p = this.pending;
    this.pending = null; this.placed = true;
    this.put(p.pos, p.yaw, p.why); this.remember();
    return true;
  }

  /* from the menu: the board sits on the controller until it is dropped */
  lift() { if (this.pose) { this.carrying = true; this.from = {pos: this.pose.pos.clone(), yaw: this.yaw}; } }
  carry(pos) { this.yaw = this.facing(pos); this.pose = {pos: pos.clone(), quat: this.turn(this.yaw)}; }
  drop() {
    const pos = this.pose.pos.clone();
    this.carrying = false; this.pose.pos.copy(this.from.pos); this.yaw = this.from.yaw; this.clear = HOLD;
    if (this.ask(pos) === 'far') { this.pose.quat = this.turn(this.yaw); this.on('put', 'lean'); return 'far'; }
    return 'put';
  }

  setLean(d) {
    this.lean = d;
    if (this.pose) { this.pose.quat = this.turn(this.yaw); this.on('put', 'lean'); }
  }

  /* a new wearer: a placed board keeps its spot in the room, and only comes back if it is out of reach */
  handover(t) { if (this.carrying) this.drop(); this.hist = []; this.checkAt = t + .4; }

  /* the headset moved its own origin: re-express the same real spot in the new coordinates */
  shift(m) {
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(m), 'YXZ').y;
    for (const o of [this.pose, this.pending, this.before]) if (o) { o.pos.applyMatrix4(m); if ('yaw' in o) o.yaw += turn; }
    if (this.pose) { this.yaw += turn; this.pose.quat = this.turn(this.yaw); }
    this.hist = [];
  }

  update(t, dt, head, reaching) {
    this.hist.push({t, pos: head.pos.clone(), yaw: head.yaw});
    while (t - this.hist[0].t > 2) this.hist.shift();
    this.t0 ??= t;
    this.clear = reaching ? 0 : this.clear + dt;
    if (!this.pose) {
      if (t - this.t0 > .25) {
        const p = this.fromPerson(this.rel || MIDDLE);
        this.placed = !!this.rel;
        this.put(p.pos, p.yaw, this.rel ? 'remembered' : 'middle');
      }
      return;
    }
    if (this.carrying) return;
    this.flush();
    if (this.checkAt !== null && t >= this.checkAt) {
      this.checkAt = null;
      if (!reaching && (this.pose.pos.distanceTo(head.pos) > REACH || !this.placed)) {
        const p = this.fromPerson(this.rel || MIDDLE);
        this.put(p.pos, p.yaw, this.placed ? 'lost' : 'middle');
      }
    }
  }
}
