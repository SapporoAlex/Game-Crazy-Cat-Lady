// A right hand seen in first person: palm down, jointed fingers that curl while patting.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const skin = new THREE.MeshPhysicalMaterial({ color: 0xe9b391, roughness: 0.6, sheen: 0.15, sheenColor: new THREE.Color(0xffd8c8), sheenRoughness: 0.6 });
const skinDark = new THREE.MeshStandardMaterial({ color: 0xdda07e, roughness: 0.7 });
const nail = new THREE.MeshStandardMaterial({ color: 0xf8dcd2, roughness: 0.25 });
const sleeve = new THREE.MeshStandardMaterial({ color: 0xff8fb4, roughness: 0.95 });
const cuffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });

function capsule(r, len) {
  const g = new THREE.CapsuleGeometry(r, len, 4, 10);
  g.rotateX(Math.PI / 2);          // along -z / +z
  g.translate(0, 0, -len / 2);     // starts at the joint, extends forward (-z)
  return new THREE.Mesh(g, skin);
}

/** finger made of three joints; returns root group + joints for curling */
function finger(lens, r) {
  const root = new THREE.Group(), joints = [];
  let parent = root;
  lens.forEach((len, i) => {
    const j = new THREE.Group();
    const rr = r * (1 - i * 0.1);
    j.add(capsule(rr, len));
    if (i === lens.length - 1) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(rr * 0.85, 10, 6), nail);
      n.scale.set(1, 0.35, 1.2); n.position.set(0, rr * 0.72, -len * 0.75);
      j.add(n);
    }
    if (i > 0) j.position.z = -lens[i - 1];
    parent.add(j); joints.push(j); parent = j;
  });
  return { root, joints };
}

export function makeHand() {
  const h = new THREE.Group();
  // palm: slightly wider at the knuckles
  const pg = new RoundedBoxGeometry(0.084, 0.03, 0.094, 3, 0.013);
  const pp = pg.attributes.position;
  for (let i = 0; i < pp.count; i++) { const z = pp.getZ(i); pp.setX(i, pp.getX(i) * (1 + (-z) * 1.2)); pp.setY(i, pp.getY(i) * (1 - Math.abs(pp.getX(i)) * 2.5)); }
  pg.computeVertexNormals();
  const palm = new THREE.Mesh(pg, skin); h.add(palm);
  // knuckle bumps + tendons
  const fingers = [];
  const defs = [   // x, lengths, radius, base z
    [-0.028, [0.04, 0.026, 0.021], 0.0098, -0.05],   // index
    [-0.0095, [0.044, 0.029, 0.022], 0.0102, -0.052], // middle
    [0.0095, [0.041, 0.027, 0.021], 0.0097, -0.05],  // ring
    [0.027, [0.031, 0.02, 0.018], 0.0085, -0.045],   // little
  ];
  for (const [x, lens, r, z] of defs) {
    const f = finger(lens, r);
    f.root.position.set(x, 0.001, z);
    f.root.rotation.y = -x * 1.6;                     // fan slightly
    h.add(f.root); fingers.push(f);
    const k = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 10, 8), skinDark); k.position.set(x, 0.009, z + 0.003); k.scale.set(1, 0.7, 1); h.add(k);
  }
  // thumb from the inner side of the palm
  const thumb = finger([0.03, 0.026], 0.0115);
  thumb.root.position.set(-0.042, -0.006, -0.008);
  thumb.root.rotation.set(0.1, 0.75, 0.35);
  h.add(thumb.root);
  const pad = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), skin); pad.position.set(-0.03, -0.006, -0.002); pad.scale.set(1, 0.65, 1.4); h.add(pad);
  // wrist, sleeve
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.08, 16), skin);
  wrist.rotation.x = Math.PI / 2; wrist.scale.set(1.35, 1, 0.75); wrist.position.set(0, -0.002, 0.075); h.add(wrist);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.009, 8, 20), cuffMat); cuff.position.set(0, -0.002, 0.12); cuff.scale.set(1.15, 0.85, 1); h.add(cuff);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.044, 0.07, 18), sleeve);
  arm.rotation.x = Math.PI / 2; arm.scale.set(1.15, 1, 0.85); arm.position.set(0, -0.002, 0.16); h.add(arm);

  h.userData.setCurl = (c, spread = 0) => {
    fingers.forEach((f, i) => {
      f.joints[0].rotation.x = -(0.12 + c * 0.55 + i * 0.03);
      f.joints[1].rotation.x = -(0.15 + c * 0.75);
      f.joints[2].rotation.x = -(0.1 + c * 0.5);
      f.root.rotation.y = -defs[i][0] * (1.6 + spread * 4);
    });
    thumb.joints[0].rotation.x = -0.1 - c * 0.3;
    thumb.joints[1].rotation.x = -0.15 - c * 0.4;
  };
  h.userData.setCurl(0.15);
  return h;
}

/** litter scoop: slotted flat shovel with a handle */
export function makeScoop() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x6cc4b8, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3f8f86, roughness: 0.4 });
  const blade = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.008, 0.12, 2, 0.003), mat); g.add(blade);
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.08), dark); s.position.set(-0.036 + i * 0.018, 0.001, -0.005); g.add(s); }
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.03, 0.12), mat); w.position.set(sx * 0.055, 0.012, 0); g.add(w); }
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.006), mat); back.position.set(0, 0.015, 0.06); g.add(back);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 10), mat); handle.rotation.x = Math.PI / 2 - 0.35; handle.position.set(0, 0.035, 0.14); g.add(handle);
  const load = new THREE.Group(); g.add(load); g.userData.load = load;
  const pm = new THREE.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.55 });
  for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.016 - i * 0.004, 10, 8), pm); p.position.set(0, 0.012 + i * 0.012, -0.01); p.scale.y = 0.7; load.add(p); }
  load.visible = false;
  return g;
}
