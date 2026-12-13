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

  /* ---- bioluminescent deep: jellyfish, anglerfish, glowing plankton. Fades in past ~50% depth. ---- */
  const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rgba = (c, a) => `rgba(${c},${a})`;
  function glow(a, b, r, c, al) {
    const g = x.createRadialGradient(a, b, 0, a, b, r);
    g.addColorStop(0, rgba(c, al)); g.addColorStop(1, rgba(c, 0));
    x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2);
  }
  function jelly(a, b, s, T, i, c) {
    const pulse = 0.5 + 0.5 * Math.sin(T * 1.6 + i * 2), sq = 1 + 0.14 * Math.sin(T * 1.6 + i * 2);
    x.globalCompositeOperation = 'lighter'; glow(a, b + s * 0.4, s * 2.6, c, 0.22 + 0.2 * pulse);
    x.fillStyle = rgba(c, 0.5); x.beginPath(); x.ellipse(a, b, s, s * 0.8 * sq, 0, Math.PI, 2 * Math.PI); x.fill();
    x.fillStyle = rgba('255,255,255', 0.22); x.beginPath(); x.ellipse(a, b, s * 0.6, s * 0.45 * sq, 0, Math.PI, 2 * Math.PI); x.fill();
    for (let j = 0; j < 5; j++) for (let y = 0; y < s * 1.9; y += 4)
      R(a - s * 0.75 + j * s * 0.375 + Math.sin(T * 2 + y / 11 + j + i) * (3 + y / 14), b + y, 2, 4, rgba(c, 0.6 * (1 - y / (s * 2))));
    x.globalCompositeOperation = 'source-over';
  }
  function angler(a, b, s, d, T, i) {
    const pulse = 0.55 + 0.45 * Math.sin(T * 2.4 + i);
    x.save(); x.translate(a, b); x.scale(d * s, s);
    x.fillStyle = '#050f1c'; x.beginPath(); x.ellipse(0, 0, 11, 8, 0, 0, 7); x.fill();
    x.beginPath(); x.moveTo(-9, 0); x.lineTo(-18, -7); x.lineTo(-18, 7); x.fill();
    x.fillStyle = '#16405a'; x.beginPath(); x.ellipse(0, -1, 9, 5, 0, Math.PI, 2 * Math.PI); x.fill();
    for (let t = 0; t < 5; t++) R(4 + t * 1.4, 2 + (t % 2) * 2, 1, 2.4, '#e8fbff');
    R(5, -3, 2, 2, '#ffd166');
    x.restore();
    const lx = a + d * s * 14, ly = b - s * 15;
    x.strokeStyle = '#0b2a40'; x.lineWidth = Math.max(1, s * 0.7); x.beginPath(); x.moveTo(a + d * s * 5, b - s * 7); x.quadraticCurveTo(a + d * s * 10, b - s * 17, lx, ly); x.stroke();
    x.globalCompositeOperation = 'lighter'; glow(lx, ly, s * 15, '255,226,120', 0.35 + 0.35 * pulse);
    x.globalCompositeOperation = 'source-over'; R(lx - 2, ly - 2, 5, 5, '#fff6c8');
  }
  function deep(k, T) {
    const v = sm(0.5, 0.82, k); if (v < 0.01) return;
    x.globalAlpha = v; x.globalCompositeOperation = 'lighter'; glow(W / 2, H, W * 0.75, '30,70,190', 0.3); x.globalCompositeOperation = 'source-over';
    const nJ = W < 600 ? 4 : 8, pal = ['90,255,230', '190,120', '255,110,200', '110,170,255'];
    for (let i = 0; i < nJ; i++) {
      const c = ['90,255,230', '200,130,255', '255,110,200', '110,170,255'][i % 4], s = 14 + n(i + 70) * 26;
      jelly(n(i + 71) * W + Math.sin(T * 0.4 + i) * 40, wrap(n(i + 72) * H * 1.3 - depth * 0.28 - T * (3 + n(i + 73) * 5), H + 260) - 130, s, T, i, c);
    }
    for (let i = 0; i < 2; i++) {
      const d = i ? 1 : -1;
      angler(wrap(n(i + 80) * W + T * (9 + i * 5) * d, W + 200) - 100, wrap(n(i + 82) * H - depth * 0.22, H), 2.2 + i * 0.8, d, T, i);
    }
    for (let i = 0; i < (W < 600 ? 40 : 80); i++) {
      const tw = Math.pow(Math.sin(T * 2 + i * 3), 2), c = i % 3 ? '120,255,225' : '210,150,255';
      R(n(i + 100) * W + Math.sin(T * 0.5 + i) * 14, wrap(n(i + 130) * H - T * (4 + n(i) * 6) - depth * 0.5, H), 3, 3, rgba(c, 0.15 + 0.75 * tw));
    }
    x.globalAlpha = 1;
  }

  function draw(t) {
    depth += (scrollY - depth) * (still ? 1 : 0.1);
    const k = Math.min(1, depth / Math.max(1, document.documentElement.scrollHeight - innerHeight)), T = still ? 0 : t / 1000;
    /* surface blue at the top, almost black at the bottom */
    for (let i = 0; i < 14; i++) { const m = Math.min(1, k + (i / 13) * 0.18); R(0, (i * H) / 14, W, H / 14 + 2, `rgb(${Math.round(40 - 39 * m)},${Math.round(140 - 137 * m)},${Math.round(185 - 175 * m)})`); }
    if (k < 0.4) { x.globalAlpha = 0.12 * (1 - k / 0.4); for (let i = 0; i < 6; i++) for (let y = 0; y < H * 0.75; y += 6) R(n(i + 60) * W + y * 0.35 + Math.sin(T / 1.5 + i) * 10, y, 16, 6, '#cff6ff'); x.globalAlpha = 1; }
    for (let i = 0; i < 90; i++) R(n(i) * W, wrap(n(i + 3) * H + T * (3 + n(i) * 8) - depth * 0.35, H), 2, 2, '#bee0f840');
    for (let i = 0; i < (W < 600 ? 12 : 24); i++) {
      const d = i % 2 ? 1 : -1, glow = k > 0.45 && i % 3 === 0;
      fish(wrap(n(i + 32) * W + T * (8 + n(i + 40) * 26) * d, W + 120) - 60, wrap(n(i + 7) * H - depth * 0.3, H), 1.2 + n(i + 9) * 2, d, glow ? '#0b515e' : i % 5 ? '#04192a' : '#0a3550', glow ? '#52cdd6' : '#3f7f9f');
    }
    deep(k, T);
    for (let i = 0; i < W / 40; i++) { const h = 40 + n(i) * 90; for (let y = 0; y < h; y += 4) R(i * 40 + Math.sin(T + i + y / 30) * y / 9, H - y, 5, 5, i % 3 ? '#1d6b55' : '#3fa36a'); }
    meter.textContent = Math.round(depth / 2) + ' m';
  }
  function size() { W = innerWidth; H = innerHeight; c.width = W / 2; c.height = H / 2; x.setTransform(0.5, 0, 0, 0.5, 0, 0); draw(last); }
  addEventListener('resize', size); size();
  if (still) addEventListener('scroll', () => draw(0), { passive: true });
  else (function loop(t = 0) { if (!document.hidden && t - last > 32) { last = t; draw(t); } requestAnimationFrame(loop); })();
})();

