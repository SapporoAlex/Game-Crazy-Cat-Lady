// The crazy cat lady: a little old lady in a pastel dress with wild grey hair, built from simple shapes.
// Faces -z at rotation 0 (like the camera); her feet are at the group's origin and she is about 1.6 m tall.
import * as THREE from 'three';

export const LADY_BLUE = 0xa6d4f2, LADY_GREEN = 0xaee3a8;

export function makeLady(color = LADY_BLUE, seed = 7) {
  const std = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const dress = std(color, 0.85), skin = std(0xf3cdb0), hairM = std(0xd4d4d8, 1), shoe = std(0x9c6b8e), white = std(0xffffff);
  const mesh = (geo, m, x = 0, y = 0, z = 0, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const g = new THREE.Group();                 // at her feet
  const fig = new THREE.Group(); g.add(fig);   // bobs as she walks or breathes

  // standing: skirt, legs and slippers
  const stand = new THREE.Group(); fig.add(stand);
  mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.62, 16), dress, 0, 0.44, 0, stand);
  for (const sx of [-0.08, 0.08]) {
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8), skin, sx, 0.1, 0, stand);
    mesh(new THREE.SphereGeometry(0.06, 10, 8), shoe, sx, 0.03, -0.03, stand).scale.set(0.9, 0.55, 1.5);
  }
  // sitting: lap forward, shins down, slippers on the floor
  const sit = new THREE.Group(); sit.visible = false; fig.add(sit);
  mesh(new THREE.BoxGeometry(0.34, 0.14, 0.42), dress, 0, 0.74, -0.16, sit);
  mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.36, 14), dress, 0, 0.56, -0.34, sit);
  for (const sx of [-0.08, 0.08]) {
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 8), skin, sx, 0.2, -0.38, sit);
    mesh(new THREE.SphereGeometry(0.06, 10, 8), shoe, sx, 0.03, -0.42, sit).scale.set(0.9, 0.55, 1.5);
  }

  // upper body, from the hips (0.74 m) up
  const up = new THREE.Group(); up.position.y = 0.74; fig.add(up);
  mesh(new THREE.CylinderGeometry(0.12, 0.165, 0.46, 16), dress, 0, 0.23, 0, up);
  mesh(new THREE.SphereGeometry(0.15, 16, 10), dress, 0, 0.42, 0, up).scale.set(1.05, 0.55, 0.85);   // shoulders
  mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 16), white, 0, 0.5, -0.02, up).rotation.x = Math.PI / 2;   // lace collar
  mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.1, 8), skin, 0, 0.53, 0, up);
  const head = new THREE.Group(); head.position.y = 0.66; up.add(head);
  mesh(new THREE.SphereGeometry(0.115, 18, 14), skin, 0, 0.04, 0, head).scale.set(1, 1.08, 1);
  mesh(new THREE.SphereGeometry(0.02, 8, 6), skin, 0, 0.03, -0.115, head);   // nose
  for (const sx of [-0.042, 0.042]) {
    mesh(new THREE.SphereGeometry(0.012, 6, 6), std(0x2a1f33), sx, 0.06, -0.106, head);
    mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14), std(0x6b5a7a, 0.4), sx, 0.06, -0.112, head);   // round glasses
  }
  mesh(new THREE.TorusGeometry(0.03, 0.006, 4, 8, Math.PI), std(0xc0606f), 0, -0.01, -0.105, head).rotation.z = Math.PI;   // smile

  // wild grey hair: a frizzy cloud of puffs on top, round the back and the sides, a few sticking right out
  let s = seed * 97 + 13; const rr = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const th = rr() * Math.PI * 2, ph = rr() * 1.45, far = i < 12 ? 0.17 + rr() * 0.07 : 0.11 + rr() * 0.04;
    const x = Math.sin(ph) * Math.sin(th) * far, y = 0.06 + Math.cos(ph) * far, z = Math.sin(ph) * Math.cos(th) * far;
    if (z < -0.06 && y < 0.14) continue;   // keep her face clear
    mesh(new THREE.IcosahedronGeometry(0.045 + rr() * 0.035, 0), hairM, x, y, z, head).rotation.set(rr() * 3, rr() * 3, 0);
  }

  // arms hang from the shoulders (rotation.x > 0 swings them forward)
  const arms = [-1, 1].map((sx) => {
    const a = new THREE.Group(); a.position.set(sx * 0.17, 0.44, 0); up.add(a);
    mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.38, 8), dress, 0, -0.19, 0, a);
    mesh(new THREE.SphereGeometry(0.042, 10, 8), skin, 0, -0.4, 0, a);
    return a;
  });
  // a free spot in the right hand for a tool
  const hand = new THREE.Group(); hand.position.set(0, -0.44, -0.02); arms[1].add(hand);

  return {
    g, fig, up, head, arms, hand, stand, sit,
    /** sit down / stand up */
    setSitting(on) { stand.visible = !on; sit.visible = on; up.rotation.x = on ? 0.08 : 0; },
    /** both arms forward, cradling something against her chest */
    cradle(on) { arms[0].rotation.x = arms[1].rotation.x = on ? 1.05 : 0; arms[0].rotation.z = on ? 0.4 : 0; arms[1].rotation.z = on ? -0.4 : 0; /* hands meet in front */ },
  };
}
