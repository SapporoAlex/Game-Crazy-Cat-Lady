// Screens and pictures around the house: photo frames (your own pictures), the laptop
// (a looping clip of the original 2D Cat Owner) and the TV (channels; optional mp4s in public/tv/).
import * as THREE from 'three';
import { CAT_FACTS } from './props.js';
import { pop, chirp, tvSound } from './audio.js';

// Vite serves public/ at the base URL; when the raw repo is served (GitHub Pages from the branch) it is ./public/
export const BASE = import.meta.env ? import.meta.env.BASE_URL : './public/';
const FRAMES_KEY = 'catowner3d.frames.v1';
const rnd = (a, b) => a + Math.random() * (b - a);

function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

let haloTex = null;
function halo() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (haloTex = new THREE.CanvasTexture(c));
}

/** a glowing screen: emissive picture + soft additive halo + a little light spilling into the room */
function makeScreen(scene, s, tex, tint = 0x9cc8ff) {
  const g = new THREE.Group();
  g.position.set(s.x, s.y, s.z); g.rotation.y = s.ry;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xffffff });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat);
  const glowMat = new THREE.MeshBasicMaterial({ map: halo(), color: tint, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(s.w * 1.7, s.h * 2.0), glowMat);
  glow.position.z = 0.004;
  const light = new THREE.PointLight(tint, 0.6, Math.max(1.6, s.w * 3.2), 2);
  light.position.set(0, 0, Math.max(0.25, s.w * 0.5));
  g.add(scr, glow, light);
  scene.add(g);
  return { g, scr, mat, glow, glowMat, light };
}

// ---------------------------------------------------------------- photo frames
export class Frames {
  constructor(scene, defs) {
    this.items = defs.map((d) => {
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, color: 0xffffff });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), mat);
      m.position.set(d.x, d.y, d.z); m.rotation.y = d.ry; m.visible = false;
      scene.add(m);
      return { ...d, mesh: m, mat, has: false };
    });
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(FRAMES_KEY)) || {}; } catch { saved = {}; }
    this.saved = saved;
    for (const it of this.items) if (saved[it.id]) this.show(it, saved[it.id]);
    this.input = document.createElement('input');
    this.input.type = 'file'; this.input.accept = 'image/*'; this.input.style.display = 'none';
    document.body.appendChild(this.input);
  }
  async show(it, url) {
    const im = await loadImage(url).catch(() => null);
    if (!im) return;
    const tex = new THREE.Texture(im); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
    it.mat.map?.dispose(); it.mat.map = tex; it.mat.needsUpdate = true;
    it.mesh.visible = true; it.has = true;
  }
  /** crop the picture to the frame's shape, shrink it so it fits in localStorage, and keep it */
  async encode(file, it) {
    const url = URL.createObjectURL(file);
    try {
      const im = await loadImage(url);
      const aspect = it.w / it.h;
      let sw = im.width, sh = im.height, sx = 0, sy = 0;
      if (sw / sh > aspect) { sw = sh * aspect; sx = (im.width - sw) / 2; } else { sh = sw / aspect; sy = (im.height - sh) / 2; }
      const out = (wpx, q) => {
        const c = document.createElement('canvas'); c.width = wpx; c.height = Math.round(wpx / aspect);
        c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', q);
      };
      return [out(640, 0.85), out(420, 0.7), out(280, 0.6)];
    } finally { URL.revokeObjectURL(url); }
  }
  store(id, data) {
    const next = { ...this.saved };
    if (data) next[id] = data; else delete next[id];
    localStorage.setItem(FRAMES_KEY, JSON.stringify(next));   // throws if storage is full
    this.saved = next;
  }
  /** open the file picker for a frame; resolves 'ok' | 'cancel' | 'full' */
  choose(it) {
    return new Promise((resolve) => {
      const inp = this.input;
      inp.value = '';
      const done = (r) => { inp.onchange = null; inp.oncancel = null; resolve(r); };
      inp.oncancel = () => done('cancel');
      inp.onchange = async () => {
        const f = inp.files?.[0];
        if (!f) { done('cancel'); return; }
        const tries = await this.encode(f, it).catch(() => null);
        if (!tries) { done('bad'); return; }
        for (const data of tries) {
          try { this.store(it.id, data); await this.show(it, data); done('ok'); return; } catch { /* too big, try smaller */ }
        }
        done('full');
      };
      inp.click();
    });
  }
  remove(it) {
    try { this.store(it.id, null); } catch { /* ignore */ }
    it.mesh.visible = false; it.has = false; it.mat.map?.dispose(); it.mat.map = null;
  }
}

