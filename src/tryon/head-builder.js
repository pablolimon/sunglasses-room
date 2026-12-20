// A scanned face -> a whole head shape, used to rest the glasses on and, unseen, to hide their temples behind the real head.
// Around one centre, every direction stores how far out the surface lies: the face in front, a generic skull elsewhere.
import * as THREE from 'three';
const NA = 384, NP = 216; // directions: around, and top to bottom
const ellipsoid = (x, y, z, a, b, c) => { const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / a / a, y / b / b, z / c / c); return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; };
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function blur(src, sigma, mask) { // separable, wraps around; with a mask, only masked cells count
  const K = Math.ceil(sigma * 2.6), g = Array.from({ length: 2 * K + 1 }, (_, i) => Math.exp(-((i - K) ** 2) / 2 / sigma ** 2)); let v = src, w = mask ?? new Float32Array(src.length).fill(1);
  for (const down of [0, 1]) { const V = new Float32Array(v.length), W = new Float32Array(v.length);
    for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) { let s = 0, t = 0; for (let k = -K; k <= K; k++) { const q = down ? clamp(j + k, 0, NP - 1) * NA + i : j * NA + (i + k + NA) % NA, m = g[k + K] * w[q]; s += v[q] * m; t += m; } V[j * NA + i] = t ? s / t : 0; W[j * NA + i] = t; }
    v = V; w = W; }
  return v;
}

function subdivide(points, faces) { // Loop subdivision: turns the coarse face mesh into a smooth surface
  const P = points.map((p) => [...p]), mid = new Map(), ring = points.map(() => new Set()), rim = points.map(() => []), out = [], add = (a, b, k) => a.map((v, i) => v + b[i] * k);
  for (const f of faces) for (let i = 0; i < 3; i++) { const [a, b, c] = [f[i], f[(i + 1) % 3], f[(i + 2) % 3]], k = a < b ? `${a},${b}` : `${b},${a}`; mid.has(k) ? mid.get(k).far.push(c) : mid.set(k, { a, b, far: [c] }); ring[a].add(b); ring[b].add(a); }
  for (const e of mid.values()) { const A = points[e.a], B = points[e.b]; if (e.far.length < 2) { rim[e.a].push(e.b); rim[e.b].push(e.a); } e.i = P.length; P.push(e.far.length < 2 ? A.map((v, k) => (v + B[k]) / 2) : A.map((v, k) => .375 * (v + B[k]) + .125 * (points[e.far[0]][k] + points[e.far[1]][k]))); }
  points.forEach((p, i) => { if (rim[i].length) { P[i] = p.map((v, k) => .75 * v + .125 * (points[rim[i][0]][k] + points[rim[i][1]][k])); return; } const n = ring[i].size; if (!n) return; const w = n === 3 ? 3 / 16 : 3 / 8 / n; let s = p.map((v) => v * (1 - n * w)); for (const j of ring[i]) s = add(s, points[j], w); P[i] = s; });
  const m = (a, b) => mid.get(a < b ? `${a},${b}` : `${b},${a}`).i; for (const [a, b, c] of faces) { const x = m(a, b), y = m(b, c), z = m(c, a); out.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); }
  return [P, out];
}

