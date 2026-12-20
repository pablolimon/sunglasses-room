// Exact size: a bank-size card held flat against the forehead is a ruler. Two lines mark its edges on a frozen picture.
// Picture coordinates: origin in the middle, y up, 1 = the picture's height, not mirrored.
import * as THREE from 'three';
const CARD = 85.6, LIMIT = [.8, 1.25]; // mm (every bank card, ISO 7810); a result outside this range means the lines are wrong
const FOREHEAD = [151, 9, 10, 108, 337];

export class CardRuler {
  constructor(points, { raw, origin, F }) { // the face and where it was in the frozen picture
    this.F = F; const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(raw.R), z = Math.max(...FOREHEAD.map((i) => points[i][2]));
    this.normal = new THREE.Vector3(0, 0, 1).applyQuaternion(raw.R); this.middle = new THREE.Vector3(points[151][0], points[151][1], z).sub(origin).applyQuaternion(raw.R).add(raw.T); // the card touches the forehead and turns with the head
    const p = this.project(this.middle), q = this.project(axis.clone().multiplyScalar(20).add(this.middle)), l = Math.hypot(q[0] - p[0], q[1] - p[1]); this.centre = p; this.along = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    this.edges = [-1, 1].map((s) => { const e = this.project(axis.clone().multiplyScalar(s * CARD / 2).add(this.middle)); return (e[0] - p[0]) * this.along[0] + (e[1] - p[1]) * this.along[1]; }); // where they would be if the estimate were right
  }
  project(v) { return [-this.F * v.x / v.z, -this.F * v.y / v.z]; }
  at(i) { return [0, 1].map((k) => this.centre[k] + this.edges[i] * this.along[k]); }
  move(i, d) { const gap = .03; this.edges[i] = i ? Math.max(this.edges[0] + gap, this.edges[1] + d) : Math.min(this.edges[1] - gap, this.edges[0] + d); }
  scale() { // how much bigger the face really is than estimated
    const [a, b] = [0, 1].map((i) => { const [x, y] = this.at(i), ray = new THREE.Vector3(x / this.F, y / this.F, -1); return ray.multiplyScalar(this.middle.dot(this.normal) / ray.dot(this.normal)); });
    return THREE.MathUtils.clamp(CARD / a.distanceTo(b), ...LIMIT);
  }
}
