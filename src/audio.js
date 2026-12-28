// The game's sound: cartoon-bright effects synthesised here (the same recipes as the trailer's), plus the theme tune.
// Each effect is rendered into a small buffer the first time it's needed, then replayed.
let ctx = null, master = null, enabled = true, paused = false;
const LEVEL = 0.35;
const level = () => { if (master) master.gain.value = enabled && !paused ? LEVEL : 0; };
export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); level(); master.connect(ctx.destination);
  playTheme();
}
export const setSound = (on) => { enabled = on; level(); };

// ---------------------------------------------------------------- theme tune: title screen and pause menu
// public/music/theme.mp3 is the trailer's tune: a 16-bar loop with a second of itself padded on each side.
const THEME = (import.meta.env ? import.meta.env.BASE_URL : './public/') + 'music/theme.mp3';
const LOOP = 16 * 4 * 60 / 144, PAD = 1;
let themeWanted = false, themeOn = true, themeBuf = null, themeLoading = false, themeSrc = null, themeGain = null;
/** the menus ask for the tune; while it plays the game's own effects are hushed */
export function menuMusic(on) { themeWanted = on; playTheme(); }
/** the player's Sound button */
export function musicAllowed(on) { themeOn = on; playTheme(); }
/** hush the game (pause menu) without forgetting the player's setting */
export function hush(on) { paused = on; level(); }
function playTheme() {
  if (!ctx) return;
  const want = themeWanted && themeOn && !document.hidden;
  if (want && !themeSrc) {
    if (!themeBuf) {
      if (!themeLoading) {
        themeLoading = true;
        fetch(THEME).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => { themeBuf = b; playTheme(); }).catch(() => { themeLoading = false; });
      }
      return;
    }
    themeGain = ctx.createGain(); themeGain.gain.value = 0; themeGain.gain.setTargetAtTime(0.4, ctx.currentTime, 0.25); themeGain.connect(ctx.destination);
    themeSrc = ctx.createBufferSource(); themeSrc.buffer = themeBuf; themeSrc.loop = true; themeSrc.loopStart = PAD; themeSrc.loopEnd = PAD + LOOP;
    themeSrc.connect(themeGain); themeSrc.start(0, PAD);
  } else if (!want && themeSrc) {
    themeGain.gain.setTargetAtTime(0, ctx.currentTime, 0.12); themeSrc.stop(ctx.currentTime + 0.6);
    themeSrc = themeGain = null;
  }
}
// browsers only let a page make noise after a click or key press, so the title tune starts with the first one
if (typeof document !== 'undefined') {
  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => { if (!ctx || ctx.state === 'suspended') initAudio(); }, { capture: true });
  document.addEventListener('visibilitychange', playTheme);
}

// ---------------------------------------------------------------- building blocks
const TAU = Math.PI * 2;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
/** straight-line curve through [[time, value], ...] */
const curve = (pts, t) => { let i = 1; while (i < pts.length - 1 && t > pts[i][0]) i++; const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * Math.min(1, Math.max(0, (t - a) / (b - a))); };
const env = (t, d, atk, decay) => Math.min(1, t / atk) * Math.exp(-decay * t) * Math.max(0, Math.min(1, (d - t) / 0.01));
const samples = (d) => new Float32Array(Math.ceil(d * ctx.sampleRate));
/** band-limited noise (two passes of a high-pass then a low-pass) */
function noise(d, lo, hi) {
  const sr = ctx.sampleRate, a = samples(d);
  for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  for (const [type, f] of [['hp', lo], ['hp', lo], ['lp', Math.min(hi, sr * 0.45)], ['lp', Math.min(hi, sr * 0.45)]]) {
    const w = TAU * f / sr, al = Math.sin(w) / 1.414, c = Math.cos(w), a0 = 1 + al;
    const b0 = (type === 'lp' ? (1 - c) / 2 : (1 + c) / 2) / a0, b1 = (type === 'lp' ? 1 - c : -(1 + c)) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i], y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; a[i] = y; }
  }
  return a;
}
/** a tone that follows a pitch curve, filled in sample by sample */
function voice(d, pitch, shape) {
  const a = samples(d), sr = ctx.sampleRate;
  let ph = 0;
  for (let i = 0; i < a.length; i++) { const t = i / sr; ph += TAU * pitch(t) / sr; a[i] = shape(ph, t); }
  return a;
}
function mixIn(into, a, at = 0, gain = 1) { const o = Math.floor(at * ctx.sampleRate); for (let i = 0; i < a.length && o + i < into.length; i++) into[o + i] += a[i] * gain; return into; }
const cache = new Map();
function buffer(key, make) {
  let b = cache.get(key);
  if (!b) {
    const a = make(); let peak = 1e-6;
    for (const v of a) peak = Math.max(peak, Math.abs(v));
    b = ctx.createBuffer(1, a.length, ctx.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < a.length; i++) d[i] = a[i] / peak;
    cache.set(key, b);
  }
  return b;
}
function play(key, make, vol, { rate = 1, at = 0 } = {}) {
  if (!ctx || !enabled || paused) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buffer(key, make); s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g); g.connect(master); s.start(ctx.currentTime + at);
}
const vary = (k = 0.04) => 1 + (Math.random() * 2 - 1) * k;
// a second of raw noise, shared by the TV, thunder and the dance tune
const noiseBuf = () => {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
};
let nb = null;

