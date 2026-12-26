/* MAIN: joins the parts together, and runs the headset view and the preview on the page. */
import * as THREE from 'three';
import {RoomEnvironment} from './lib/RoomEnvironment.js';
import {V, clamp, ease, FONT, canvasTexture} from './util.js';
import {Placement} from './placement.js';
import {Touch, DEPTH} from './touch.js';
import {makeLayout, TOP, PAD} from './layout.js';
import {Keys} from './keys.js';
import {faces, SAID, readable} from './content.js';
import {Words, WordsView} from './words.js';
import {Settings, FIELDS, MAIN, MORE} from './settings.js';
import {Menu} from './menu.js';
import {Voice} from './voice.js';

const $ = id => document.getElementById(id);
const settings = new Settings(), S = settings.v, words = new Words(), voice = new Voice();
const placement = new Placement(), touch = new Touch(), keys = new Keys(), wordsView = new WordsView(words);
let L, face = [], view = 'letters', now = 0, shown = 0, log = [], reportSoon = false;

/* ---------- scene ---------- */
const stage = $('stage'), renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.xr.enabled = true;
const cv = renderer.domElement;
cv.tabIndex = 0; cv.setAttribute('aria-label', 'The letterboard. Click it, then type on your keyboard to press its keys.'); stage.prepend(cv);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .02, 30), board = keys.group;
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .6;
const sun = new THREE.DirectionalLight('#fff6ea', 2);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = .0004; sun.shadow.bias = -.0003;
Object.assign(sun.shadow.camera, {left: -.36, right: .36, top: .3, bottom: -.3, near: .1, far: 5});
board.add(wordsView.mesh);
const menu = new Menu(settings, words, what => {
  if (what === 'done') closeMenu();
  else if (what === 'clear') { voice.stop(); words.clear(); }
  else if (what === 'place') { closeMenu(); if (inXR()) { carrier = pointer; placement.lift(); } }
});
scene.add(board, sun, sun.target, menu.group, menu.beam);
const hint = new THREE.Mesh(new THREE.PlaneGeometry(.25, .033), new THREE.MeshBasicMaterial({transparent: true, toneMapped: false}));
hint.visible = false; board.add(hint);
const inXR = () => renderer.xr.isPresenting;

/* ---------- what a key does ---------- */
touch.on = (i, speed) => {
  keys.press(i, now, voice.ac);
  const f = face[i];
  if (f.type) {
    const before = words.lastWord();
    words.type(f.type);
    const letter = /[\p{L}\p{N}]/u.test(f.type);
    if (S.words === 'on' && !letter && !"'-".includes(f.type) && before) voice.say(readable(before), S.voice, 'word');
    else if (S.letters === 'on' && f.type !== ' ') voice.say(SAID[f.type] || f.type.toUpperCase(), S.voice, 'letter');
  } else if (f.act === 'view') { view = view === 'letters' ? 'symbols' : 'letters'; relabel(); }
  else if (f.act === 'delete') words.del();
  else if (f.act === 'clear') words.clear();
  else if (f.act === 'enter') { const w = words.said ? '' : words.lastWord(); words.enter(); if (S.words === 'on' && w) voice.say(readable(w), S.voice, 'word'); }
  else if (f.act === 'speak') {
    if (voice.kind === 'message') { if (now - spokeAt > 1) voice.stop(); }   // a second press stops the voice, but a bounce does not
    else { const m = readable(words.toSay()); if (m) { spokeAt = now; words.spoken(); voice.say(m, S.voice, 'message'); } }
  }
  note('press', {speed: +(speed || 0).toFixed(2)});
};
let spokeAt = -9;
touch.onIgnored = (why, speed) => note('ignored_touch', {how: why, speed: +speed.toFixed(2)});

