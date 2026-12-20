import * as THREE from 'three';
import { createGlasses } from './glasses.js';
import { FloorShadow } from './shadow.js';
import { createFloor, WHITE } from './floor.js';
import { HeadTracker } from './head.js';

const $ = (s) => document.querySelector(s), canvas = $('#scene'), coarse = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search), embed = params.has('embed'); // ?embed: as a block inside a product page
document.documentElement.classList.toggle('embed', embed);

// ---------- the window ----------
// The screen is a pane of glass, WINDOW in front of the resting eye. The eye stands LENS millimetres from the product,
// as far as the camera that took the product photos: a long lens, so nothing looks swollen.
const LENS = 620, HALF_W = 1, HALF_H = .5625;
let WINDOW = 5.5;
const REACH = { x: .38, up: .17, in: .2, out: .18 }; // how far the eye may travel, relative to WINDOW
const GAIN = 2;                                      // strength of head movement
const VIEWS = { front: [0, .08], side: [-1.25, .2], top: [Math.PI, Math.PI / 2] }; // turn, height of the viewpoint (radians); from above, the front points up the screen
const FLOOR_SIZE = 6;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { fail('This scene needs WebGL 2, which this browser has turned off.'); throw new Error('no webgl'); }
renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(WHITE);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
const half = { w: 1, h: 1 }, eye = new THREE.Vector3(), target = new THREE.Vector3();

let pane = 6; // distance to the middle of the product. The window is measured there, so the product stays put and the view moves around it
function placeEye(x, y) { // off-axis frustum: the pane stays put, the eye moves in front of it
  camera.position.set(x, y, eye.z); const n = .5, k = n / (pane + eye.z), s = pane / WINDOW, w = half.w * s, h = half.h * s;
  camera.projectionMatrix.makePerspective((-w - x) * k, (w - x) * k, (h - y) * k, (-h - y) * k, n, 60);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld();
}

// ---------- product ----------
const stage = new THREE.Group(), turntable = new THREE.Group(); stage.add(turntable); scene.add(stage);
let yaw = -.62, yawTo = -.62, spin = 0, rise = .37, riseTo = .37, over = 0; // rise: height of the viewpoint, 0 = level with the floor
const depth = { near: 1, top: 1 }; // how far behind the pane the product stands
const LIGHT = new THREE.Vector3(-.1, 1, -.12); // a big softbox almost straight above