// ---------------------------------------------------------------- laptop: the original 2D Cat Owner, playing on loop
// Plays public/laptop/cat-owner.mp4 (muted, looping). Until it loads, or if it can't, the original sprites animate instead.
const LAP_COLOURS = ['orange', 'white', 'black', 'brown', 'yellow'];
export class Laptop {
  constructor(scene, def) {
    this.def = def;
    const c = document.createElement('canvas'); c.width = 320; c.height = 196;
    this.c = c; this.g = c.getContext('2d'); this.g.imageSmoothingEnabled = false;
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.magFilter = THREE.NearestFilter;
    this.s = makeScreen(scene, def, this.tex, 0xb9a6ff);
    this.s.light.intensity = 0.45; this.s.glowMat.opacity = 0.28;
    this.t = 0; this.acc = 1; this.ready = false;
    this.g.fillStyle = '#9f7cf0'; this.g.fillRect(0, 0, 320, 196); this.tex.needsUpdate = true;
    this.load();
  }
  async load() {
    const L = (n) => loadImage(BASE + 'laptop/' + n + '.png');
    try {
      this.floor = await L('floor');
      this.bowl = await L('bowl3');
      this.spr = {};
      await Promise.all(LAP_COLOURS.flatMap((col) => ['stand', 'walkleft', 'walkright', 'sleep'].flatMap((st) => [1, 2].map(async (k) => {
        this.spr[col + st + k] = await L(col + st + k);
      }))));
    } catch { return; }
    // little cats wandering the original floor plan (coordinates in the 450 x 450 floor image)
    this.cats = LAP_COLOURS.concat(['orange', 'white', 'black']).map((col, i) => ({
      col, x: rnd(60, 390), y: rnd(220, 400), tx: 0, ty: 0, st: i % 3 === 2 ? 'sleep' : 'stand', t: rnd(0, 3),
    }));
    this.ready = true;
  }
  startVideo() {
    const v = document.createElement('video');
    v.src = BASE + 'laptop/cat-owner.mp4'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.addEventListener('error', () => { this.videoFailed = true; this.s.mat.map = this.tex; this.s.mat.needsUpdate = true; });
    this.video = v;
    this.videoTex = new THREE.VideoTexture(v); this.videoTex.colorSpace = THREE.SRGBColorSpace;
    // fill the screen without stretching: crop the clip to the screen's shape
    v.addEventListener('loadedmetadata', () => {
      const va = v.videoWidth / v.videoHeight, sa = this.def.w / this.def.h, t = this.videoTex;
      if (va < sa) { t.repeat.set(1, va / sa); t.offset.set(0, (1 - va / sa) / 2); } else { t.repeat.set(sa / va, 1); t.offset.set((1 - sa / va) / 2, 0); }
    });
  }
  update(dt, near) {
    this.t += dt;
    // the clip is only fetched once you first come near the laptop, so it doesn't slow the game's start
    if (near && !this.video && !this.videoFailed) this.startVideo();
    if (this.video && !this.videoFailed) {
      if (near && this.video.paused) this.video.play().catch(() => {});
      if (!near && !this.video.paused) this.video.pause();
      if (this.video.readyState >= 2) {
        if (this.s.mat.map !== this.videoTex) { this.s.mat.map = this.videoTex; this.s.mat.needsUpdate = true; }
        this.s.light.intensity = 0.4 + Math.sin(this.t * 7) * 0.04;
        return;
      }
    }
    if (!this.ready || !near) return;
    for (const k of this.cats) {
      k.t -= dt;
      if (k.st === 'walk') {
        const dx = k.tx - k.x, dy = k.ty - k.y, d = Math.hypot(dx, dy);
        if (d < 3) { k.st = Math.random() < 0.25 ? 'sleep' : 'stand'; k.t = rnd(2, 6); }
        else { k.x += (dx / d) * 38 * dt; k.y += (dy / d) * 38 * dt; k.dir = dx < 0 ? 'walkleft' : 'walkright'; }
      } else if (k.t <= 0) {
        k.st = 'walk';
        // stay on the floor: bedroom / kitchen / living room areas of the old plan
        const zone = Math.random();
        if (zone < 0.25) { k.tx = rnd(40, 170); k.ty = rnd(60, 160); } else if (zone < 0.45) { k.tx = rnd(220, 410); k.ty = rnd(80, 160); } else { k.tx = rnd(40, 400); k.ty = rnd(220, 410); }
      }
    }
    this.acc += dt;
    if (this.acc < 1 / 8) return;     // a jerky 8 fps, like a GIF
    this.acc = 0;
    const g = this.g, f = Math.floor(this.t * 3.3) % 2 + 1;
    const bg = g.createLinearGradient(0, 0, 0, 196); bg.addColorStop(0, '#b08cff'); bg.addColorStop(1, '#8a63e6');
    g.fillStyle = bg; g.fillRect(0, 0, 320, 196);
    const S = 196 / 450, ox = 62;
    g.drawImage(this.floor, ox, 0, 196, 196);
    g.drawImage(this.bowl, ox + 300 * S, 70 * S, 40 * S, 40 * S);
    const list = [...this.cats].sort((a, b) => a.y - b.y);
    for (const k of list) {
      const im = this.spr[k.col + (k.st === 'walk' ? k.dir : k.st) + f];
      if (!im) continue;
      const w = im.width * S, h = im.height * S;
      g.drawImage(im, ox + k.x * S - w / 2, k.y * S - h, w, h);
    }
    // side panels like the title art
    g.save();
    g.fillStyle = '#5ce1e6'; g.shadowColor = '#5ce1e6'; g.shadowBlur = 8;
    g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    g.translate(31, 98); g.rotate(-Math.PI / 2); g.fillText('CAT', 0, 8); g.restore();
    g.save();
    g.fillStyle = '#5ce1e6'; g.shadowColor = '#5ce1e6'; g.shadowBlur = 8;
    g.font = 'bold 18px sans-serif'; g.textAlign = 'center';
    g.translate(289, 98); g.rotate(Math.PI / 2); g.fillText('OWNER', 0, 7); g.restore();
    g.fillStyle = '#7a2bb0'; g.font = 'bold 10px Comic Sans MS, cursive';
    g.fillText(`Cats: ${this.cats.length}`, ox + 6, 190);
    this.tex.needsUpdate = true;
    this.s.light.intensity = 0.4 + Math.sin(this.t * 7) * 0.04;
  }
}

