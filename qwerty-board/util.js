import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (dt, s) => 1 - Math.exp(-dt / s);
export const FONT = '"Atkinson Hyperlegible Next",Arial,sans-serif';

export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

export function rounded(w, h, r, Shape = THREE.Shape) {
  const s = new Shape(), x = -w / 2, y = -h / 2, q = Math.PI / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -q, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, q);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, q, 2 * q);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, 2 * q, 3 * q);
  return s;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw?.(c.getContext('2d'), w, h);
  return new THREE.CanvasTexture(c);
}
