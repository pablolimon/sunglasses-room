// The sunglasses, modelled in millimetres from the product photos.
// The front outline is traced from the straight-on shot (px -> mm), so proportions match the real frame.
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PX = 145 / 932, toMm = ([x, y, r = 14]) => [(x - 737) * PX, (415 - y) * PX, r * PX];
const mirror = (pts) => pts.map(([x, y, r]) => [-x, y, r]).reverse();

// --- traced outlines (left half, photo pixels; third value = corner radius) ---
const OUTER = [[690, 341, 20], [664, 331, 24], [590, 309, 40], [530, 300, 30], [460, 295, 30], [400, 293, 30], [352, 296, 14], [335, 305, 8], [318, 322, 7], [277, 329, 5], [271, 337, 5], [271, 431, 7], [279, 440, 7], [292, 444, 8], [305, 457, 10], [313, 474, 5], [345, 475, 3]].map(toMm);
const INNER = [[338, 440, 20], [333, 390, 25], [333, 345, 12], [340, 327, 10], [358, 321, 12], [420, 319, 30], [500, 323, 35], [570, 332, 30], [630, 345, 16], [660, 357, 10], [666, 374, 9], [665, 400, 15], [660, 440, 20], [652, 484, 3], [668, 484, 5], [677, 475, 7], [690, 440, 20], [704, 397, 14], [716, 386, 10]].map(toMm);
const LENS = [[337, 477, 8], [343, 490, 9], [362, 501, 14], [420, 516, 30], [500, 528, 35], [560, 531, 30], [612, 526, 20], [641, 515, 14], [651, 498, 10], [658, 470, 15], [665, 420, 25], [667, 385, 15], [664, 362, 10], [650, 350, 10], [600, 337, 25], [530, 326, 30], [450, 319, 35], [380, 319, 18], [348, 323, 12], [336, 335, 10], [331, 360, 14], [331, 400, 20], [333, 440, 20]].map(toMm);
// temple side profile: [distance behind the hinge, height, corner radius]
const TEMPLE = [[0, 12.6, .8], [50, 11.2, 30], [90, 9.6, 14], [107, 6.6, 9], [121, 1.4, 8], [136, -3.2, 8], [147.5, -7, 4], [145, -16.5, 6], [134, -20, 6], [122, -13.6, 8], [111, -4.6, 9], [98, -.2, 9], [60, -1.2, 25], [0, -3.4, .8]];

// Polygon with rounded corners -> dense, evenly spaced, counter-clockwise contour.
function contour(pts, step = .6) {
  const path = new THREE.Path(), n = pts.length, V = (p) => new THREE.Vector2(p[0], p[1]);
  pts.forEach((p, i) => {
    const a = V(pts[(i + n - 1) % n]), b = V(p), c = V(pts[(i + 1) % n]);
    const r1 = Math.min(p[2], a.distanceTo(b) * .499), r2 = Math.min(p[2], b.distanceTo(c) * .499);
    const s = b.clone().lerp(a, r1 / a.distanceTo(b)), e = b.clone().lerp(c, r2 / b.distanceTo(c));
    if (i) path.lineTo(s.x, s.y); else path.moveTo(s.x, s.y);
    path.quadraticCurveTo(b.x, b.y, e.x, e.y);
  });
  path.closePath(); path.arcLengthDivisions = 4000;
  const out = path.getSpacedPoints(Math.ceil(path.getLength() / step)).slice(0, -1);
  return THREE.ShapeUtils.area(out) < 0 ? out.reverse() : out;
}
const normals2d = (c) => c.map((p, i) => { const a = c.at(i - 1), b = c[(i + 1) % c.length]; return new THREE.Vector2(b.y - a.y, a.x - b.x).normalize(); });