/* ---------- settings ---------- */
function relabel() { face = faces(view, S.numbers === 'on'); keys.label(face); }
function rebuild() {
  L = makeLayout(S.size, S.numbers === 'on');
  keys.layout(L); touch.layout(L); wordsView.layout(L.W, L.H); hint.position.set(0, -L.H / 2 - .032, 0); relabel();
}
settings.on = k => {
  if (k === 'size' || k === 'numbers') rebuild();
  if (k === 'voice') voice.say('This is how I sound.', S.voice, 'word');
  apply();
};
function apply() {
  keys.opt.sound = S.sound === 'on'; keys.tone(S.tone); touch.need = DEPTH[S.press];
  if (placement.lean !== +S.lean) placement.setLean(+S.lean);
  if (menu.open) menu.draw();
  page();
}
function openMenu(head) { if (menu.open || !placement.pose) return; if (placement.carrying) return; touch.reset(); menu.show(head, placement.pose, L.H); menuAt = now; note('menu'); page(); }
function closeMenu() { menu.close(); page(); }
let menuAt = 0, pointer = null, carrier = null;
voice.on = () => {
  menu.note = voice.state === 'loading' ? `The voice is loading${voice.loaded ? ', ' + Math.round(voice.loaded * 100) + '%' : ''}.` : voice.state === 'failed' ? 'The voice could not load. Check the internet, then reopen the page.' : '';
  $('voice').textContent = menu.note || (voice.state === 'ready' ? 'The voice is ready.' : '');
  if (menu.open && menu.page === 'more') menu.draw();
};
/* sound may only start after a tap or a click, so the first one wakes it and fetches the voice */
function wake() { try { voice.ac ??= new AudioContext({latencyHint: 'interactive', sampleRate: 24000}); voice.ac.resume(); } catch {} voice.load(); }

/* ---------- headset ---------- */
/* an invisible hand shape cuts a hole, so the speller's real hand shows in front of the board */
const hole = new THREE.MeshBasicMaterial({colorWrite: false}), ball = new THREE.SphereGeometry(1, 14, 10), rod = new THREE.CylinderGeometry(1, 1, 1, 12);
const JOINTS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip', ...['index', 'middle', 'ring', 'pinky'].flatMap(f => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(j => f + '-finger-' + j))];
const ENDS = [4, 9, 14, 19, 24];
const hands = Object.fromEntries(['left', 'right'].map(id => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const make = (n, geo) => [...Array(n)].map(() => { const m = new THREE.Mesh(geo, hole); m.renderOrder = -5; g.add(m); return m; });
  return [id, {id, g, balls: make(25, ball), rods: make(24, rod)}];
}));
let anchor = null, version = 0, asking = -1, hidden = false, back = null, btn = {}, sure = {}, buzzOnPut = null, lastXR = null;

placement.on = (what, x) => {
  if (what === 'remember') { settings.rel = x; settings.save(); return; }
  if (x !== 'lean') { shown = x === 'asked' ? shown : 0; touch.reset(); note('placed', {how: x}); }
  dropAnchor();
  if (x === 'asked' || x === 'undo') { buzz(buzzOnPut, 1); buzzOnPut = null; }
};
function dropAnchor() { version++; try { anchor?.delete?.(); } catch {} anchor = null; }
function buzz(g, n) { for (let i = 0; i < n; i++) setTimeout(() => { try { (g?.hapticActuators?.[0]?.pulse?.(.7, 90) || g?.vibrationActuator?.playEffect?.('dual-rumble', {duration: 90, strongMagnitude: .7}))?.catch?.(() => {}); } catch {} }, i * 190); }
function askHere(pos, g) { buzzOnPut = g; const r = placement.ask(pos); if (r === 'far') { buzzOnPut = null; note('too_far'); buzz(g, 2); } }

