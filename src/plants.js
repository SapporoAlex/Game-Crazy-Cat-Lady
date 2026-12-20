// Houseplants that need looking after.
// Left unwatered for a week they turn brown; brown for two more weeks and they die. A dead plant has to be
// cleared away (E) and a new cutting planted (E again), which takes four weeks to grow back to full size.
// Time is in game days (one day is 24 game hours).
import * as THREE from 'three';

export const WILT_DAYS = 7, DIE_DAYS = 14, GROW_DAYS = 28;
const GREEN = new THREE.Color(0x3f9a4b), YELLOW = new THREE.Color(0xa7a23f), BROWN = new THREE.Color(0x8b5a2b), DEAD = new THREE.Color(0x5a3c22);
const leafGeo = new THREE.SphereGeometry(1, 10, 8);

export class Plants {
  constructor(scene, specs) {
    this.list = specs.map((sp, i) => {
      const k = sp.r / 0.25;
      const g = new THREE.Group(); g.position.set(sp.x, sp.soil, sp.z);
      const mat = new THREE.MeshStandardMaterial({ color: GREEN.clone(), roughness: 0.8 });
      const leaves = [];
      for (let j = 0; j < sp.leaves; j++) {
        const a = (j / sp.leaves) * Math.PI * 2;
        const pivot = new THREE.Group(); pivot.rotation.y = -a; g.add(pivot);   // local +x points out at angle a
        const m = new THREE.Mesh(leafGeo, mat);
        const hc = 0.24 * k + (j % 3) * 0.2 * k;
        m.position.set(sp.r * 0.55, hc, 0); m.scale.set(0.14 * k, 0.34 * k, 0.09 * k);
        m.castShadow = true; pivot.add(m);
        leaves.push({ pivot, m, hc, tilt: 0.12 + (j % 3) * 0.06 });
      }
      scene.add(g);
      return { i, sp, g, mat, leaves, state: 'ok', watered: 0, brownSince: 0, growth: 1, last: 0 };
    });
  }

  /** everyone freshly watered and fully grown (new game, title screen) */
  reset(now) { for (const p of this.list) Object.assign(p, { state: 'ok', watered: now, brownSince: 0, growth: 1, last: now }); this.update(now); }

  toJSON() { return this.list.map((p) => ({ s: p.state, w: +p.watered.toFixed(3), b: +p.brownSince.toFixed(3), g: +p.growth.toFixed(3) })); }
  load(data, now) {
    if (!Array.isArray(data)) { this.reset(now); return; }
    this.list.forEach((p, i) => {
      const d = data[i]; if (!d) { Object.assign(p, { state: 'ok', watered: now, brownSince: 0, growth: 1 }); return; }
      Object.assign(p, { state: d.s ?? 'ok', watered: d.w ?? now, brownSince: d.b ?? 0, growth: d.g ?? 1 });
      p.last = now;
    });
    this.update(now);
  }

  /** advance to game time `now` (in days); onChange(plant, newState) is told when a plant wilts or dies */
  update(now, onChange) {
    for (const p of this.list) {
      const dt = Math.max(0, now - p.last); p.last = now;
      if (p.state === 'ok') {
        if (p.growth < 1) p.growth = Math.min(1, p.growth + dt / GROW_DAYS);
        if (now - p.watered >= WILT_DAYS) { p.state = 'brown'; p.brownSince = p.watered + WILT_DAYS; onChange?.(p, 'brown'); }
      }
      if (p.state === 'brown' && now - p.brownSince >= DIE_DAYS) { p.state = 'dead'; onChange?.(p, 'dead'); }
      this.look(p, now);
    }
  }

  look(p, now) {
    p.g.visible = p.state !== 'empty';
    if (!p.g.visible) return;
    let droop = 0, shrink = 1;
    if (p.state === 'ok') {
      // fine for five days, then starts to yellow as it dries out
      const dry = Math.max(0, Math.min(1, (now - p.watered - 5) / (WILT_DAYS - 5)));
      p.mat.color.copy(GREEN).lerp(YELLOW, dry); droop = dry * 0.25;
    } else if (p.state === 'brown') {
      const k = Math.min(1, (now - p.brownSince) / DIE_DAYS);
      p.mat.color.copy(YELLOW).lerp(BROWN, Math.min(1, 0.5 + k)); droop = 0.4 + k * 0.4; shrink = 1 - k * 0.15;
    } else {   // dead: dark, shrivelled and flopped over
      p.mat.color.copy(DEAD); droop = 1.15; shrink = 0.7;
    }
    p.g.scale.setScalar(0.18 + 0.82 * p.growth);
    for (const L of p.leaves) { L.pivot.rotation.z = -(L.tilt + droop); L.m.scale.y = L.m.scale.x / 0.14 * 0.34 * shrink; }
  }

  /** E on a plant: water it, clear it away or plant a new cutting. Returns what happened. */
  use(p, now) {
    if (p.state === 'dead') { p.state = 'empty'; this.look(p, now); return 'cleared'; }
    if (p.state === 'empty') { Object.assign(p, { state: 'ok', growth: 0.06, watered: now, last: now }); this.look(p, now); return 'planted'; }
    const was = p.state;
    p.state = 'ok'; p.watered = now; this.look(p, now);
    return was === 'brown' ? 'revived' : 'watered';
  }

  /** the point to aim at for a plant */
  aim(p) { const k = p.sp.r / 0.25; return { x: p.sp.x, y: p.sp.soil + (p.state === 'empty' ? 0.02 : 0.3 * k * (0.18 + 0.82 * p.growth)), z: p.sp.z }; }
}
