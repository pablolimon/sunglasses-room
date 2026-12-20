// Puts the glasses on the head at their true size: eyes behind the lenses, pads touching the nose, temples on the ears.
import * as THREE from 'three';
export const FIT = { // all estimates
  width: 143,          // real width of the front, mm, as listed in the shop
  eyeLevel: 26,        // height on the frame, mm from its lowest point, that sits in front of the pupils
  earTop: 21,          // where the temple rests, mm above the cheek landmark beside the ear
  maxTilt: 9, maxFlex: 32, gap: .25, // degrees; how far one temple may open at its tip, mm; air between temple and skin, mm
  press: 3.5, air: 1.5, maxLift: 9, // how far the nose pads settle into the scanned nose; air between rims and face; how far the temples may bend up to reach the ears, mm
};
const bend = (z) => Math.max(0, (-z - 14) / 90) ** 1.2, slope = (z) => z < -14 ? -1.2 / 90 * Math.max(1e-6, (-z - 14) / 90) ** .2 : 0;

// The edge of the lens is cut in tiny steps. From the side it stands clear of the frame, so it has to be a clean curve.
function smoothRim(g, pos) {
  const ids = new Map(), id = [], P = []; for (let i = 0; i < pos.length; i += 3) { const k = [0, 1, 2].map((j) => Math.round(pos[i + j] * 200)).join(); if (!ids.has(k)) { ids.set(k, P.length); P.push([pos[i], pos[i + 1], pos[i + 2]]); } id.push(ids.get(k)); }
  const ix = g.index?.array ?? id.map((_, i) => i), edges = new Map(); for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = id[ix[i + k]], b = id[ix[i + (k + 1) % 3]], key = a < b ? `${a},${b}` : `${b},${a}`; edges.set(key, (edges.get(key) ?? 0) + 1); }
  const next = new Map(); for (const [k, n] of edges) if (n === 1) { const [a, b] = k.split(',').map(Number); for (const [u, v] of [[a, b], [b, a]]) next.set(u, [...(next.get(u) ?? []), v]); }
  const rim = [...next].filter(([, n]) => n.length === 2); for (let pass = 0; pass < 60; pass++) { const q = rim.map(([i, [a, b]]) => [0, 1, 2].map((k) => P[i][k] * .5 + (P[a][k] + P[b][k]) * .25)); rim.forEach(([i], n) => { P[i] = q[n]; }); }
  const mid = [-1, 1].map((s) => { const l = P.filter((p) => p[0] * s > 0); return [0, 1, 2].map((k) => l.reduce((a, p) => a + p[k], 0) / l.length); });
  for (const i of next.keys()) { const c = mid[P[i][0] > 0 ? 1 : 0], d = P[i].map((v, k) => v - c[k]), l = Math.hypot(...d); P[i] = P[i].map((v, k) => v + d[k] / l * .8); } // and reach into the groove, so no light slips past
  for (let i = 0; i < id.length; i++) if (next.has(id[i])) pos.set(P[id[i]], i * 3); return rim.length;
}

