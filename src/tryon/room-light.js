// Reads the light of the visitor's own room from the camera picture, so the glasses reflect that and not an invented studio.
// The room behind is in the picture; the side facing the visitor is not, but it shows in how their face is lit.
import * as THREE from 'three';
const W = 256, H = 128, SW = 96, SH = 54, SKIN = .42; // how much light skin gives back, roughly; it varies a lot, so the room itself counts as much
const SPOTS = [10, 151, 108, 337, 69, 299, 50, 280, 101, 330, 117, 346, 123, 352, 205, 425, 187, 411, 4, 5, 195, 48, 278, 214, 434, 192, 416, 199, 200, 152, 148, 377];
const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b, mix = (a, b, t) => a + (b - a) * t;

export class RoomLight {
  constructor(renderer, model) {
    this.model = model; this.small = Object.assign(document.createElement('canvas'), { width: SW, height: SH }); this.ctx = this.small.getContext('2d', { willReadFrequently: true });
    this.data = new Float32Array(W * H * 4).fill(1); this.map = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat, THREE.FloatType); this.map.mapping = THREE.EquirectangularReflectionMapping; this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
    this.maker = new THREE.PMREMGenerator(renderer); this.target = null; this.state = null; this.at = -1e9; this.direction = new THREE.Vector3(-.4, .7, .6).normalize(); this.strength = .3; this.colour = new THREE.Color(1, 1, 1);
  }
  get texture() { return this.target.texture; }

  read(frame, lm, turn, now) { // a few times a second is enough: light changes slowly
    if (now - this.at < .6) return false; const first = !this.state; this.at = now;
    this.ctx.drawImage(frame, 0, 0, SW, SH); const px = this.ctx.getImageData(0, 0, SW, SH).data, pick = (x, y) => { const o = (Math.min(SH - 1, Math.max(0, y | 0)) * SW + Math.min(SW - 1, Math.max(0, x | 0))) * 4; return [lin[px[o]], lin[px[o + 1]], lin[px[o + 2]]]; };
    // Skin brightness = even light + a slope towards the brightest side. Fitted over the face; hair and beard are left out as outliers
    const n = new THREE.Vector3(), seen = SPOTS.map((i) => { n.copy(this.model.normals[i]).applyQuaternion(turn); const c = pick(lm[i].x * SW, lm[i].y * SH); return { n: [1, n.x, n.y, n.z], c, l: lum(...c) }; }).filter((s) => s.n[3] > .15);
    const mid = [...seen].sort((a, b) => a.l - b.l)[seen.length >> 1]?.l ?? .3, good = seen.filter((s) => s.l > mid * .45 && s.l < mid * 2.4), mean = [0, 1, 2].map((k) => good.reduce((a, s) => a + s.c[k], 0) / Math.max(1, good.length)), level = Math.max(.02, lum(...mean));
    const slope = [0, 0, 0]; for (let pass = 0; pass < 30; pass++) for (let k = 0; k < 3; k++) { let a = 2, b = 0; const base = level; for (const s of good) { const z = (j) => s.n[j + 1] - (j === 2 ? .75 : 0); a += z(k) ** 2; b += z(k) * (s.l / base - 1 - slope.reduce((t, v, j) => t + (j === k ? 0 : v * z(j)), 0)); } slope[k] = b / a; }
    // The room's own average colour, without the face in the middle
    const room = [0, 0, 0]; let count = 0; for (let y = 0; y < SH; y += 2) for (let x = 0; x < SW; x += 2) { if (Math.abs(x / SW - lm[1].x) < .2) continue; pick(x, y).forEach((v, k) => { room[k] += v; }); count++; } room.forEach((v, k) => { room[k] = Math.max(.01, v / Math.max(1, count)); });
    const now2 = [...mean, ...slope, ...room], s = this.state = this.state?.map((v, i) => mix(v, now2[i], .4)) ?? now2;

    // Everything below is in mirror view: left and right swapped, like the picture on screen
    const skin = s.slice(0, 3), tint = s.slice(6, 9), tl = lum(...tint), front = THREE.MathUtils.clamp((lum(...skin) / SKIN + tl) / 2, .12, 1.6), g = new THREE.Vector3(-s[3], s[4] + .25, s[5] * .5 + .35), power = THREE.MathUtils.clamp(g.length(), .15, 1.2); g.normalize(); g.y = Math.max(.12, g.y); g.normalize();
    this.direction.copy(g); this.strength = power * front; this.colour.setRGB(...tint.map((v) => mix(1, v / tl, .35)));
    const face = new THREE.Vector3(0, 0, -1).applyQuaternion(turn); face.x *= -1; const ease = first ? 1 : .5;
    const sx = new THREE.Vector3(0, 1, 0).cross(g).normalize(), sy = g.clone().cross(sx), step = THREE.MathUtils.smoothstep, box = (a, b, w, h) => (1 - step(Math.abs(a), w - .05, w + .05)) * (1 - step(Math.abs(b), h - .05, h + .05));
    for (let j = 0; j < H; j++) { const v = ((j + .5) / H - .5) * Math.PI, y = Math.sin(v), c = Math.cos(v);
      for (let i = 0; i < W; i++) { const u = ((i + .5) / W - .5) * 2 * Math.PI, x = Math.cos(u) * c, z = Math.sin(u) * c, o = (j * W + i) * 4;
        const back = THREE.MathUtils.smoothstep(-z, -.15, .35), wall = pick((.5 - x * .5) * SW, (.5 - y * .5) * SH); // what is behind, and for lack of better the same room mirrored in front
        const facing = x * g.x + y * g.y + z * g.z, a = x * sx.x + y * sx.y + z * sx.z, b = x * sy.x + y * sy.y + z * sy.z, glow = facing > 0 ? box(a, b, .34, .24) * 9 * power + facing ** 6 * .5 * power : 0, shade = .12 + .75 * step(y, -.35, .75) + box(x * Math.sign(g.x || 1) + .72, y - .1, .09, .5) * (z > 0 ? 1.6 : 0), skinward = THREE.MathUtils.smoothstep(x * face.x + y * face.y + z * face.z, .35, .8); // a window where the light comes from, a narrow one opposite, a darker floor: what makes a polished surface read as polished
        for (let k = 0; k < 3; k++) { const ahead = front * (mix(1, tint[k] / tl, .35) * (shade * 1.1 + glow) + .3 * wall[k] / tl * shade), open = mix(ahead, wall[k], back); this.data[o + k] = mix(this.data[o + k], mix(open, skin[k] * .35, skinward), ease); } } } // towards the face it is close and dark
    this.map.needsUpdate = true; this.target = this.maker.fromEquirectangular(this.map, this.target); return true;
  }
  dispose() { this.maker.dispose(); this.target?.dispose(); this.map.dispose(); }
}
