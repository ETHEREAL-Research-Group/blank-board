/* KEYS: look, sound and movement. Every key behaves exactly the same, whatever it says.
   All plain keys are one instanced mesh, so a full board costs the headset only a handful of draw calls. */
import * as THREE from 'three';
import {clamp, ease, rounded, canvasTexture, FONT} from './util.js';
import {TOP, TRAVEL, PAD, GAP, EDGE} from './layout.js';

export const TONES = {
  deep:  {cap: '#2f547f', fn: '#233f61', ink: '#f5f9ff', press: '#86b9e8', frame: '#14294b', floor: '#0b172e'},
  sky:   {cap: '#cfe3f6', fn: '#aecbe8', ink: '#14335c', press: '#86b7e6', frame: '#6f9ac6', floor: '#466c94'},
  night: {cap: '#1b2942', fn: '#131e33', ink: '#cfe0f5', press: '#4676ad', frame: '#0c1424', floor: '#060a14'},
};
const GLOW = '#8fc6ff', FLOOR = -.004;

/* a keycap: straight skirt, rounded shoulder, shallow dish for the fingertip */
function capGeometry(w, h) {
  const R = .0085, B = .0034, DISH = .0013, STEPS = 8, LONG = Math.round(w / .008), SHORT = Math.round(h / .008);
  const loop = (inset, s) => {
    const a = w / 2 - inset, b = h / 2 - inset, r = R - inset * .7, o = [];
    for (let c = 0; c < 4; c++) {
      const sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1;
      for (let i = 0; i <= STEPS; i++) { const t = (c + i / STEPS) * Math.PI / 2; o.push([(sx * (a - r) + Math.cos(t) * r) * s, (sy * (b - r) + Math.sin(t) * r) * s]); }
      /* points along the straight sides too, so the dish stays smooth on wide keys */
      const flat = c === 0 || c === 2, n = flat ? LONG : SHORT;
      for (let i = 1; i < n; i++) { const u = 1 - 2 * i / n; o.push(flat ? [sx * (a - r) * u * s, sy * b * s] : [sx * a * s, sy * (b - r) * u * s]); }
    }
    return o;
  };
  const prof = [[0, 1, FLOOR], [.0005, 1, TOP - B]];
  for (let i = 1; i <= 6; i++) { const t = i / 6 * Math.PI / 2; prof.push([.0005 + B * (1 - Math.cos(t)), 1, TOP - B + B * Math.sin(t)]); }
  for (let i = 1; i <= 6; i++) { const s = 1 - i / 6; prof.push([.0005 + B, s, TOP, true]); }
  const pos = [], uv = [], ix = [];
  let M = 0;
  const A = w / 2 - .0005 - B, Bh = h / 2 - .0005 - B, side = v => { const q = 1 - v * v; return q <= 0 ? 0 : q * q; };
  for (const [n, s, z, top] of prof) { const l = loop(n, s); M = l.length; for (const [x, y] of l) { pos.push(x, y, top ? z - DISH * Math.sqrt(side(x / A) * side(y / Bh)) : z); uv.push(x / w + .5, y / h + .5); } }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; ix.push(a, b, a + M, b, b + M, a + M); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}

function speaker(g, x, y, s) {
  g.beginPath(); g.moveTo(x - s * .5, y - s * .2); g.lineTo(x - s * .22, y - s * .2); g.lineTo(x + s * .12, y - s * .5); g.lineTo(x + s * .12, y + s * .5); g.lineTo(x - s * .22, y + s * .2); g.lineTo(x - s * .5, y + s * .2); g.closePath(); g.fill();
  g.lineWidth = s * .1; g.lineCap = 'round';
  for (const r of [.28, .52]) { g.beginPath(); g.arc(x + s * .16, y, s * r, -.7, .7); g.stroke(); }
}

