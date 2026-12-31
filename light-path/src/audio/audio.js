/**
 * Sonido de Light Path, sintetizado en directo (sin muestras externas).
 * Música generativa: colchones lentos, bajo suave, un piano de fieltro que improvisa y agua de fondo.
 * Cada pieza que toca la luz da una nota de la misma escala pentatónica, así que resolver un puzle siempre suena afinado.
 */
const f = (m) => 440 * 2 ** ((m - 69) / 12);
const KEYS = [
  { pent: [62, 64, 66, 69, 71], chords: [[38, 57, 61, 64, 66], [35, 54, 57, 61, 66], [43, 55, 59, 62, 69], [40, 55, 59, 62, 66], [45, 57, 59, 64, 66]], bar: 8.4 },
  { pent: [60, 62, 64, 67, 69], chords: [[45, 55, 60, 64, 71], [41, 57, 60, 64, 67], [36, 55, 59, 62, 64], [43, 55, 59, 62, 64], [38, 57, 60, 64, 65]], bar: 9.2 },
  { pent: [63, 65, 67, 70, 72], chords: [[44, 55, 60, 63, 67], [39, 55, 58, 62, 65], [41, 56, 60, 63, 67], [48, 55, 58, 63, 67], [46, 53, 58, 60, 63]], bar: 9.8 },
];
export class AudioEngine {
  constructor(ctx) { this.given = ctx; this.vol = { music: 0.7, sfx: 0.8 }; this.world = 0; this.ready = false; this.layer = 0; }

