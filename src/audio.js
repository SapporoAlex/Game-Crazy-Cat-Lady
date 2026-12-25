// Tiny WebAudio synth: meows, purrs, hisses, spray, pop. No asset files needed.
let ctx = null, master = null, enabled = true;
export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination);
}
export const setSound = (on) => { enabled = on; if (master) master.gain.value = on ? 0.35 : 0; };
const noiseBuf = () => {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
};
let nb = null;
export function meow(pitch = 1, vol = 0.5, long = 1) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, dur = 0.5 * long;
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o2.type = 'triangle';
  const f0 = 520 * pitch;
  for (const x of [o, o2]) {
    x.frequency.setValueAtTime(f0 * 0.8, t);
    x.frequency.linearRampToValueAtTime(f0 * 1.35, t + dur * 0.35);
    x.frequency.linearRampToValueAtTime(f0 * 0.7, t + dur);
  }
  f.type = 'bandpass'; f.Q.value = 3;
  f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1900, t + dur * 0.4); f.frequency.linearRampToValueAtTime(900, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f); o2.connect(f); f.connect(g); g.connect(master);
  o.start(t); o2.start(t); o.stop(t + dur); o2.stop(t + dur);
}
export function hiss(vol = 0.4, dur = 0.5) {
  if (!ctx || !enabled) return;
  nb ??= noiseBuf();
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  s.buffer = nb; f.type = 'highpass'; f.frequency.value = 3500;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
}
let purrNode = null;
export function purr(on, vol = 0.25) {
  if (!ctx || !enabled) return;
  if (on && !purrNode) {
    nb ??= noiseBuf();
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    s.buffer = nb; s.loop = true; f.type = 'lowpass'; f.frequency.value = 220;
    g.gain.value = 0; lfo.frequency.value = 24; lg.gain.value = vol * 0.5;
    lfo.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(master);
    g.gain.setTargetAtTime(vol * 0.5, ctx.currentTime, 0.2);
    s.start(); lfo.start();
    purrNode = { s, lfo, g };
  } else if (!on && purrNode) {
    const n = purrNode; purrNode = null;
    n.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    setTimeout(() => { n.s.stop(); n.lfo.stop(); }, 400);
  }
}
let sprayNode = null;
export function spray(on) {
  if (!ctx || !enabled) return;
  if (on && !sprayNode) {
    nb ??= noiseBuf();
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = 5000; f.Q.value = 0.7; g.gain.value = 0.18;
    s.connect(f); f.connect(g); g.connect(master); s.start();
    sprayNode = s;
  } else if (!on && sprayNode) { sprayNode.stop(); sprayNode = null; }
}
export function pop(freq = 700, vol = 0.25) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.8, t + 0.1);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
}
export function chime() { pop(660, 0.2); setTimeout(() => pop(880, 0.2), 110); setTimeout(() => pop(1175, 0.2), 220); }
/** a rat: two or three thin, high squeals */
export function squeak(vol = 0.2) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * 0.09, f = 2600 + Math.random() * 900;
    o.type = 'triangle'; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 1.45, s + 0.03); o.frequency.exponentialRampToValueAtTime(f * 1.1, s + 0.07);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol * 0.6, s + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.075);
    o.connect(g); g.connect(master); o.start(s); o.stop(s + 0.08);
  }
}
/** somebody who has just had a faceful of water */
export function scream(pitch = 1, vol = 0.25) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, dur = 0.8, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(500 * pitch, t); o.frequency.exponentialRampToValueAtTime(950 * pitch, t + 0.15); o.frequency.linearRampToValueAtTime(720 * pitch, t + dur);
  lfo.frequency.value = 11; lg.gain.value = 35 * pitch; lfo.connect(lg); lg.connect(o.frequency);
  f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.6;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f); f.connect(g); g.connect(master); o.start(t); lfo.start(t); o.stop(t + dur); lfo.stop(t + dur);
}
export function honk() {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  for (const f of [415, 523]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 0.42); }
  g.connect(master);
}
export function chirp(p = 1) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
    const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * 0.11;
    o.type = 'sine'; o.frequency.setValueAtTime(3200 * p, s); o.frequency.exponentialRampToValueAtTime(4800 * p, s + 0.05); o.frequency.exponentialRampToValueAtTime(2900 * p, s + 0.08);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.05, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
    o.connect(g); g.connect(master); o.start(s); o.stop(s + 0.1);
  }
}
export function rustle(vol = 0.15, dur = 0.35) {
  if (!ctx || !enabled) return;
  nb ??= noiseBuf();
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  s.buffer = nb; f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur);
}
export function thud(freq = 110, vol = 0.3) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.15);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.22);
}

