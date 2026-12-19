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
