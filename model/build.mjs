// Builds public/models/glasses.bin: the brown wraparound frame.  Run: npm run model
// The frame is one band of constant build: flat faces, evenly rounded edges, crisp lens openings. It is drawn flat, as
// s (along the band) x h (height) x d (thickness), and wrapped along the curve measured in the top-down photo.
// The outline was recovered by solving the camera of each product photo and projecting its edges back onto the band. Millimetres.
import fs from 'node:fs';
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const PX = .2393; // top-down photo, mm per pixel (outer width 146 mm)
const PLAN = [[0, 203], [75, 216], [108, 228], [134, 240], [156, 252], [172, 264], [188, 276], [202, 288], [214, 300], [240, 330], [260, 360], [276, 390], [289, 420], [298, 450], [303.5, 480], [304.5, 510], [303.5, 540], [300.5, 570], [296, 600], [290, 630], [283, 660], [275, 690], [266, 720], [255, 750], [242, 780], [227, 810], [210, 838]].map(([x, y]) => [x * PX, (203 - y) * PX]);

// Long edges are single low-order curves, so there is nothing for a reflection to trip over.
const TOP = [[0, 43.7], [20, 44.3], [35, 44.5], [50, 43.7], [65, 42.1], [80, 39.9], [95, 37.5], [110, 34.8], [125, 31.9], [140, 28.7], [155, 25.2], [170, 21.5], [185, 17.4], [195, 14.6]];
const BOTTOM = [[27, 3.5], [35, 3.2], [45, 3.5], [55, 4.7], [65, 6.6], [75, 8.9], [85, 11], [96, 12.4], [108, 13], [120, 12.9], [132, 12.2], [145, 10.6], [158, 8.3], [172, 5.2], [185, 1.8], [195, -.9]];
const ARCH = [[22.5, 3.95], [18.4, 5.1], [15.2, 7], [12.6, 10], [10.7, 14], [9.2, 18.5], [7.6, 23], [5.6, 26.6], [3, 28.7], [0, 29.3]];
const LENS = [[11.6, 28.8], [13.2, 34], [17.8, 38], [26, 39.7], [35.5, 40.1], [48, 39.5], [61.5, 37.9], [73, 35.2], [80.2, 31.9], [83.4, 27], [84.3, 21], [82.6, 16.6], [78.1, 13.6], [67.8, 10.6], [57.5, 8.6], [44.8, 7.2], [31, 7.1], [20.6, 10.1], [14.6, 17.4], [12, 23.4]];
const THICK = [[0, 3.5], [30, 3.45], [60, 3.2], [80, 2.9], [100, 2.5], [130, 1.9], [160, 1.45], [195, 1.15]]; // half thickness

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), step = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function fit(keys, powers) { // least squares
  const u = keys.map(([s]) => powers.map((p) => (s / 200) ** p)), M = powers.map((_, i) => [...powers.map((_, j) => u.reduce((a, r) => a + r[i] * r[j], 0)), u.reduce((a, r, k) => a + r[i] * keys[k][1], 0)]), n = powers.length;
  for (let i = 0; i < n; i++) { let m = i; for (let j = i; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[m][i])) m = j; [M[i], M[m]] = [M[m], M[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } }
  const c = powers.map((_, i) => M[i][n] / M[i][i]), f = (s) => powers.reduce((a, p, i) => a + c[i] * (Math.abs(s) / 200) ** p, 0);
  console.log('  curve fit, largest deviation', Math.max(...keys.map(([s, v]) => Math.abs(f(s) - v))).toFixed(2), 'mm'); return f;
}
const top = fit(TOP, [0, 2, 3, 4, 5]), bottom = fit(BOTTOM, [0, 1, 2, 3, 4, 5]), H = fit(THICK, [0, 2, 3, 4]);