async function enter() {
  if ($('enter').getAttribute('aria-disabled') === 'true') return;
  wake();
  try {
    const ses = await navigator.xr.requestSession('immersive-ar', {requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'anchors']});
    renderer.xr.setReferenceSpaceType('local-floor'); await renderer.xr.setSession(ses);
    closeMenu(); sun.castShadow = false; hidden = false; back = lastXR = carrier = pointer = null; btn = {}; sure = {}; dropAnchor(); touch.reset(); placement.start(settings.rel); shown = 0; note('start');
    ses.addEventListener('visibilitychange', () => { if (ses.visibilityState === 'hidden') hidden = true; });
    ses.addEventListener('selectstart', e => select(e.inputSource));
    renderer.xr.getReferenceSpace().addEventListener('reset', e => { note('recentred'); if (e.transform) placement.shift(new THREE.Matrix4().fromArray(e.transform.inverse.matrix)); else if (!anchor) placement.handover(now); version++; });
    ses.addEventListener('end', () => {
      sun.castShadow = true; hint.visible = false; for (const h of Object.values(hands)) h.g.visible = false;
      closeMenu(); dropAnchor(); voice.stop(); touch.reset(); placement.carrying = false; note('end'); placement.start(null); size();
    });
  } catch (e) { $('why').textContent = 'The headset view could not start: ' + e.message; }
}

/* the trigger, or a pinch if the controllers are away */
function select(src) {
  menuAt = now;
  if (placement.carrying) { if (sameSource(src, carrier)) { buzzOnPut = src.gamepad; if (placement.drop() === 'far') buzz(src.gamepad, 2); carrier = null; spend(src); } return; }
  if (menu.open) { pointer = src; menu.point(ray); menu.choose(); spend(src); }
}
const sameSource = (a, b) => a && b && a.handedness === b.handedness;
/* this trigger pull is used up, so holding on does not also move the board */
function spend(src) { const b = btn[src.handedness] ??= {}; b.h0 = {done: true}; }

const ray = new THREE.Raycaster();
function aimRay(pose) { const o = pose.transform.position, q = pose.transform.orientation; ray.ray.origin.set(o.x, o.y, o.z); ray.ray.direction.set(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)); }

