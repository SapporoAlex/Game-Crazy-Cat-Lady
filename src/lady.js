// The crazy cat lady: a little old lady in a pastel dress with wild grey hair.
// Faces -z at rotation 0 (like the camera); her feet are at the group's origin and she is about 1.6 m tall.
import * as THREE from 'three';
import { add, group, std, cloth, skinMat, loft, makeHead, makeHair, makeArm, weld } from './human.js';

export const LADY_BLUE = 0xa6d4f2, LADY_GREEN = 0xaee3a8;
const SKIN = 0xe8bda2;

export function makeLady(color = LADY_BLUE, seed = 7) {
  const dress = cloth(new THREE.Color(color).multiplyScalar(0.82), { side: THREE.DoubleSide }), skin = skinMat(SKIN), slipper = cloth(0x8c5a7e), sole = std(0x4a3040, 0.9),
    lace = cloth(0xf4f0e8), button = std(0xf8f4ea, 0.3), wire = std(0x8a7a52, 0.3, { metalness: 0.8 });
  const g = new THREE.Group();                 // at her feet
  const fig = group(g);                        // bobs as she walks or breathes

  // bare shin and a slipper, from the floor up to `top`
  const shin = (parent, x, z, top) => {
    add(parent, loft([[0.05, 0.028], [0.12, 0.03], [top * 0.72, 0.047, 0.05, 0.006], [top, 0.04]], { seg: 16 }), skin, x, 0, z);
    add(parent, new THREE.CapsuleGeometry(0.047, 0.1, 6, 16).rotateX(Math.PI / 2), slipper, x, 0.036, z - 0.028).scale.set(1.02, 0.72, 1);
    add(parent, new THREE.CapsuleGeometry(0.049, 0.104, 2, 16).rotateX(Math.PI / 2), sole, x, 0.01, z - 0.028).scale.set(1.02, 0.2, 1);
  };
  // standing: a pleated skirt, legs and slippers
  const stand = group(fig);
  add(stand, loft([[0.24, 0.235, 0.2], [0.45, 0.19, 0.155], [0.66, 0.15, 0.115], [0.78, 0.125, 0.092]], { seg: 72, folds: 13, depth: 0.09 }), dress);
  for (const sx of [-0.075, 0.075]) shin(stand, sx, 0, 0.34);
  // sitting: lap forward, skirt falling from the knees, shins down
  const sit = group(fig); sit.visible = false;
  add(sit, loft([[-0.1, 0.15, 0.085], [0.14, 0.16, 0.085], [0.3, 0.14, 0.072], [0.4, 0.09, 0.055]], { seg: 32 }).rotateX(-Math.PI / 2), dress, 0, 0.735, 0);
  add(sit, loft([[0.38, 0.16, 0.085], [0.55, 0.13, 0.08], [0.73, 0.12, 0.072]], { seg: 56, folds: 11, depth: 0.08 }), dress, 0, 0, -0.34);
  for (const sx of [-0.075, 0.075]) shin(sit, sx, -0.37, 0.46);

  // upper body, from the hips (0.74 m) up
  const up = group(fig, 0, 0.74, 0);
  add(up, loft([[-0.02, 0.13, 0.096], [0.08, 0.118, 0.088], [0.14, 0.11, 0.083], [0.27, 0.133, 0.1, -0.008], [0.38, 0.145, 0.095, -0.004], [0.45, 0.15, 0.08, 0.004], [0.49, 0.105, 0.064, 0.008], [0.52, 0.05, 0.048, 0.004]], { seg: 40 }), dress);
  add(up, new THREE.TorusGeometry(0.128, 0.011, 8, 32), lace, 0, 0.035, 0).rotation.x = Math.PI / 2;   // ribbon round her waist
  up.children[up.children.length - 1].scale.set(0.95, 0.72, 1);
  for (const y of [0.16, 0.23, 0.3, 0.37]) add(up, new THREE.SphereGeometry(0.008, 10, 8), button, 0, y, -0.092 - (y > 0.2 ? 0.014 : 0));
  add(up, new THREE.TorusGeometry(0.047, 0.012, 8, 28), lace, 0, 0.515, 0.002).rotation.x = Math.PI / 2 - 0.12;   // lace collar
  add(up, loft([[0.48, 0.05], [0.54, 0.042, 0.043], [0.61, 0.043]], { seg: 20 }), skin);

  const head = group(up, 0, 0.632, 0);
  head.scale.setScalar(1.05);
  const face = makeHead(head, { skin: SKIN, hair: 0xc9c9cf, brow: 0xa8a6a8, eyes: 0x4a6278, lips: 0xa8545c, old: true, jaw: 0.27, nose: 0.022 });
  makeHair(head, face, { color: 0xc9c8ce, style: 'wild', seed });
  // round glasses
  for (const e of face.eyes) {
    add(head, new THREE.TorusGeometry(0.0215, 0.0017, 8, 32), wire, e.x, e.y, e.z - 0.014);
    const arm = add(head, new THREE.CylinderGeometry(0.0013, 0.0013, 0.1, 6), wire, e.x * 2.45, e.y + 0.004, e.z + 0.032);
    arm.rotation.set(Math.PI / 2, 0, 0); arm.rotation.y = -Math.sign(e.x) * 0.02;
  }
  add(head, new THREE.CylinderGeometry(0.0014, 0.0014, 0.02, 6), wire, 0, face.eyes[0].y + 0.006, face.eyes[0].z - 0.018).rotation.z = Math.PI / 2;

  // arms hang from the shoulders (rotation.x > 0 swings them forward)
  let right;
  const arms = [-1, 1].map((sx) => {
    const a = group(up, sx * 0.165, 0.435, 0);
    const f = makeArm(a, sx, { upper: 0.2, fore: 0.185, r: 0.044, sleeve: dress, forearm: dress, hand: skin, cuff: lace });
    if (sx > 0) right = f;
    return a;
  });
  // a free spot in the right hand for a tool
  const hand = group(right, 0, -0.235, -0.02);
  hand.userData.still = true;

  weld(g);
  return {
    g, fig, up, head, arms, hand, stand, sit, eyes: face.eyes,
    /** sit down / stand up */
    setSitting(on) { stand.visible = !on; sit.visible = on; up.rotation.x = on ? 0.08 : 0; },
    /** both arms forward, cradling something against her chest */
    cradle(on) { arms[0].rotation.x = arms[1].rotation.x = on ? 0.75 : 0; arms[0].rotation.z = on ? 0.32 : 0; arms[1].rotation.z = on ? -0.32 : 0; /* hands meet in front */ },
  };
}