// ---------- plan curve: smoothed by its turning angle, so reflections flow ----------
const DS = .25, plan = (() => {
  const full = [...PLAN.slice(1).map(([x, z]) => [-x, z]).reverse(), ...PLAN], seg = [0]; for (let i = 1; i < full.length; i++) seg.push(seg[i - 1] + Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1]));
  const half = seg.at(-1) / 2, n = Math.round((half + 30) / DS), ang = []; // the ends carry on straight for the blur
  const at = (s) => { let i = 1; while (i < seg.length - 1 && seg[i] < s + half) i++; return Math.atan2(full[i][1] - full[i - 1][1], full[i][0] - full[i - 1][0]); };
  for (let i = -n; i <= n; i++) ang.push(at(clamp(i * DS, -half + .1, half - .1)));
  for (let i = 1; i < ang.length; i++) while (ang[i] - ang[i - 1] > Math.PI) ang[i] -= 2 * Math.PI;
  const S = 9 / DS, K = Math.round(S * 3), sm = ang.map((_, i) => { let a = 0, w = 0; for (let k = -K; k <= K; k++) { const g = Math.exp(-k * k / (2 * S * S)); a += g * ang[clamp(i + k, 0, ang.length - 1)]; w += g; } return a / w; });
  const pts = [[0, 0]]; for (let i = 1; i <= n; i++) { const t = (sm[n + i] + sm[n + i - 1]) / 2; pts.push([pts[i - 1][0] + Math.cos(t) * DS, pts[i - 1][1] + Math.sin(t) * DS]); }
  return { half, n, pts, ang: sm.slice(n) };
})();
const at = (s) => { const a = Math.abs(s) / DS, i = Math.min(plan.n - 1, Math.floor(a)), t = a - i, p = plan.pts, sg = s < 0 ? -1 : 1, th = lerp(plan.ang[i], plan.ang[i + 1], t); return { x: sg * lerp(p[i][0], p[i + 1][0], t), z: lerp(p[i][1], p[i + 1][1], t), nx: -Math.sin(th) * sg, nz: Math.cos(th) }; };
const END = plan.half, tip = END - 1;

