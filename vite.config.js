import { defineConfig } from 'vite';
import fs from 'node:fs';

// MediaPipe's loader files are served from this site, not a CDN.
const copyWasm = () => { fs.mkdirSync('public/mediapipe', { recursive: true }); for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) fs.copyFileSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/mediapipe/${f}`); };
copyWasm();

// MediaPipe reports usage statistics to Google once a minute. This page promises no outside requests, so that
// address is removed here. The Content-Security-Policy in index.html blocks it as well.
const noTelemetry = {
  name: 'no-telemetry', enforce: 'pre',
  transform(code, id) { if (id.includes('tasks-vision')) return { code: code.replaceAll('https://odml.pa.googleapis.com/v1/log', 'data:,'), map: null }; },
  generateBundle(_, out) { for (const f of Object.values(out)) if (f.code?.includes('odml.pa.googleapis.com')) this.error('MediaPipe telemetry address is still in the bundle'); },
};

export default defineConfig({
  base: './', plugins: [noTelemetry],
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 5000, rollupOptions: { input: ['index.html', 'tryon.html'] } },
});