export class GlassesFit {
  constructor(glasses) { // geometry in millimetres: z = 0 at the bridge, temples towards -z
    this.group = new THREE.Group(); this.inner = glasses.children[0]; this.inner.position.set(0, 0, 0); this.group.add(this.inner);
    const w = new THREE.Box3().setFromBufferAttribute(this.inner.children[0].geometry.attributes.position), k = FIT.width / (w.max.x - w.min.x);
    this.geos = [...new Set(this.inner.children.map((m) => m.geometry))].map((g) => { const pos = Float32Array.from(g.attributes.position.array, (v) => v * k), n = g.attributes.normal, nor = new Float32Array(pos.length); for (let i = 0; i < n.count; i++) { nor[i * 3] = n.getX(i); nor[i * 3 + 1] = n.getY(i); nor[i * 3 + 2] = n.getZ(i); } g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(), 3)); return { g, pos, nor }; });
    
    const lens = this.inner.children.find((m) => m.userData.lens).geometry; smoothRim(lens, this.geos.find((e) => e.g === lens).pos);
    const tint = this.inner.children.find((m) => m.userData.lens), old = tint.material; // solid glass: deeper colour and a dark edge where it is seen at an angle
    tint.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { tint: { value: old.color } },
      vertexShader: 'varying vec3 n, e; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 n, e; uniform vec3 tint; void main() { float c = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(pow(tint, vec3(1. / sqrt(1. - (1. - c * c) / 2.25))) * mix(.22, 1., smoothstep(.02, .42, c)), 1.); }' }); old.dispose();
    for (const m of this.inner.children) if (m.material.blending === THREE.AdditiveBlending) Object.assign(m.material, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // a reflection is light, not frame: alpha marks the frame only
    const p = this.geos[0].pos; this.front = []; this.arms = []; for (let i = 0; i < p.length; i += 15) { const q = [p[i], p[i + 1], p[i + 2]]; if (Math.abs(q[0]) < 42) { if (q[2] > -30) this.front.push(q); } else this.arms.push(q); }
    for (const m of this.inner.children) { m.frustumCulled = false; }
  }
  // where a point of the frame ends up on the head
  place(q, flex, out) { const s = q[0] < 0 ? 0 : 1, x = q[0] + (s ? 1 : -1) * flex[s] * bend(q[2]); return out.set(x, q[1] - FIT.eyeLevel + this.lift * bend(q[2]), q[2]).applyMatrix4(this.m); }

  solve(head, points) {
    const avg = (ids, k) => ids.reduce((a, i) => a + points[i][k], 0) / ids.length, eyes = [33, 133, 362, 263], v = new THREE.Vector3();
    const eye = { x: avg([168, 6], 0), y: avg(eyes, 1) }, roll = Math.atan2(points[263][1] - points[33][1], points[263][0] - points[33][0]);
    const earY = avg([234, 454], 1) + FIT.earTop, earZ = avg([234, 454], 2) - 18 * head.S[2], e = new THREE.Euler(), o = new THREE.Vector3(eye.x, eye.y, 120), none = [0, 0];
    const low = (z) => { let y = 1e9; for (const q of this.arms) if (Math.abs(q[2] - z) < 5) y = Math.min(y, q[1]); return y - FIT.eyeLevel; };
    let tilt = 0; this.lift = 0; this.m = new THREE.Matrix4();
    const clear = (pts, flex, side) => { let d = 1e9; for (const q of pts) { if (side !== undefined && (q[0] > 0) !== !!side) continue; this.place(q, flex, v); const pad = side === undefined && Math.abs(q[0]) < 17 && q[1] < 24; d = Math.min(d, head.field(v.x, v.y, v.z) - (side !== undefined ? FIT.gap : pad ? -FIT.press : FIT.air)); if (d < 0) break; } return d >= 0; };
    for (let n = 0; n < 4; n++) {
      e.set(tilt, 0, roll); let a = points[168][2] - 15, b = points[168][2] + 45; // slide back until something touches the skin
      for (let k = 0; k < 14; k++) { o.z = (a + b) / 2; this.m.makeRotationFromEuler(e).setPosition(o); clear(this.front, none) ? b = o.z : a = o.z; } o.z = b;
      const back = o.z - earZ, rise = earY - eye.y - low(-back); tilt = THREE.MathUtils.clamp(Math.atan2(rise, back), 0, FIT.maxTilt * Math.PI / 180); this.lift = THREE.MathUtils.clamp((rise - back * Math.tan(tilt)) / bend(-back), 0, FIT.maxLift);
    }
    this.m.makeRotationFromEuler(e).setPosition(o);
    this.flex = [0, 1].map((s) => { let a = 0, b = FIT.maxFlex; if (clear(this.arms, none, s)) return 0; for (let k = 0; k < 10; k++) { const c = (a + b) / 2; clear(this.arms, [c, c], s) ? b = c : a = c; } return b; });
    this.flex.fill((this.flex[0] + this.flex[1]) / 2); // a real pair opens evenly
    this.group.matrixAutoUpdate = false; this.group.matrix.copy(this.m).multiply(new THREE.Matrix4().makeTranslation(0, -FIT.eyeLevel, 0)); this.group.matrixWorldNeedsUpdate = true; this.bendGeometry();
  }
  bendGeometry() { // one piece without hinges: the temples spring open, the length stays the same
    for (const { g, pos, nor } of this.geos) { const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < pos.length; i += 3) { const s = pos[i] < 0 ? -1 : 1, f = this.flex[s > 0 ? 1 : 0], z = pos[i + 2]; P[i] = pos[i] + s * f * bend(z); P[i + 1] = pos[i + 1] + this.lift * bend(z); const nz = nor[i + 2] - s * f * slope(z) * nor[i] - this.lift * slope(z) * nor[i + 1], l = Math.hypot(nor[i], nor[i + 1], nz) || 1; N[i] = nor[i] / l; N[i + 1] = nor[i + 1] / l; N[i + 2] = nz / l; }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); }
  }
  dispose() { for (const { g } of this.geos) g.dispose(); for (const m of this.inner.children) { m.material.alphaMap?.dispose(); m.material.dispose(); } }
}
