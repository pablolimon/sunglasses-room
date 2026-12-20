// The live camera as a mirror, with the glasses on the real face. Units are millimetres.
import * as THREE from 'three';
import { FOCAL } from './face-capture.js';
import { headField, headMesh } from './head-builder.js';
import { Composite } from './composite.js';
import { HeadPose } from './pose.js';
import { RoomLight } from './room-light.js';

export class MirrorView {
  constructor(renderer, frame, model, hair) { // frame: the exact picture the face was found in, so glasses and face can never be a frame apart
    Object.assign(this, { renderer, picture: frame, model, hair }); const s = this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(40, 1, 60, 4000);
    this.texture = new THREE.CanvasTexture(frame); this.texture.colorSpace = THREE.NoColorSpace; this.texture.generateMipmaps = false; this.texture.minFilter = THREE.LinearFilter;
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.texture }, crop: { value: new THREE.Vector2(1, 1) } }, vertexShader: 'varying vec2 u; uniform vec2 crop; void main(){ u = .5+(uv-.5)*crop*vec2(-1.,1.); gl_Position = vec4(position.xy,1.,1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ vec3 c = texture2D(t,u).rgb; gl_FragColor = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), 0.); }' })); this.back.frustumCulled = false; this.back.renderOrder = -10;
    this.flip = new THREE.Group(); this.flip.scale.x = -1; this.head = new THREE.Group(); this.inner = new THREE.Group(); this.flip.add(this.head); this.head.add(this.inner); this.head.visible = false;
    this.hider = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false })); this.hider.renderOrder = -5; // unseen head: hides the temples
    this.skin = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShadowMaterial({ opacity: .34, color: 0x2a120a, depthWrite: false })); this.skin.renderOrder = -4; this.skin.receiveShadow = true; // the shadow the frame leaves on the face
    this.skin.material.onBeforeCompile = (s) => { // close to the frame only, and fading before the edge of the face
      s.uniforms.mid = this.mid = { value: new THREE.Vector3() }; s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 at; uniform vec3 mid; void main() { at = position - mid;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 at; void main() {').replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= smoothstep(-52., -14., at.y) * (1. - smoothstep(60., 74., abs(at.x)));'); if (this.pose) this.mid.value.copy(this.pose.origin); };
    this.inner.add(this.hider, this.skin); for (const m of [this.hider, this.skin]) m.frustumCulled = false;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(512, 512); this.sun.shadow.radius = 14; this.sun.shadow.blurSamples = 20; this.sun.shadow.bias = -.002; Object.assign(this.sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 50, far: 700 });
    s.add(this.back, this.flip, this.sun, this.sun.target); this.light = new RoomLight(renderer, model); this.out = new Composite(this.texture, hair); this.area = new THREE.Vector4(0, 0, 1, 1); this.cut = new THREE.Plane(); renderer.localClippingEnabled = true; this.was = null; this.move = new THREE.Vector2();
  }
  wear(fit, { points }) { // rest the glasses on this face
    const { faces } = this.model, head = headField(points, faces); this.fit = fit; fit.head = head; fit.solve(head, points); this.hider.geometry.dispose(); this.hider.geometry = headMesh(head); this.inner.add(fit.group);
    const g = this.skin.geometry; g.dispose(); this.skin.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)).setIndex(faces.flat()); this.skin.geometry.computeVertexNormals();
    this.pose = new HeadPose(points, FOCAL(this.picture.width / this.picture.height)); this.inner.position.copy(this.pose.origin).negate(); this.mid?.value.copy(this.pose.origin); this.earZ = (points[234][2] + points[454][2]) / 2 - this.pose.origin.z - 20; // where the ear begins to cover the temple
    fit.inner.children[0].material.color.setHex(0x3c2017); // the same chocolate brown, as it reads in a room instead of under studio lights
    fit.inner.children.forEach((m, i) => { m.castShadow = i === 0; if (!m.userData.lens) { m.material.clippingPlanes = [this.cut]; if (!m.material.alphaMap && m.material.blending === THREE.NormalBlending) { m.material.transparent = true; m.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#if NUM_CLIPPING_PLANES > 0\ngl_FragColor.a *= smoothstep(0., 9., clippingPlanes[0].w - dot(vClipPosition, clippingPlanes[0].xyz));\n#endif'); }; m.material.needsUpdate = true; } } m.material.shadowSide = THREE.DoubleSide; const ink = m.material.alphaMap; if (ink) { ink.wrapS = THREE.RepeatWrapping; ink.repeat.x = -1; ink.offset.x = 1; ink.needsUpdate = true; } }); // a mirror would show the brand name backwards
  }
  track(result, now) { // now in seconds
    this.texture.needsUpdate = true; const lm = result?.faceLandmarks[0], m = result?.facialTransformationMatrixes?.[0]; if (!lm || !m) return;
    this.pose.update(lm, new THREE.Matrix4().fromArray(m.data), this.picture.width / this.picture.height, now); this.head.position.copy(this.pose.position); this.head.quaternion.copy(this.pose.turn);
    if (!this.bare) this.hair.update(this.picture, lm, now * 1000);
    if (this.light.read(this.picture, lm, this.pose.turn, now)) for (const o of this.fit.inner.children) if ('envMap' in o.material && !o.userData.lens && o.material.envMap !== this.light.texture) { o.material.envMap = this.light.texture; o.material.needsUpdate = true; }
    const p = this.sun.target.position.copy(this.pose.position); p.x *= -1; this.sun.position.copy(this.light.direction); this.sun.position.y = Math.max(.45, this.sun.position.y); this.sun.position.z = Math.max(.5, this.sun.position.z); this.sun.position.normalize().multiplyScalar(350).add(p);
    this.sun.intensity = this.light.strength * .5; this.sun.color.copy(this.light.colour);
  }
  frame(now, aspect) {
    this.head.visible = !this.bare && !!this.pose && now - this.pose.seen < .3; const va = this.picture.width / this.picture.height, wide = aspect > va, c = this.camera; // fill the view like a full-bleed photo
    this.back.material.uniforms.crop.value.set(wide ? 1 : aspect / va, wide ? va / aspect : 1);
    c.aspect = aspect; c.fov = 2 * Math.atan(.5 / FOCAL(va) * (wide ? va / aspect : 1)) * 180 / Math.PI; c.updateProjectionMatrix(); this.scene.updateMatrixWorld(); c.updateMatrixWorld();
    this.cut.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, .4, 1).normalize(), new THREE.Vector3(0, -2, this.earZ - 5)).applyMatrix4(this.head.matrixWorld); // the temples end behind the ears
    const crop = this.back.material.uniforms.crop.value, v = new THREE.Vector3(), spot = v.set(0, 0, 0).applyMatrix4(this.head.matrixWorld).project(c).clone(), new2 = new THREE.Vector2(spot.x / 2, spot.y / 2);
    if (this.was && now > this.was.now) this.move.copy(new2).sub(this.was.p).multiplyScalar(Math.min(1, .012 / (now - this.was.now))).clampLength(0, .03); else if (!this.was) this.move.set(0, 0); this.was = this.head.visible ? { p: new2, now } : null; // a shutter of about 12 ms
    const a = this.area.set(1, 1, 0, 0); for (const x of [-95, 95]) for (const y of [-60, 45]) for (const z of [-170, 25]) { v.set(x, y, z).applyMatrix4(this.head.matrixWorld).project(c); a.x = Math.min(a.x, v.x / 2 + .5); a.y = Math.min(a.y, v.y / 2 + .5); a.z = Math.max(a.z, v.x / 2 + .5); a.w = Math.max(a.w, v.y / 2 + .5); } // only this part of the picture needs work
    this.out.render(this.renderer, this.scene, c, { crop, pixel: new THREE.Vector2(.85 / this.picture.width / crop.x, .85 / this.picture.height / crop.y), move: this.move, area: a, earZ: this.earZ, long: this.hair.long, mm: new THREE.Vector2(FOCAL(va) / crop.y / Math.max(100, -this.head.position.z) / aspect, FOCAL(va) / crop.y / Math.max(100, -this.head.position.z)), head: this.head, on: this.head.visible, time: now * 30 | 0 });
  }
  zoom(aspect) { return 1 / Math.min(1, this.picture.width / this.picture.height / aspect); } // picture heights -> view heights
  dispose() { this.light.dispose(); this.out.dispose(); this.texture.dispose(); this.sun.shadow.map?.dispose(); for (const m of [this.back, this.hider, this.skin]) { m.geometry.dispose(); m.material.dispose(); } this.scene.clear(); }
}