// ---------------------------------------------------------------- TV sound: music bed + muffled presenter
// tvSound({ music: 'news' | 'documentary', voice: 'female' | 'male' }) -> { setVolume(v), stop() }
// Everything is synthesised and scheduled a little ahead of time; nothing here is a recording.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// vowel formants (Hz): a, e, i, o, u
const VOWELS = [[800, 1200], [450, 1900], [320, 2400], [500, 850], [360, 750]];

export function tvSound({ music, voice } = {}) {
  if (!ctx) return null;
  const out = ctx.createGain(); out.gain.value = 0; out.connect(master);
  // the whole thing sounds like it's coming out of a TV across the room
  const tvLow = ctx.createBiquadFilter(); tvLow.type = 'lowpass'; tvLow.frequency.value = 5200;
  const tvHigh = ctx.createBiquadFilter(); tvHigh.type = 'highpass'; tvHigh.frequency.value = 110;
  tvLow.connect(tvHigh); tvHigh.connect(out);
  const musicBus = ctx.createGain(); musicBus.gain.value = voice ? 0.55 : 0.9; musicBus.connect(tvLow);
  const voiceBus = ctx.createGain(); voiceBus.gain.value = 1; voiceBus.connect(tvLow);
  nb ??= noiseBuf();
  const nodes = new Set();
  const keep = (n, end) => { nodes.add(n); n.onended = () => nodes.delete(n); n.start(Math.max(ctx.currentTime, n._t ?? ctx.currentTime)); n.stop(end); };

  // ---- music
  const tone = (type, freq, t, dur, vol, bus = musicBus, cut = 3000, atk = 0.01) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(bus); o._t = t; keep(o, t + dur + 0.05);
  };
  const tick = (t, vol, freq = 8000, dur = 0.03) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = nb; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(musicBus); s._t = t; keep(s, t + dur + 0.02);
  };
  const boom = (t, vol) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.5);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g); g.connect(musicBus); o._t = t; keep(o, t + 0.75);
  };
  // news: urgent 16th-note ticking, driving bass, brassy stabs and a bright four-note motif (original, in D minor)
  const NEWS = { bpm: 124, chords: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]] };
  // documentary: slow warm pads with a gentle plucked arpeggio
  const DOC = { bpm: 72, chords: [[53, 57, 60, 64], [48, 52, 55, 59], [50, 53, 57, 60], [46, 50, 53, 57]] };
  const M = music === 'news' ? NEWS : music === 'documentary' ? DOC : null;
  let mT = ctx.currentTime + 0.15, step = 0;
  function scheduleMusic(until) {
    if (!M) return;
    const s16 = 60 / M.bpm / 4;
    while (mT < until) {
      const bar = Math.floor(step / 16), pos = step % 16, ch = M.chords[bar % 4], t = mT;
      if (M === NEWS) {
        tick(t, pos % 4 === 0 ? 0.05 : 0.025);
        if (pos % 2 === 0) tone('square', NOTE(ch[0] - 24), t, s16 * 1.6, 0.11, musicBus, 600);
        if (pos === 0 || pos === 6 || pos === 10) for (const n of ch) tone('sawtooth', NOTE(n + 12), t, s16 * 2.2, 0.035, musicBus, 2400);
        if (pos === 0) boom(t, bar % 4 === 0 ? 0.5 : 0.28);
        if (bar % 4 === 0 && pos >= 8 && pos % 2 === 0) {     // the "headline" motif
          const motif = [74, 77, 81, 79];
          tone('triangle', NOTE(motif[(pos - 8) / 2]), t, s16 * 3, 0.09, musicBus, 6000);
          tone('sine', NOTE(motif[(pos - 8) / 2] + 12), t, s16 * 2, 0.03, musicBus, 8000);
        }
      } else {
        if (pos === 0) for (const n of ch) tone('triangle', NOTE(n), t, s16 * 16, 0.035, musicBus, 1400, 0.9);
        if (pos === 0) tone('sine', NOTE(ch[0] - 12), t, s16 * 16, 0.07, musicBus, 500, 0.4);
        if (pos % 4 === 2) tone('sine', NOTE(ch[(pos / 4 | 0) % ch.length] + 12), t, s16 * 5, 0.04, musicBus, 4000, 0.005);
      }
      mT += s16; step++;
    }
  }

  // ---- voice: a mumbling presenter behind glass. Real-sounding rhythm and intonation, no words.
  const female = voice === 'female';
  const base = female ? 205 : 112, fScale = female ? 1.17 : 1;
  let src = null, f1 = null, f2 = null, vg = null, nz = null, nzg = null;
  if (voice) {
    src = ctx.createOscillator(); src.type = 'sawtooth'; src.frequency.value = base;
    const vib = ctx.createOscillator(), vibG = ctx.createGain(); vib.frequency.value = 5.2; vibG.gain.value = base * 0.012;
    vib.connect(vibG); vibG.connect(src.frequency);
    f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6;
    f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 9;
    const f2g = ctx.createGain(); f2g.gain.value = 0.5;
    vg = ctx.createGain(); vg.gain.value = 0.0001;
    const muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = female ? 1250 : 1000; muffle.Q.value = 0.7;
    const vout = ctx.createGain(); vout.gain.value = female ? 2.6 : 3.0;
    src.connect(f1); src.connect(f2); f1.connect(vg); f2.connect(f2g); f2g.connect(vg);
    vg.connect(muffle); muffle.connect(vout); vout.connect(voiceBus);
    // breathy consonants
    nz = ctx.createBufferSource(); nz.buffer = nb; nz.loop = true;
    const nzf = ctx.createBiquadFilter(); nzf.type = 'bandpass'; nzf.frequency.value = 2500; nzf.Q.value = 1.2;
    nzg = ctx.createGain(); nzg.gain.value = 0.0001;
    nz.connect(nzf); nzf.connect(nzg); nzg.connect(muffle);
    for (const n of [src, vib, nz]) { nodes.add(n); n.start(); }
  }
  let vT = ctx.currentTime + 0.6, inPhrase = 0, phraseLen = 0;
  function scheduleVoice(until) {
    if (!voice) return;
    while (vT < until) {
      if (inPhrase >= phraseLen) {                  // breath between sentences
        vT += 0.35 + Math.random() * 0.6;
        inPhrase = 0; phraseLen = 8 + Math.floor(Math.random() * 14);
        continue;
      }
      const p = inPhrase / phraseLen;
      // sentence melody: start a touch high, drift down, little lift on stressed syllables, drop at the end
      const stress = Math.random() < 0.25 ? 1.12 : 1;
      const pitch = base * (1.08 - 0.2 * p) * stress * (p > 0.85 ? 0.92 : 1) * (0.97 + Math.random() * 0.06);
      const dur = (female ? 0.13 : 0.15) + Math.random() * 0.09;
      const v = VOWELS[Math.floor(Math.random() * VOWELS.length)];
      const t = vT;
      src.frequency.setTargetAtTime(pitch, t, 0.03);
      f1.frequency.setTargetAtTime(v[0] * fScale, t, 0.025);
      f2.frequency.setTargetAtTime(v[1] * fScale, t, 0.025);
      if (Math.random() < 0.5) { nzg.gain.setValueAtTime(0.0001, t); nzg.gain.linearRampToValueAtTime(0.05, t + 0.015); nzg.gain.linearRampToValueAtTime(0.0001, t + 0.05); }
      vg.gain.setTargetAtTime(0.22 * stress, t + 0.02, 0.02);
      vg.gain.setTargetAtTime(0.0001, t + dur * 0.75, 0.025);
      vT += dur + (Math.random() < 0.18 ? 0.06 + Math.random() * 0.08 : 0.01);   // little gaps between words
      inPhrase++;
    }
  }

  const timer = setInterval(() => { const until = ctx.currentTime + 0.25; scheduleMusic(until); scheduleVoice(until); }, 60);
  scheduleMusic(ctx.currentTime + 0.25); scheduleVoice(ctx.currentTime + 0.25);
  let stopped = false;
  return {
    node: out, voiceNode: voiceBus, musicNode: musicBus,
    setVolume(v) { if (!stopped) out.gain.setTargetAtTime(enabled ? v : 0, ctx.currentTime, 0.08); },
    stop() {
      if (stopped) return; stopped = true;
      clearInterval(timer);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch { /* already stopped */ } } nodes.clear(); out.disconnect(); }, 300);
    },
  };
}

