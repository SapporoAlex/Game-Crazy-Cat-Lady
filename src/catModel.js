import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COATS, SHELLS, furMaterial } from './fur.js';

let template = null;
// import.meta.env only exists under Vite; served raw, the model sits in ./public/
const MODEL_URL = import.meta.env ? import.meta.env.BASE_URL + 'models/cat.glb' : './public/models/cat.glb';
export async function loadCatTemplate(url = MODEL_URL) {
  if (template) return template;
  const gltf = await new GLTFLoader().loadAsync(url);
  template = gltf.scene;
  return template;
}

const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf3a0a8, roughness: 0.5 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.15 });
const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, transparent: true, opacity: 0.85 });
const mouthMat = new THREE.MeshStandardMaterial({ color: 0x3a1a20, roughness: 0.7 });
const irisCache = {};
function irisMat(hex) {
  if (irisCache[hex]) return irisCache[hex];
  const m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, emissive: hex, emissiveIntensity: 0.14, envMapIntensity: 1.6 });
  // a real iris: golden round the pupil, fine spokes, and a dark ring at the edge
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEye;\nfloat irisShade = 1.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float r = length(vEye.xy) / 0.0195, a = atan(vEye.y, vEye.x);
          float spokes = 0.86 + 0.14 * sin(a * 37.0 + sin(a * 11.0) * 2.0);
          diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.9, 1.55, 0.7) + vec3(0.06, 0.04, 0.0), diffuseColor.rgb, smoothstep(0.15, 0.6, r)) * spokes;
          irisShade = 1.0 - 0.88 * smoothstep(0.66, 0.9, r);
          diffuseColor.rgb *= irisShade;
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= irisShade;');
  };
  return (irisCache[hex] = m);
}