function readXR(frame) {
  const sp = renderer.xr.getReferenceSpace(), vp = frame.getViewerPose(sp);
  if (!vp) return null;
  const xyz = p => V(p.x, p.y, p.z), q = vp.transform.orientation, f = V(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
  const head = {pos: xyz(vp.transform.position), yaw: Math.hypot(f.x, f.z) > .3 ? Math.atan2(-f.x, -f.z) : (placement.hist.at(-1)?.yaw ?? 0)}, tips = [], pads = [];
  for (const h of Object.values(hands)) h.g.visible = false;
  const sources = [...new Set([...frame.session.inputSources, ...(frame.session.trackedSources || [])])];

  for (const s of sources) if (s.gamepad && !s.hand) {
    const P = frame.getPose(s.gripSpace || s.targetRaySpace, sp);
    /* only count a guessed position as lost if this controller has given a real one before */
    pads.push({s, pos: P && xyz(P.transform.position), lost: !P || (P.emulatedPosition && !!sure[s.handedness])});
    if (P && !P.emulatedPosition) sure[s.handedness] = true;
  }
  for (const s of sources) if (s.hand && hands[s.handedness]) {
    const h = hands[s.handedness], J = JOINTS.map(n => { const j = s.hand.get(n); return j && frame.getJointPose(j, sp); });
    if (h.g.visible || J.some(j => !j)) continue;
    const pt = J.map(j => xyz(j.transform.position));
    if (pads.some(c => c.pos && c.pos.distanceTo(pt[10]) < .09)) continue;   // the partner's hand on the controller
    h.g.visible = true;
    let r = 0;
    pt.forEach((v, i) => {
      const rad = (J[i].radius || .008) * 1.12;
      h.balls[i].position.copy(v).sub(head.pos); h.balls[i].scale.setScalar(rad);
      if (!i) return;
      const a = i === 1 || (i > 4 && (i - 5) % 5 === 0) ? 0 : i - 1, m = h.rods[r++], d = v.clone().sub(pt[a]), l = d.length();
      m.position.copy(pt[a]).addScaledVector(d, .5).sub(head.pos); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.scale.set(rad, Math.max(l, .001), rad);
    });
    h.g.position.copy(head.pos); h.g.scale.setScalar(1);
    tips.push({id: h.id, src: s, pos: pt[9], ends: ENDS.map(i => pt[i]), h});
  }

  for (const c of pads) buttons(c, head);

  /* the menu is pointed at with whichever controller was used last, or a hand if there is none */
  if (menu.open) {
    const can = [...pads.map(p => p.s), ...tips.map(t => t.src)], src = can.find(s => sameSource(s, pointer)) || can.find(s => s.handedness === 'right') || can[0];
    const P = src && frame.getPose(src.targetRaySpace, sp);
    menu.beam.visible = !!P;
    if (P) {
      pointer = src; aimRay(P);
      if (menu.point(ray) >= 0) menuAt = now;
      menu.beam.position.copy(ray.ray.origin); menu.beam.quaternion.setFromUnitVectors(V(0, 0, -1), ray.ray.direction);
      menu.beam.scale.setScalar(menu.dot.visible ? menu.dot.getWorldPosition(V()).distanceTo(ray.ray.origin) : 1);
    }
    if (now - menuAt > 60) closeMenu();   // left open by mistake
  }
  if (placement.carrying) {
    const p = pads.find(c => sameSource(c.s, carrier))?.pos || tips.find(t => sameSource(t.src, carrier))?.ends[0];
    if (p) placement.carry(p); else if (!sources.some(s => sameSource(s, carrier))) { placement.drop(); carrier = null; }
  }
  return {head, tips};
}

/* Buttons take a deliberate hold: about a second, with the controller kept still, in sight and not down in a pocket.
   trigger: put the board here. A or X: menu. B or Y: undo the last move. */
function buttons({s, pos, lost}, head) {
  const g = s.gamepad, b = btn[s.handedness] ??= {};
  const bad = lost || !pos ? 'out of sight' : head.pos.y - pos.y > .6 ? 'too low' : '';
  if (now - (b.seen ?? now) > .25) for (const k of ['h0', 'h4', 'h5']) if (b[k]) b[k].done = true;
  b.seen = now;
  const held = i => {
    const k = 'h' + i, down = !!g.buttons[i]?.pressed, no = why => { b[k].done = true; note('ignored_button', {how: why}); };
    if (!down) { if (b[k] && !b[k].done) no('short press'); b[k] = null; return false; }
    b[k] ??= {t: now, p: pos, last: pos, frames: 0, moved: 0, done: false};
    const h = b[k];
    if (h.done) return false;
    if (bad) { no(bad); return false; }
    if (pos.distanceTo(h.p) > .05) { no('moving'); return false; }
    /* a controller the headset has lost can keep reporting one frozen spot. A real hand is never perfectly still. */
    h.frames++; if (pos.distanceTo(h.last) > 1e-5) h.moved++; h.last = pos;
    if (now - h.t < .8) return false;
    if (h.moved < h.frames * .3) { no('frozen'); return false; }
    h.done = true; return true;
  };
  const place = held(0), wantMenu = held(4), undo = held(5);
  if (menu.open || placement.carrying) { if (wantMenu && menu.open) closeMenu(); return; }
  if (place) askHere(pos, g);
  if (undo) { buzzOnPut = g; if (placement.undo() === 'none') buzz(g, 2); }
  if (wantMenu) { pointer = s; openMenu(head); buzz(g, 1); }
}

/* the anchor holds the board to the real room if the headset corrects its own tracking */
function holdToRoom(frame, dt, reaching) {
  const sp = renderer.xr.getReferenceSpace(), P = placement.pose;
  if (!P || placement.carrying) return;
  if (anchor) {
    const a = frame.trackedAnchors?.has(anchor) !== false && frame.getPose(anchor.anchorSpace, sp);
    if (!a) return;
    const o = a.transform.position, q = a.transform.orientation, to = V(o.x, o.y, o.z), k = to.distanceTo(P.pos) > .03 ? 1 : reaching ? 0 : ease(dt, .5);
    if (k) { P.pos.lerp(to, k); P.quat.slerp(new THREE.Quaternion(q.x, q.y, q.z, q.w), k); placement.yaw = new THREE.Euler().setFromQuaternion(P.quat, 'YXZ').y; }
    return;
  }
  if (asking !== version && frame.createAnchor) {
    const v = asking = version;
    frame.createAnchor(new XRRigidTransform(P.pos, P.quat), sp).then(a => { if (v === version) anchor = a; else a.delete(); }).catch(() => {});
  }
}

/* ---------- preview: the mouse is the finger ---------- */
const HEAD = {pos: V(0, 1.2, 0), yaw: 0}, mouse = {on: false, x: 0, y: 0, down: false, hold: false, since: 0}, finger = V(0, 0, .3);
const plane = new THREE.Plane(), hitP = V(), queue = [];
function aim(e) { const r = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); }
function overBoard() {
  if (!placement.pose) return false;
  plane.setFromNormalAndCoplanarPoint(V(0, 0, 1).applyQuaternion(board.quaternion), board.localToWorld(V(0, 0, TOP)));
  if (!ray.ray.intersectPlane(plane, hitP)) return mouse.on = false;
  const p = board.worldToLocal(hitP.clone());
  mouse.on = Math.abs(p.x) < L.W / 2 && Math.abs(p.y) < L.H / 2;
  if (mouse.on) { mouse.x = p.x; mouse.y = p.y; }
  return mouse.on;
}
const push = (x, y) => { mouse.on = mouse.down = mouse.hold = true; mouse.x = x; mouse.y = y; mouse.fresh = true; mouse.seen = touch.count; mouse.since = now; finger.set(x, y, .03); };
cv.addEventListener('pointermove', e => { aim(e); if (menu.open) menu.point(ray); else if (!mouse.down) overBoard(); });
cv.addEventListener('pointerdown', e => { wake(); aim(e); if (menu.open) { menu.point(ray); menu.choose(); } else if (overBoard()) push(mouse.x, mouse.y); });
addEventListener('pointerup', e => { mouse.hold = false; if (e.pointerType !== 'mouse') mouse.leave = true; });
cv.addEventListener('pointerleave', () => { if (!mouse.down) mouse.on = false; });
cv.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || menu.open) return;
  const i = e.key === 'Backspace' ? face.findIndex(f => f.act === 'delete') : e.key === 'Enter' ? face.findIndex(f => f.act === 'enter') : face.findIndex(f => f.type === e.key.toLowerCase());
  if (i < 0) return;
  e.preventDefault(); wake(); if (queue.length < 12) queue.push(i);
});
function preview(dt) {
  if (mouse.down && !mouse.hold && now - mouse.since > .13 && (touch.count > mouse.seen || now - mouse.since > .6)) { mouse.down = false; if (mouse.leave) { mouse.on = mouse.leave = false; } }
  if (queue.length && !mouse.down && finger.z > TOP + PAD + .006) { const k = L.keys[queue.shift()]; push(k.x, k.y); mouse.hold = false; }
  const z = mouse.down ? TOP + PAD - .0085 : .03;
  if (mouse.fresh) mouse.fresh = false;   // one frame above the new key first, so a slow computer presses the right one
  else if (mouse.on) { if (finger.z > .1) finger.set(mouse.x, mouse.y, .08); finger.x = mouse.x; finger.y = mouse.y; finger.z += (z - finger.z) * ease(dt, mouse.down ? .028 : .04); }
  else finger.z += (.32 - finger.z) * ease(dt, .25);
  const p = board.localToWorld(finger.clone());
  return {head: HEAD, tips: menu.open ? [] : [{id: 'right', pos: p, ends: [p]}]};
}
let aspect = 1;
function framePreview() {
  const P = placement.pose;
  if (!P) return;
  cam.up.set(0, 1, 0);
  if (menu.open) { cam.fov = aspect < 1 ? 96 : 80; cam.position.copy(HEAD.pos); cam.lookAt(menu.group.position.clone().lerp(P.pos, .42)); }
  else {
    cam.fov = 36;
    const tan = Math.tan(cam.fov * Math.PI / 360), tall = L.H + .13, far = Math.max((L.W / 2 + .022) / (tan * aspect), (tall / 2 + .012) / tan);
    const at = V(0, .05, 0).applyQuaternion(P.quat).add(P.pos);
    cam.position.copy(V(0, -.1 * far, far).applyQuaternion(P.quat).add(at)); cam.lookAt(at);
  }
  cam.updateProjectionMatrix();
}

