// Try on: one button. Scan the face from the front and both sides, then show the glasses on it in the live camera picture.
import * as THREE from 'three';
import { createGlasses } from '../glasses.js';
import { HeadTracker } from '../head.js';
import { FaceCapture, loadFaceModel } from './face-capture.js';
import { GlassesFit } from './fit.js';
import { MirrorView } from './mirror-view.js';
import { CardRuler } from './card.js';
import { HairMask } from './hair.js';

const $ = (s) => document.querySelector(s), canvas = $('#scene'), go = $('#go'), intro = $('#intro'), welcome = intro.innerHTML, embed = new URLSearchParams(location.search).has('embed');
document.documentElement.classList.toggle('embed', embed);
const size = $('#size'), tip = $('#tip'), lines = [...document.querySelectorAll('.line')];
let hair, face, ruler, renderer, fit, mirror, tracker, capture, ratio = Math.min(devicePixelRatio, 1.5), slow = 0, frames = 0;
const model = loadFaceModel(), glasses = createGlasses(); for (const p of [model, glasses]) p.catch(() => {}); // a failure is reported when the visitor presses the button

const TIP = { card: 'Hold any bank-size card flat against your forehead, with the back facing the camera.', lines: 'Move the lines to the left and right edges of the card.' };
function state(s) { // start -> scan -> mirror, and from there the optional card step: card -> lines -> mirror
  document.body.dataset.state = s; const card = s in TIP; go.textContent = s === 'start' ? 'Scan my face' : card ? 'Cancel' : 'Close';
  size.hidden = !card && s !== 'mirror'; size.textContent = { card: 'Take picture', lines: 'Done' }[s] ?? 'Exact size'; tip.hidden = !card; tip.textContent = TIP[s] ?? ''; $('#lines').hidden = s !== 'lines'; if (mirror) mirror.bare = card; if (s !== 'lines') ruler = null;
}
function prepare(g) { // the 3D part starts only when it is needed
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap; fit = new GlassesFit(g);
}
async function scan() {
  state('scan'); $('#ring').style.setProperty('--p', 0); $('#hint').textContent = 'Starting camera…'; const t = tracker = new HeadTracker($('#cam'), { matrices: true, width: 1280, height: 720, frame: document.createElement('canvas') });
  try {
    if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'Insecure' });
    const h = hair = new HairMask(); await t.start(); h.load().catch((e) => console.warn('No hair layer:', e.message)); if (tracker !== t) return t.close(); // closed while the camera was starting
    const [m, g] = await Promise.all([model, glasses]); if (tracker !== t) return t.close(); if (!renderer) prepare(g);
    capture = new FaceCapture(m); resize(); renderer.setAnimationLoop(frame);
  } catch (e) {
    if (tracker !== t) return t.close(); const why = { NotAllowedError: 'Camera access is blocked. Allow it in your browser and try again.', NotFoundError: 'No camera found.', NotReadableError: 'Another app is using the camera.', Insecure: 'The camera only works over https.' }[e.name];
    if (!why) console.error(e); close(); intro.textContent = why ?? 'The try-on could not start.';
  }
}
function wear() {
  mirror ??= new MirrorView(renderer, tracker.frame, capture.model, hair); face = capture.finish(); mirror.wear(fit, face); if (import.meta.env.DEV) window.__try = { THREE, mirror, fit, tracker, face, measured: capture.measured }; capture = null; state('mirror');
}
function close() { // camera off, face data gone
  renderer?.setAnimationLoop(null); renderer?.clear(); tracker?.close(); mirror?.dispose(); hair?.dispose(); hair = tracker = mirror = capture = face = null; intro.innerHTML = welcome; state('start');
}
go.addEventListener('click', () => { const s = document.body.dataset.state; s === 'start' ? scan() : s in TIP ? state('mirror') : close(); });
size.addEventListener('click', () => {
  const s = document.body.dataset.state; if (s === 'mirror') return state('card');
  if (s === 'card') { if (!tracker.result?.faceLandmarks.length) { tip.textContent = 'Your face is not in the picture. Try again.'; return; } ruler = new CardRuler(face.points, mirror.pose); state('lines'); return place(); } // the picture stays as it is now
  const k = ruler.scale(); face = { ...face, points: face.points.map((p) => p.map((v) => v * k)) }; mirror.wear(fit, face); state('mirror');
});

// The two lines. They follow the tilt of the head, and dragging works anywhere along them, so a finger never covers the card's edge
const unit = () => high() * mirror.zoom(innerWidth / high()); // one picture height, in screen pixels
function place() { if (!ruler) return; const u = unit(), tilt = Math.atan2(ruler.along[1], ruler.along[0]); [1, 0].forEach((edge, i) => { const [x, y] = ruler.at(edge); lines[i].style.transform = `translate(${innerWidth / 2 - x * u}px, ${high() / 2 - y * u}px) translate(-50%, -50%) rotate(${tilt}rad)`; lines[i].setAttribute('aria-valuenow', Math.round(x * u)); }); } // mirrored: the left line is the right edge
lines.forEach((l, i) => {
  const edge = 1 - i; let from = null; const move = (px) => { ruler?.move(edge, -px / unit()); place(); };
  l.addEventListener('pointerdown', (e) => { from = e.clientX; l.setPointerCapture(e.pointerId); }); l.addEventListener('pointermove', (e) => { if (from === null) return; move(e.clientX - from); from = e.clientX; });
  for (const n of ['pointerup', 'pointercancel']) l.addEventListener(n, () => { from = null; });
  l.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); move(e.shiftKey ? d * 10 : d); } });
});
addEventListener('pagehide', () => { if (tracker) close(); });

const high = () => innerHeight - (embed ? 41 : 0);
function resize() { if (!renderer) return; renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, high(), false); place(); }
addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { slow = frames = 0; });
function frame(ms) {
  const now = ms / 1000; if (!tracker?.on) return close(); // the camera was unplugged or its permission withdrawn
  if (ruler) return mirror.frame(now, innerWidth / high()); // frozen
  const fresh = tracker.update(ms), seen = tracker.result?.faceLandmarks.length;
  if (capture) {
    if (!fresh) return; const v = tracker.video; capture.add(tracker.result, v.videoWidth / v.videoHeight, now); const p = capture.progress(now);
    $('#ring').style.setProperty('--p', p); $('#hint').textContent = seen ? capture.hint() : 'Move your face into the oval'; if (p >= 1) wear(); return;
  }
  if (!fresh) return; mirror.track(tracker.result, now); mirror.frame(now, innerWidth / high());
  if (++frames === 90) { const shown = tracker.video.getVideoPlaybackQuality?.().totalVideoFrames ?? 0; if (slow && shown - slow > 90 * 1.4 && ratio > 1) { ratio = Math.max(1, ratio - .25); resize(); } slow = shown; frames = 0; } // camera pictures are being missed: smoothness before sharpness
}