// Move vertices through `warp` and carry the normals along.
function bend(g, warp) {
  const P = g.attributes.position, N = g.attributes.normal, V = () => new THREE.Vector3(), p = V(), n = V(), t = V(), b = V(), e = .05;
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
    t.set(Math.abs(n.x) > .7 ? 0 : 1, Math.abs(n.x) > .7 ? 1 : 0, 0).cross(n).normalize(); b.crossVectors(n, t);
    const o = warp(p.clone()), wt = warp(p.clone().addScaledVector(t, e)).sub(o), wb = warp(p.clone().addScaledVector(b, e)).sub(o);
    P.setXYZ(i, o.x, o.y, o.z); n.crossVectors(wt, wb).normalize(); N.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}
// Mirroring warps turn triangles inside out; put them back.
function flip(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  for (const A of [P, N]) for (let i = 0; i < A.length; i += 9) for (let k = 0; k < 3; k++) [A[i + 3 + k], A[i + 6 + k]] = [A[i + 6 + k], A[i + 3 + k]];
  for (let i = 0; i < N.length; i++) N[i] *= -1;
  return g;
}
function cap(pts, z, dir, maxEdge) {
  const pos = [];
  for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) for (const k of dir > 0 ? f : [f[0], f[2], f[1]]) pos.push(pts[k].x, pts[k].y, z);
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g = new TessellateModifier(maxEdge, 8).modify(g);
  const nn = new Float32Array(g.attributes.position.count * 3); for (let i = 2; i < nn.length; i += 3) nn[i] = dir;
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); return g;
}
// A polished acetate plate: flat faces, quarter-round edges, smooth normals throughout.
function plate(pts, thick, bevel, warp, maxEdge = 5) {
  const c = contour(pts), n = normals2d(c), rows = [], S = 6, h = thick / 2, m = c.length;
  for (const side of [1, -1]) for (let j = 0; j <= S; j++) { const a = (side > 0 ? 1 - j / S : j / S) * Math.PI / 2; rows.push([bevel * (1 - Math.cos(a)), side * (h - bevel * (1 - Math.sin(a))), Math.cos(a), side * Math.sin(a)]); }
  const pos = [], nor = [], R = rows.map(([ins, z, r, nz]) => c.map((p, i) => [p.x - n[i].x * ins, p.y - n[i].y * ins, z, n[i].x * r, n[i].y * r, nz]));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < m; i++) { const k = (i + 1) % m; for (const v of [R[j][i], R[j + 1][i], R[j + 1][k], R[j][i], R[j + 1][k], R[j][k]]) { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); } }
  const side = new THREE.BufferGeometry(); side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); side.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const inset = c.map((p, i) => new THREE.Vector2(p.x - n[i].x * bevel, p.y - n[i].y * bevel));
  return bend(mergeGeometries([side, cap(inset, h, 1, maxEdge), cap(inset, -h, -1, maxEdge)]), warp);
}

const wrap = (p) => { p.z -= p.x * p.x / 560; return p; }; // gentle face curve
const HINGE_Z = -72.5 * 72.5 / 560 - 2.6;

function textMaterial(text, { w, h, size, spacing = 0 }, gold) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textBaseline = 'middle';
  x.font = `500 ${size}px "Inter Variable", Helvetica, Arial, sans-serif`; if ('letterSpacing' in x) x.letterSpacing = `${spacing}px`;
  x.fillText(text, 4, h / 2);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  const m = gold.clone(); m.emissive.set(0x6b4a1e); Object.assign(m, { alphaMap: t, transparent: true, depthWrite: false, side: THREE.DoubleSide }); return m;
}