// ---------------------------------------------------------------- TV
// used if public/tv/channels.json can't be read
const DEFAULT_CHANNELS = [
  { name: 'Wild Wonders', draw: 'nature', nature: true, file: 'nature.mp4', music: 'documentary', voice: 'male' },
  { name: 'World News', draw: 'news', file: 'news.mp4', music: 'news', voice: 'female' },
  { name: 'Snowblood', draw: 'title', file: 'snowblood.mp4' },
];

export class TV {
  constructor(scene, def) {
    this.def = def;
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    this.c = c; this.g = c.getContext('2d');
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.s = makeScreen(scene, def, this.tex, 0xa8d4ff);
    this.channels = DEFAULT_CHANNELS.map((ch) => ({ ...ch }));
    this.on = false; this.ch = 0; this.staticT = 0; this.t = 0; this.acc = 1;
    this.video = null;
    this.rep = -1; this.onReport = null;   // seconds into a breaking news report, which takes over any channel
    this.setPower(false);
    this.loadChannels();
  }
  async loadChannels() {
    try {
      const r = await fetch(BASE + 'tv/channels.json', { cache: 'no-cache' });
      if (!r.ok) return;
      const j = await r.json();
      if (Array.isArray(j.channels) && j.channels.length) this.channels = j.channels.map((ch) => ({ draw: 'nature', file: '', ...ch }));
    } catch { /* keep the built-in channels */ }
  }
  get channel() { return this.channels[this.ch]; }
  /** a nature programme is on screen right now (cats come to watch) */
  get nature() { return this.on && this.rep < 0 && this.staticT <= 0 && !!this.channel?.nature; }
  /** interrupt whatever is on */
  report() {
    if (!this.on || this.rep >= 0) return false;
    this.rep = 0; this.staticT = 0.4; this.video?.pause(); this.startSound();
    return true;
  }
  setPower(on) {
    this.on = on; this.rep = -1;
    this.s.scr.visible = on; this.s.glow.visible = on; this.s.light.intensity = on ? 0.9 : 0;
    if (on) { this.staticT = 0.5; this.startVideo(); } else { this.stopVideo(); this.stopSound(); }
  }
  /** E on the TV: off -> channel 1 -> 2 -> ... -> off */
  press() {
    pop(this.on ? 300 : 500, 0.12);
    if (!this.on) { this.ch = 0; this.setPower(true); return; }
    if (this.ch >= this.channels.length - 1) { this.setPower(false); return; }
    this.ch++; this.staticT = 0.5; this.startVideo();
  }
  nextLabel() {
    if (!this.on) return `Turn the TV on`;
    return this.ch >= this.channels.length - 1 ? 'Turn the TV off' : `Next channel (${this.channels[this.ch + 1].name})`;
  }
  stopVideo() {
    if (this.video) { this.video.pause(); this.video.removeAttribute('src'); this.video.load(); this.video = null; this.videoTex.dispose(); this.videoTex = null; }   // free its picture memory
    this.s.mat.map = this.tex; this.s.mat.needsUpdate = true;
  }
  stopSound() { this.sound?.stop(); this.sound = null; }
  /** muffled presenter + music for this channel (see tvSound in audio.js) */
  startSound() {
    this.stopSound();
    const ch = this.rep >= 0 ? { music: 'news', voice: 'female' } : this.channel;
    if (ch?.music || ch?.voice) this.sound = tvSound({ music: ch.music, voice: ch.voice });
  }
  /** game paused / quit: silence the TV until the next update */
  mute() { this.sound?.setVolume(0); if (this.video) this.video.volume = 0; }
  startVideo() {
    this.stopVideo();
    this.startSound();
    const ch = this.channel;
    if (!ch?.file) return;
    const v = document.createElement('video');
    v.src = BASE + 'tv/' + ch.file; v.loop = true; v.playsInline = true; v.crossOrigin = 'anonymous'; v.volume = 0.3;
    v.addEventListener('error', () => { if (this.video === v) this.stopVideo(); });   // fall back to the drawn channel
    v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    const vt = new THREE.VideoTexture(v); vt.colorSpace = THREE.SRGBColorSpace;
    this.video = v; this.videoTex = vt;
  }
  update(dt, playerPos, near) {
    this.t += dt;
    if (!this.on) return;
    this.staticT -= dt;
    if (this.rep >= 0) {
      this.rep += dt;
      if (this.rep > REPORT_T) { this.rep = -1; this.staticT = 0.4; this.startSound(); this.video?.play().catch(() => {}); this.onReport?.(); }
    }
    const usingVideo = this.rep < 0 && this.video && this.video.readyState >= 2 && this.staticT <= 0;
    if (usingVideo && this.s.mat.map !== this.videoTex) { this.s.mat.map = this.videoTex; this.s.mat.needsUpdate = true; }
    if (!usingVideo && this.s.mat.map !== this.tex) { this.s.mat.map = this.tex; this.s.mat.needsUpdate = true; }
    {
      // louder up close, muffled by the walls from other rooms
      const d = Math.hypot(playerPos.x - this.def.x, playerPos.z - this.def.z);
      const v = Math.max(0, Math.min(1, 1.1 - d * 0.085)) * (near ? 1 : 0.35);
      if (this.video) {
        if (this.video.muted && navigator.userActivation?.hasBeenActive) this.video.muted = false;   // autoplay had to start it muted
        this.video.volume = this.rep >= 0 ? 0 : v * 0.6;
      }
      // (if audio wasn't ready when the channel came on, e.g. right after loading a save, start it now)
      if (!this.sound && (this.rep >= 0 || this.channel?.music || this.channel?.voice)) this.startSound();
      this.sound?.setVolume(v * 0.9);
    }
    // flicker the glow a little with the picture
    this.s.light.intensity = 0.8 + Math.sin(this.t * 5.3) * 0.08 + Math.sin(this.t * 13.1) * 0.05;
    if (usingVideo) return;
    this.acc += dt;
    if (!near && this.rep < 0 && this.channel?.draw !== 'nature') return;
    if (this.acc < 1 / 20) return;
    this.acc = 0;
    const g = this.g;
    if (this.staticT > 0) { drawStatic(g); this.tex.needsUpdate = true; return; }
    if (this.rep >= 0) { drawReport(g, this.rep); this.tex.needsUpdate = true; return; }
    const fn = DRAW[this.channel.draw] || DRAW.title;
    fn(g, this.t, this);
    // channel badge
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(262, 8, 50, 18);
    g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText(`CH ${this.ch + 1}`, 287, 21); g.textAlign = 'left';
    this.tex.needsUpdate = true;
    if (near && this.channel.draw === 'nature' && Math.random() < dt * 0.6) chirp(rnd(0.9, 1.3));
  }
  toJSON() { return { on: this.on, ch: this.ch }; }
  load(d) { this.ch = Math.min(d?.ch ?? 0, this.channels.length - 1); this.setPower(!!d?.on); }
}