  start() {
    if (this.ready) { this.ctx.resume?.(); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!this.given && !AC) return;
    const c = this.ctx = this.given ?? new AC({ latencyHint: 'interactive' }); this.ready = true;
    const G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.35; comp.connect(c.destination);
    this.master = G(0, comp); this.master.gain.linearRampToValueAtTime(1.2, c.currentTime + 2.5);
    this.music = G(this.vol.music, this.master); this.sfx = G(this.vol.sfx, this.master);
    // reverberación: impulso sintético largo y oscuro
    const len = Math.floor(c.sampleRate * 4.6); const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; const k = 0.5 * (1 - t) ** 1.5 + 0.03; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * (1 - t) ** 2.6 * Math.min(1, i / 900); } }
    const conv = c.createConvolver(); conv.buffer = ir; const wet = G(0.95, this.master); conv.connect(wet); this.revM = G(1, conv); this.revS = G(1, conv);
    // eco estéreo suave
    const dl = c.createDelay(1.5); dl.delayTime.value = 0.42; const fb = G(0.34); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; dl.connect(lp).connect(fb).connect(dl); lp.connect(G(0.5, this.revS)); lp.connect(G(0.28, this.master)); this.echo = G(1, dl);
    // ruido para agua y viento
    const nb = this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); { const d = nb.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 5; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[d.length - 4000 + i] * (1 - k); } }
    const amb = (freq, q, vol, rate, depth) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q; const g = G(vol, this.music); const lfo = c.createOscillator(); lfo.frequency.value = 0.07 * rate; const lg = G(depth * vol, g.gain); lfo.connect(lg); s.connect(bp).connect(g); s.start(); lfo.start(); };
    amb(420, 0.5, 0.05, 1, 0.6); amb(1500, 0.8, 0.02, 1.37, 0.8);
    this.nextBar = c.currentTime + 0.3; this.bar = 0; this.nextNote = this.nextBar + 3; this.last = 7;
    if (!this.given) this.timer = setInterval(() => this.schedule(c.currentTime + 1.2), 250);
  }
  setVolume(k, v) { this.vol[k] = v; if (this.ready) this[k].gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }
  setWorld(w) { this.world = w; }
  suspend(on) { if (!this.ready || this.given) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }

  schedule(until) {
    const K = KEYS[this.world];
    while (this.nextBar < until) { this.pad(K.chords[this.bar % K.chords.length], this.nextBar, K.bar); this.chord = K.chords[this.bar % K.chords.length]; this.nextBar += K.bar; this.bar++; }
    while (this.nextNote < until) {
      const t = this.nextNote; const r = Math.random();
      if (r < 0.72) { // la melodía camina por grados vecinos: casi nunca salta
        this.last = Math.max(2, Math.min(12, this.last + [-2, -1, -1, 1, 1, 2][(Math.random() * 6) | 0])); this.felt(this.deg(this.last), t, 0.055 + Math.random() * 0.03);
        if (Math.random() < 0.22) this.felt(this.deg(this.last - 2), t + 0.02, 0.035);
      }
      if (this.layer > 0.3 && Math.random() < this.layer * 0.6) this.glassNote(this.deg(this.last + 5), t + 0.3, 0.014, 2.2, this.revM);
      const step = K.bar / 16; this.nextNote += step * [2, 2, 3, 4, 4, 6][(Math.random() * 6) | 0];
    }
  }
  /** grado de la escala pentatónica → nota MIDI */
  deg(i) { const p = KEYS[this.world].pent; const n = p.length; return p[((i % n) + n) % n] + 12 * Math.floor(i / n) - 12; }

  pad(ch, t, len) {
    const c = this.ctx; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4; lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(980, t + len * 0.5); lp.frequency.linearRampToValueAtTime(420, t + len + 3.5);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 3.4); g.gain.setValueAtTime(1, t + len - 1); g.gain.linearRampToValueAtTime(0, t + len + 3.6); lp.connect(g); g.connect(this.music); const s = c.createGain(); s.gain.value = 0.55; g.connect(s).connect(this.revM);
    ch.forEach((m, i) => { const bass = i === 0; for (const [type, det, v] of bass ? [['sine', 0, 0.12], ['triangle', 4, 0.03]] : [['triangle', -6, 0.026], ['sawtooth', 6, 0.011], ['sine', 0, 0.022]]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f(m); o.detune.value = det; const og = c.createGain(); og.gain.value = v; const p = c.createStereoPanner(); p.pan.value = bass ? 0 : (i - 2.5) * 0.28 * Math.sign(det || 1); o.connect(og).connect(p).connect(lp); o.start(t); o.stop(t + len + 3.8); } });
  }
  /** piano de fieltro: pocos parciales, ataque blando */
  felt(m, t, v) {
    const c = this.ctx; const F = f(m); const g = c.createGain(); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(5200, F * 5), t); lp.frequency.exponentialRampToValueAtTime(F * 1.6, t + 1.2); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.014); g.gain.exponentialRampToValueAtTime(v * 0.32, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
    [[1, 1], [2.003, 0.34], [3.01, 0.13], [4.03, 0.05]].forEach(([k, a]) => { const o = c.createOscillator(); o.frequency.value = F * k; const q = c.createGain(); q.gain.value = a; o.connect(q).connect(lp); o.start(t); o.stop(t + 4.1); });
    const p = c.createStereoPanner(); p.pan.value = (m - 66) * 0.02; lp.connect(g).connect(p); p.connect(this.music); const s = c.createGain(); s.gain.value = 0.9; p.connect(s).connect(this.revM);
  }
  glassNote(m, t, v, dec = 1.6, rev = this.revS, partials = [[1, 1], [2.76, 0.22], [5.4, 0.07]], pan = 0) {
    const c = this.ctx; const F = f(m); const p = c.createStereoPanner(); p.pan.value = pan; p.connect(rev === this.revM ? this.music : this.sfx); const s = c.createGain(); s.gain.value = 0.75 * (rev === this.revM ? 1 : this.vol.sfx); p.connect(s); s.connect(rev);
    partials.forEach(([k, a], i) => { const o = c.createOscillator(); o.frequency.value = F * k; const g = c.createGain(); const d = dec / (1 + i * 0.9); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * a, t + 0.006 + i * 0.001); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(p); o.start(t); o.stop(t + d + 0.05); });
  }
  puff(t, dur, v, f0, f1, q = 1, rev = 0.5) { const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g); g.connect(this.sfx); const r = c.createGain(); r.gain.value = rev * this.vol.sfx; g.connect(r).connect(this.revS); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05); }

  /** la luz toca algo: `depth` es cuántas veces ha rebotado ya, de modo que un camino largo sube por la escala */
  hit(type, depth = 0, pan = 0) {
    if (!this.ready) return; const t = this.ctx.currentTime + 0.005; const d = 5 + depth; const N = (i) => this.deg(i) + 12;
    switch (type) {
      case 'mirror': this.glassNote(N(d), t, 0.13, 1.8, this.revS, [[1, 1], [2.76, 0.2], [5.4, 0.06]], pan); break;
      case 'split': this.glassNote(N(d), t, 0.1, 2, this.revS, undefined, pan - 0.3); this.glassNote(N(d + 2), t + 0.07, 0.09, 2, this.revS, undefined, pan + 0.3); break;
      case 'prism': [0, 2, 4, 5].forEach((k, i) => this.glassNote(N(d + k), t + i * 0.065, 0.075, 2.2, this.revS, [[1, 1], [3, 0.16], [4.2, 0.1]], (i - 1.5) * 0.4)); break;
      case 'filter': this.glassNote(N(d) - 12, t, 0.15, 1.3, this.revS, [[1, 1], [3.9, 0.13], [9.2, 0.03]], pan); break;
      case 'portal': this.puff(t, 1.1, 0.12, 300, 1900, 2.5, 0.9); this.glassNote(N(d), t + 0.18, 0.08, 2.6, this.revS, [[1, 1], [1.503, 0.4], [2, 0.3]], pan); break;
      case 'bell': [[1, 0], [1.0, 0.09], [1, 0.21]].forEach(([, dt], i) => this.glassNote(N(d + i * 2), t + dt, 0.075, 3.4, this.revS, [[1, 1], [2.01, 0.35], [2.98, 0.3], [4.17, 0.16], [5.43, 0.1]], (i - 1) * 0.45)); break;
      case 'gate': this.puff(t, 1.5, 0.3, 90, 60, 0.8, 0.5); this.glassNote(38, t + 0.1, 0.12, 1.2, this.revS, [[1, 1], [2, 0.3]]); break;
      case 'mote': this.glassNote(N(d + 5), t, 0.055, 1.5, this.revS, [[1, 1], [2, 0.3], [3, 0.1]], pan); break;
      case 'goal': [0, 2, 4, 7].forEach((k, i) => this.glassNote(this.deg(5 + k), t + i * 0.05, 0.085, 3.2, this.revS, [[1, 1], [2, 0.35], [3, 0.12]], (i - 1.5) * 0.25)); this.puff(t, 1.4, 0.05, 900, 3200, 1.2, 1); break;
      default:
    }
  }
  turn(i = 0) { if (!this.ready) return; const t = this.ctx.currentTime + 0.002; this.glassNote(this.deg(5 + i) + 12, t, 0.045, 0.32, this.revS, [[1, 1], [2, 0.25], [4.1, 0.12]]); this.puff(t, 0.07, 0.09, 2400, 1500, 3, 0.15); }
  slide() { if (!this.ready) return; const t = this.ctx.currentTime + 0.002; this.puff(t, 0.24, 0.4, 700, 1100, 2, 0.2); this.glassNote(62, t + 0.1, 0.09, 0.16, this.revS, [[1, 1], [2.7, 0.4]]); }
  ui(k = 0) { if (!this.ready) return; this.glassNote(this.deg(7 + k) + 12, this.ctx.currentTime + 0.002, 0.045, 0.7, this.revS, [[1, 1], [2, 0.2]]); }
  win(stars = 3) {
    if (!this.ready) return; const t = this.ctx.currentTime + 0.05; this.puff(t, 4.5, 0.07, 500, 4200, 0.7, 1);
    const seq = [0, 2, 4, 5, 7, 9, 10, 12]; seq.forEach((k, i) => { this.glassNote(this.deg(5 + k), t + i * 0.13, 0.1, 3.6, this.revS, [[1, 1], [2, 0.4], [3, 0.16], [5.1, 0.04]], Math.sin(i) * 0.5); });
    [0, 4, 7].forEach((k, i) => this.felt(this.deg(k), t + 1.25 + i * 0.03, 0.11)); for (let i = 0; i < stars; i++) this.glassNote(this.deg(15 + i * 2), t + 1.9 + i * 0.32, 0.05, 2.4);
  }
}
