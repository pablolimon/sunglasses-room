// Where the head is in this exact picture: moves and turns the visitor's own scanned face until it lands on the landmarks.
import * as THREE from 'three';
import { OneEuro } from '../filter.js';
// Points that stay put when someone talks, smiles or blinks; the ones the glasses rest on count most
const BRIDGE = [168, 6, 197, 195, 5, 4, 193, 417, 122, 351, 196, 419, 188, 412], STILL = [33, 133, 263, 362, 130, 359, 243, 463, 226, 446, 35, 265, 111, 340, 116, 345, 117, 346, 118, 347, 119, 348, 143, 372, 127, 356, 34, 264, 234, 454, 227, 447, 10, 109, 338, 67, 297, 151, 108, 337, 139, 368, 9];
export const USE = [...BRIDGE.map((i) => [i, 2]), ...STILL.map((i) => [i, 1])], ANCHOR = 168;

function solve6(A, b) { // Gaussian elimination, 6 unknowns
  for (let i = 0; i < 6; i++) { let p = i; for (let r = i + 1; r < 6; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; if (Math.abs(A[i][i]) < 1e-12) return null;
    for (let r = i + 1; r < 6; r++) { const k = A[r][i] / A[i][i]; for (let c = i; c < 6; c++) A[r][c] -= k * A[i][c]; b[r] -= k * b[i]; } }
  for (let i = 5; i >= 0; i--) { for (let c = i + 1; c < 6; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; } return b;
}

// Moves and turns points {p, w} until they land on the picture positions: six unknowns, least squares, a few rounds
export function solvePose(points, at, F, R, T) {
  R = R.clone(); T = T.clone(); let error = 0; const P = new THREE.Vector3();
    for (let n = 0; n < 6; n++) {
      const A = Array.from({ length: 6 }, () => new Float64Array(6)), b = new Float64Array(6); error = 0; let sum = 0;
      points.forEach(({ w, p }, j) => {
        P.copy(p).applyQuaternion(R); const { x, y, z } = P, X = x + T.x, Y = y + T.y, d = Math.max(50, -(z + T.z)), s = F / d, ru = at[j][0] - s * X, rv = at[j][1] - s * Y, r = Math.hypot(ru, rv), h = w * Math.min(1, .006 / (r + 1e-9)), gx = s * X / d, gy = s * Y / d;
        const U = [gx * y, s * z - gx * x, -s * y, s, 0, gx], V = [-s * z + gy * y, -gy * x, s * x, 0, s, gy]; // how each turn and shift moves this point in the picture
        for (let i = 0; i < 6; i++) { b[i] += h * (U[i] * ru + V[i] * rv); for (let c = 0; c < 6; c++) A[i][c] += h * (U[i] * U[c] + V[i] * V[c]); } error += w * r; sum += w; });
      error /= sum; for (let i = 0; i < 6; i++) A[i][i] *= 1 + 1e-6;
      const s = solve6(A.map((r) => Array.from(r)), Array.from(b)); if (!s || !s.every(Number.isFinite)) break;
      const turn = Math.hypot(s[0], s[1], s[2]); if (turn > 1e-9) R.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(s[0], s[1], s[2]).divideScalar(turn), Math.min(turn, .5))).normalize(); T.x += s[3]; T.y += s[4]; T.z = Math.min(-120, T.z + s[5]); if (turn < 1e-5) break;
    }
  return { R, T, error };
}

export class HeadPose {
  constructor(points, focal) { // points in mm; focal length in picture heights
    this.F = focal; this.origin = new THREE.Vector3(...points[ANCHOR]); this.points = USE.map(([i, w]) => ({ i, w, p: new THREE.Vector3(...points[i]).sub(this.origin) }));
    // Steady when still, instant when moving. The picture position reacts fastest: a lag there is what the eye notices
    const f = (min, beta) => new OneEuro(min, beta, 5); this.f = [f(4, 60), f(4, 60), f(1.5, 12), ...Array.from({ length: 4 }, () => f(2.5, 40))];
    this.position = new THREE.Vector3(); this.turn = new THREE.Quaternion(); this.raw = null; this.seen = -1e9;
  }
  update(lm, matrix, aspect, now) { // now in seconds
    if (now - this.seen > .4) { this.raw = null; this.f.forEach((f) => f.reset()); } this.seen = now;
    const F = this.F, guess = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(matrix));
    const at = this.points.map(({ i }) => [(lm[i].x - .5) * aspect, .5 - lm[i].y]), a = lm[ANCHOR];
    let R, T; if (this.raw && this.raw.R.angleTo(guess) < .6) ({ R, T } = this.raw); else { // start from MediaPipe's own estimate
      const far = (p, q) => Math.hypot((lm[p].x - lm[q].x) * aspect, lm[p].y - lm[q].y), k = this.points.find((e) => e.i === 10).p.length(), d = F * k / Math.max(.02, far(ANCHOR, 10)); R = guess; T = new THREE.Vector3((a.x - .5) * aspect / F * d, (.5 - a.y) / F * d, -d); }
    let error; ({ R, T, error } = solvePose(this.points, at, F, R, T));
    this.raw = { R, T }; this.error = error; const q = R.clone(); if (q.dot(this.turn) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const d = -T.z, v = [F * T.x / d, F * T.y / d, Math.log(d), q.x, q.y, q.z, q.w].map((x, i) => this.f[i].next(x, now)), e = Math.exp(v[2]);
    this.position.set(v[0] * e / F, v[1] * e / F, -e); this.turn.set(v[3], v[4], v[5], v[6]).normalize();
  }
}