// ---- "Breaking news": the same bulletin on every channel
const REPORT_T = 16, REPORT = ['A kitnapper was spotted today', 'but was warded off by', 'Crazy Cat Lady!'];
function drawReport(g, t) {
  g.textAlign = 'center';
  if (t < 2.4) {   // the splash
    g.fillStyle = Math.floor(t * 5) % 2 && t < 1.4 ? '#8e1220' : '#c8182b'; g.fillRect(0, 0, 320, 180);
    g.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = -2; i < 8; i++) { const x = i * 60 + (t * 60) % 60; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 24, 0); g.lineTo(x - 26, 180); g.lineTo(x - 50, 180); g.fill(); }
    g.fillStyle = '#fff'; g.font = '900 44px "Arial Black", Impact, sans-serif'; g.fillText('BREAKING', 160, 88, 300); g.fillText('NEWS', 160, 132, 300);
  } else if (t < 11.5) {
    g.textAlign = 'left'; DRAW.news(g, t); g.textAlign = 'center';
    g.fillStyle = '#c8182b'; g.fillRect(0, 98, 320, 18); g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.fillText('BREAKING NEWS', 160, 112);
    g.fillStyle = '#fff'; g.fillRect(0, 116, 320, 64); g.fillStyle = '#1a1a22'; g.font = 'bold 18px sans-serif';
    let n = Math.floor((t - 2.7) * 18);   // typed out as she reads it
    REPORT.forEach((l, i) => { g.fillStyle = i === 2 ? '#c8182b' : '#1a1a22'; if (n > 0) g.fillText(l.slice(0, n), 160, 135 + i * 19, 306); n -= l.length; });
  } else {
    g.fillStyle = '#1d2b53'; g.fillRect(0, 0, 320, 180); g.fillStyle = '#fff'; g.font = 'bold 24px sans-serif';
    g.fillText('Back to your', 160, 84); g.fillText('scheduled program', 160, 114);
  }
  g.textAlign = 'left';
}

