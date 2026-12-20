import * as THREE from 'three';
import { createGlasses } from './glasses.js';
import { FloorShadow } from './shadow.js';
import { createRoom } from './room.js';
import { HeadTracker } from './head.js';

const $ = (s) => document.querySelector(s), canvas = $('#scene'), coarse = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

// ---------- the window ----------
// The screen is the open side of a white room, WINDOW metres in front of the resting eye.
const WINDOW = 1.5, HALF_W = 1, HALF_H = .5625, DEPTH = 3.2;
let rest = .3;                                       // resting eye height above the middle of the screen: looking slightly down
const REACH = { x: .85, up: .36, down: .42, in: .5, out: .4 }; // how far the eye may travel
const GAIN = 4;                                      // scene metres per real metre of head movement
const FLOOR_SIZE = 4.4;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { fail('This scene needs WebGL 2, which this browser has turned off.'); throw new Error('no webgl'); }
renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0xf4f4f3);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
const half = { w: 1, h: 1 }, eye = new THREE.Vector3(0, .3, 0), target = new THREE.Vector3();

function placeEye() { // off-axis frustum: the pane stays put, the eye moves behind it
  camera.position.copy(eye); const n = .05, k = n / (WINDOW + eye.z), y = eye.y;
  camera.projectionMatrix.makePerspective((-half.w - eye.x) * k, (half.w - eye.x) * k, (half.h - y) * k, (-half.h - y) * k, n, 40);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld();
}

// ---------- product ----------
const stage = new THREE.Group(), turntable = new THREE.Group(); stage.add(turntable); scene.add(stage);
let yaw = -.5, yawTo = -.5, spin = 0;
const LIGHT = new THREE.Vector3(-.36, 1, -.3); // overhead, a little behind and to the left
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.copy(LIGHT); stage.add(key, key.target);

// Reflections: a white room with one large soft light overhead. The viewer's side is darker, so black stays black.
function environment() {
  const W = 512, H = 256, d = new Float32Array(W * H * 4), v = new THREE.Vector3(), L = LIGHT.clone().normalize(), S = THREE.MathUtils.smoothstep;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = ((i + .5) / W - .5) * 2 * Math.PI, b = ((j + .5) / H - .5) * Math.PI; v.set(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
    let l = THREE.MathUtils.lerp(v.y < 0 ? .7 : .5, .05, S(v.z, -.6, .45));                      // floor / walls
    l += 5 * S(v.dot(L), .86, .93);                                                            // main light
    l += 2.4 * S(v.y, .5, .56) * (1 - S(v.y, .9, .96)) * (1 - S(Math.abs(v.x - .35), .24, .3)) * S(v.z, -.1, .1); // strip above the viewer
    const o = (j * W + i) * 4; d[o] = l; d[o + 1] = l; d[o + 2] = l * .985; d[o + 3] = 1;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromEquirectangular(t).texture; p.dispose(); t.dispose();
}

// ---------- input ----------
const head = new HeadTracker($('#cam')), aim = { x: 0, y: 0, at: -1e9 }, tilt = { on: false, rest: null };
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !drag) { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = 1 - e.clientY / innerHeight * 2; aim.at = performance.now(); } });
document.documentElement.addEventListener('pointerleave', () => { aim.x = aim.y = 0; });

function onTilt(e) {
  if (e.gamma === null || e.beta === null) return; const a = (screen.orientation?.angle ?? 0) * Math.PI / 180;
  const gx = e.gamma * Math.cos(a) + e.beta * Math.sin(a), gy = e.beta * Math.cos(a) - e.gamma * Math.sin(a);
  if (!tilt.rest || tilt.rest.a !== a) tilt.rest = { x: gx, y: gy, a }; tilt.rest.x += (gx - tilt.rest.x) * .004; tilt.rest.y += (gy - tilt.rest.y) * .004;
  aim.x = THREE.MathUtils.clamp((gx - tilt.rest.x) / 18, -1, 1); aim.y = THREE.MathUtils.clamp((tilt.rest.y - gy) / 18, -1, 1); aim.at = performance.now();
}
async function startTilt() {
  if (tilt.on || !coarse || !('DeviceOrientationEvent' in window)) return;
  try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return; } catch { return; }
  tilt.on = true; addEventListener('deviceorientation', onTilt);
}

let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('turning'); spin = 0; startTilt(); });
canvas.addEventListener('pointermove', (e) => { if (drag?.id !== e.pointerId) return; const d = (e.clientX - drag.x) / Math.min(innerWidth, 900) * 4.2; drag.x = e.clientX; yawTo += d; spin = d; });
const drop = (e) => { if (drag?.id === e.pointerId) { drag = null; canvas.classList.remove('turning'); if (!calm) yawTo += spin * 7; } };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
canvas.addEventListener('keydown', (e) => { const k = { ArrowLeft: -.3, ArrowRight: .3 }[e.key]; if (k) { yawTo += k; e.preventDefault(); } });
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => { const a = b.dataset.view === 'front' ? 0 : -1.25; yawTo = a + Math.round((yawTo - a) / (2 * Math.PI)) * 2 * Math.PI; });

