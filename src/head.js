// Webcam -> head position, entirely in the browser. MediaPipe is only fetched once the visitor says yes.
import { OneEuro } from './filter.js';
const FOCAL = .9;   // typical laptop webcam focal length, in image widths
const EYES = .063;  // average distance between pupils, metres

export class HeadTracker {
  constructor(video, { matrices = false, width = 640, height = 480, frame = null } = {}) { Object.assign(this, { matrices, width, height, frame, result: null }); // frame: a canvas that keeps the exact picture each result belongs to
    this.video = video; this.on = false; this.seen = 0; this.pos = { x: 0, y: 0, z: 0 }; this.f = [new OneEuro(1.1, 3), new OneEuro(1.1, 3), new OneEuro(.6, 2)]; }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: this.width }, height: { ideal: this.height }, frameRate: { ideal: 30 } }, audio: false });
    try {
      this.stream.getVideoTracks()[0].addEventListener('ended', () => this.stop());
      this.video.srcObject = this.stream; await this.video.play();
      if (!this.model) {
        const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
        const at = (p) => new URL(p, document.baseURI).href;
        const files = { wasmLoaderPath: at('mediapipe/vision_wasm_internal.js'), wasmBinaryPath: at('mediapipe/vision_wasm_internal.wasm') };
        const make = (delegate) => FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: at('models/face_landmarker.task'), delegate }, runningMode: 'VIDEO', numFaces: this.matrices ? 2 : 1, /* with 1, MediaPipe smooths the points itself, which makes them trail behind */ ...(this.matrices && { outputFacialTransformationMatrixes: true, minFaceDetectionConfidence: .6, minFacePresenceConfidence: .6 }) });
        this.model = await make('GPU').catch(() => make('CPU'));
      }
    } catch (e) { this.stop(); throw e; }
    this.rest = null; this.last = -1; this.on = true;
  }
  stop() { this.on = false; this.seen = 0; this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; }

  close() { this.stop(); this.model?.close(); this.model = this.result = null; }

  update(now) { // call once per frame; works only when the camera has a new image. Returns true when there is a new result
    const v = this.video; if (!this.on || v.readyState < 2 || v.currentTime === this.last) return;
    this.last = v.currentTime;
    const c = this.frame; if (c) { if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth; c.height = v.videoHeight; } c.getContext('2d').drawImage(v, 0, 0); }
    this.result = this.model.detectForVideo(c ?? v, now); const f = this.result.faceLandmarks;
    if (f.length > 1) { const size = (p) => Math.abs(p[454].x - p[234].x) + Math.abs(p[10].y - p[152].y); if (size(f[1]) > size(f[0])) { f.reverse(); this.result.facialTransformationMatrixes?.reverse(); } } // the nearest person
    this.read(this.result.faceLandmarks[0], v.videoHeight / v.videoWidth, now / 1000); return true;
  }
  read(p, aspect, t) {
    if (!p) return;
    const mid = (a, b) => ({ x: (p[a].x + p[b].x) / 2, y: (p[a].y + p[b].y) / 2, z: (p[a].z + p[b].z) / 2 });
    const l = p[468] ?? mid(33, 133), r = p[473] ?? mid(362, 263);
    // include landmark depth so turning the head does not read as leaning back
    const gap = Math.hypot(l.x - r.x, (l.y - r.y) * aspect, l.z - r.z); if (gap < .01) return;
    const Z = Math.min(1.6, EYES * FOCAL / gap), X = -((l.x + r.x) / 2 - .5) * Z / FOCAL, Y = -((l.y + r.y) / 2 - .5) * aspect * Z / FOCAL;
    if (!this.rest || t - this.seen > 4) { this.rest = { x: X, y: Y, z: Z, n: 1 }; this.f.forEach((f) => f.reset()); }
    else if (this.rest.n < 20) { const q = this.rest, k = 1 / ++q.n; q.x += (X - q.x) * k; q.y += (Y - q.y) * k; q.z += (Z - q.z) * k; } // first second sets "centre"
    this.seen = t;
    this.pos.x = this.f[0].next(X - this.rest.x, t); this.pos.y = this.f[1].next(Y - this.rest.y, t); this.pos.z = this.f[2].next(Z - this.rest.z, t);
  }
  get active() { return this.on && performance.now() / 1000 - this.seen < 1.2; }
}