// ---------------------------------------------------------------- full-moon night: spooky effects and a dance tune
export function howl(vol = 0.16) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1100; f.connect(g); g.connect(master);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.5); g.gain.setValueAtTime(vol, t + 2.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
  for (const [type, k] of [['triangle', 1], ['sine', 2.01]]) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(230 * k, t); o.frequency.exponentialRampToValueAtTime(470 * k, t + 0.7);
    o.frequency.setValueAtTime(470 * k, t + 1.6); o.frequency.exponentialRampToValueAtTime(260 * k, t + 3.3);
    o.connect(f); o.start(t); o.stop(t + 3.5);
  }
}
export function thunder(vol = 0.5) {
  if (!ctx || !enabled) return;
  nb ??= noiseBuf();
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  s.buffer = nb; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.exponentialRampToValueAtTime(70, t + 3);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.08); g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.6); g.gain.exponentialRampToValueAtTime(vol * 0.6, t + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 3.5);
}
export function creak(vol = 0.12) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 5;
  o.frequency.setValueAtTime(38, t); o.frequency.linearRampToValueAtTime(74, t + 0.6); o.frequency.linearRampToValueAtTime(52, t + 1.3);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.1); g.gain.setValueAtTime(vol, t + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
  o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 1.5);
}
export function buzz(vol = 0.06, dur = 0.12) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = 100; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}

