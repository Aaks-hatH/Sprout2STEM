/* Pixel ocean behind the home page; you dive as you scroll.
   Fish shape adapted from OpenKrillion (MIT License, Copyright (c) 2026 OpenKrillion contributors). */
(() => {
  const c = document.createElement('canvas'), x = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const meter = document.createElement('div');
  c.className = 'sea'; meter.className = 'depth'; c.setAttribute('aria-hidden', 'true'); meter.setAttribute('aria-hidden', 'true');
  document.body.prepend(c, meter);
  let W, H, depth = 0, last = 0;
  const n = (i) => { const s = Math.sin(i * 91.7) * 43758.5; return s - Math.floor(s); };
  const R = (a, b, w, h, f) => { x.fillStyle = f; x.fillRect(a, b, w, h); };
  const wrap = (a, m) => ((a % m) + m) % m;
  function fish(a, b, s, d, col, eye) {
    x.save(); x.translate(a, b); x.scale(d * s, s); x.fillStyle = col;
    x.beginPath(); x.ellipse(0, 0, 8, 3.5, 0, 0, 7); x.fill();
    x.beginPath(); x.moveTo(-7, 0); x.lineTo(-14, -4); x.lineTo(-14, 4); x.fill();
    R(4, -1, 1, 1, eye); x.restore();
  }
  function draw(t) {
    depth += (scrollY - depth) * (still ? 1 : 0.1);
    const k = Math.min(1, depth / 3000), T = still ? 0 : t / 1000;
    for (let i = 0; i < 14; i++) { const m = Math.min(1, (i / 13) * 0.6 + k); R(0, (i * H) / 14, W, H / 14 + 2, `rgb(${29 - 24 * m},${105 - 91 * m},${146 - 112 * m})`); }
    for (let i = 0; i < 90; i++) R(n(i) * W, wrap(n(i + 3) * H + T * (3 + n(i) * 8) - depth * 0.35, H), 2, 2, '#bee0f840');
    for (let i = 0; i < (W < 600 ? 12 : 24); i++) {
      const d = i % 2 ? 1 : -1, glow = k > 0.3 && i % 7 === 0;
      fish(wrap(n(i + 32) * W + T * (8 + n(i + 40) * 26) * d, W + 120) - 60, wrap(n(i + 7) * H - depth * 0.3, H), 1.2 + n(i + 9) * 2, d, glow ? '#0b515e' : i % 5 ? '#04192a' : '#0a3550', glow ? '#52cdd6' : '#3f7f9f');
    }
    for (let i = 0; i < W / 40; i++) { const h = 40 + n(i) * 90; for (let y = 0; y < h; y += 4) R(i * 40 + Math.sin(T + i + y / 30) * y / 9, H - y, 5, 5, i % 3 ? '#1d6b55' : '#3fa36a'); }
    meter.textContent = Math.round(depth / 2) + ' m';
  }
  function size() { W = innerWidth; H = innerHeight; c.width = W / 2; c.height = H / 2; x.setTransform(0.5, 0, 0, 0.5, 0, 0); draw(last); }
  addEventListener('resize', size); size();
  if (still) addEventListener('scroll', () => draw(0), { passive: true });
  else (function loop(t = 0) { if (!document.hidden && t - last > 32) { last = t; draw(t); } requestAnimationFrame(loop); })();
})();