/* Scroll animations: things surface as they come into view. Nothing is hidden beforehand, so content never gets stuck invisible. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const seen = new WeakSet();
  const io = new IntersectionObserver((list) => list.filter((e) => e.isIntersecting).forEach((e, i) => {
    io.unobserve(e.target);
    e.target.animate([{ opacity: 0, translate: '0 60px', scale: 0.94 }, { opacity: 1, translate: '0 0', scale: 1 }], { duration: 700, delay: i * 90, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  }), { threshold: 0.08 });
  const scan = () => document.querySelectorAll('.pi-fact, .g-mission, .g-nums li, .cp-section .cp-heading, .cp-section .cp-card, .planit-embed, .gfm-embed').forEach((el) => { if (!seen.has(el)) { seen.add(el); io.observe(el); } });
  new MutationObserver(scan).observe(document.getElementById('root'), { childList: true, subtree: true });
  scan();
})();

/* Hero parallax: scroll depth + pointer tilt, written to CSS variables on .g-hero (see home.css) */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let mx = 0, my = 0, cx = 0, cy = 0, cs = -1;
  addEventListener('pointermove', (e) => { mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; }, { passive: true });
  (function tick() {
    const hero = document.querySelector('.g-hero');
    if (hero) {
      const sy = Math.min(scrollY, innerHeight * 1.3);
      cx += (mx - cx) * 0.08; cy += (my - cy) * 0.08;
      if (sy !== cs || Math.abs(mx - cx) > 0.001 || Math.abs(my - cy) > 0.001) {
        cs = sy; const st = hero.style;
        st.setProperty('--sy', sy.toFixed(1)); st.setProperty('--mx', cx.toFixed(3)); st.setProperty('--my', cy.toFixed(3));
      }
    }
    requestAnimationFrame(tick);
  })();
})();