function drawStatic(g) {
  const id = g.createImageData(160, 90), a = id.data;
  for (let i = 0; i < a.length; i += 4) { const v = Math.random() * 255; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; }
  const c = document.createElement('canvas'); c.width = 160; c.height = 90; c.getContext('2d').putImageData(id, 0, 0);
  g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, 320, 180); g.imageSmoothingEnabled = true;
}

function bird(g, x, y, s, t) {
  const f = Math.sin(t * 14) * 0.6;
  g.beginPath(); g.moveTo(x - 7 * s, y - 4 * s * f); g.quadraticCurveTo(x - 3 * s, y - 3 * s, x, y); g.quadraticCurveTo(x + 3 * s, y - 3 * s, x + 7 * s, y - 4 * s * f); g.stroke();
}

const DRAW = {
  nature(g, t) {
    // meadow at the edge of a wood: birds, butterflies and a mouse that pops up now and then
    const sky = g.createLinearGradient(0, 0, 0, 120); sky.addColorStop(0, '#7ec8ff'); sky.addColorStop(1, '#d9f1ff');
    g.fillStyle = sky; g.fillRect(0, 0, 320, 180);
    g.fillStyle = '#fff6b0'; g.beginPath(); g.arc(262, 36, 16, 0, 7); g.fill();
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(255,255,255,0.85)'; const cx = ((t * (6 + i * 3) + i * 120) % 400) - 40; g.beginPath(); g.ellipse(cx, 28 + i * 14, 26, 8, 0, 0, 7); g.ellipse(cx + 16, 24 + i * 14, 16, 8, 0, 0, 7); g.fill(); }
    g.fillStyle = '#7fbf6a'; g.beginPath(); g.moveTo(0, 118); for (let x = 0; x <= 320; x += 20) g.lineTo(x, 104 + Math.sin(x * 0.03) * 10); g.lineTo(320, 180); g.lineTo(0, 180); g.fill();
    g.fillStyle = '#3f7d3a'; for (let i = 0; i < 7; i++) { const x = 10 + i * 48; g.beginPath(); g.moveTo(x, 112); g.lineTo(x + 12, 70 + (i % 3) * 8); g.lineTo(x + 24, 112); g.fill(); }
    g.fillStyle = '#5aa54a'; g.fillRect(0, 128, 320, 52);
    for (let i = 0; i < 40; i++) { const x = (i * 37) % 320, y = 132 + (i * 13) % 44; g.fillStyle = ['#ff8fb1', '#ffe066', '#ffffff', '#c39bff'][i % 4]; g.beginPath(); g.arc(x + Math.sin(t * 2 + i) * 1.2, y, 2.4, 0, 7); g.fill(); }
    g.strokeStyle = '#3b3b48'; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const x = ((t * (34 + i * 9) + i * 90) % 380) - 30, y = 50 + i * 12 + Math.sin(t * 1.5 + i) * 8; bird(g, x, y, 1 + (i % 2) * 0.4, t + i); }
    for (let i = 0; i < 3; i++) {
      const x = 60 + i * 90 + Math.sin(t * 0.9 + i * 2) * 40, y = 120 + Math.sin(t * 1.7 + i) * 14, w = Math.abs(Math.sin(t * 16 + i)) * 6 + 1;
      g.fillStyle = ['#ffb347', '#ff6fa8', '#8ad1ff'][i]; g.beginPath(); g.ellipse(x - w / 2, y, w, 5, 0, 0, 7); g.ellipse(x + w / 2, y, w, 5, 0, 0, 7); g.fill();
    }
    const m = (t % 14) / 14;
    if (m > 0.55) {
      const x = 340 - (m - 0.55) / 0.45 * 380;
      g.fillStyle = '#8b7d74'; g.beginPath(); g.ellipse(x, 160, 10, 6, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(x - 9, 157, 4, 0, 7); g.fill();
      g.strokeStyle = '#8b7d74'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 10, 160); g.quadraticCurveTo(x + 20, 150, x + 26, 158); g.stroke();
      g.fillStyle = '#f2b7b7'; g.beginPath(); g.arc(x - 10, 152, 2.5, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(8, 152, 110, 20);
    g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.fillText('🌿 WILD WONDERS', 14, 166);
  },
  news(g, t) {
    g.fillStyle = '#1d2b53'; g.fillRect(0, 0, 320, 180);
    g.fillStyle = '#2d4a8a'; for (let i = 0; i < 8; i++) g.fillRect(i * 44 - 10, 0, 26, 130);
    g.fillStyle = '#ff7aa8'; g.fillRect(16, 14, 96, 24); g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.fillText('PURR NEWS', 24, 31);
    // the anchor
    const bob = Math.sin(t * 2) * 1.5, talk = Math.abs(Math.sin(t * 9)) * 3;
    g.fillStyle = '#9aa0a8'; g.beginPath(); g.ellipse(160, 120, 40, 30, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(160, 78 + bob, 28, 0, 7); g.fill();
    g.beginPath(); g.moveTo(136, 66 + bob); g.lineTo(140, 40 + bob); g.lineTo(154, 56 + bob); g.fill();
    g.beginPath(); g.moveTo(184, 66 + bob); g.lineTo(180, 40 + bob); g.lineTo(166, 56 + bob); g.fill();
    g.fillStyle = '#7cd67c'; g.beginPath(); g.arc(150, 76 + bob, 4, 0, 7); g.arc(170, 76 + bob, 4, 0, 7); g.fill();
    g.fillStyle = '#ffb3c6'; g.beginPath(); g.arc(160, 86 + bob, 2.5, 0, 7); g.fill();
    g.fillStyle = '#5a2a2a'; g.fillRect(155, 91 + bob, 10, talk);
    g.fillStyle = '#d33'; g.beginPath(); g.moveTo(160, 104); g.lineTo(152, 112); g.lineTo(168, 112); g.fill();
    g.fillStyle = '#6b4a2b'; g.fillRect(40, 126, 240, 30);
    g.fillStyle = '#c0392b'; g.fillRect(0, 156, 320, 24);
    g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif';
    const txt = CAT_FACTS.slice(0, 12).join('   •   ');
    const w = g.measureText(txt).width;
    g.fillText(txt, 320 - ((t * 45) % (w + 320)), 172);
  },
  title(g, t, tv) {
    // shown for a moment while a channel's video loads
    const gr = g.createLinearGradient(0, 0, 0, 180); gr.addColorStop(0, '#2b2f4a'); gr.addColorStop(1, '#151726');
    g.fillStyle = gr; g.fillRect(0, 0, 320, 180);
    g.fillStyle = '#fff'; g.font = 'bold 26px Georgia, serif'; g.textAlign = 'center';
    g.fillText(tv.channel.name, 160, 96);
    g.font = '12px sans-serif'; g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText('coming up' + '.'.repeat(1 + Math.floor(t * 2) % 3), 160, 120);
    g.textAlign = 'left';
  },
};