// Reflections: the photo studio. A white table and backdrop, a crisp softbox overhead, and a dark room behind the camera,
// which is what makes the gloss read: deep blacks next to sharp highlights.
function environment() {
  const W = coarse ? 1024 : 2048, H = W / 2, d = new Uint16Array(W * H * 4), S = THREE.MathUtils.smoothstep, half = THREE.DataUtils.toHalfFloat, one = half(1);
  const box = (x, a, b, e) => S(x, a - e, a + e) * (1 - S(x, b - e, b + e));
  const ca = Float32Array.from({ length: W }, (_, i) => Math.cos(((i + .5) / W - .5) * 2 * Math.PI)), sa = Float32Array.from({ length: W }, (_, i) => Math.sin(((i + .5) / W - .5) * 2 * Math.PI));
  for (let j = 0; j < H; j++) {
    const b = ((j + .5) / H - .5) * Math.PI, y = Math.sin(b), c = Math.cos(b);
    for (let i = 0; i < W; i++) {
      const x = ca[i] * c, z = sa[i] * c, back = 1 - S(z, -.75, .15); let l = .03 + .82 * back * (1 - S(y, .75, .95)); // dark room, white backdrop
      if (y < 0) l = Math.max(l, .85 * (1 - S(z / -y, 1.25, 1.45)) * (1 - .35 * S(Math.abs(x / y), 1.2, 5)));                 // table, ending in front of the camera
      else if (y > .2) { const u = x / y, v = z / y; l = Math.max(l, 3.2 * box(u, -1.7, 1.7, .05) * box(v, -1.3, .95, .04)); l += 9 * box(u, -.75, .75, .03) * box(v, .2, .48, .02); } // softbox and its hot strip
      const o = (j * W + i) * 4, h = half(l); d[o] = d[o + 1] = d[o + 2] = h; d[o + 3] = one;
    }
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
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
canvas.addEventListener('pointermove', (e) => { if (drag?.id !== e.pointerId) return; const d = (e.clientX - drag.x) / Math.min(innerWidth, 900) * 4.2; drag.x = e.clientX; yawTo += d; spin = d; current(); });
const drop = (e) => { if (drag?.id === e.pointerId) { drag = null; canvas.classList.remove('turning'); if (!calm) yawTo += spin * 7; } };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
canvas.addEventListener('keydown', (e) => { const k = { ArrowLeft: -.3, ArrowRight: .3 }[e.key]; if (k) { yawTo += k; e.preventDefault(); } });
const views = [...document.querySelectorAll('[data-view]')], current = (b) => views.forEach((v) => v.toggleAttribute('data-now', v === b));
for (const b of views) b.addEventListener('click', () => {
  current(b);
  const [a, h] = VIEWS[b.dataset.view]; riseTo = h; spin = 0;
  yawTo = a + Math.round((yawTo - a) / (2 * Math.PI)) * 2 * Math.PI;
});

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
if (import.meta.env.DEV) window.__room = { pause: () => renderer.setAnimationLoop(null), renderer, scene, camera, shadow: () => shadow, target, head, eye, THREE, get yaw() { return yaw; }, set yaw(v) { yaw = yawTo = v; } };
const fixed = params.get('eye')?.split(',').map(Number); // ?eye=x,y,z pins the viewpoint, for checking the edges
let glasses, shadow, floor, ratio = Math.min(devicePixelRatio, 2), last = 0, slow = 0, frames = 0, ready = false;

function resize() {
  const high = innerHeight - (embed ? 41 : 0), a = innerWidth / high; half.h = a >= 1 ? Math.max(HALF_H, HALF_W / Math.max(a, HALF_W / HALF_H)) : .58; half.w = half.h * a;
  if (a >= 1 && half.w < HALF_W * .8) { half.w = HALF_W * .8; half.h = half.w / a; }
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, high, false);
  if (!glasses) return;
  const k = half.w * 2 * (a >= 1 ? .66 : .8) / 150; glasses.scale.setScalar(k); WINDOW = LENS * k;
  depth.near = 88 * k; depth.top = Math.max(depth.near, WINDOW * (160 * k / (1.56 * half.h) - 1)); // from above it is taller, so it steps back to fit
}
addEventListener('resize', resize);

function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; const s = now / 1000;
  head.update(now);
  const tracked = head.active, idle = tracked ? .15 : now - aim.at > 2500 ? 1 : .35, drift = calm ? 0 : idle;
  const up = THREE.MathUtils.lerp(REACH.up, .36, over) * WINDOW, down = Math.min(up, rise * WINDOW * .7), y = (v) => v < 0 ? v * down : v * up; // never below the floor
  if (tracked) target.set(soft(head.pos.x * GAIN, REACH.x, REACH.x) * WINDOW, soft(head.pos.y * GAIN, down / WINDOW, up / WINDOW) * WINDOW, soft(head.pos.z * GAIN * .8, REACH.in, REACH.out) * WINDOW);
  else target.set(aim.x * REACH.x * .8 * WINDOW, y(aim.y * .8), 0);
  target.x += Math.sin(s * .31) * .02 * WINDOW * drift; target.y += Math.sin(s * .23 + 1) * .006 * WINDOW * drift; target.z += Math.sin(s * .17) * .01 * WINDOW * drift;
  eye.lerp(target, 1 - Math.exp(-dt * (tracked ? 16 : 3.2))); if (fixed) eye.fromArray(fixed);
  yaw += (yawTo - yaw) * (1 - Math.exp(-dt * 7)); turntable.rotation.y = yaw; shadow.update(yaw, glasses.scale.x);
  // the whole set tips around the product, so each view gets its own height while the screen stays a straight window
  rise += (riseTo - rise) * (1 - Math.exp(-dt * 5)); over = THREE.MathUtils.smoothstep(rise, .4, 1.5); pane = WINDOW + THREE.MathUtils.lerp(depth.near, depth.top, over);
  // Seen from above the product lies flat against the window, where a moving eye would barely see round it. There the set turns instead.
  const h = 18 * glasses.scale.x, tip = rise + over * 1.2 * Math.atan(eye.y / WINDOW), turn = -over * 1.3 * Math.atan(eye.x / WINDOW), back = h * Math.sin(tip);
  stage.rotation.set(tip, turn, 0, 'YXZ'); stage.position.set(-back * Math.sin(turn), -h * Math.cos(tip), -pane - back * Math.cos(turn));
  scene.environmentRotation.x = THREE.MathUtils.lerp(rise, .66, over); // from above, the dark room stays behind the viewer
  placeEye(eye.x * (1 - over), eye.y * (1 - over)); renderer.render(scene, camera);
  // if the device cannot keep up, trade resolution for smoothness
  if (ready && !document.hidden && dt < .1) { slow += dt; if (++frames === 90) { if (slow / 90 > 1 / 48 && ratio > 1) { ratio = Math.max(1, ratio - .25); resize(); } slow = frames = 0; } }
}

function fail(t) { const p = document.createElement('p'); p.className = 'fail'; p.textContent = t; document.body.append(p); }

try {
  await document.fonts.load('500 40px "Inter Variable"').catch(() => {}); // the lettering on the temples uses it
  environment(); glasses = await createGlasses(); turntable.add(glasses);
  shadow = new FloorShadow(renderer, glasses, { size: FLOOR_SIZE, light: LIGHT, spread: .55, perFrame: coarse ? 16 : 32, pixels: coarse ? 768 : 1280 });
  floor = createFloor(shadow, FLOOR_SIZE); stage.add(floor); resize();
  placeEye(0, 0); await renderer.compileAsync(scene, camera); last = performance.now(); renderer.setAnimationLoop(frame);
  new IntersectionObserver(([e]) => { last = performance.now(); renderer.setAnimationLoop(e.isIntersecting ? frame : null); }).observe(canvas); // rests while scrolled out of sight
  setTimeout(() => { document.body.classList.add('ready'); ready = true; }, 150);
  setTimeout(() => { if (!head.on && !embed) $('#ask').hidden = false; }, 3200);
} catch (e) { console.error(e); fail('The page did not load. Refresh to try again.'); }