export function headField(points, faces) {
  const width = points[454][0] - points[234][0], high = points[10][1] - points[152][1], S = [width / 153, high / 176.6, (width / 153 + high / 176.6) / 2];
  const mid = [0, 1, 2].map((k) => (points[234][k] + points[454][k]) / 2), C = [mid[0], mid[1] + 8 * S[1], mid[2] - 12 * S[2]]; // centre between the ears
  const generic = (x, y, z) => { x = (x - C[0]) / S[0]; y = (y - mid[1]) / S[1] + 6.7; z = (z - mid[2]) / S[2] - 24.4; return smin(ellipsoid(x, y - 43, z + 44, 76, 75, 93), ellipsoid(x, y + 26, z + 12, 62, 60, 52), 45) * S[0]; };
  const dir = (a, p) => [Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a)], A = (i) => (i + .5) / NA * 2 * Math.PI - Math.PI, P = (j) => (j + .5) / NP * Math.PI;
  const R = new Float32Array(NA * NP), face = new Float32Array(NA * NP), mask = new Float32Array(NA * NP);
  for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) { const d = dir(A(i), P(j)); let lo = 10, hi = 190; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; generic(C[0] + d[0] * m, C[1] + d[1] * m, C[2] + d[2] * m) < 0 ? lo = m : hi = m; } R[j * NA + i] = lo; }

  // every direction that passes through the scanned face
  const [fine, small] = subdivide(...subdivide(points, faces)), q = fine.map((p) => p.map((v, k) => v - C[k]));
  for (const [a, b, c] of small) { const T = [q[a], q[b], q[c]], az = T.map((p) => Math.atan2(p[0], p[2])), po = T.map((p) => Math.acos(p[1] / Math.hypot(...p)));
    const e1 = T[1].map((v, k) => v - T[0][k]), e2 = T[2].map((v, k) => v - T[0][k]), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], top = n[0] * T[0][0] + n[1] * T[0][1] + n[2] * T[0][2];
    for (let j = Math.max(0, Math.floor(Math.min(...po) / Math.PI * NP - 1)); j <= Math.min(NP - 1, Math.ceil(Math.max(...po) / Math.PI * NP)); j++) for (let i = Math.floor((Math.min(...az) / 2 / Math.PI + .5) * NA - 1); i <= Math.ceil((Math.max(...az) / 2 / Math.PI + .5) * NA); i++) {
      const d = dir(A(i), P(j)), nd = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (Math.abs(nd) < 1e-9) continue; const t = top / nd; if (t <= 0) continue;
      const s = d.map((v, k) => v * t - T[0][k]), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], a11 = dot(e1, e1), a12 = dot(e1, e2), a22 = dot(e2, e2), b1 = dot(s, e1), b2 = dot(s, e2), D = a11 * a22 - a12 * a12, u = (a22 * b1 - a12 * b2) / D, v = (a11 * b2 - a12 * b1) / D;
      if (u < -.002 || v < -.002 || u + v > 1.002) continue; const o = j * NA + (i + NA) % NA; if (t > face[o]) face[o] = t; mask[o] = 1; } }
  const soft = blur(face, 1.1, mask);

  // carry the difference at the edge of the face outwards and let it fade
  let d = new Float32Array(NA * NP), e = new Float32Array(NA * NP); for (let o = 0; o < d.length; o++) if (mask[o]) d[o] = e[o] = soft[o] - R[o];
  for (let n = 0; n < 420; n++) { for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) { const o = j * NA + i; if (!mask[o]) e[o] = .9985 * (d[j * NA + (i + 1) % NA] + d[j * NA + (i + NA - 1) % NA] + d[Math.max(0, j - 1) * NA + i] + d[Math.min(NP - 1, j + 1) * NA + i]) / 4; } [d, e] = [e, d]; }
  for (let o = 0; o < d.length; o++) R[o] += d[o];
  const edge = blur(mask, 8), wide = blur(R, 9), brow = blur(mask, 18), dome = blur(R, 18), upper = (o) => clamp((.4 * NP - (o / NA | 0)) / 20, 0, 1);
  for (let o = 0; o < d.length; o++) { const u = upper(o); if (u) { const s = clamp(1.5 - Math.abs(brow[o] - .45) / .3, 0, 1), w = s * s * (3 - 2 * s) * u; R[o] += (dome[o] - R[o]) * w; } } // the forehead runs on into the skull
  for (let o = 0; o < d.length; o++) { const w = clamp(1 - Math.abs(edge[o] - .42) / .42, 0, 1) * (1 - upper(o)); R[o] += (wide[o] - R[o]) * w * w * (3 - 2 * w); } // soften the seam
  const G = new Float32Array(NA * NP); // turns "distance along the ray" into true distance
  for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) { const o = j * NA + i, ra = (R[j * NA + (i + 1) % NA] - R[j * NA + (i + NA - 1) % NA]) / (4 * Math.PI / NA) / Math.max(.15, Math.sin(P(j))), rp = (R[Math.min(NP - 1, j + 1) * NA + i] - R[Math.max(0, j - 1) * NA + i]) / (2 * Math.PI / NP); G[o] = 1 / Math.sqrt(1 + (ra * ra + rp * rp) / R[o] ** 2); }

  const field = (x, y, z) => {
    x -= C[0]; y -= C[1]; z -= C[2]; const r = Math.hypot(x, y, z) || 1e-6, u = (Math.atan2(x, z) / 2 / Math.PI + .5) * NA - .5, v = clamp(Math.acos(y / r) / Math.PI * NP - .5, 0, NP - 1.001);
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, a = j * NA + (i + NA) % NA, b = j * NA + (i + 1 + NA) % NA, mix = (M) => (M[a] * (1 - s) + M[b] * s) * (1 - t) + (M[a + NA] * (1 - s) + M[b + NA] * s) * t;
    return (r - mix(R)) * mix(G);
  };
  return { field, C, S, R };
}

export function headMesh({ R, C }) { // the same surface as triangles, a hair smaller so the frame never flickers against it
  const pos = [], idx = [], step = 2, across = NA / step, down = NP / step;
  for (let j = 0; j < down; j++) for (let i = 0; i <= across; i++) { const a = (i * step % NA + .5) / NA * 2 * Math.PI - Math.PI, p = (j * step + .5) / NP * Math.PI, r = R[j * step * NA + i * step % NA] - 1; pos.push(C[0] + r * Math.sin(p) * Math.sin(a), C[1] + r * Math.cos(p), C[2] + r * Math.sin(p) * Math.cos(a)); }
  for (let j = 0; j < down - 1; j++) for (let i = 0; i < across; i++) { const o = j * (across + 1) + i; idx.push(o, o + across + 1, o + 1, o + 1, o + across + 1, o + across + 2); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(idx);
}
