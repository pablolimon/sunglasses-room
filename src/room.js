// A plain white room. Its open side is exactly the screen, so the walls begin at the edges of the display.
// Shading is worked out per pixel: one soft ceiling light, darkening into the corners, and the product's shadow.
import * as THREE from 'three';
export function createRoom(shadow, shadowSize) {
  const uniforms = { size: { value: new THREE.Vector3(1, 1, 1) }, product: { value: new THREE.Vector3() }, t: { value: shadow.texture }, n: { value: shadow.count } };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms,
    vertexShader: 'uniform vec3 size; varying vec3 p, nrm; void main(){ p = position*size; nrm = -normal; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 p, nrm; uniform vec3 size, product; uniform sampler2D t; uniform vec2 n;
      float noise(vec2 c){ return fract(52.9829189*fract(dot(c,vec2(.06711056,.00583715)))); }
      float corner(float d){ return 1.-.055*exp(-d/.06)-.06*exp(-d/.45); }
      void main(){
        vec3 h = size*.5, d0 = p+h, d1 = h-p; float ao = 1.;
        if (abs(nrm.x)<.5) ao *= corner(d0.x)*corner(d1.x);
        if (abs(nrm.y)<.5) ao *= corner(d0.y)*corner(d1.y);
        if (abs(nrm.z)<.5) ao *= corner(d0.z);
        vec3 lamp = vec3(-.35*h.x, h.y*1.15, -.1*h.z), l = lamp-p; float r2 = dot(l,l), lit = max(0.,dot(nrm,l)/sqrt(r2))*(h.y*h.y*4.)/(r2+h.y*h.y);
        float v = .925+.075*min(1.,lit*.62); if (nrm.y<-.5) v = .965; if (nrm.y>.5) v += .02;
        vec3 c = vec3(v)*ao*vec3(1.,1.,.995);
        if (nrm.y>.5) {
          vec2 q = p.xz-product.xz, u = vec2(q.x,-q.y)/${shadowSize.toFixed(4)}+.5, s = vec2(0.);
          if (all(greaterThan(u,vec2(0.))) && all(lessThan(u,vec2(1.)))) {
            float w = 0., k = mix(.0065,.0011,clamp((n.x-16.)/110.,0.,1.)); for (int i=0;i<12;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+.5)/12.); vec2 o = vec2(cos(a),sin(a))*r; s.x += texture2D(t,u+o*k).r; s.y += texture2D(t,u+o*(k+.0085)).g; w += 1.; }
            s /= w*n; s *= smoothstep(.5,.36,max(abs(u.x-.5),abs(u.y-.5)));
          }
          c *= mix(vec3(1.),vec3(.4,.395,.4),s.x); c *= 1.-.62*s.y;
        }
        gl_FragColor = vec4(c+(noise(gl_FragCoord.xy)-.5)/255.,1.);
      }`,
  }));
  mesh.renderOrder = -1;
  return { mesh, fit(w, h, depth, front, at) { uniforms.size.value.set(w * 2, h * 2, depth); mesh.scale.copy(uniforms.size.value); mesh.position.set(0, 0, front - depth / 2); uniforms.product.value.set(at.x, 0, at.z - mesh.position.z); } };
}
