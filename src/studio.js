import * as THREE from 'three';

// Reflections: the photo studio. A white table and backdrop, a crisp softbox overhead, and a dark room behind the camera,
// which is what makes the gloss read: deep blacks next to sharp highlights.
export function studio(renderer, coarse) {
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
  const p = new THREE.PMREMGenerator(renderer); const out = p.fromEquirectangular(t).texture; p.dispose(); t.dispose(); return out;
}