const cloudyCache = {};
function cloudyIris(hex) {
  return (cloudyCache[hex] ??= new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex).lerp(new THREE.Color(0xbfc8cc), 0.6), roughness: 0.35, clearcoat: 0.6, emissive: 0x556066, emissiveIntensity: 0.15,
  }));
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- pose presets (radians; x+ on legs = foot swings back, head x+ = nose down, tail x+ = up)
const DEF = {
  bodyY: 0, bodyPitch: 0, bodyRoll: 0, headX: -0.05, headY: 0, headZ: 0,
  earZ: 0.0, earX: 0, tailBase: 0.45, tailCurl: 0.14, tailYaw: 0, tailSway: 0.25, tailSwaySpeed: 1.6,
  fuL: 0, fuR: 0, flL: 0, flR: 0, huL: 0, huR: 0, hlL: 0, hlR: 0,
  legScaleF: 1, eyes: 1, pupil: 1, puff: 0, rootRollZ: 0, rootY: 0, breath: 1, headDrop: 0, armL: 0, armR: 0,
};
const POSES = {
  stand: {},
  sit: {
    bodyPitch: -0.62, bodyY: -0.01, headX: 0.2, fuL: 0.62, fuR: 0.62, flL: -0.05, flR: -0.05,
    huL: -1.55, huR: -1.55, hlL: 2.4, hlR: 2.4, legScaleF: 1.12, tailBase: -0.1, tailCurl: -0.05, tailSway: 0.3,
  },
  loaf: {
    bodyY: -0.078, bodyPitch: 0.0, headX: 0.12, fuL: -1.35, fuR: -1.35, flL: 1.55, flR: 1.55,
    huL: -1.3, huR: -1.3, hlL: 2.4, hlR: 2.4, tailBase: -0.15, tailCurl: 0.0, tailYaw: 0.5, tailSway: 0.05, earZ: 0.1,
  },
  sleep: {
    bodyY: -0.082, headX: 0.5, headY: 0.55, headZ: 0.25, fuL: -1.35, fuR: -1.35, flL: 1.6, flR: 1.6,
    huL: -1.3, huR: -1.3, hlL: 2.4, hlR: 2.4, tailBase: -0.1, tailCurl: 0.0, tailYaw: 0.55, tailSway: 0.0,
    earZ: 0.15, eyes: 0, breath: 1.8, pupil: 0.6,
  },
  sick: {
    bodyY: -0.05, bodyPitch: 0.08, headX: 0.75, fuL: -0.45, fuR: -0.45, flL: 0.9, flR: 0.9, huL: -0.7, huR: -0.7, hlL: 1.1, hlR: 1.1,
    tailBase: -0.7, tailCurl: -0.1, tailSway: 0.05, earZ: 0.55, eyes: 0.35, pupil: 0.8, breath: 2.2,
  },
  dead: {
    rootRollZ: Math.PI / 2, rootY: 0.105, fuL: -0.2, fuR: 0.3, flL: 0.2, flR: 0.1, huL: 0.35, huR: -0.2, hlL: 0.1, hlR: 0.2,
    tailBase: 0, tailCurl: 0, tailSway: 0, eyes: 0, earZ: 0.3, headX: 0.1, headY: 0.4, breath: 0,
  },
  fight: {
    bodyPitch: -0.28, bodyY: 0.02, headX: 0.15, earZ: 0.7, earX: 0.0, tailBase: 0.9, tailCurl: 0.2, tailSway: 0.7, tailSwaySpeed: 7,
    fuL: -0.7, fuR: -0.5, flL: 0.6, flR: 0.6, huL: 0.1, huR: 0.1, pupil: 1.8, puff: 1, eyes: 1.0,
  },
  scared: {
    bodyY: -0.06, headX: 0.35, earZ: 0.75, tailBase: 0.5, tailCurl: 0.2, tailSway: 0.1, pupil: 1.9, puff: 1,
    fuL: 0.2, fuR: 0.2, huL: -0.3, huR: -0.3, hlL: 0.6, hlR: 0.6,
  },
  eat: {
    headX: 0.95, bodyPitch: 0.12, fuL: -0.1, fuR: -0.1, tailBase: 0.5, tailSway: 0.5, tailSwaySpeed: 2.5,
  },
  purr: {
    bodyPitch: -0.62, bodyY: -0.01, headX: -0.3, headZ: 0.12, fuL: 0.62, fuR: 0.62, flL: -0.05, flR: -0.05, huL: -1.55, huR: -1.55, hlL: 2.4, hlR: 2.4,
    legScaleF: 1.12, tailBase: 0.8, tailCurl: 0.1, tailSway: 0.6, eyes: 0.12, earZ: -0.1, pupil: 1.3,
  },
  purrLie: {
    bodyY: -0.078, headX: -0.2, headZ: 0.25, fuL: -1.35, fuR: -1.35, flL: 1.55, flR: 1.55, huL: -1.3, huR: -1.3, hlL: 2.4, hlR: 2.4,
    tailBase: 0.4, tailCurl: 0.0, tailYaw: 0.4, tailSway: 0.4, eyes: 0.1, earZ: -0.1,
  },
  stalk: {
    bodyY: -0.05, bodyPitch: 0.06, headX: 0.05, earZ: -0.15, earX: 0.2, tailBase: -0.15, tailCurl: 0.05, tailSway: 0.35, tailSwaySpeed: 4,
    pupil: 1.7, fuL: 0.1, fuR: 0.1, huL: -0.25, huR: -0.25, hlL: 0.5, hlR: 0.5,
  },
  stretch: {
    bodyPitch: 0.35, bodyY: -0.04, headX: 0.1, fuL: -0.7, fuR: -0.7, flL: 0.6, flR: 0.6, tailBase: 1.2, tailCurl: 0.1,
  },
};

const KEYS = Object.keys(DEF);

export class CatModel {
  constructor(coatName = 'orange') {
    this.coatName = coatName;
    const coat = COATS[coatName];
    this.group = new THREE.Group();
    this.model = template.clone(true);
    this.group.add(this.model);
    this.n = {};
    this.furMeshes = [];
    this.furList = [];
    this.grayLvl = 0;
    this.old = 0;
    this.model.traverse((o) => {
      this.n[o.name] = o;
      if (!o.isMesh) return;
      const mn = o.material.name;
      o.castShadow = true;
      o.receiveShadow = true;
      if (mn === 'Fur') {
        const isLid = o.name.startsWith('Lid');
        o.material = furMaterial(coatName, isLid ? 'flat' : 0);
        this.furList.push({ mesh: o, shell: isLid ? 'flat' : 0 });
        for (let s = 1; s <= (isLid ? 0 : SHELLS); s++) {
          const sh = new THREE.Mesh(o.geometry, furMaterial(coatName, s));
          sh.castShadow = false; sh.receiveShadow = false;
          o.add(sh);
          this.furList.push({ mesh: sh, shell: s });
        }
      } else if (mn === 'Iris') o.material = irisMat(coat.eyes);
      else if (mn === 'Pupil') o.material = darkMat;
      else if (mn === 'Glint') o.material = glintMat;
      else if (mn === 'Pink') o.material = pinkMat;
      else if (mn === 'Whisker') { o.material = whiskerMat; o.castShadow = false; }
      else if (mn === 'Mouth') o.material = mouthMat;
    });
    const n = this.n;
    this.legs = {
      FL: [n.LegFL1, n.LegFL2], FR: [n.LegFR1, n.LegFR2], HL: [n.LegHL1, n.LegHL2], HR: [n.LegHR1, n.LegHR2],
    };
    this.tail = [1, 2, 3, 4, 5].map((i) => n['TailP' + i]);
    this.cur = { ...DEF };
    this.phase = Math.random() * 6;
    this.t = Math.random() * 100;
    this.blinkT = 2 + Math.random() * 3;
    this.blink = 0;
    this.earTw = 0; this.earTwT = 3 + Math.random() * 4;
    this.grow = 1;
    this.setGrow(1);
  }

