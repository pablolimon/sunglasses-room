// The sunglasses: one wrapped piece of brown acetate with brown lenses.
// The shape is built by model/build.mjs from the product photos and loaded here in millimetres, resting on y = 0.
import * as THREE from 'three';

async function load(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`glasses model: ${r.status}`);
  const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), base = 4 + n, parts = {};
  for (const [k, p] of Object.entries(head)) {
    const g = parts[k] = new THREE.BufferGeometry(), view = (T, [o, c]) => new T(b, base + o, c);
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(view(Int16Array, p.pos), (v) => v / 200), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(view(Int16Array, p.nor), 3, true));
    if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(view(Uint16Array, p.uv), 2, true));
    g.setIndex(new THREE.BufferAttribute(view(p.big ? Uint32Array : Uint16Array, p.idx), 1));
  }
  return parts;
}

function print(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = x.strokeStyle = '#fff'; draw(x);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
// the soft, rounded RSF mark, drawn as thick strokes
const logo = () => print(512, 256, (x) => {
  x.lineWidth = 47; x.lineCap = x.lineJoin = 'round'; x.setTransform(1, 0, -.1, 1, 34, 0);
  const s = (d) => x.stroke(new Path2D(d));
  s('M50 212 V62 Q50 44 70 44 H108 C164 44 164 122 108 122 H62 M112 124 L160 212');
  s('M300 72 C284 34 200 34 200 84 C200 136 302 112 302 168 C302 222 212 222 192 180');
  s('M354 206 V62 Q354 44 372 44 H446 M356 122 H432');
});
const lettering = () => print(1600, 350, (x) => {
  x.textBaseline = 'alphabetic'; const fit = (t, weight, size, y, w) => { x.font = `${weight} ${size}px "Inter Variable", Helvetica, Arial, sans-serif`; if ('letterSpacing' in x) { x.letterSpacing = '0px'; x.letterSpacing = `${(w - x.measureText(t).width) / t.length}px`; } x.fillText(t, 20, y); };
  fit('RETROSUPERFUTURE', 700, 130, 140, 1560); fit('Studio Series Cerchietto', 500, 116, 290, 1560);
});

export async function createGlasses() {
  const p = await load(new URL('models/glasses.bin', document.baseURI)), out = new THREE.Group(), g = new THREE.Group(); out.add(g);
  const acetate = new THREE.MeshPhysicalMaterial({ color: 0x40271f, roughness: .38, specularIntensity: .7, clearcoat: 1, clearcoatRoughness: .04 });
  const add = (geo, mat, order = 0, data = {}) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; Object.assign(m.userData, data); g.add(m); return m; };
  add(p.body, acetate, 0, { shade: p.shade });
  add(p.wall, new THREE.MeshStandardMaterial({ color: 0x120a08, roughness: .6, envMapIntensity: .5, side: THREE.DoubleSide }), 0, { decal: true }); // the groove around each lens
  // A tinted lens filters what is behind it (multiply), then adds its own faint reflection on top.
  add(p.lens, new THREE.MeshBasicMaterial({ color: 0x8a6151, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor }), 20, { lens: true });
  add(p.lens, new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: .03, ior: 1.45, specularIntensity: .1, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 21, { decal: true });
  const ink = (map, opt) => new THREE.MeshStandardMaterial({ alphaMap: map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...opt });
  add(p.logo, ink(logo(), { color: 0xe4ebeb, emissive: 0x7d8484, roughness: .6, side: THREE.DoubleSide }), 10, { decal: true });
  add(p.text, ink(lettering(), { color: 0x0c0706, roughness: .6, opacity: .6, side: THREE.DoubleSide }), 10, { decal: true });
  g.position.z = 70; // turn on the spot, around the middle of the band
  return out;
}