export function createGlasses() {
  const g = new THREE.Group();
  const acetate = new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: .3, specularIntensity: .35, clearcoat: .9, clearcoatRoughness: .03, envMapIntensity: .6 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf3cd92, metalness: 1, roughness: .26, envMapIntensity: 1.15 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x160d08, roughness: .03, ior: 1.6, transparent: true, opacity: .91, envMapIntensity: .6, side: THREE.DoubleSide, depthWrite: false });
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.userData.lens = mat === lensMat; g.add(m); return m; };

  // front: one continuous piece of acetate, open along the bottom of each lens
  const half = [...OUTER, ...INNER];
  add(plate([...half, ...mirror(half)], 4.4, .75, wrap), acetate);

  for (const s of [-1, 1]) {
    const c = contour(s < 0 ? LENS : mirror(LENS), .8), n = normals2d(c);
    // gold rim: a flattened wire around the whole lens, exposed along the bottom
    const pos = [], nor = [], idx = [], K = 12;
    c.forEach((p, i) => {
      for (let k = 0; k < K; k++) {
        const a = k / K * 2 * Math.PI, u = Math.cos(a), v = Math.sin(a), l = Math.hypot(u * 2, v), j = (i + 1) % c.length, q = (k + 1) % K;
        pos.push(p.x + n[i].x * u * .5, p.y + n[i].y * u * .5, .75 + v); nor.push(n[i].x * u * 2 / l, n[i].y * u * 2 / l, v / l);
        idx.push(i * K + k, j * K + k, j * K + q, i * K + k, j * K + q, i * K + q);
      }
    });
    const rim = new THREE.BufferGeometry(); rim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rim.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); rim.setIndex(idx);
    add(bend(rim, wrap), gold);
    add(bend(cap(c, .7, 1, 5), wrap), lensMat).renderOrder = 20;

    // nose pad, moulded into the back of the bridge
    const pad = new THREE.SphereGeometry(1, 32, 20); pad.scale(1.5, 5.4, 3.4); pad.rotateZ(s * .3); pad.rotateY(s * .45); pad.translate(s * 10.9, -3.6, -3.2); add(pad, acetate);

    // temple: drawn in (distance back, height), then stood up behind the hinge with a slight inward sweep
    const warp = (p) => new THREE.Vector3(s * (69.9 - 6.5 * (p.x / 145) ** 2 + p.z), p.y, HINGE_Z - 1 - p.x), fix = (geo) => s < 0 ? flip(geo) : geo;
    add(fix(plate(TEMPLE, 4, .7, warp, 6)), acetate);
    add(fix(plate([[-1, 12.9, .6], [0, 12.9, .6], [0, -3.7, .6], [-1, -3.7, .6]], 4.5, .2, warp, 6)), gold);
    const barrel = new THREE.CylinderGeometry(1.1, 1.1, 5, 20); barrel.translate(s * 66.6, 4.6, HINGE_Z - .4); add(barrel, gold);

    // foil lettering; `dir` makes it read left-to-right from whichever side it faces
    const decal = (text, o, mmH, at, inner) => {
      const W = mmH * o.w / o.h, dir = inner ? -s : s, pl = new THREE.PlaneGeometry(W, mmH, 40, 1), P = pl.attributes.position;
      for (let i = 0; i < P.count; i++) { const d = at + W / 2 + dir * P.getX(i), v = warp(new THREE.Vector3(d, P.getY(i) + 4.4 - d * .004, inner ? -2.04 : 2.04)); P.setXYZ(i, v.x, v.y, v.z); }
      pl.computeVertexNormals(); const m = add(pl, textMaterial(text, o, gold)); m.userData.decal = true; m.renderOrder = 10;
    };
    decal('RSF', { w: 300, h: 100, size: 84, spacing: 16 }, 3.6, 9, false);
    if (s < 0) {
      decal('RETROSUPERFUTURE', { w: 1120, h: 100, size: 84, spacing: 14 }, 3.4, 18, true);
      decal('Designed in Milano Italy', { w: 1000, h: 100, size: 80 }, 2.9, 62, true);
    }
  }
  // Rest it on the surface: both rims and both temple tips touch y = 0.
  const rimY = (415 - 531) * PX - .5, tipY = -19.9; g.rotation.x = Math.atan2(tipY - rimY, 137 - HINGE_Z);
  g.position.set(0, -rimY + .15, 52); // pivot near the middle of the object, so it turns on the spot
  const out = new THREE.Group(); out.add(g); return out;
}
