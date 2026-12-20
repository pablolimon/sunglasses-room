// The last step: puts the rendered glasses into the camera picture the way a lens would have seen them.
// Hair falls over them, edges are as soft as the camera's, fast movement blurs them along with the face, and they carry the same grain.
import * as THREE from 'three';

export class Composite {
  constructor(picture, hair) {
    const depth = new THREE.DepthTexture(4, 4); depth.type = THREE.UnsignedIntType; this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: depth, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.u = { scene: this.target.texture, depth, picture, hair: hair.texture, box: hair.box, crop: new THREE.Vector2(1, 1), pixel: new THREE.Vector2(), move: new THREE.Vector2(), area: new THREE.Vector4(0, 0, 1, 1), toHead: new THREE.Matrix4(), unproject: new THREE.Matrix4(), time: 0, on: 1, earZ: -80, blur: 3, cover: new THREE.Vector2(), mm: new THREE.Vector2(), hairColour: hair.colour, skinColour: hair.skin };
    this.u = Object.fromEntries(Object.entries(this.u).map(([k, value]) => [k, { value }])); this.scene = new THREE.Scene(); this.camera = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: `
      varying vec2 v; uniform sampler2D scene, depth, picture, hair; uniform vec4 box, area; uniform vec2 crop, pixel, move; uniform mat4 toHead, unproject; uniform float time, on, earZ, blur; uniform vec2 cover, mm; uniform vec3 hairColour, skinColour;
      vec2 pic(vec2 p) { return .5 + (p - .5) * crop * vec2(-1., 1.); }
      vec3 enc(vec3 c) { c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      float strands(vec2 p, float need, float picky) { // hair mask, sharpened by the picture itself: a neighbour counts when its colour is alike
        vec2 q = pic(p), s = pixel * crop * 1.6; vec3 c = texture2D(picture, q).rgb; float a = 0., w = 0.;
        for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { vec2 o = q + vec2(i, j) * s; vec3 d = texture2D(picture, o).rgb - c; float k = exp(-dot(d, d) * 90. - float(i * i + j * j) * .12); vec2 h = (vec2(o.x, 1. - o.y) - box.xy) / box.zw; a += k * texture2D(hair, h).r; w += k; }
        vec3 way = hairColour - skinColour; float apart = dot(way, way), t = dot(c - skinColour, way) / max(apart, .0001), hairy = mix(1., smoothstep(.45, .75, t), smoothstep(.02, .08, apart)); // skin showing between the curls is not hair
        return smoothstep(need, need + .25, a / w) * mix(1., hairy, picky);
      }
      vec3 place(vec2 p) { vec4 e = unproject * vec4(vec3(p, min(texture2D(depth, p).r, .9995)) * 2. - 1., 1.); return (toHead * vec4(e.xyz / e.w, 1.)).xyz; } // on the head, in mm
      float over(vec3 h) { // where hair lies in front: a fringe above the eyes, but not at the corners, which sit on top of the hair beside the temples; along the temples only when the hair is long
        return max(smoothstep(0., 14., h.y) * smoothstep(-58., -24., h.z) * (1. - smoothstep(44., 60., abs(h.x))), smoothstep(-34., -62., h.z) * (h.x < 0. ? cover.x : cover.y));
      }
      float contact(vec2 p) { // the soft dark line where the frame sits close to the skin; read from blurred copies, so it is smooth
        float a = 0.; for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.) * 7., t = float(i) * 2.39996; a += smoothstep(.25, 1., textureLod(scene, p + (vec2(cos(t), sin(t)) * r + vec2(0., 2.5)) * mm, blur).a); } return a / 12.;
      }
      void main() {
        vec3 base = texture2D(picture, pic(v)).rgb; gl_FragColor = vec4(base, 1.); if (on < .5 || v.x < area.x || v.y < area.y || v.x > area.z || v.y > area.w) return;
        vec3 sum = vec3(0.); float w = 0., much = 0.; bool still = length(move / pixel) < 1.5;
        for (int m = -1; m <= 1; m++) { if (still && m != 0) continue; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { float k = exp(-float(i * i + j * j) * .8); vec2 p = v + move * float(m) * .4 + vec2(i, j) * pixel; vec3 c = enc(textureLod(scene, p, 0.).rgb), d = abs(c - texture2D(picture, pic(p)).rgb); sum += k * c; much += k * smoothstep(.004, .03, max(d.r, max(d.g, d.b))); w += k; } }
        sum /= w; much /= w; float solid = smoothstep(.3, .9, textureLod(scene, v, 0.).a), z = texture2D(depth, v).r; if (much < .004 && z > .99999) return;
        float dark = z < .99999 && solid < .99 ? contact(v) : 0.; if (much < .004 && dark < .01) return; // most of the picture ends here
        vec3 at = place(v); if (much > .004 && much < .98) for (int i = 0; i < 16; i++) { float t = float(i) * .7854; vec2 o = v + vec2(cos(t), sin(t)) * pixel * (i < 8 ? 1.2 : 2.4); if (texture2D(depth, o).r > .99999) continue; vec3 q = place(o); if (z > .99999 || q.z > at.z) { at = q; z = min(z, .999); } } // along the outline, go by the frame and not by what lies behind it
        float f = over(at), hair = dark > .01 || f > .01 ? strands(v, .4, 1.) : 0.; vec3 shade = mix(vec3(1.), vec3(.6, .49, .45), dark * (1. - hair)); base *= shade; sum *= mix(shade, vec3(1.), solid); gl_FragColor.rgb = base; if (much < .004) return;
        float end = earZ - (at.y + 2.) * .4, near = 1. - smoothstep(end, end + 16., at.z); float frame = smoothstep(.02, .2, textureLod(scene, v, 0.).a); if (z > .99999) frame = 0.; near *= frame; // this is about the temples only, never about a lens or what is seen through it
        float front = max(f, near), veil = front > .01 ? strands(v, 1.05 - .65 * front, 1. - near) : 0.; float hidden = veil; // ears lean back and cover the rest of the temple; the hair above them falls over its end
        sum *= mix(1., .5 + .5 * smoothstep(end, end + 22., at.z), solid); // and shade the part just before it
        float grain = fract(sin(dot(floor(gl_FragCoord.xy * .7) + time, vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor.rgb = mix(base, sum + grain * .018, min(1., much * 1.6) * (1. - hidden));
      }` })); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  render(renderer, scene, camera, { crop, pixel, move, area, head, on, time, earZ, long, mm }) {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()), u = this.u; if (this.target.width !== s.x || this.target.height !== s.y) this.target.setSize(s.x, s.y);
    u.crop.value.copy(crop); u.pixel.value.copy(pixel); u.move.value.copy(move); u.area.value.copy(area); u.on.value = +on; u.earZ.value = earZ; u.cover.value.copy(long); u.mm.value.copy(mm); u.blur.value = Math.max(0, Math.log2(mm.y * s.y * 2.6)); u.time.value = time % 61;
    renderer.setRenderTarget(this.target); renderer.render(scene, camera); renderer.setRenderTarget(null);
    u.toHead.value.copy(head.matrixWorld).invert(); u.unproject.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); renderer.render(this.scene, this.camera);
  }
  dispose() { this.target.depthTexture.dispose(); this.target.dispose(); this.quad.geometry.dispose(); this.quad.material.dispose(); }
}
