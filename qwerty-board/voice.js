/* VOICE: turns text into speech on the device. No words leave the headset.
   The Quest browser cannot be relied on for a built-in voice, so one is served with the page. */
const HERE = new URL('./voice/', import.meta.url).href;

export class Voice {
  constructor() { this.state = 'off'; this.loaded = 0; this.ac = null; this.sources = new Set(); this.cache = new Map(); this.clips = {}; this.on = () => {}; this.job = 0; this.kind = ''; this.list = []; }
  set(state) { this.state = state; this.on(); }

  /* names first, because the menu needs them before the voice itself has arrived */
  async names() {
    const r = await fetch(HERE + 'voices.json');
    if (!r.ok) throw new Error('no voices');
    this.info = await r.json();
    return this.list = this.info.voices;
  }

  /* fetch the voice once. The browser keeps it, so later visits start from the headset's own storage. */
  load() {
    return this.loading ??= (async () => {
      try {
        this.set('loading');
        this.info || await this.names();
        const {PhononTTS} = await import('./voice/engine/index.js'), at = p => new URL(p, HERE).href, sizes = {};
        this.tts = await PhononTTS.load({
          lang: 'en', device: 'cpu',
          model: {weights: {q8: at(this.info.weights)}, tokenizer: at(this.info.tokenizer), config: at(this.info.config), voices: Object.fromEntries(this.list.map(v => [v.id, at(v.file)])), defaultVoice: this.list[0].id},
          voices: this.list.map(v => v.id),
          onProgress: p => { sizes[p.file] = p; const a = Object.values(sizes), n = a.reduce((s, x) => s + (x.total || 0), 0); if (n) { this.loaded = a.reduce((s, x) => s + x.loaded, 0) / n; this.on(); } },
        });
        this.set('ready');
      } catch (e) { console.warn('voice', e); this.loading = null; this.set('failed'); }
    })();
  }

  get busy() { return this.kind !== ''; }
  stop() {
    this.job++; this.kind = ''; this.stopper?.abort(); this.stopper = null;
    for (const s of this.sources) { try { s.stop(); } catch {} }
    this.sources.clear();
  }

  /* times are kept on whole samples, so the pieces of a sentence join without a click */
  play(pcm, rate, when) {
    when = Math.round(when * rate) / rate;
    const b = this.ac.createBuffer(1, pcm.length, rate), s = this.ac.createBufferSource();
    b.getChannelData(0).set(pcm); s.buffer = b; s.connect(this.ac.destination); s.start(when);
    this.sources.add(s); s.onended = () => this.sources.delete(s);
    return b.duration;
  }

  /* kind 'message' is never cut off by a letter or a word. A newer letter or word replaces an older one. */
  async say(text, voice, kind) {
    if (!this.ac || !text || (this.kind === 'message' && kind !== 'message')) return;
    this.stop();
    const job = this.job, live = () => job === this.job;
    this.kind = kind;
    try {
      const clip = kind === 'letter' && await this.clip(voice, text);
      if (!live()) return;
      let end = this.ac.currentTime + .02;
      if (clip) end += this.play(clip.pcm, clip.rate, end);
      else {
        await this.load();
        if (!live()) return;
        if (!this.tts) return this.fallback(text);
        const gain = this.list.find(v => v.id === voice)?.gain || 1;   // evens out how loud the voices are
        const id = voice + '|' + text, kept = this.cache.get(id), rate = this.tts.sampleRate;
        if (kept) end += this.play(kept, rate, end);
        else {
          const all = [], stop = this.stopper = new AbortController();
          const guess = .4 + text.length * .07, t0 = performance.now();   // about how long this will take to say
          let wait = [], held = 0, first = 0, started = false;
          const flush = () => { if (!wait.length) return; const pcm = join(wait); wait = []; end = Math.max(end, this.ac.currentTime + .02); end += this.play(pcm, rate, end); started = true; };
          /* hold back enough sound first that the voice never runs dry in the middle of a word. A slow headset waits a little longer. */
          for await (const raw of this.tts.stream(text, {voice, signal: stop.signal})) {
            if (!live()) return;
            const pcm = raw.map(x => Math.max(-.98, Math.min(.98, x * gain)));
            const sec = pcm.length / rate, spent = (performance.now() - t0) / 1000;
            all.push(pcm); wait.push(pcm); held += sec; first ||= spent;
            const pace = (held - sec) / Math.max(.02, spent - first);   // seconds of speech made per second
            if (started || held > Math.max(.5, guess * (1 - pace / 1.15) + .3)) flush();
          }
          if (!live()) return;
          flush();
          if (text.length < 40) { this.cache.set(id, join(all)); if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value); }
        }
      }
      setTimeout(() => { if (live()) this.kind = ''; }, Math.max(0, end - this.ac.currentTime) * 1000);
    } catch (e) { if (live()) { this.kind = ''; if (e?.name !== 'AbortError') console.warn('voice', e); } }
  }

  /* single keys are recorded ahead of time, so they answer at once */
  async clip(voice, text) {
    const c = this.clips[voice] ??= (async () => {
      const v = this.list.find(v => v.id === voice);
      if (!v?.clips) return null;
      const [map, audio] = await Promise.all([fetch(HERE + v.clips + '.json').then(r => r.json()), fetch(HERE + v.clips + '.mp3').then(r => r.arrayBuffer())]);
      const b = await this.ac.decodeAudioData(audio);
      return {map, rate: b.sampleRate, pcm: b.getChannelData(0)};
    })().catch(() => null);
    const s = await c, m = s?.map[text];
    return m ? {rate: s.rate, pcm: s.pcm.subarray(m[0] * s.rate | 0, (m[0] + m[1]) * s.rate | 0)} : null;
  }

  /* only if the page's own voice could not start */
  fallback(text) {
    this.kind = '';
    if (typeof SpeechSynthesisUtterance === 'undefined' || !window.speechSynthesis) return;
    speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
}

function join(parts) {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