let noteT; const note = (t) => { $('#note').textContent = t; $('#note').classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => $('#note').classList.remove('on'), 5000); };
const mark = () => $('#track').setAttribute('aria-pressed', head.on);
async function useCamera() {
  $('#ask').hidden = true; $('#track').disabled = true; note('Starting camera…');
  try { if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'Insecure' }); await head.start(); note('Sit comfortably, then move your head.'); }
  catch (e) {
    const other = coarse ? 'Tilt your phone instead.' : 'Use your mouse instead.';
    note({ NotAllowedError: 'Camera access is blocked.', NotFoundError: 'No camera found.', NotReadableError: 'Another app is using the camera.', Insecure: 'The camera only works over https.' }[e.name] ? `${{ NotAllowedError: 'Camera access is blocked.', NotFoundError: 'No camera found.', NotReadableError: 'Another app is using the camera.', Insecure: 'The camera only works over https.' }[e.name]} ${other}` : `Head tracking could not start. ${other}`);
    if (!e.name || e.name === 'Error' || e.name === 'TypeError') console.error(e);
  }
  $('#track').disabled = false; mark();
}
$('#allow').addEventListener('click', useCamera);
$('#deny').addEventListener('click', () => { $('#ask').hidden = true; startTilt(); });
$('#track').addEventListener('click', () => { if (head.on) { head.stop(); mark(); note('Camera off.'); } else $('#ask').hidden = !$('#ask').hidden; });

// ---------- frame loop ----------
const soft = (v, lo, hi) => v < 0 ? -lo * Math.tanh(-v / lo) : hi * Math.tanh(v / hi); // eases into the limits instead of hitting them
if (import.meta.env.DEV) window.__room = { renderer, scene, camera, shadow: () => shadow, target, head, eye, THREE, get yaw() { return yaw; }, set yaw(v) { yaw = yawTo = v; } };
const fixed = params.get('eye')?.split(',').map(Number); // ?eye=x,y,z pins the viewpoint, for checking the edges
let glasses, shadow, room, ratio = Math.min(devicePixelRatio, 2), last = 0, slow = 0, frames = 0, ready = false;

function resize() {
  const a = innerWidth / innerHeight; half.h = a >= 1 ? Math.max(HALF_H, HALF_W / Math.max(a, HALF_W / HALF_H)) : .58; half.w = half.h * a; rest = a >= 1 ? .3 : .3 + .26 * Math.min(1, (1 - a) / .4); // tall screens look down more steeply
  if (a >= 1 && half.w < HALF_W * .8) { half.w = HALF_W * .8; half.h = half.w / a; }
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
  if (!glasses) return;
  const k = Math.min(.0104, half.w * 2 * (a >= 1 ? .98 : 1.02) / 150), z = -WINDOW - Math.max(k * 88, a >= 1 ? 0 : .85); // as big as the room allows
  glasses.scale.setScalar(k); stage.position.set(0, -half.h, z); room.fit(Math.max(half.w, k * 135), half.h, DEPTH, -WINDOW, stage.position);
}
addEventListener('resize', resize);

function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; const s = now / 1000;
  head.update(now);
  const tracked = head.active, idle = tracked ? .15 : now - aim.at > 2500 ? 1 : .35, drift = calm ? 0 : idle;
  if (tracked) target.set(soft(head.pos.x * GAIN, REACH.x, REACH.x), rest + soft(head.pos.y * GAIN, REACH.down, REACH.up), soft(head.pos.z * GAIN * .8, REACH.in, REACH.out));
  else target.set(aim.x * REACH.x * .8, rest + aim.y * REACH.up * .8, 0);
  target.x += Math.sin(s * .31) * .045 * drift; target.y += Math.sin(s * .23 + 1) * .018 * drift; target.z += Math.sin(s * .17) * .02 * drift;
  eye.lerp(target, 1 - Math.exp(-dt * (tracked ? 16 : 3.2))); if (fixed) eye.fromArray(fixed);
  yaw += (yawTo - yaw) * (1 - Math.exp(-dt * 7)); turntable.rotation.y = yaw; shadow.update(yaw, glasses.scale.x);
  placeEye(); renderer.render(scene, camera);
  // if the device cannot keep up, trade resolution for smoothness
  if (ready && !document.hidden && dt < .1) { slow += dt; if (++frames === 90) { if (slow / 90 > 1 / 48 && ratio > 1) { ratio = Math.max(1, ratio - .25); resize(); } slow = frames = 0; } }
}

function fail(t) { const p = document.createElement('p'); p.className = 'fail'; p.textContent = t; document.body.append(p); }

try {
  await document.fonts.load('500 40px "Inter Variable"').catch(() => {}); // the lettering on the temples uses it
  environment(); glasses = createGlasses(); turntable.add(glasses);
  shadow = new FloorShadow(renderer, glasses, { size: FLOOR_SIZE, light: LIGHT, spread: .3, perFrame: coarse ? 16 : 32, pixels: coarse ? 768 : 1280 });
  room = createRoom(shadow, FLOOR_SIZE); scene.add(room.mesh); resize();
  placeEye(); await renderer.compileAsync(scene, camera); last = performance.now(); renderer.setAnimationLoop(frame);
  setTimeout(() => { document.body.classList.add('ready'); ready = true; }, 150);
  setTimeout(() => { if (!head.on) $('#ask').hidden = false; }, 3200);
} catch (e) { console.error(e); fail('The page did not load. Refresh to try again.'); }