/* ---------- main loop ---------- */
let t0 = null, lastT = 0;
function tick(ms, frame) {
  const t = ms / 1000; t0 ??= t; now = t - t0;
  const dt = Math.min(lastT ? t - lastT : 0, .05), xr = inXR() && frame; lastT = t;
  let o;
  if (xr) {
    if ((hidden && frame.session.visibilityState !== 'hidden') || (lastXR !== null && t - lastXR > 1.5)) { hidden = false; back = now; closeMenu(); carrier = null; placement.handover(now); touch.reset(); }
    lastXR = t; o = readXR(frame); if (!o) return;
  } else o = preview(dt);
  const {head, tips} = o, P = () => { if (placement.pose) { board.position.copy(placement.pose.pos); board.quaternion.copy(placement.pose.quat); board.updateMatrixWorld(); } };
  P();
  const loc = p => board.worldToLocal(p.clone()), near = tips.map(h => ({id: h.id, tip: loc(h.pos), ends: h.ends.map(loc)}));
  if (placement.pose && shown > .6 && !menu.open && !placement.carrying) touch.update(now, near);
  else { touch.sink.fill(0); touch.near.fill(0); touch.reaching = false; }
  placement.update(now, dt, head, touch.reaching);
  if (xr) holdToRoom(frame, dt, touch.reaching);
  P();
  shown = clamp(shown + (placement.pose ? dt / .28 : -dt / .2), 0, 1); board.visible = shown > .01;
  if (back !== null && shown >= 1) { note('handover', {seconds: +(now - back).toFixed(2)}); back = null; }
  /* a fingertip past the key tops would vanish behind them, so slide the hand's outline toward the eyes */
  if (xr) tips.forEach((h, i) => { const p = near[i].tip; if (Math.abs(p.x) < L.W / 2 + .03 && Math.abs(p.y) < L.H / 2 + .05 && p.z < TOP + .012 && p.z > -.12) h.h.g.scale.setScalar(clamp(1 - (TOP + .02 - p.z) / h.pos.distanceTo(head.pos), .6, 1)); });
  const lead = near.map(n => n.tip).sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0];
  keys.update(now, dt, touch, lead, shown);
  wordsView.mesh.visible = !menu.open; wordsView.update(now, shown);
  hint.visible = !!xr && !placement.placed && !placement.carrying && !menu.open;
  sun.target.position.copy(board.position); sun.position.copy(board.position).add(V(-.5, 1.3, 1.1));
  if (!xr) framePreview();
  if (reportSoon) { reportSoon = false; report(); }
  renderer.render(scene, cam);
}