// ---------------------------------------------------------------- the effects
export function meow(pitch = 1, vol = 0.5, long = 1) {
  if (!ctx) return;
  const p = Math.round(pitch * 10) / 10, d = 0.45 * long, f0 = 520 * p;
  play(`meow ${p} ${long}`, () => voice(d, (t) => curve([[0, f0 * 0.8], [d * 0.35, f0 * 1.35], [d, f0 * 0.7]], t), (ph, t) => {
    const formant = curve([[0, 900], [d * 0.4, 1900], [d, 900]], t); let s = 0;
    for (let k = 1; k <= 8; k++) s += Math.sin(k * ph) / k * Math.exp(-(((k * f0 - formant) / 700) ** 2));
    return s * Math.sin(Math.PI * Math.min(1, t / d)) ** 0.6;
  }), vol * 0.75, { rate: vary() });
}
/** an angry cat: the fight noise */
export function yowl(pitch = 1, vol = 0.3) {
  if (!ctx) return;
  const p = Math.round(pitch * 10) / 10, d = 0.65;
  play(`yowl ${p}`, () => voice(d, (t) => curve([[0, 500 * p], [0.15, 900 * p], [0.4, 620 * p], [d, 760 * p]], t) + 3 * 28 * Math.cos(TAU * 28 * t), (ph, t) => {
    let s = 0; for (let k = 1; k <= 6; k++) s += Math.sin(k * ph) / k;
    return s * Math.sin(Math.PI * Math.min(1, t / d)) ** 0.5;
  }), vol * 0.55, { rate: vary() });
}
export function hiss(vol = 0.4, dur = 0.5) {
  if (!ctx) return;
  play(`hiss ${dur}`, () => noise(dur, 3500, 12000).map((v, i) => v * env(i / ctx.sampleRate, dur, 0.02, 3 / dur)), vol * 0.7, { rate: vary() });
}
/** a loop that can be switched on and off (purr, spray, vacuum) */
function loop(make, key) {
  let node = null;
  return (on, vol) => {
    if (!ctx) return;
    if (on && !node) {
      if (!enabled || paused) return;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buffer(key, make); s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(vol, ctx.currentTime, 0.08);
      s.connect(g); g.connect(master); s.start();
      node = { s, g };
    } else if (on) node.g.gain.setTargetAtTime(vol, ctx.currentTime, 0.1);
    else if (node) { node.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); node.s.stop(ctx.currentTime + 0.3); node = null; }
  };
}
/** cross-fade a buffer's tail into its head so it loops without a click */
const seamless = (a) => { const n = Math.floor(0.1 * ctx.sampleRate), out = a.slice(0, a.length - n); for (let i = 0; i < n; i++) out[i] = out[i] * (i / n) + a[a.length - n + i] * (1 - i / n); return out; };
const purrLoop = loop(() => seamless(noise(2.1, 30, 240)).map((v, i) => v * (0.55 + 0.45 * Math.sin(TAU * 24 * i / ctx.sampleRate))), 'purr');
const sprayLoop = loop(() => seamless(noise(1.1, 2500, 9000)), 'spray');
const vacLoop = loop(() => { const h = noise(1.1, 500, 2500); return seamless(h).map((v, i) => { const t = i / ctx.sampleRate; return 0.4 * Math.sin(TAU * 190 * t) + 0.2 * Math.sin(TAU * 383 * t) + v; }); }, 'vac');
export const purr = (on, vol = 0.25) => purrLoop(on, vol * 1.6);
export const spray = (on) => sprayLoop(on, 0.4);
export const whirr = (on, vol = 0.12) => vacLoop(on, vol);

