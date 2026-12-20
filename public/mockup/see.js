// Through the lens: the photo in normal colour, then the product is put on and everything is seen through its lens. No libraries, nothing leaves the page.
(() => {
  // Lens outlines of the 3D model seen from the front, in millimetres (model/build.mjs). media/frame.webp is the model itself, without lenses. TINT is the lens measured in the product photo.
  const LENSES = ['M-11.7 -25.7L-11.8 -26.8L-12.1 -28.0L-12.4 -29.1L-12.9 -30.2L-13.6 -31.2L-14.3 -32.1L-15.1 -33.0L-16.0 -33.7L-16.9 -34.4L-18.0 -34.9L-19.0 -35.3L-20.1 -35.7L-21.2 -35.9L-22.4 -36.2L-23.5 -36.4L-24.6 -36.5L-25.7 -36.7L-26.8 -36.8L-27.9 -36.9L-30.1 -37.0L-32.2 -37.1L-34.4 -37.1L-36.4 -37.1L-38.5 -37.0L-40.4 -37.0L-42.4 -36.8L-44.3 -36.7L-46.1 -36.5L-47.9 -36.3L-49.6 -36.1L-51.3 -35.8L-53.0 -35.5L-54.5 -35.1L-56.0 -34.7L-57.5 -34.2L-58.9 -33.7L-60.2 -33.1L-61.5 -32.4L-62.6 -31.6L-63.7 -30.6L-64.6 -29.2L-65.3 -27.5L-65.8 -25.4L-66.0 -24.3L-66.2 -23.2L-66.3 -22.0L-66.3 -20.9L-66.3 -19.7L-66.3 -18.5L-66.2 -17.3L-66.0 -16.2L-65.5 -14.2L-64.7 -12.7L-63.7 -11.5L-62.6 -10.6L-61.4 -9.8L-60.1 -9.1L-58.8 -8.5L-57.4 -7.9L-55.9 -7.3L-54.4 -6.8L-52.9 -6.3L-51.2 -5.9L-49.5 -5.5L-47.8 -5.2L-46.0 -4.9L-44.2 -4.6L-42.3 -4.4L-40.3 -4.2L-38.3 -4.1L-36.3 -4.0L-34.2 -3.9L-32.1 -4.0L-30.0 -4.1L-27.8 -4.5L-26.7 -4.7L-25.6 -4.9L-24.6 -5.2L-23.5 -5.6L-22.4 -6.0L-21.4 -6.5L-20.4 -7.1L-19.5 -7.8L-18.7 -8.6L-17.9 -9.4L-17.1 -10.3L-16.4 -11.3L-15.8 -12.3L-15.1 -13.3L-14.5 -14.3L-13.9 -15.3L-13.4 -16.4L-12.9 -17.5L-12.5 -18.6L-12.2 -19.8L-11.9 -20.9L-11.7 -22.1L-11.6 -23.3L-11.6 -24.5Z', 'M11.7 -25.7L11.8 -26.8L12.1 -28.0L12.4 -29.1L12.9 -30.2L13.6 -31.2L14.3 -32.1L15.1 -33.0L16.0 -33.7L16.9 -34.4L18.0 -34.9L19.0 -35.3L20.1 -35.7L21.2 -35.9L22.4 -36.2L23.5 -36.4L24.6 -36.5L25.7 -36.7L26.8 -36.8L27.9 -36.9L30.1 -37.0L32.2 -37.1L34.4 -37.1L36.4 -37.1L38.5 -37.0L40.4 -37.0L42.4 -36.8L44.3 -36.7L46.1 -36.5L47.9 -36.3L49.6 -36.1L51.3 -35.8L53.0 -35.5L54.5 -35.1L56.0 -34.7L57.5 -34.2L58.9 -33.7L60.2 -33.1L61.5 -32.4L62.6 -31.6L63.7 -30.6L64.6 -29.2L65.3 -27.5L65.8 -25.4L66.0 -24.3L66.2 -23.2L66.3 -22.0L66.3 -20.9L66.3 -19.7L66.3 -18.5L66.2 -17.3L66.0 -16.2L65.5 -14.2L64.7 -12.7L63.7 -11.5L62.6 -10.6L61.4 -9.8L60.1 -9.1L58.8 -8.5L57.4 -7.9L55.9 -7.3L54.4 -6.8L52.9 -6.3L51.2 -5.9L49.5 -5.5L47.8 -5.2L46.0 -4.9L44.2 -4.6L42.3 -4.4L40.3 -4.2L38.3 -4.1L36.3 -4.0L34.2 -3.9L32.1 -4.0L30.0 -4.1L27.8 -4.5L26.7 -4.7L25.6 -4.9L24.6 -5.2L23.5 -5.6L22.4 -6.0L21.4 -6.5L20.4 -7.1L19.5 -7.8L18.7 -8.6L17.9 -9.4L17.1 -10.3L16.4 -11.3L15.8 -12.3L15.1 -13.3L14.5 -14.3L13.9 -15.3L13.4 -16.4L12.9 -17.5L12.5 -18.6L12.2 -19.8L11.9 -20.9L11.7 -22.1L11.6 -23.3L11.6 -24.5Z'];
  const TINT = [135, 101, 85], SETTLED = [172, 138, 119]; // after a moment the eye gets used to the tint and it feels lighter
  const root = document.querySelector('.see'), stage = root.querySelector('.stage'), photo = stage.querySelector('img'), canvas = stage.querySelector('canvas'), c = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, lens = new Path2D(LENSES.join('')), frame = new Image(); frame.src = 'media/frame.webp';
  const lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const FACE = [.475, .33]; // what stays in view when the photo is cropped
  let W = 0, H = 0, dpr = 1, on = false, raf = 0, last = 0;
  const now = { worn: 0, off: 1, used: 0 };

  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    const iw = photo.naturalWidth, ih = photo.naturalHeight - 4, k = Math.max(W / iw, H / ih), w = W / k, h = H / k; // the first rows of the photo are a black line
    c.drawImage(photo, clamp(iw * FACE[0] - w / 2, 0, iw - w), 4 + clamp(ih * FACE[1] - h / 2, 0, ih - h), w, h, 0, 0, W, H);
    if (now.off > .999) return;
    // Putting them on brings one lens towards the eye until it fills the view.
    const t = smooth(now.worn), size = Math.min(W * (W < 700 ? .8 : .46), H * 1.05) / 146, big = Math.max(W / 34, H / 18), s = size * (big / size) ** t;
    const fx = lerp(0, 39, t), fy = lerp(-21, -20.5, t), px = W / 2, py = H / 2 + smooth(now.off) * H * 1.1;
    const tint = TINT.map((v, i) => Math.round(lerp(v, SETTLED[i], smooth(now.used))));
    c.save(); c.translate(px, py); c.scale(s, s); c.translate(-fx, -fy);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgb(${tint})`; c.fill(lens);
    c.globalCompositeOperation = 'source-over';
    if (t < .995 && frame.complete) c.drawImage(frame, -75, -44, 150, 45);
    c.restore();
    if (t > 0) { // the frame sits too close to focus on: just a soft dark edge
      const r = Math.hypot(W, H) / 2; c.save(); c.translate(W / 2, H / 2); c.scale(W / r / 1.42, H / r / 1.42);
      const g = c.createRadialGradient(0, 0, r * .35, 0, 0, r); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(24,13,9,${(.72 * (i / 8) ** 2.6).toFixed(3)})`);
      c.globalAlpha = t ** 4; c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
    }
  }
  function tick(ms) {
    const dt = Math.min(.05, (ms - last) / 1000 || .016); last = ms; let moving = false;
    const ease = (key, target, speed) => { const d = target - now[key]; if (Math.abs(d) < .0006) now[key] = target; else { now[key] += still ? d : d * (1 - Math.exp(-dt * speed)); moving = true; } };
    // on: they rise in front of the photo, then come up to the eye. off: the same, backwards
    ease('off', on || now.worn > .12 ? 0 : 1, 6); ease('worn', on && now.off < .12 ? 1 : on ? now.worn : 0, 4); ease('used', on && now.worn > .95 ? 1 : 0, on ? 1.1 : 6);
    draw(); raf = moving ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!raf && photo.naturalWidth && W) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const buttons = root.querySelectorAll('[data-see]');
  buttons.forEach((b) => b.addEventListener('click', () => { on = b.dataset.see === 'with'; buttons.forEach((o) => o.setAttribute('aria-pressed', o === b)); wake(); }));
  new ResizeObserver(() => { W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(2, devicePixelRatio || 1); canvas.width = W * dpr; canvas.height = H * dpr; if (photo.naturalWidth) draw(); wake(); }).observe(stage);
  photo.addEventListener('load', wake); frame.addEventListener('load', wake);
})();