/* drawn here, because a headset may swap these signs for coloured emoji */
const PICTURES = {
  Clear: trash,
  '♥': (g, x, y, s) => { g.beginPath(); g.moveTo(x, y + s * .48); g.bezierCurveTo(x - s * .95, y - s * .12, x - s * .42, y - s * .78, x, y - s * .24); g.bezierCurveTo(x + s * .42, y - s * .78, x + s * .95, y - s * .12, x, y + s * .48); g.fill(); },
  '☺': (g, x, y, s) => face(g, x, y, s, () => g.arc(x, y + s * .02, s * .28, .35, Math.PI - .35)),
  '☹': (g, x, y, s) => face(g, x, y, s, () => g.arc(x, y + s * .42, s * .26, Math.PI + .5, -.5)),
};
function trash(g, x, y, s) {
  g.lineWidth = s * .1; g.lineCap = g.lineJoin = 'round'; g.beginPath();
  g.moveTo(x - s * .46, y - s * .34); g.lineTo(x + s * .46, y - s * .34);                                          // lid
  g.moveTo(x - s * .16, y - s * .36); g.lineTo(x - s * .16, y - s * .52); g.lineTo(x + s * .16, y - s * .52); g.lineTo(x + s * .16, y - s * .36);   // handle
  g.moveTo(x - s * .35, y - s * .32); g.lineTo(x - s * .28, y + s * .52); g.lineTo(x + s * .28, y + s * .52); g.lineTo(x + s * .35, y - s * .32);   // can
  for (const e of [-.1, .1]) { g.moveTo(x + e * s, y - s * .1); g.lineTo(x + e * s, y + s * .3); }
  g.stroke();
}
function face(g, x, y, s, mouth) {
  g.lineWidth = s * .09; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, s * .52, 0, 7); g.stroke();
  for (const e of [-1, 1]) { g.beginPath(); g.arc(x + e * s * .18, y - s * .14, s * .065, 0, 7); g.fill(); }
  g.beginPath(); mouth(); g.stroke();
}

const ATLAS = 2048, PXMM = 5.6;   // label sharpness: atlas pixels per millimetre of key, at most