  /** age in days -> size, greying and frailty */
  setAge(age) {
    const g = clamp(age / 5, 0, 1);            // kitten -> adult growth over 5 days
    this.setGrow(g);
    this.old = clamp((age - 12) / 6, 0, 1);    // 12..18 days: senior -> decrepit
    const lvl = this.old > 0.75 ? 1 : this.old > 0.1 ? 0.5 : 0;
    if (lvl !== this.grayLvl) {
      this.grayLvl = lvl;
      for (const f of this.furList) f.mesh.material = furMaterial(this.coatName, f.shell, lvl);
      // cloudy eyes when very old
      const cloudy = this.old > 0.6;
      for (const sd of ['L', 'R']) this.n['Iris' + sd].material = cloudy ? cloudyIris(COATS[this.coatName].eyes) : irisMat(COATS[this.coatName].eyes);
    }
  }

  setGrow(g) {
    this.grow = g;
    const s = lerp(0.3, 1.28, Math.pow(g, 0.8));
    this.model.scale.setScalar(s);
    const hs = lerp(1.45, 1.0, g);
    this.n.Head.scale.setScalar(hs);
  }

  /** s: { pose, snap (optional overrides), mode, speed, look:Vector3|null, pregnant, purr, grow } */
  update(dt, s) {
    this.t += dt;
    const n = this.n, c = this.cur;
    let mode = s.mode || 'stand';
    const preset = { ...DEF, ...(POSES[mode] || {}), ...(s.pose || {}) };
    const old = this.old;
    if (old > 0 && mode !== 'dead') {
      preset.bodyY -= 0.012 * old; preset.bodyPitch += 0.07 * old;
      preset.headX += 0.28 * old; preset.tailBase -= 0.5 * old; preset.tailCurl -= 0.1 * old; preset.tailSway *= 1 - 0.6 * old;
      preset.earZ += 0.18 * old; preset.eyes *= 1 - 0.25 * old; preset.breath += 0.8 * old;
    }
    const k = 1 - Math.exp(-dt * (s.snap ? s.snap : mode === 'fight' || mode === 'scared' ? 14 : 7));
    for (const key of KEYS) c[key] = lerp(c[key], preset[key], k);

    // gait
    const moving = (mode === 'walk' || mode === 'run' || mode === 'stalk' && s.speed > 0.05 || mode === 'scared' && s.speed > 0.2 || mode === 'fight' && s.speed > 0.2);
    let gait = { fuL: 0, fuR: 0, flL: 0, flR: 0, huL: 0, huR: 0, hlL: 0, hlR: 0, bob: 0, roll: 0 };
    this.gaitAmt = lerp(this.gaitAmt ?? 0, moving ? 1 : 0, 1 - Math.exp(-dt * 10));
    if (this.gaitAmt > 0.01) {
      this.phase += dt * clamp(s.speed, 0, 4.5) * 7.2;
      const A = (s.speed > 1.4 ? 0.78 : 0.55) * this.gaitAmt * (1 - 0.3 * old), ph = this.phase;
      const lift = (x) => Math.max(0, -Math.cos(x)) * 0.95 * this.gaitAmt;
      gait = {
        fuL: A * Math.sin(ph), fuR: A * Math.sin(ph + Math.PI), huL: A * Math.sin(ph + Math.PI), huR: A * Math.sin(ph),
        flL: lift(ph), flR: lift(ph + Math.PI), hlL: lift(ph + Math.PI) * 0.8, hlR: lift(ph) * 0.8,
        bob: Math.abs(Math.sin(ph)) * 0.008 * this.gaitAmt, roll: Math.sin(ph) * 0.03 * this.gaitAmt,
      };
    }

    // root / body
    const breath = Math.sin(this.t * (mode === 'sick' ? 5 : 2.2)) * 0.01 * c.breath;
    n.CatRoot.position.y = c.rootY;
    n.CatRoot.rotation.z = c.rootRollZ;
    n.Body.position.y = 0.17 + c.bodyY + gait.bob;
    n.Body.rotation.set(c.bodyPitch, 0, c.bodyRoll + gait.roll);
    const pregBelly = s.pregnant ? 1.14 : 1.0;
    const puff = 1 + c.puff * 0.07;
    n.Body.scale.set(pregBelly * puff * (1 + breath), (1 + breath * 1.5) * puff, 1);
    // purr vibration
    const purr = s.purr || 0;
    if (purr > 0.01) n.Body.position.y += Math.sin(this.t * 55) * 0.0012 * purr;

    if (old > 0.2) n.Head.position.x = Math.sin(this.t * 38) * 0.0012 * old; // tremor
    // legs
    const f = (name, up, low, extra) => {
      const [u, l] = this.legs[name];
      u.rotation.x = up + extra[0];
      l.rotation.x = low + extra[1];
    };
    f('FL', c.fuL, c.flL, [gait.fuL, gait.flL]);
    f('FR', c.fuR, c.flR, [gait.fuR, gait.flR]);
    this.legs.FL[0].rotation.z = c.armL; this.legs.FR[0].rotation.z = c.armR;
    f('HL', c.huL, c.hlL, [gait.huL, gait.hlL]);
    f('HR', c.huR, c.hlR, [gait.huR, gait.hlR]);
    // keep front legs stretched when body pitches up
    this.legs.FL[0].scale.y = this.legs.FR[0].scale.y = c.legScaleF;
    // front legs counter body pitch in walk/stand modes: gentle
    // head
    let hx = c.headX, hy = c.headY;
    if (s.look && (mode === 'stand' || mode === 'sit' || mode === 'walk' || mode === 'purr' || mode === 'run')) {
      const lp = this.group.worldToLocal(s.look.clone());
      const dist = Math.hypot(lp.x, lp.z) + 0.001;
      hy = lerp(hy, clamp(Math.atan2(lp.x, lp.z), -1.0, 1.0), 0.85);
      hx = lerp(hx, clamp(Math.atan2(0.38 - lp.y, dist), -0.55, 0.6), 0.8);
    }
    n.Head.rotation.set(hx, hy, c.headZ, 'YXZ');
    // ears
    this.earTwT -= dt;
    if (this.earTwT < 0) { this.earTw = 1; this.earTwT = 2 + Math.random() * 5; }
    this.earTw = Math.max(0, this.earTw - dt * 5);
    const tw = Math.sin(this.earTw * Math.PI * 3) * 0.25 * this.earTw;
    n.EarL.rotation.set(c.earX, 0, -(c.earZ + tw) * 1);
    n.EarR.rotation.set(c.earX, 0, (c.earZ - tw * 0.3));
    // tail
    const sw = Math.sin(this.t * c.tailSwaySpeed) * c.tailSway;
    this.tail.forEach((seg, i) => {
      const w = i / 4;
      seg.rotation.set(
        (i === 0 ? c.tailBase : c.tailCurl) + (i > 0 ? 0 : 0),
        c.tailYaw * (i === 0 ? 0.7 : 1) + (i > 0 ? sw * 0.28 * (0.6 + w) : sw * 0.15),
        0,
      );
      const ts = 1 + c.puff * 0.55;
      seg.scale.set(ts, ts, 1);
    });
    // eyes
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blink = 1; this.blinkT = 2.5 + Math.random() * 4; }
    this.blink = Math.max(0, this.blink - dt * 7);
    const open = clamp(c.eyes * (1 - Math.sin(this.blink * Math.PI) * 0.95), 0, 1);
    for (const side of ['L', 'R']) {
      n['Lid' + side].rotation.x = -(open * 1.9);
      n['Pupil' + side].visible = n['Glint' + side].visible = open > 0.3;
      const p = n['Pupil' + side];
      p.scale.set(clamp(c.pupil * 0.9, 0.35, 1.9), 1, clamp(1.3 - c.pupil * 0.45, 0.55, 1.15));
    }
    // ground contact for root offset after scale: nothing
  }
}

export { POSES };
