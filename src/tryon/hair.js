// Finds the visitor's hair in every picture, so it can fall over the glasses. Runs on the device; the model comes from this site.
import * as THREE from 'three';
const N = 512, WIDE = 2.1, EVERY = 110; // model size in pixels; side of the square around the head, in face heights; ms between two looks

export class HairMask {
  constructor() {
    this.crop = Object.assign(document.createElement('canvas'), { width: N, height: N }); this.ctx = this.crop.getContext('2d'); this.box = new THREE.Vector4(0, 0, 1, 1); this.ready = false; this.colour = new THREE.Vector3(); this.skin = new THREE.Vector3(); this.small = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d', { willReadFrequently: true }); this.long = new THREE.Vector2(); // 0..1 for each side: does hair cover the ear?
    this.data = new Uint8Array(N * N); this.texture = new THREE.DataTexture(this.data, N, N, THREE.RedFormat, THREE.UnsignedByteType); this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter; this.texture.unpackAlignment = 1; this.texture.needsUpdate = true;
  }
  async load() {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision'), at = (p) => new URL(p, document.baseURI).href, files = { wasmLoaderPath: at('mediapipe/vision_wasm_internal.js'), wasmBinaryPath: at('mediapipe/vision_wasm_internal.wasm') };
    const make = (delegate) => ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: at('models/hair_segmenter.tflite'), delegate }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
    const m = await make('GPU').catch(() => make('CPU')); if (this.gone) m.close(); else { this.model = m; this.ready = true; }
  }
  update(frame, lm, ms) { // the square follows the face, so the mask stays on the head between two updates
    const W = frame.width, H = frame.height, side = WIDE * Math.hypot((lm[10].x - lm[152].x) * W, (lm[10].y - lm[152].y) * H), x = (lm[10].x + lm[152].x) / 2 * W - side / 2, y = (lm[10].y + lm[152].y) / 2 * H - side * .55;
    this.box.set(x / W, y / H, side / W, side / H); if (!this.ready || ms - (this.last ?? -1e9) < EVERY) return; this.last = ms; // in between, the last mask travels with the face
    this.ctx.fillStyle = '#999'; this.ctx.fillRect(0, 0, N, N); this.ctx.drawImage(frame, x, y, side, side, 0, 0, N, N);
    this.model.segmentForVideo(this.crop, ms, (r) => { const masks = r.confidenceMasks, m = masks[masks.length - 1].getAsFloat32Array(), d = this.data; for (let i = 0; i < d.length; i++) d[i] += (m[i] * 255 - d[i]) * .7; }); this.texture.needsUpdate = true;
    this.small.drawImage(this.crop, 0, 0, 64, 64); const px = this.small.getImageData(0, 0, 64, 64).data, sum = [0, 0, 0, 0], ease = this.seen ? .2 : 1, v = new THREE.Vector3(); // the usual colour of the hair and of the skin
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) if (this.data[(j * 8 + 4) * N + i * 8 + 4] > 235) { const o = (j * 64 + i) * 4; for (let k = 0; k < 3; k++) sum[k] += px[o + k] / 255; sum[3]++; }
    if (sum[3] > 12) { this.colour.lerp(v.set(sum[0], sum[1], sum[2]).divideScalar(sum[3]), ease); const s = [50, 280, 205, 425, 4, 5].map((i) => { const a = Math.min(63, Math.max(0, (lm[i].x * W - x) / side * 64 | 0)), b = Math.min(63, Math.max(0, (lm[i].y * H - y) / side * 64 | 0)), o = (b * 64 + a) * 4; return [px[o], px[o + 1], px[o + 2]]; }).sort((a, b) => a[0] - b[0])[3]; this.skin.lerp(v.set(...s).divideScalar(255), ease); this.seen = true; }
    const cover = (ids) => ids.reduce((s, i) => { const u = (lm[i].x * W - x) / side * N | 0, v = (lm[i].y * H - y) / side * N | 0; return s + (this.data[Math.min(N - 1, Math.max(0, v)) * N + Math.min(N - 1, Math.max(0, u))] / 255); }, 0) / ids.length, soft = (a, b) => a + (THREE.MathUtils.smoothstep(b, .55, .85) - a) * .25;
    this.long.set(soft(this.long.x, cover([234, 93, 132])), soft(this.long.y, cover([454, 323, 361]))); // short hair lies under the temples, long hair over them
  }
  dispose() { this.gone = true; this.ready = false; this.model?.close(); this.texture.dispose(); }
}
