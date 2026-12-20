// Webcam frames -> one steady face in millimetres. Axes: x to the visitor's left, y up, z out of the face.
import * as THREE from 'three';
import { USE } from './pose.js';
// How strongly the camera zooms, in picture heights. Browsers do not tell; laptop and phone front cameras see about 61 degrees along
// their long side. MediaPipe assumes far wider, which would make everything in front of the face look too big.
export const FOCAL = (aspect) => .85 * Math.max(1, aspect);
const IRIS = 11.7, PUPILS = 61.5; // average adult, mm: width of the iris, and distance between the pupils when looking at a screen
const WIDTH = [120, 165];  // adult faces, mm: a misread iris cannot give an impossible head
const F63 = .5 / Math.tan(63 / 2 * Math.PI / 180); // what MediaPipe assumes
const NEED = { front: 24, left: 16, right: 16 }, FRONT = 15, SIDE = 18, MAX_YAW = 42, MAX_PITCH = 25, GIVE_UP = 14; // frames for each direction; degrees; seconds

export async function loadFaceModel(url = new URL('models/canonical_face_model.obj', document.baseURI)) {
  const r = await fetch(url); if (!r.ok) throw new Error(`face model: ${r.status}`);
  const points = [], faces = [];
  for (const l of (await r.text()).split('\n')) { const p = l.trim().split(/\s+/); if (p[0] === 'v') points.push(p.slice(1, 4).map((v) => v * 10)); else if (p[0] === 'f') faces.push(p.slice(1, 4).map((v) => parseInt(v) - 1)); }
  const normals = points.map(() => new THREE.Vector3()), [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  for (const f of faces) { a.fromArray(points[f[0]]); b.fromArray(points[f[1]]).sub(a); c.fromArray(points[f[2]]).sub(a); b.cross(c); f.forEach((i) => normals[i].add(b)); }
  return { points, faces, normals: normals.map((n) => n.normalize()) };
}

// Image landmarks -> head-local millimetres at MediaPipe's standard size, with the pose taken out.
export function unpose(landmarks, aspect, matrix) {
  const F = FOCAL(aspect), M = matrix.clone(); M.elements[14] *= F / F63; const inv = M.clone().invert(), D = -M.elements[14];
  return landmarks.map((p) => { const d = D * (1 + p.z * aspect / F); return new THREE.Vector3((p.x - .5) * aspect / F * d, (.5 - p.y) / F * d, -d).applyMatrix4(inv).multiplyScalar(10); });
}

export class FaceCapture {
  constructor(model) { this.model = model; this.reset(); }
  reset() { this.frames = []; this.iris = []; this.t0 = null; this.count = { front: 0, left: 0, right: 0 }; }

  add(result, aspect, now) { // now in seconds
    const lm = result.faceLandmarks[0], m = result.facialTransformationMatrixes?.[0]; if (!lm || !m) return false;
    this.t0 ??= now; const M = new THREE.Matrix4().fromArray(m.data), R = new THREE.Matrix4().extractRotation(M), z = new THREE.Vector3().setFromMatrixColumn(R, 2);
    const yaw = Math.atan2(z.x, z.z) * 180 / Math.PI, pitch = Math.asin(THREE.MathUtils.clamp(z.y, -1, 1)) * 180 / Math.PI;
    if (Math.abs(yaw) > MAX_YAW || Math.abs(pitch) > MAX_PITCH) return false;
    const a = Math.abs(yaw), part = a < FRONT ? 'front' : a < SIDE ? null : yaw > 0 ? 'left' : 'right'; if (!part || this.count[part] >= NEED[part] || (part !== 'front' && this.count.front < NEED.front)) return false; // the visitor's own left and right
    const P = unpose(lm, aspect, M), c = this.model.points, shift = new THREE.Vector3(); // pin every frame to the same place
    for (let i = 0; i < c.length; i++) { shift.x += c[i][0] - P[i].x; shift.y += c[i][1] - P[i].y; shift.z += c[i][2] - P[i].z; } shift.divideScalar(c.length);
    const view = new THREE.Vector3(-M.elements[12], -M.elements[13], -M.elements[14] * FOCAL(aspect) / F63).normalize().transformDirection(R.clone().invert()); // towards the camera, in head space
    this.frames.push({ at: lm.slice(0, c.length).map((p) => [(p.x - .5) * aspect, .5 - p.y]), R: new THREE.Quaternion().setFromRotationMatrix(R), T: new THREE.Vector3(M.elements[12], M.elements[13], M.elements[14] * FOCAL(aspect) / F63).multiplyScalar(10), shift: shift.clone(), F: FOCAL(aspect), pos: Float32Array.from({ length: c.length * 3 }, (_, i) => P[i / 3 | 0].getComponent(i % 3) + shift.getComponent(i % 3)), weight: Float32Array.from(this.model.normals, (n) => Math.max(.04, n.dot(view)) ** 2) }); // trust each point most when it faces the camera
    this.count[part]++;
    if (part === 'front' && lm.length >= 478) { // measured across the picture at the depth of the eye corners; up and down the eyelids get in the way
      const deep = [33, 133, 362, 263].reduce((s, i) => s + lm[i].z, 0) / 4, mm = -M.elements[14] / F63 * 10 * (1 + deep * aspect / FOCAL(aspect)) / Math.cos(yaw * Math.PI / 180), far = (p, q) => Math.hypot((lm[p].x - lm[q].x) * aspect, lm[p].y - lm[q].y) * mm;
      this.iris.push([(far(469, 471) + far(474, 476)) / 2, far(468, 473)]);
    }
    return true;
  }
  progress(now) { if (this.t0 === null) return 0; const c = this.count, done = c.front + c.left + c.right, all = NEED.front + NEED.left + NEED.right; return c.front >= NEED.front && now - this.t0 > GIVE_UP ? 1 : done / all; } // someone who cannot turn still gets a result
  hint() { const c = this.count; return c.front < NEED.front ? 'Look straight at the camera' : c.left < NEED.left && (c.left > 0 || !c.right || c.right >= NEED.right) ? 'Turn slowly to your left' : c.right < NEED.right ? 'Turn slowly to your right' : 'Done'; }

  finish() { // weighted average per point, leaving out the jumps
    const n = this.model.points.length, out = [], med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
    for (let i = 0; i < n; i++) { const p = []; for (let k = 0; k < 3; k++) {
      const v = this.frames.map((f) => f.pos[i * 3 + k]), m = med([...v]), dev = 1.5 * med(v.map((x) => Math.abs(x - m))) + .3; let s = 0, w = 0;
      v.forEach((x, j) => { if (Math.abs(x - m) < 2.5 * dev) { const q = this.frames[j].weight[i]; s += x * q; w += q; } }); p.push(s / w); } out.push(p); }
    this.deepen(out);
    // Real size from two things that vary little between adults. Together they miss by less than either alone
    let scale = 1; if (this.iris.length) { const byIris = Math.log(IRIS / med(this.iris.map((v) => v[0]))), byEyes = Math.log(PUPILS / med(this.iris.map((v) => v[1]))), trust = Math.abs(byIris - byEyes) > .15 ? .15 : .5; scale = Math.exp(byIris * trust + byEyes * (1 - trust)); this.measured = { byIris: Math.exp(byIris), byEyes: Math.exp(byEyes) }; } // a covered iris disagrees: then trust the eyes' distance
    const wide = out[454][0] - out[234][0]; scale = THREE.MathUtils.clamp(scale, WIDTH[0] / wide, WIDTH[1] / wide);
    return { points: this.centre(out.map((p) => p.map((v) => v * scale))), scale };
  }

  // The camera sees one side better than the other, which leaves the scan a little turned and lopsided. Here the face is put straight on its own
  // middle line. The outline is then made equal on both sides, as a pair of glasses needs it; eyes, nose and mouth keep half of their own character.
  centre(points) {
    const c = this.model.points, twin = this.twin ??= c.map(([x, y, z]) => { let best = 0, near = 1e9; c.forEach((q, j) => { const d = (q[0] + x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d < near) { near = d; best = j; } }); return best; });
    const n = new THREE.Vector3(), mid = new THREE.Vector3(), v = new THREE.Vector3(); let count = 0;
    c.forEach((q, i) => { if (q[0] < 5) return; const a = points[i], b = points[twin[i]]; n.add(v.set(a[0] - b[0], a[1] - b[1], a[2] - b[2])); mid.add(v.set(a[0] + b[0], a[1] + b[1], a[2] + b[2]).multiplyScalar(.5)); count++; });
    mid.divideScalar(count); const turn = new THREE.Quaternion().setFromUnitVectors(n.normalize(), new THREE.Vector3(1, 0, 0)), P = points.map((p) => { v.set(...p).sub(mid).applyQuaternion(turn); return [v.x, v.y + mid.y, v.z + mid.z]; });
    return P.map((p, i) => { const q = P[twin[i]], even = .5 + .5 * THREE.MathUtils.smoothstep(Math.abs(c[i][0]), 30, 55), k = even / 2; return [p[0] * (1 - k) - q[0] * k, p[1] * (1 - k) + q[1] * k, p[2] * (1 - k) + q[2] * k]; });
  }

  // Real depth. One picture only guesses how deep a face is; seen from several angles it can be measured. Two steps, repeated:
  // find the head in every picture, then move each point to where the lines of sight from all pictures meet.
  deepen(points) {
    const start = points.map((p) => [...p]), v = new THREE.Vector3(), m = new THREE.Matrix4(); if (this.count.left + this.count.right < 8) return;
    for (const f of this.frames) f.T.sub(v.copy(f.shift).applyQuaternion(f.R));
    for (const f of this.frames) f.e = m.makeRotationFromQuaternion(f.R).elements.slice(); // the turn stays as measured: solving it too would explain a deep face as a smaller turn
    for (let round = 0; round < 12; round++) {
      for (const f of this.frames) { // where the head is, given its turn and the face so far
        const A = new THREE.Matrix3(), a = Array.from({ length: 3 }, () => [0, 0, 0]), b = [0, 0, 0], d = -f.T.z; let error = 0, sum = 0;
        for (const [i, w] of USE) { v.set(...points[i]).applyQuaternion(f.R); for (const k of [0, 1]) { const q = f.at[i][k], row = [k ? 0 : f.F / d, k ? f.F / d : 0, q / d], r = -(f.F * v.getComponent(k) + q * v.z) / d; for (let x = 0; x < 3; x++) { b[x] += w * row[x] * r; for (let y = 0; y < 3; y++) a[x][y] += w * row[x] * row[y]; } error += w * Math.abs(row[0] * f.T.x + row[1] * f.T.y + row[2] * f.T.z - r); sum += w; } }
        f.error = error / sum; v.set(...b).applyMatrix3(A.set(...a.flat()).invert()); if (Number.isFinite(v.x + v.y + v.z) && v.z < -100) f.T.copy(v);
      }
      const typical = this.frames.map((f) => f.error).sort((a, b) => a - b)[this.frames.length >> 1], good = this.frames.filter((f) => f.error < typical * 2.5);
      points.forEach((p, i) => {
        const hold = 1 / 10 ** 2, A = [[hold, 0, 0], [0, hold, 0], [0, 0, hold]], b = start[i].map((x) => x * hold); // never far from the first estimate (about 10 mm)
        for (const { e, T, F, at, weight } of good) { const d = -T.z, w = weight[i] / .0025 ** 2; if (weight[i] < .05) continue; // points seen edge-on slide along the outline
          for (const k of [0, 1]) { const q = at[i][k], row = [0, 1, 2].map((c) => (F * e[c * 4 + k] + q * e[c * 4 + 2]) / d), r = -(F * T.getComponent(k) + q * T.z) / d; for (let a = 0; a < 3; a++) { b[a] += w * row[a] * r; for (let c = 0; c < 3; c++) A[a][c] += w * row[a] * row[c]; } } }
        const S = new THREE.Matrix3().set(...A.flat()).invert(); v.set(...b).applyMatrix3(S); if (Number.isFinite(v.x + v.y + v.z)) { p[0] = v.x; p[1] = v.y; p[2] = v.z; } });
    }
  }
}