/* ---------- the page ---------- */
const ROW = k => { const f = FIELDS[k]; return `<div class="row"><span id="l-${k}">${f.label}</span><div class="seg" role="group" aria-labelledby="l-${k}" data-k="${k}">${f.opts.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('')}</div></div>`; };
function buildRows() { $('main').innerHTML = MAIN.map(ROW).join(''); $('more').innerHTML = MORE.map(ROW).join(''); }
function page() {
  document.querySelectorAll('[data-k] button').forEach(b => b.setAttribute('aria-pressed', S[b.parentNode.dataset.k] === b.dataset.v));
  $('peek').setAttribute('aria-pressed', menu.open); $('peek').textContent = menu.open ? 'Close the headset menu' : 'See the headset menu';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-k] button'); if (b) { wake(); settings.set(b.parentNode.dataset.k, b.dataset.v); } });
$('enter').addEventListener('click', enter);
$('peek').addEventListener('click', () => menu.open ? closeMenu() : openMenu(HEAD));

let certain = false;
function showWords() {
  const all = [...(words.text.trim() ? [{text: words.text}] : []), ...words.old];
  $('wcount').textContent = all.length ? 'Kept in this browser only.' : 'Nothing yet.';
  $('wlist').replaceChildren(...all.map(o => { const li = document.createElement('li'); li.textContent = o.text; return li; }));
  $('wclear').disabled = !words.text.trim(); $('wcopy').disabled = $('wforget').disabled = !all.length;
}
words.on = () => { certain = false; $('wforget').textContent = 'Delete all'; showWords(); };
$('wclear').addEventListener('click', () => { voice.stop(); words.clear(); });
$('wcopy').addEventListener('click', () => copy($('wcopy'), 'Copy', [words.text, ...words.old.map(o => o.text)].filter(s => s.trim()).join('\n\n')));
$('wforget').addEventListener('click', () => { if (!certain) { certain = true; $('wforget').textContent = 'Press again to delete'; return; } words.text = ''; words.said = false; words.forget(); });
async function copy(b, label, text) { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Copy was blocked'; } setTimeout(() => b.textContent = label, 1600); }

/* The log says that a key was pressed, never which one. */
function note(event, x) { log.push({at: +now.toFixed(2), where: inXR() ? 'headset' : 'preview', event, ...x}); if (log.length > 5000) log.shift(); reportSoon = true; }
function report() {
  const real = log.filter(r => r.where === 'headset'), n = e => real.filter(r => r.event === e).length, h = real.filter(r => r.event === 'handover').map(r => r.seconds);
  $('marks').innerHTML = [['Key presses', n('press')], ['Brushes and flaps ignored', n('ignored_touch')], ['Handovers', h.length], ['Slowest to show again', h.length ? Math.max(...h).toFixed(1) + ' s' : 'Not yet'], ['Button bumps ignored', n('ignored_button')]].map(([a, v]) => `<li><span>${a}</span><b>${v}</b></li>`).join('');
}
$('copy').addEventListener('click', () => { const c = ['at', 'where', 'event', 'how', 'speed', 'seconds']; copy($('copy'), 'Copy the log', [c.join(','), ...log.map(r => c.map(k => r[k] ?? '').join(','))].join('\n')); });

function size() { if (inXR()) return; const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); aspect = cam.aspect = w / h; }
new ResizeObserver(size).observe(stage);
function drawHint() {
  hint.material.map = canvasTexture(1100, 145, (g, w, h) => { g.fillStyle = 'rgba(15,28,51,.92)'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 72); g.fill(); g.fillStyle = '#eef5ff'; g.font = `600 54px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Partner: hold the trigger to place me', w / 2, h / 2 + 4, w - 70); });
  hint.material.map.colorSpace = THREE.SRGBColorSpace; hint.material.needsUpdate = true;
}
rebuild(); buildRows(); apply(); showWords(); report(); size(); drawHint(); renderer.setAnimationLoop(tick);
Promise.all([600, 700].map(w => document.fonts.load(`${w} 40px "Atkinson Hyperlegible Next"`))).then(() => { relabel(); drawHint(); wordsView.dirty = true; if (menu.open) menu.draw(); }).catch(() => {});
voice.names().then(list => { settings.setVoices(list.map(v => [v.id, v.name])); buildRows(); apply(); }).catch(() => voice.set('failed'));
(async () => {
  let ok = false;
  try { ok = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-ar'); } catch {}
  $('enter').setAttribute('aria-disabled', !ok); $('enter').textContent = ok ? 'Enter in the headset' : 'Preview only here';
  $('why').textContent = ok ? '' : 'To use a headset, open this page in the Quest browser.';
})();
window.board = {placement, touch, keys, words, voice, menu, settings, renderer, cam, Touch, THREE, get L() { return L; }, get log() { return log; }, get face() { return face; }, get anchor() { return anchor; }, get shown() { return shown; }};