const spline = (pts, n = 14) => pts.flatMap((p1, i) => { const L = pts.length, p0 = pts[(i + L - 1) % L], p2 = pts[(i + 1) % L], p3 = pts[(i + 2) % L]; return Array.from({ length: n }, (_, k) => { const t = k / n; return [0, 1].map((c) => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)); }); });
function smooth(poly, sigma, gap) { // even spacing, then a light blur; sigma may depend on s
  const L = [0]; for (let i = 1; i <= poly.length; i++) { const a = poly[i - 1], b = poly[i % poly.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const n = Math.round(L.at(-1) / gap), e = []; let j = 1; for (let i = 0; i < n; i++) { const d = i * L.at(-1) / n; while (L[j] < d) j++; const t = (d - L[j - 1]) / (L[j] - L[j - 1] || 1), a = poly[j - 1], b = poly[j % poly.length]; e.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
  return e.map((p, i) => { const S = typeof sigma === 'function' ? sigma(p) : sigma, K = Math.ceil(S * 3 / gap); let x = 0, y = 0, w = 0; for (let k = -K; k <= K; k++) { const g = Math.exp(-((k * gap) ** 2) / (2 * S * S)), q = e[(i + k + n) % n]; x += q[0] * g; y += q[1] * g; w += g; } return [x / w, y / w]; });
}
const range = (a, b, d) => Array.from({ length: Math.floor((b - a) / d) + 1 }, (_, i) => a + i * d);
const right = [...range(0, tip - .5, .5).map((s) => [s, top(s)]), [tip + .2, top(tip) - .2], [tip + .2, bottom(tip) + .1], ...range(27, tip - .5, .5).reverse().map((s) => [s, bottom(s)]), ...spline([[33, bottom(33)], [27, bottom(27)], ...ARCH, ...ARCH.slice(0, -1).reverse().map(([s, h]) => [-s, h]), [-27, bottom(27)], [-33, bottom(33)]]).slice(15, 14 * (ARCH.length + 1) + 1)];
const full = [...right, ...right.slice(1, -1).reverse().map(([s, h]) => [-s, h])];
const outlineAt = (gap) => smooth(full, ([s]) => Math.abs(s) > tip - 12 ? 2.3 : Math.abs(s) < 45 ? 1.2 : 2, gap), lensAt = (gap) => smooth(spline(LENS), 2, gap);

// ---------- wrapping ----------
const level = (s) => 3.15 * (1 + at(s).z / 151); // the photos' frame leans by a hair; stand it flat on the floor
const wrap = (s, h, d) => { const p = at(s), o = d - H(s); return [p.x + p.nx * o, h - level(s), p.z + p.nz * o]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); }, sub = (a, b) => a.map((c, i) => c - b[i]);
const slope = (f, s) => (f(s + .2) - f(s - .2)) / .4;
function wrapNormal(s, h, d, n) { // exact, so reflections stay smooth: n is given for a band of even thickness
  const p = at(s), H1 = slope(H, s), k = (Math.atan2(at(s + .5).nx, at(s + .5).nz) - Math.atan2(at(s - .5).nx, at(s - .5).nz)), o = d - H(s), S = (n[0] + (n[2] - Math.abs(n[2])) * H1 + n[1] * slope(level, s)) / (1 + k * o);
  return unit([p.nz * S + p.nx * n[2], n[1], -p.nx * S + p.nz * n[2]]);
}


class Mesh { // triangles with exact normals, turned to face outwards
  pos = []; nor = [];
  tri(...v) { const P = v.map((q) => wrap(...q.p.map((c) => Math.round(c * 1e4) / 1e4))), N = v.map((q) => wrapNormal(...q.p, unit(q.n))), f = cross(sub(P[1], P[0]), sub(P[2], P[0])), o = f[0] * (N[0][0] + N[1][0] + N[2][0]) + f[1] * (N[0][1] + N[1][1] + N[2][1]) + f[2] * (N[0][2] + N[1][2] + N[2][2]) < 0 ? [0, 2, 1] : [0, 1, 2]; for (const i of o) { this.pos.push(...P[i]); this.nor.push(...N[i]); } }
  grid(rows, closed = true) { for (let j = 0; j < rows.length - 1; j++) for (let i = 0, m = rows[j].length; i < (closed ? m : m - 1); i++) { const k = (i + 1) % m, [a, b, c, d] = [rows[j][i], rows[j + 1][i], rows[j + 1][k], rows[j][k]]; this.tri(a, b, c); this.tri(a, c, d); } }
  done() { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g = mergeVertices(g, 2e-3); return { pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], idx: [...g.index.array] }; }
}
const normals = (c, sign) => { const area = c.reduce((a, p, i) => { const q = c[(i + 1) % c.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), w = Math.sign(area) * sign; return c.map((_, i) => { const a = c.at(i - 1), b = c[(i + 1) % c.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l * w, (a[0] - b[0]) / l * w]; }); };

const hole = (s, side) => side > 0 ? .42 : 1.9 + 2.6 * step(Math.abs(s), 75, 84), holeDepth = (s) => 2 * H(s) - 1.1; // the opening widens behind the lens
function frame(gap, seg, maxEdge) {
  const mesh = new Mesh(), wall = new Mesh(), lens = lensAt(gap), loops = [[outlineAt(gap), 1, (s, side) => (side > 0 ? .74 : .5) * H(s), seg], [lens, -1, hole, Math.max(1, seg >> 1)], [lens.map(([s, h]) => [-s, h]).reverse(), -1, hole, Math.max(1, seg >> 1)]];
  const inner = loops.map(([c, sign, radius, S]) => { // rounded edge: front face -> side wall -> back face
    const n = normals(c, sign), rows = []; for (const side of [1, -1]) for (let j = 0; j <= S; j++) { const a = (side > 0 ? 1 - j / S : j / S) * Math.PI / 2; rows.push(c.map((p, i) => { const r = radius(p[0], side), k = r * (1 - Math.cos(a)); const s = p[0] - n[i][0] * k; return { p: [s, p[1] - n[i][1] * k, side * (H(s) - (sign < 0 && side < 0 ? holeDepth(s) : r) * (1 - Math.sin(a)))], n: [n[i][0] * Math.cos(a), n[i][1] * Math.cos(a), side * Math.sin(a)] }; })); }
    if (sign > 0) mesh.grid(rows); else { mesh.grid(rows.slice(0, S + 1)); wall.grid(rows.slice(S)); }
    return [1, -1].map((side) => c.map((p, i) => new THREE.Vector2(p[0] - n[i][0] * radius(p[0], side), p[1] - n[i][1] * radius(p[0], side))));
  });
  [1, -1].forEach((side, f) => {
    const loop = inner.map((l) => l[f]), all = loop.flat(), pos = THREE.ShapeUtils.triangulateShape(loop[0], loop.slice(1)).flatMap((t) => t.flatMap((i) => [all[i].x, all[i].y, 0]));
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g = new TessellateModifier(maxEdge, 30).modify(g); const q = g.attributes.position.array;
    for (let i = 0; i < q.length; i += 9) mesh.tri(...[0, 3, 6].map((k) => ({ p: [q[i + k], q[i + k + 1], side * H(q[i + k])], n: [0, 0, side] })));
  });
  // nose pads: each leg of the bridge simply carries on backwards and narrows
  for (const sg of [-1, 1]) {
    const R = seg > 3 ? 18 : 6, A = seg > 3 ? 48 : 16, f = (u, a) => { // u: 0 inside the frame -> 1 at the tip
      const k = Math.sqrt(Math.max(0, 1 - Math.max(0, (u - .5) / .5) ** 2)), taper = lerp(1, .62, u) * k, c = Math.cos(a), s = Math.sin(a), e = (v, p) => Math.sign(v) * Math.abs(v) ** p, h = 14.5 - 1 * u + 7.6 * lerp(1, .8, u) * k * e(s, .85);
      return [sg * (13.1 - (h - 14) * .34 + 2.1 * taper * e(c, .9)), h, -1 - u * 9.6]; };
    const rows = range(0, R, 1).map((j) => { const u = Math.sin(j / R * Math.PI / 2) ** .9 * .9999; return range(0, A - 1, 1).map((i) => { const a = i / A * 2 * Math.PI, p = f(u, a), e = 2e-3, ta = sub(f(u, a + e), f(u, a - e)), tu = sub(f(Math.min(.9999, u + e), a), f(Math.max(0, u - e), a)); let n = unit(cross(ta, tu)); const out = [p[0] - sg * (13.1 - (p[1] - 14) * .34), p[1] - 14.5, -.001]; if (j === R) n = [0, 0, -1]; else if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map((v) => -v); return { p, n }; }); });
    mesh.grid(rows);
  }
  return [mesh.done(), wall.done()];
}
function lens() { // a thin sheet just behind the front edge of the opening
  const mesh = new Mesh(), poly = lensAt(1), c = [0, 1].map((k) => poly.reduce((a, p) => a + p[k], 0) / poly.length), R = 18;
  for (const sg of [1, -1]) mesh.grid(range(0, R, 1).map((r) => poly.map((p) => { const k = r / R * 1.01, s = sg * lerp(c[0], p[0], k); return { p: [s, lerp(c[1], p[1], k), H(s) - .4], n: [0, 0, 1] }; })));
  return mesh.done();
}
function decal(side, inner, s0, w, h0, hh, slope) { // a patch that lies on the surface; u always runs left to right for whoever looks at it
  const pos = [], nor = [], uv = [], idx = [], A = 48, B = 8, out = inner ? -1 : 1, rev = (side > 0) === inner;
  for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const u = i / A, v = j / B, s = side * (s0 + w * (rev ? 1 - u : u)), h = h0 + hh * (v - .5) + slope * (Math.abs(s) - s0 - w / 2), d = out * (H(s) + .07); pos.push(...wrap(s, h, d)); nor.push(...wrapNormal(s, h, d, [0, 0, out])); uv.push(u, v); if (i < A && j < B) { const a = i * (B + 1) + j, b = a + B + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); } }
  return { pos, nor, uv, idx };
}

const both = (f) => { const a = f(1), b = f(-1), n = a.pos.length / 3; return Object.fromEntries(Object.keys(a).map((k) => [k, k === 'idx' ? [...a.idx, ...b.idx.map((i) => i + n)] : [...a[k], ...b[k]]])); };
const [body, wall] = frame(1, 6, 5.5), parts = {
  body, wall, shade: frame(1.8, 2, 9)[0], lens: lens(),
  logo: both((s) => decal(s, false, 99.6, 10.7, 23.6, 4.3, -.12)),
  text: both((s) => decal(s, true, 162, 28.7, 10.1, 6.28, -.23)),
};
// file: JSON header (padded), then positions (int16, 1/200 mm), normals (int16), uv (uint16), indices
const head = {}, chunks = []; let off = 0; const push = (a) => { const b = Buffer.from(a.buffer), o = off; chunks.push(b); off += b.length; const p = (4 - off % 4) % 4; chunks.push(Buffer.alloc(p)); off += p; return [o, a.length]; };
for (const [k, g] of Object.entries(parts)) { const big = g.pos.length / 3 > 65535; head[k] = { big, pos: push(Int16Array.from(g.pos, (v) => Math.round(v * 200))), nor: push(Int16Array.from(g.nor, (v) => Math.round(v * 32767))), uv: g.uv && push(Uint16Array.from(g.uv, (v) => Math.round(v * 65535))), idx: push((big ? Uint32Array : Uint16Array).from(g.idx)) }; console.log(k, g.pos.length / 3, 'vertices', g.idx.length / 3, 'triangles'); }
let json = JSON.stringify(head); json = json.padEnd(Math.ceil((json.length + 4) / 4) * 4 - 4, ' '); const len = Buffer.alloc(4); len.writeUInt32LE(json.length);
fs.writeFileSync(new URL('../public/models/glasses.bin', import.meta.url), Buffer.concat([len, Buffer.from(json), ...chunks]));