/* Submarine scroll indicator + depth facts + glitch intro */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';

  /* submarine, pixel art, rides the right edge and dives as you scroll */
  const sub = document.createElement('div');
  sub.className = 'sub'; sub.setAttribute('aria-hidden', 'true');
  sub.innerHTML = '<span class="sub__beam"></span><svg viewBox="0 -3 30 17" shape-rendering="crispEdges">' +
    '<g class="sub__flip"><rect class="sub__prop" x="0" y="2" width="2" height="10" fill="#9fb4c0"/>' +
    '<rect x="2" y="5" width="22" height="4" fill="#ffd166"/><rect x="4" y="3" width="18" height="8" fill="#ffd166"/>' +
    '<rect x="4" y="9" width="18" height="2" fill="#e0a93a"/><rect x="2" y="7" width="22" height="2" fill="#f1bd4d"/>' +
    '<rect x="10" y="0" width="8" height="3" fill="#f1bd4d"/><rect x="16" y="-3" width="2" height="3" fill="#9fb4c0"/><rect x="16" y="-3" width="5" height="1" fill="#9fb4c0"/>' +
    '<rect x="7" y="5" width="3" height="3" fill="#7ee0ff"/><rect x="12" y="5" width="3" height="3" fill="#7ee0ff"/><rect x="17" y="5" width="3" height="3" fill="#7ee0ff"/>' +
    '<rect x="24" y="6" width="3" height="2" fill="#e0a93a"/></g></svg><i></i><i></i><i></i>';
  document.body.append(sub);

  /* depth facts */
  const FACTS = [
    [0.07, 'Sunlight zone', 'Ocean plankton make about half of the oxygen on Earth, using photosynthesis just like plants.'],
    [0.24, 'Twilight zone', 'Water absorbs red light first, so by about 15 m everything looks blue. Light is just energy being soaked up.'],
    [0.40, 'Pressure', 'Pressure climbs by about 1 atmosphere every 10 m. At 1,000 m it is over 100x the surface.'],
    [0.56, 'Midnight zone', 'Most deep-sea animals make their own light. Bioluminescence is a chemical reaction between luciferin and oxygen.'],
    [0.72, 'Anglerfish', 'The glowing lure holds bacteria that make light. The fish and the microbes help each other survive.'],
    [0.88, 'Sonar math', 'Sound moves about 1,500 m/s in seawater. Sonar times an echo and uses d = v \u00d7 t / 2 to find depth.'],
  ];
  const fact = document.createElement('div');
  fact.className = 'fact'; fact.setAttribute('aria-hidden', 'true');
  fact.innerHTML = '<b></b><span></span>';
  document.body.append(fact);
  let factIdx = -1, factTimer = 0;
  function showFact(i) {
    clearTimeout(factTimer);
    if (i < 0) { fact.classList.remove('on'); return; }
    fact.querySelector('b').textContent = FACTS[i][1]; fact.querySelector('span').textContent = FACTS[i][2];
    fact.classList.add('on'); factTimer = setTimeout(() => fact.classList.remove('on'), 7000);
  }

  let lastY = scrollY, tilt = 0, vel = 0;
  (function loop() {
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight), k = Math.min(1, scrollY / max);
    vel += ((scrollY - lastY) - vel) * 0.2; lastY = scrollY;
    tilt += ((still ? 0 : Math.max(-1, Math.min(1, vel / 18))) - tilt) * 0.12;
    const top = 84 + k * Math.max(0, innerHeight - 84 - 130);
    sub.style.transform = `translateY(${top.toFixed(1)}px) rotate(${(-tilt * 38).toFixed(1)}deg)`;
    sub.style.setProperty('--lamp', Math.min(1, Math.max(0, (k - 0.12) / 0.2)).toFixed(2));
    let idx = -1; FACTS.forEach((f, i) => { if (k >= f[0]) idx = i; });
    if (idx !== factIdx) { factIdx = idx; showFact(idx); }
    requestAnimationFrame(loop);
  })();

  /* glitch intro: heading scrambles, then resolves left to right */
  if (still) return;
  const mo = new MutationObserver(() => {
    const h1 = document.querySelector('.g-hero h1');
    if (!h1 || h1.dataset.glitched) return;
    h1.dataset.glitched = '1'; mo.disconnect();
    const nodes = [], w = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
    for (let t; (t = w.nextNode());) nodes.push([t, t.nodeValue]);
    const total = nodes.reduce((s, [, v]) => s + v.length, 0), G = '\u2588\u2593\u2592\u2591#%&01<>/\\|', t0 = performance.now(), DUR = 1300;
    h1.classList.add('glitch');
    (function step(now) {
      const p = Math.min(1, (now - t0) / DUR), solid = Math.floor(p * total * 1.15);
      let seen = 0;
      nodes.forEach(([node, orig]) => {
        node.nodeValue = [...orig].map((ch, j) => (ch === ' ' || seen + j < solid ? ch : G[(Math.random() * G.length) | 0])).join('');
        seen += orig.length;
      });
      if (p < 1) requestAnimationFrame(step);
      else { nodes.forEach(([node, orig]) => { node.nodeValue = orig; }); setTimeout(() => h1.classList.remove('glitch'), 200); }
    })(t0);
  });
  mo.observe(document.getElementById('root'), { childList: true, subtree: true });
})();
