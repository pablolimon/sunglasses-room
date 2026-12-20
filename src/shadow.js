// The shadow. The glasses are flattened onto the floor once per point on a large light, and the results are averaged,
// so it is crisp where the frame touches the floor and soft further away. Light through the lenses is kept apart, so it can stay tinted.
// Totals: red = main light blocked by the frame, green = sky light blocked, blue = main light passing through a lens.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

const PASS = [[0, [1, 0, 0, 0], [0, 0, 1, 0]], [1, [0, 1, 0, 0], [0, .5, 0, 0]], [3, [0, 0, 0, 1], [0, 0, 0, .5]]]; // [light, frame writes, lens writes]

export class FloorShadow {
  constructor(renderer, object, { size, light, spread = .2, pixels = 1536, perFrame = 64, total = 512 }) {
    Object.assign(this, { renderer, perFrame, total, n: 0, yaw: NaN, scale: NaN });
    const rt = (type) => new THREE.WebGLRenderTarget(pixels, pixels, { type, depthBuffer: false, samples: 0 });
    this.one = rt(THREE.UnsignedByteType); this.sum = rt(THREE.HalfFloatType);
    const flat = (cover) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { slope: this.slope ??= { value: new THREE.Vector2() }, ch: cover },
      vertexShader: `uniform vec2 slope; void main(){ vec3 w = (modelMatrix*vec4(position,1.)).xyz; vec2 p = w.xz - slope*max(w.y,0.); gl_Position = vec4(p.x, -p.y, 0., ${(size / 2).toFixed(4)}); }`,
      fragmentShader: `uniform vec4 ch; void main(){ gl_FragColor = ch; }`,
    });
    this.solidTo = { value: new THREE.Vector4() }; this.glassTo = { value: new THREE.Vector4() }; const solid = flat(this.solidTo), glass = flat(this.glassTo);
    this.scene = new THREE.Scene(); this.spin = new THREE.Group(); this.scene.add(this.spin); 
    // one light-weight mesh per material: positions only, shared corners merged
    object.updateMatrixWorld(true); const inv = object.matrixWorld.clone().invert(), parts = [[], []]; this.copy = new THREE.Group(); this.spin.add(this.copy);
    object.traverse((o) => { if (!o.isMesh || o.userData.decal) return; const from = o.userData.shade ?? o.geometry; const g = new THREE.BufferGeometry(); g.setAttribute('position', from.attributes.position.clone()); if (from.index) g.setIndex(from.index); parts[+!!o.userData.lens].push((g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); });
    parts.forEach((p, i) => { const m = new THREE.Mesh(mergeVertices(mergeGeometries(p), .05), i ? glass : solid); m.frustumCulled = false; this.copy.add(m); });
    // light samples: a disc for the main light, the whole sky for the fill
    this.samples = Array.from({ length: total }, (_, i) => {
      const k = i % 2 === 1, j = (k ? i >> 1 : i >> 2) + 1, a = halton(j, 2), b = halton(j, 3) * 2 * Math.PI;
      if (k) { const r = Math.sqrt(a) * .84, y = Math.sqrt(1 - r * r); return { s: [r * Math.cos(b) / y, r * Math.sin(b) / y] }; }
      const r = Math.sqrt(a) * spread; return { s: [light.x / light.y + r * Math.cos(b), light.z / light.y + r * Math.sin(b) * 1.1] };
    });
    this.add = new THREE.ShaderMaterial({ depthTest: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { t: { value: this.one.texture } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ vec4 s = texture2D(t,u); gl_FragColor = vec4(s.r,s.g+s.a,s.b*(1.-s.r),1.); }' });
    this.quad = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.add); q.frustumCulled = false; this.quad.add(q); this.cam = new THREE.Camera();

    this.texture = this.sum.texture; this.count = new THREE.Vector2(1, 1);
  }
  update(yaw, scale) { // restart when the product turns; otherwise keep refining until it is clean
    const moved = Math.abs(yaw - this.yaw) > 4e-4 || scale !== this.scale; if (!moved && this.n >= this.total) return;
    const r = this.renderer, auto = r.autoClear, old = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(); r.autoClear = false; r.setClearColor(0, 0);
    if (moved) { this.yaw = yaw; this.scale = scale; this.n = 0; this.count.set(0, 0); this.spin.rotation.y = yaw; this.copy.scale.setScalar(scale); r.setRenderTarget(this.sum); r.clear(); }
    for (let i = 0; i < this.perFrame && this.n + 4 <= this.total; i += 4) { // three lights per pass: one main, two sky
      r.setRenderTarget(this.one); r.clear(); const at = this.n; this.n += 4;
      for (const [k, solid, glass] of PASS) { this.slope.value.fromArray(this.samples[at + k].s); this.solidTo.value.fromArray(solid); this.glassTo.value.fromArray(glass); r.render(this.scene, this.cam); }
      r.setRenderTarget(this.sum); r.render(this.quad, this.cam); this.count.x += 1; this.count.y += 2;
    }
    r.setRenderTarget(null); r.autoClear = auto; r.setClearColor(old, alpha);
  }
}