const glock = (m, d = 0.5, decay = 9) => { const f = hz(m); return voice(d, () => f, (ph, t) => (Math.sin(ph) + 0.35 * Math.sin(ph * 2.76) * Math.exp(-12 * t) + 0.2 * Math.sin(2 * ph)) * env(t, d, 0.002, decay)); };
export function pop(freq = 700, vol = 0.25) {
  if (!ctx) return;
  play(`pop ${freq}`, () => voice(0.3, (t) => curve([[0, freq], [0.09, freq * 1.7], [0.3, freq * 1.5]], t), (ph, t) => (Math.sin(ph) + 0.2 * Math.sin(2 * ph)) * env(t, 0.3, 0.004, 14)), vol * 0.9);
}
export function chime() {
  if (!ctx) return;
  [72, 76, 79, 84].forEach((m, i) => play(`glock ${m}`, () => glock(m), 0.3, { at: i * 0.09 }));
}
/** a rat: two or three thin, high squeals */
export function squeak(vol = 0.2) {
  if (!ctx) return;
  const n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) play('squeak', () => voice(0.075, (t) => curve([[0, 2900], [0.03, 4200], [0.075, 3200]], t), (ph, t) => Math.sin(ph) * env(t, 0.075, 0.008, 20)), vol * 0.7, { rate: vary(0.12), at: i * 0.09 });
}
const shriek = (p, d) => voice(d, (t) => curve([[0, 500 * p], [0.15, 950 * p], [d, 720 * p]], t) + 35 * p * Math.cos(TAU * 11 * t), (ph, t) => {
  let s = 0; for (let k = 1; k <= 7; k++) s += Math.sin(k * ph) / k * Math.exp(-(((k * 800 * p - 1300) / 900) ** 2));
  return s * Math.sin(Math.PI * Math.min(1, t / d)) ** 0.4;
});
/** somebody who has just had a faceful of water */
export function scream(pitch = 1, vol = 0.25) {
  if (!ctx) return;
  const p = Math.round(pitch * 10) / 10;
  play(`scream ${p}`, () => shriek(p, 0.85), vol * 0.9);
}
export function giggle(vol = 0.2) {
  if (!ctx) return;
  [1.6, 1.8, 1.6, 1.9].forEach((p, i) => play(`giggle ${p}`, () => shriek(p, 0.12), vol, { at: i * 0.13 }));
}
export function honk() {
  play('honk', () => voice(0.45, () => 415, (ph, t) => { let s = 0; for (let k = 1; k <= 5; k++) s += (Math.sin(k * ph) + Math.sin(k * ph * 1.26)) / k; return s * Math.min(1, t / 0.02, (0.45 - t) / 0.08) * (t > 0.17 && t < 0.21 ? 0.1 : 1); }), 0.16);
}
export function chirp(p = 1) {
  if (!ctx) return;
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) play('chirp', () => voice(0.11, (t) => curve([[0, 3000], [0.05, 4600], [0.11, 3400]], t), (ph, t) => Math.sin(ph) * env(t, 0.11, 0.005, 18)), 0.11, { rate: p * vary(0.06), at: i * 0.13 });
}
export function flap(vol = 0.25) {
  if (!ctx) return;
  play('flap', () => noise(0.5, 300, 2500).map((v, i) => { const t = i / ctx.sampleRate; return v * Math.max(0, Math.sin(TAU * 17 * t)) ** 2 * env(t, 0.5, 0.01, 4); }), vol);
}
export function flick(vol = 0.2) {
  if (!ctx) return;
  play('flick', () => noise(0.045, 2000, 9000).map((v, i) => v * env(i / ctx.sampleRate, 0.045, 0.001, 90)), vol, { rate: vary(0.15) });
}
export function rustle(vol = 0.15, dur = 0.35) {
  if (!ctx) return;
  play(`rustle ${dur}`, () => noise(dur, 1200, 7000).map((v, i) => { const t = i / ctx.sampleRate; return v * env(t, dur, 0.02, 2.5 / dur) * (0.6 + 0.4 * Math.sin(TAU * 23 * t) * Math.sin(TAU * 7 * t)); }), vol * 0.8, { rate: vary(0.1) });
}
export function thud(freq = 110, vol = 0.3) {
  if (!ctx) return;
  play(`thud ${freq}`, () => mixIn(voice(0.25, (t) => curve([[0, freq * 2], [0.08, freq], [0.25, freq * 0.8]], t), (ph, t) => Math.sin(ph) * env(t, 0.25, 0.002, 16)), noise(0.25, 100, 900).map((v, i) => v * env(i / ctx.sampleRate, 0.25, 0.001, 30)), 0, 0.9), vol, { rate: vary() });
}
/** something precious hits the floor */
export function crash(vol = 0.5) {
  if (!ctx) return;
  play('crash', () => {
    const a = samples(0.8);
    mixIn(a, noise(0.3, 1500, 12000).map((v, i) => v * env(i / ctx.sampleRate, 0.3, 0.001, 16)));
    for (let k = 0; k < 22; k++) { const f = 1800 + Math.random() * 5200; mixIn(a, voice(0.25, () => f, (ph, t) => Math.sin(ph) * env(t, 0.25, 0.001, 22)), Math.random() * 0.28, 0.2); }
    return a;
  }, vol, { rate: vary(0.08) });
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
  if (!ctx) return;
  const d = 3;
  play('howl', () => voice(d, (t) => curve([[0, 260], [0.8, 520], [2, 500], [d, 300]], t) + 12 * Math.cos(TAU * 6 * t), (ph, t) => (Math.sin(ph) + 0.3 * Math.sin(2 * ph)) * Math.sin(Math.PI * Math.min(1, t / d))), vol * 1.6);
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
