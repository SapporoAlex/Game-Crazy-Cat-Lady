import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadCatTemplate, CatModel, POSES } from './catModel.js';
import { COATS } from './fur.js';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.setPixelRatio(devicePixelRatio);
r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fa4b8);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 50); cam.position.set(0.9, 0.55, 1.1);
const oc = new OrbitControls(cam, r.domElement); oc.target.set(0, 0.25, 0);
const sun = new THREE.DirectionalLight(0xfff0dd, 2.2); sun.position.set(2, 4, 3); sun.castShadow = true; scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0xb09070 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
await loadCatTemplate();
let cat; let mode = 'stand'; let coat = 'orange';
function mk() { if (cat) scene.remove(cat.group); cat = new CatModel(coat); scene.add(cat.group); }
mk();
const ui = document.getElementById('ui');
for (const c of Object.keys(COATS)) { const b = document.createElement('button'); b.textContent = c; b.onclick = () => { coat = c; mk(); }; ui.appendChild(b); }
ui.appendChild(document.createElement('br'));
for (const m of [...Object.keys(POSES), 'walk', 'run']) { const b = document.createElement('button'); b.textContent = m; b.onclick = () => { mode = m; }; ui.appendChild(b); }
window.V = { setMode: (m) => (mode = m), setCoat: (c) => { coat = c; mk(); }, cam, oc, get cat() { return cat; } };
const clk = new THREE.Clock();
r.setAnimationLoop(() => { const dt = Math.min(clk.getDelta(), 0.05); cat.update(dt, { mode, speed: mode === 'run' ? 3 : 1.0, look: null, grow: 1 }); oc.update(); r.render(scene, cam); });
