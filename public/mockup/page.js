// Mockup only: shop buttons explain themselves, and the video plays while it is on screen.
const tag = document.querySelector('.tag'); let t;
document.querySelectorAll('button:not([data-see])').forEach((b) => b.addEventListener('click', () => { tag.textContent = 'Mockup: this button does nothing'; clearTimeout(t); t = setTimeout(() => { tag.textContent = 'Mockup'; }, 2200); }));
const video = document.querySelector('video'), still = matchMedia('(prefers-reduced-motion: reduce)').matches; video.controls = still;
if (!still) new IntersectionObserver(([e]) => { e.isIntersecting ? video.play().catch(() => {}) : video.pause(); }, { threshold: .1 }).observe(video);