export class Keys {
  constructor() {
    this.group = new THREE.Group();
    this.opt = {sound: false, colour: true, move: true};
    this.halo = canvasTexture(128, 128, g => { g.filter = 'blur(7px)'; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(23, 23, 82, 82, 17); g.fill(); });
    this.atlas = canvasTexture(ATLAS, ATLAS); this.atlas.anisotropy = 4;
    this.u = {uCap: {value: new THREE.Color()}, uFn: {value: new THREE.Color()}, uInk: {value: new THREE.Color()}, uPress: {value: new THREE.Color()}, uGlow: {value: new THREE.Color(GLOW)}};
    this.capMat = new THREE.MeshPhysicalMaterial({map: this.atlas, roughness: .6, specularIntensity: .4});
    this.capMat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCell;attribute vec3 aState;varying vec2 vCell;varying vec3 vState;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCell=aCell.xy+uv*aCell.zw;vState=aState;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCap,uFn,uInk,uPress,uGlow;varying vec2 vCell;varying vec3 vState;float inkM;')
        .replace('#include <map_fragment>', 'inkM=texture2D(map,vCell).r;diffuseColor.rgb=mix(mix(mix(uCap,uFn,vState.z),uPress,vState.y),uInk,inkM);')
        .replace('#include <emissivemap_fragment>', 'vec2 e=abs(vMapUv-.5)*2.;float edge=smoothstep(.35,1.,max(e.x,e.y));totalEmissiveRadiance+=uGlow*vState.x*(1.-inkM)*(.06+.34*edge);');
    };
    this.frameMat = new THREE.MeshPhysicalMaterial({roughness: .46, clearcoat: .3, clearcoatRoughness: .5});
    this.floorMat = new THREE.MeshStandardMaterial({roughness: .9});
    this.mats = [this.capMat, this.frameMat, this.floorMat];
    this.haloMat = (color, opacity) => new THREE.MeshBasicMaterial({map: this.halo, color, transparent: true, opacity, depthWrite: false, toneMapped: false});
    this.shadeMat = this.haloMat('#03070f', .6);
    this.tip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, opacity: 0, toneMapped: false,
      map: canvasTexture(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(4,9,20,1)'); r.addColorStop(.45, 'rgba(4,9,20,.5)'); r.addColorStop(1, 'rgba(4,9,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); })}));
    this.tip.renderOrder = 3;
    this.parts = [];
  }

  /* build the whole board at its real size. Called when the key size or the number row changes. */
  layout(L) {
    for (const p of this.parts) { p.geometry.dispose(); p.dispose?.(); this.group.remove(p); }
    this.parts = []; this.L = L;
    const {W, H, keys} = L, n = keys.length;
    Object.assign(this, {flash: Array(n).fill(-9), glow: Array(n).fill(0), z: Array(n).fill(0), vz: Array(n).fill(0)});
    const add = m => { this.parts.push(m); this.group.add(m); return m; };

    const shape = rounded(W - .006, H - .006, .017);
    shape.holes.push(rounded(W - 2 * EDGE + .007, H - 2 * EDGE + .007, .0115, THREE.Path));
    const frame = add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {depth: .005, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 5, curveSegments: 20}).translate(0, 0, -.008), this.frameMat));
    const floor = add(new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(W - .008, H - .008, .016), {depth: .003, bevelEnabled: false, curveSegments: 16}).translate(0, 0, FLOOR - .0036), this.floorMat));
    frame.castShadow = frame.receiveShadow = floor.receiveShadow = true;

    /* one instanced mesh for the plain keys, and one for each wide key at the bottom */
    const groups = [keys.map((_, i) => i).slice(0, L.plain), ...keys.map((_, i) => [i]).slice(L.plain)];
    this.slot = [];
    const m4 = new THREE.Matrix4();
    for (const ids of groups) {
      const k0 = keys[ids[0]], geo = capGeometry(k0.w, k0.h);
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 4), 4));
      geo.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 3), 3));
      const mesh = add(new THREE.InstancedMesh(geo, this.capMat, ids.length));
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      const shade = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(k0.w * 128 / 82, k0.h * 128 / 82), this.shadeMat, ids.length));
      shade.frustumCulled = false;
      ids.forEach((id, j) => {
        this.slot[id] = {mesh, j};
        shade.setMatrixAt(j, m4.makeTranslation(keys[id].x, keys[id].y - .002, FLOOR + .0003));
        geo.attributes.aState.setZ(j, id >= L.plain && id !== L.plain + 2 ? 1 : 0);
      });
    }
    this.group.add(this.tip);
  }

  tone(name) {
    const t = TONES[name];
    this.frameMat.color.set(t.frame); this.floorMat.color.set(t.floor);
    this.u.uCap.value.set(t.cap); this.u.uFn.value.set(t.fn); this.u.uInk.value.set(t.ink); this.u.uPress.value.set(t.press);
  }

  /* write what each key says into one shared picture */
  label(faces) {
    const g = this.atlas.image.getContext('2d'), {keys, kw, kh, plain} = this.L, px = Math.min(PXMM * 1000, (ATLAS - 44) / 10 / (kw + .001));
    g.fillStyle = '#000'; g.fillRect(0, 0, ATLAS, ATLAS); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center';
    let x = 2, y = 2;
    faces.forEach((f, i) => {
      const w = Math.floor(keys[i].w * px), h = Math.floor(kh * px);
      if (x + w + 2 > ATLAS) { x = 2; y += h + 4; }
      const word = i >= plain, size = h * (word ? .34 : .58), picture = PICTURES[f.label];
      g.font = `${word ? 600 : 700} ${size}px ${FONT}`;
      const m = g.measureText(f.label), icon = f.act === 'speak' ? h * .42 : 0;
      const base = word ? h / 2 + size * .33 : [...',._'].includes(f.label) ? h * .66 : h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      const left = icon ? w / 2 - (m.width + icon * 1.6) / 2 : 0;
      if (picture) picture(g, x + w / 2, y + h / 2, h * .48);
      else if (icon) { speaker(g, x + left + icon * .5, y + h / 2, icon); g.fillText(f.label, x + left + icon * 1.6 + m.width / 2, y + base); }
      else g.fillText(f.label, x + w / 2, y + base);
      const s = this.slot[i], a = s.mesh.geometry.attributes.aCell;
      a.setXYZW(s.j, x / ATLAS, 1 - (y + h) / ATLAS, w / ATLAS, h / ATLAS); a.needsUpdate = true;
      x += w + 4;
    });
    this.atlas.needsUpdate = true;
  }

  /* a soft low tap, the same for every key. It is short and dull on purpose, so it never sounds like a reward or a training clicker. */
  makeTap(ac) {
    const r = ac.sampleRate, b = ac.createBuffer(1, r * .1 | 0, r), d = b.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < d.length; i++) { const t = i / r; lp += .12 * ((Math.random() * 2 - 1) - lp); d[i] = Math.min(1, t / .002) * (lp * .9 * Math.exp(-t / .008) + .5 * Math.sin(2 * Math.PI * (190 - 350 * t) * t) * Math.exp(-t / .02)); }
    this.tap = b;
  }

  press(i, t, ac) {
    this.flash[i] = t;
    if (!this.opt.sound || !ac) return;
    if (!this.tap) this.makeTap(ac);
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = this.tap; g.gain.value = .7; s.connect(g).connect(ac.destination); s.start();
    this.taps = (this.taps || 0) + 1;
  }

  update(t, dt, touch, tip, shown) {
    const m4 = this.m4 ??= new THREE.Matrix4(), dirty = new Set(), {keys, W, H} = this.L;
    keys.forEach((k, i) => {
      const want = this.opt.move ? touch.sink[i] : 0;
      if (want >= this.z[i]) { this.z[i] += (want - this.z[i]) * ease(dt, .012); this.vz[i] = 0; }
      else for (let n = 0; n < 4; n++) { const h = dt / 4; this.vz[i] += ((want - this.z[i]) * 2600 - this.vz[i] * 88) * h; this.z[i] += this.vz[i] * h; }
      const g = this.opt.colour ? touch.near[i] : 0;
      this.glow[i] += (g - this.glow[i]) * ease(dt, g > this.glow[i] ? .13 : .35);
      const a = t - this.flash[i], f = this.opt.colour ? (a < .09 ? a / .09 : a < .25 ? 1 : Math.max(0, 1 - (a - .25) / .5)) : 0, s = f * f * (3 - 2 * f);
      const {mesh, j} = this.slot[i], st = mesh.geometry.attributes.aState;
      st.setXY(j, this.glow[i] * (1 - .7 * s), s);
      mesh.setMatrixAt(j, m4.makeTranslation(k.x, k.y, -this.z[i])); dirty.add(mesh);
    });
    for (const m of dirty) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aState.needsUpdate = true; }

    /* a soft shadow under the fingertip shows how far away it is */
    const m = this.tip.material;
    if (tip && Math.abs(tip.x) < W / 2 && Math.abs(tip.y) < H / 2 && tip.z > -.03) {
      const d = Math.max(0, tip.z - PAD - TOP), s = .018 + d * .5, k = touch.keyAt(tip.x, tip.y);
      this.tip.scale.set(s, s, 1); this.tip.position.set(tip.x, tip.y - d * .12, (k >= 0 ? TOP - this.z[k] : .0006) + .0003);
      m.opacity = .45 * clamp(1 - d / .07, 0, 1) * shown;
    } else m.opacity = 0;
    this.shadeMat.opacity = .6 * shown;
    for (const x of this.mats) { const see = shown < .98; if (x.transparent !== see) { x.transparent = see; x.needsUpdate = true; } x.opacity = shown; }
  }
}
