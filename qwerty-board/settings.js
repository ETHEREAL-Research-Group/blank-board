/* SETTINGS: one list, shown both in the headset menu and on the page, so the two never disagree. */
import {store} from './util.js';

const KEY = 'holoboard-qwerty';
const ONOFF = [['on', 'On'], ['off', 'Off']];
export const VOICES = [];   // filled from voice/voices.json

export const FIELDS = {
  sound:   {label: 'Key sound', kind: 'switch', opts: ONOFF, def: 'off'},
  letters: {label: 'Speak each letter', kind: 'switch', opts: ONOFF, def: 'off'},
  words:   {label: 'Speak each word', kind: 'switch', opts: ONOFF, def: 'off'},
  numbers: {label: 'Number row', kind: 'switch', opts: ONOFF, def: 'on'},
  size:    {label: 'Key size', opts: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], def: 'medium'},
  tone:    {label: 'Colours', opts: [['deep', 'Deep blue'], ['sky', 'Sky'], ['night', 'Night']], def: 'deep'},
  voice:   {label: 'Voice', opts: VOICES, def: ''},
  press:   {label: 'Press needed', opts: [['light', 'Light'], ['medium', 'Medium'], ['firm', 'Firm']], def: 'medium'},
  lean:    {label: 'Board tilt', opts: [['0', 'Upright'], ['12', 'Slight'], ['30', 'More']], def: '12'},
};
export const MAIN = ['sound', 'letters', 'words', 'numbers', 'size', 'tone'];
export const MORE = ['voice', 'press', 'lean'];

export class Settings {
  constructor() { this.v = {}; this.on = () => {}; const s = store.get(KEY) || {}; this.rel = s.rel; this.saved = s.s || {}; for (const k in FIELDS) this.v[k] = this.fit(k, this.saved[k]); }
  fit(k, x) { const f = FIELDS[k]; return f.opts.some(o => o[0] === x) ? x : f.def; }
  /* the voice list arrives after the page does */
  setVoices(list) { VOICES.push(...list); FIELDS.voice.def = list[0]?.[0] || ''; this.v.voice = this.fit('voice', this.saved.voice); }
  set(k, x) { this.v[k] = this.fit(k, x); this.saved[k] = this.v[k]; this.save(); this.on(k); }
  toggle(k) { this.set(k, this.v[k] === 'on' ? 'off' : 'on'); }
  save() { store.set(KEY, {s: this.saved, rel: this.rel}); }
}
