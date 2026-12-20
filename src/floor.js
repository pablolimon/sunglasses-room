// Seamless white. The floor is the exact colour of the background, so only the product's shadow gives it away.
import * as THREE from 'three';
export const WHITE = 0xefefef;
export function createFloor(shadow, size) {
  const bg = new THREE.Color().setHex(WHITE, THREE.LinearSRGBColorSpace); // shaded directly in display values
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    depthWrite: false, uniforms: { t: { value: shadow.texture }, n: { value: shadow.count }, bg: { value: bg } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D t; uniform vec2 n; uniform vec3 bg;
      float noise(vec2 c){ return fract(52.9829189*fract(dot(c,vec2(.06711056,.00583715)))); }
      void main(){
        float k = mix(.0065,.0011,clamp((n.x-8.)/60.,0.,1.)); vec3 s = vec3(0.);
        for (int i=0;i<12;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+.5)/12.); vec2 o = vec2(cos(a),sin(a))*r; s.rb += texture2D(t,u+o*k).rb; s.g += texture2D(t,u+o*(k+.004)).g; }
        s /= 12.*vec3(n.x,n.y,n.x); vec2 e = abs(u-.5); s *= smoothstep(.5,.3,max(e.x,e.y));
        vec3 c = bg*(1.-.39*s.r)*mix(vec3(1.),vec3(.80,.69,.64),s.b)*mix(vec3(1.),vec3(.53,.515,.51),s.g*smoothstep(0.,.16,s.g));
        gl_FragColor = vec4(c+(noise(gl_FragCoord.xy)-.5)/255.,1.);
      }`,
  }));
  mesh.renderOrder = -1; return mesh;
}