// "Nine Lives, Back for More": an original minor-key monster-disco loop in D minor, all synthesised.
export const TUNE_BPM = 116;
export function spookTune() {
  if (!ctx) return null;
  nb ??= noiseBuf();
  const out = ctx.createGain(); out.gain.value = 0; out.connect(master);
  // a dusty echo for the organ and the ghostly lead
  const wet = ctx.createDelay(1), fb = ctx.createGain(), wetF = ctx.createBiquadFilter();
  wet.delayTime.value = 60 / TUNE_BPM * 0.75; fb.gain.value = 0.34; wetF.type = 'lowpass'; wetF.frequency.value = 1800;
  wet.connect(wetF); wetF.connect(fb); fb.connect(wet); wetF.connect(out);
  const nodes = new Set();
  const run = (n, a, b) => { nodes.add(n); n.onended = () => nodes.delete(n); n.start(a); n.stop(b); };
  const env = (g, t, v, dur, atk = 0.008) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  const tone = (type, n, t, dur, vol, cut = 3000, { atk, echo, q = 0.8, sweep = 1 } = {}) => {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = NOTE(n);
    f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(cut * sweep, t + dur);
    env(g, t, vol, dur, atk); o.connect(f); f.connect(g); g.connect(out); if (echo) g.connect(wet); run(o, t, t + dur + 0.03);
  };
  const kick = (t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(135, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12); env(g, t, 0.75, 0.24, 0.003); o.connect(g); g.connect(out); run(o, t, t + 0.26); };
  const noise = (t, dur, vol, type, freq, q = 0.8) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; f.type = type; f.frequency.value = freq; f.Q.value = q; env(g, t, vol, dur, 0.002); s.connect(f); f.connect(g); g.connect(out); nodes.add(s); s.onended = () => nodes.delete(s); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); };
  const lead = (n, from, t, dur) => {   // a wobbling, sliding ghost of a voice
    const o = ctx.createOscillator(), v = ctx.createOscillator(), vg = ctx.createGain(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(NOTE(from), t); o.frequency.exponentialRampToValueAtTime(NOTE(n), t + 0.09);
    v.frequency.value = 6; vg.gain.value = NOTE(n) * 0.014; v.connect(vg); vg.connect(o.frequency);
    env(g, t, 0.13, dur, 0.05); o.connect(g); g.connect(out); g.connect(wet); run(o, t, t + dur + 0.05); run(v, t, t + dur + 0.05);
  };
  // Dm | Bb | Gm | A7
  const ROOT = [38, 34, 31, 33], CH = [[62, 65, 69], [62, 65, 70], [58, 62, 67], [61, 64, 67]];
  // bass: semitones above the root per 16th (null = rest)
  const BASS = [0, null, null, 12, null, 0, 7, null, 0, null, 10, null, 12, 7, null, 3];
  const BASS7 = [0, null, null, 12, null, 0, 7, null, 0, null, 10, null, 12, 7, null, 4];
  const MEL = [   // [bar, 16th, note, length in 16ths]
    [0, 0, 81, 5], [0, 6, 77, 2], [0, 8, 79, 3], [0, 12, 76, 4], [1, 0, 77, 6], [1, 8, 74, 6],
    [2, 0, 79, 5], [2, 6, 82, 2], [2, 8, 81, 3], [2, 12, 79, 4], [3, 0, 76, 6], [3, 8, 73, 3], [3, 12, 76, 4]];
  const s16 = 60 / TUNE_BPM / 4, t0 = ctx.currentTime + 0.15;
  let step = 0, last = 74, stopped = false;
  const schedule = () => {
    // a tab that was asleep: skip what was missed instead of playing it all at once
    const nowStep = Math.floor((ctx.currentTime - t0) / s16);
    if (step < nowStep - 1) step = nowStep;
    while (t0 + step * s16 < ctx.currentTime + 0.3) {
      const t = t0 + step * s16, bar = Math.floor(step / 16), pos = step % 16, b4 = bar % 4, sect = Math.floor(bar / 4);
      if (sect > 0 || bar >= 2) { if (pos % 4 === 0) kick(t); }
      if (pos === 4 || pos === 12) { noise(t, 0.13, 0.32, 'bandpass', 1700); noise(t + 0.012, 0.16, 0.2, 'bandpass', 2300); }
      noise(t, pos % 4 === 2 ? 0.09 : 0.025, pos % 4 === 2 ? 0.09 : 0.04, 'highpass', 8200);
      const iv = (b4 === 3 ? BASS7 : BASS)[pos];
      if (iv != null) { tone('sawtooth', ROOT[b4] + iv, t, s16 * 1.7, 0.3, 900, { q: 5, sweep: 0.3 }); tone('sine', ROOT[b4] + iv, t, s16 * 1.7, 0.25, 500); }
      if (pos === 0) for (const n of CH[b4]) tone('square', n - 12, t, s16 * 15, 0.018, 700, { atk: 0.25 });                        // organ bed
      if (sect > 0 && (pos === 3 || pos === 6 || pos === 14)) for (const n of CH[b4]) tone('sawtooth', n, t, s16 * 1.5, 0.05, 2600, { echo: pos === 14, sweep: 0.5 });
      if (sect % 2 === 1) for (const [b, p, n, l] of MEL) if (b === b4 && p === pos) { lead(n, last, t, s16 * l * 1.05); last = n; }
      if (sect % 4 === 3 && pos % 2 === 1) tone('triangle', CH[b4][(pos >> 1) % 3] + 24, t, s16 * 1.4, 0.035, 5000, { echo: true });  // music-box sparkle
      step++;
    }
  };
  const timer = setInterval(schedule, 60); schedule();
  let vol = -1;
  return {
    /** beats since the tune started, for the dancers */
    beat: () => Math.max(0, (ctx.currentTime - t0) / (s16 * 4)),
    setVolume(v) { if (!stopped && v !== vol) { vol = v; out.gain.setTargetAtTime(v, ctx.currentTime, 0.15); } },
    stop() {
      if (stopped) return; stopped = true; clearInterval(timer);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch { /* done */ } } out.disconnect(); fb.disconnect(); }, 900);
    },
  };
}
