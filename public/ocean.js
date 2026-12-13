/* Pixel ocean behind the home page; you dive as you scroll.
   Sky, clouds, boat and fish shapes adapted from OpenKrillion (MIT License, Copyright (c) 2026 OpenKrillion contributors).
   Full license: /OPENKRILLION-LICENSE.txt */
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

  /* ---- the surface: sky, sun, clouds and a boat above the waterline. It scrolls away as you dive. ---- */
  const PUFF = [[0,4,5,2],[2,3,7,3],[4,1,5,5],[6,0,4,5],[9,2,4,4],[12,3,5,2],[15,4,5,1],[1,5,6,1],[8,5,5,1]];
  const SHADE = [[1,5,4,1],[5,4,2,1],[8,5,4,1],[13,4,3,1]];
  /* ---- the real sky: sun and moon are calculated for the visitor's position and the current time; weather comes from /api/sky.
     Preview with ?sky=dawn|day|sunset|night and ?weather=clear|cloudy|rain|snow|fog ---- */
  const SKIES = {
    dawn: { sky: ['#8fb3e0', '#f3c3c9', '#ffe6c4'], cloud: ['#fff1ee', '#ecc9d2'], water: [46, 112, 158] },
    day: { sky: ['#81cbe8', '#a8dcef', '#f1f9ff'], cloud: ['#eef8fc', '#cfe4ec'], water: [40, 128, 174] },
    sunset: { sky: ['#2c2a63', '#b25578', '#ffab66'], cloud: ['#e9909a', '#a95c86'], water: [52, 74, 124] },
    night: { sky: ['#040920', '#0d1a40', '#263d6b'], cloud: ['#2c3d66', '#1f2e52'], water: [18, 58, 98] },
  };
  const query = new URLSearchParams(location.search), forced = query.get('sky');
  const year = new Date().getFullYear();
  /* until /api/sky answers (or if it can't), guess the longitude from the time zone */
  let here = { lat: 40.4, lon: -Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset()) / 4 };
  const PREVIEW = { clear: { cloud: 0, code: 0 }, cloudy: { cloud: 100, code: 3 }, rain: { cloud: 90, code: 63 }, snow: { cloud: 90, code: 73 }, fog: { cloud: 100, code: 45 } };
  const fake = Object.hasOwn(PREVIEW, query.get('weather')) ? PREVIEW[query.get('weather')] : null;
  let weather = fake, live = false;

  /* standard low-precision astronomy formulas, as used by the SunCalc library */
  const rad = Math.PI / 180, tilt = 23.4397 * rad;
  const equatorial = (l, b) => ({ ra: Math.atan2(Math.sin(l) * Math.cos(tilt) - Math.tan(b) * Math.sin(tilt), Math.cos(l)), dec: Math.asin(Math.sin(b) * Math.cos(tilt) + Math.cos(b) * Math.sin(tilt) * Math.sin(l)) });
  function horizontal(d, c) { /* az: 0 = south, positive = west */
    const H = rad * (280.16 + 360.9856235 * d) + here.lon * rad - c.ra, phi = here.lat * rad;
    return { az: Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi)) / rad, alt: Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H)) / rad };
  }
  function astronomy(time) {
    const d = time / 864e5 - 10957.5;
    const M = rad * (357.5291 + 0.98560028 * d), L = M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 102.9372) + Math.PI;
    const sun = equatorial(L, 0);
    const mM = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
    const moon = equatorial(rad * (218.316 + 13.176396 * d) + rad * 6.289 * Math.sin(mM), rad * 5.128 * Math.sin(F));
    const far = 149598000, near = 385001 - 20905 * Math.cos(mM);
    const sep = Math.acos(Math.sin(sun.dec) * Math.sin(moon.dec) + Math.cos(sun.dec) * Math.cos(moon.dec) * Math.cos(sun.ra - moon.ra));
    const inc = Math.atan2(far * Math.sin(sep), near - far * Math.cos(sep));
    const side = Math.atan2(Math.cos(sun.dec) * Math.sin(sun.ra - moon.ra), Math.sin(sun.dec) * Math.cos(moon.dec) - Math.cos(sun.dec) * Math.sin(moon.dec) * Math.cos(sun.ra - moon.ra));
    return { sun: horizontal(d, sun), moon: { ...horizontal(d, moon), lit: (1 + Math.cos(inc)) / 2, waxing: side < 0 } };
  }
  let astro = null, astroAt = 0, when = 'day';
  function update() {
    if (!astro || Date.now() - astroAt > 30000) { astro = astronomy(Date.now()); astroAt = Date.now(); }
    const { alt, az } = astro.sun;
    when = Object.hasOwn(SKIES, forced) ? forced : alt > 6 ? 'day' : alt < -6 ? 'night' : az < 0 ? 'dawn' : 'sunset';
  }
  const code = () => (weather ? weather.code : 0);
  const raining = () => (code() >= 51 && code() <= 67) || (code() >= 80 && code() <= 82) || code() >= 95;
  const snowing = () => (code() >= 71 && code() <= 77) || code() === 85 || code() === 86;
  const foggy = () => code() === 45 || code() === 48;
  const cover = () => (weather ? weather.cloud / 100 : 0.4);

  /* the screen looks toward the equator: east on the left, west on the right (mirrored south of the equator) */
  function place(body, sea, top, size) {
    let az = body.az;
    if (here.lat < 0) az = -Math.sign(az) * (180 - Math.abs(az));
    const x0 = Math.max(0.03, Math.min(0.93, 0.5 + az / 250)) * W - size / 2;
    const room = Math.max(120, sea - top - 80);
    return [x0, sea - Math.min(1, body.alt / 75) * room - size / 2];
  }
  function drawSun(sx, sy, s) {
    const low = astro.sun.alt < 10, c = low ? '255,150,90' : '255,223,133';
    const halo = x.createRadialGradient(sx + s / 2, sy + s / 2, s / 3, sx + s / 2, sy + s / 2, s * 2);
    halo.addColorStop(0, `rgba(${c},.6)`); halo.addColorStop(1, `rgba(${c},0)`);
    R(sx - s * 1.5, sy - s * 1.5, s * 4, s * 4, halo);
    R(sx, sy, s, s, low ? '#ff9a5c' : '#ffdf85'); R(sx - s * 0.07, sy + s * 0.12, s * 1.14, s * 0.76, low ? '#ffb473' : '#ffeaa7');
  }
  function drawMoon(mx, my, size) { /* real phase, drawn as blocks */
    const N = 10, c = size / N, { lit, waxing } = astro.moon;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const u = ((i + 0.5) / N) * 2 - 1, v = ((j + 0.5) / N) * 2 - 1;
      if (u * u + v * v > 1.04) continue;
      const side = (waxing ? u : -u) * (here.lat < 0 ? -1 : 1);
      const bright = side >= (1 - 2 * lit) * Math.sqrt(Math.max(0, 1 - v * v));
      if (bright) R(mx + i * c, my + j * c, c + 0.6, c + 0.6, when === 'night' ? '#f4f1d0' : 'rgba(255,255,255,.85)');
      else if (when === 'night') R(mx + i * c, my + j * c, c + 0.6, c + 0.6, 'rgba(160,180,220,.14)');
    }
  }
  const CLOUDS = [[0.08, 0.02, 20], [0.56, 0.01, 12], [0.38, 0.34, 15], [-0.07, 0.4, 11], [0.86, 0.45, 14], [0.22, 0.15, 13], [0.72, 0.2, 18], [0.47, 0.5, 10], [0.94, 0.05, 16], [0.14, 0.52, 12], [0.64, 0.42, 17], [0.31, 0.04, 22], [0.78, 0.55, 11], [0.02, 0.24, 19]];

  function cloud(a, b, s) {
    for (const [i, j, w, h] of PUFF) R(Math.round(a + i * s), Math.round(b + j * s), w * s, h * s, SKIES[when].cloud[0]);
    for (const [i, j, w, h] of SHADE) R(a + i * s, b + j * s, w * s, h * s, SKIES[when].cloud[1]);
  }
  function boat(a, b, s) {
    x.save(); x.translate(Math.round(a), Math.round(b)); x.scale(s, s);
    for (const [i, j, w, h] of [[0,-5,2,3],[1,-6,3,5],[3,-4,23,3],[4,-1,20,1],[5,0,18,1],[23,-5,4,2],[26,-7,4,1],[25,-6,3,2],[10,-10,10,1],[11,-9,2,5],[17,-9,2,5],[14,-20,1,11]]) R(i, j, w, h, '#0b2436');
    for (const [i, j, w, h] of [[9,-17,5,3],[10,-19,4,2],[8,-16,6,2],[7,-15,3,1]]) R(i, j, w, h, '#ff6f91');
    R(13, -9, 1, 3, '#9cc9d8'); R(16, -9, 1, 3, '#9cc9d8'); x.restore();
  }
  /* waterline in page pixels: just above the hero's intro text, so words never straddle it */
  function seaLevel() {
    const hero = document.querySelector('.g-hero'), lead = hero && hero.querySelector('.g-lead');
    return lead ? hero.offsetTop + lead.offsetTop - 34 : null;
  }
  const wave = (a, sea, T) => sea + Math.sin(a * 0.011 + T * 0.7) * 4 + Math.sin(a * 0.024 - T * 0.3) * 3;
  function surface(sea, T) {
    const g = x.createLinearGradient(0, sea - H * 0.75, 0, sea), [hi, mid, low] = SKIES[when].sky;
    g.addColorStop(0, hi); g.addColorStop(0.6, mid); g.addColorStop(1, low);
    R(0, 0, W, sea + 8, g);
    const top = sea - seaY, u = Math.max(0.5, Math.min(1.15, W / 1300)); /* top = where the page's first pixel is now */
    const clear = 1 - cover() * 0.85, preview = Object.hasOwn(SKIES, forced);
    if (when === 'night') for (let i = 0; i < 110; i++) R(n(i + 200) * W, top + n(i + 320) * seaY * 0.85, i % 9 ? 2 : 4, i % 9 ? 2 : 4, `rgba(232,241,255,${(0.35 + 0.55 * Math.abs(Math.sin(T * 0.8 + i))) * clear})`);
    x.save(); x.globalAlpha = Math.max(0.15, 1 - Math.max(0, cover() - 0.5) * 1.6); /* heavy cloud hides sun and moon */
    const ss = 100 * u, ms = 70 * u;
    if (preview) {
      if (when === 'night') drawMoon(W * (W < 600 ? 0.06 : 0.83), W < 600 ? sea - 135 : top + 84, ms);
      else drawSun(W * (when === 'dawn' ? 0.06 : 0.82), when === 'day' ? (W < 600 ? sea - 135 : top + 62) : sea - ss * 0.75, ss);
    } else {
      if (astro.moon.alt > 0) drawMoon(...place(astro.moon, sea, top, ms), ms);
      if (astro.sun.alt > -1) drawSun(...place(astro.sun, sea, top, ss), ss);
    }
    x.restore();
    const grey = Math.max(0, cover() - 0.55) * 1.5 + (raining() ? 0.2 : 0);
    if (grey > 0) R(0, 0, W, sea + 8, `rgba(${when === 'night' ? '30,36,52' : '150,166,180'},${Math.min(0.62, grey)})`);
    const count = Math.round(1 + cover() * (CLOUDS.length - 1));
    for (const [cx, cy, cs] of CLOUDS.slice(0, W < 600 ? Math.ceil(count * 0.7) : count)) {
      const size = cs * u, span = W + size * 20;
      cloud(wrap(cx * W + T * cs * 0.25 + size * 20, span) - size * 20, top + cy * seaY + 18, size);
    }
    if (raining()) for (let i = 0; i < W / 9; i++) R(wrap(n(i + 400) * W - T * 60, W), wrap(n(i + 500) * sea + T * 620, Math.max(1, sea)), 2, 14, 'rgba(210,235,255,.55)');
    if (snowing()) for (let i = 0; i < W / 9; i++) R(wrap(n(i + 400) * W + Math.sin(T + i) * 18, W), wrap(n(i + 500) * sea + T * (30 + n(i) * 30), Math.max(1, sea)), 4, 4, 'rgba(255,255,255,.85)');
    if (foggy()) R(0, 0, W, sea + 8, 'rgba(205,215,224,.45)');
    const bs = Math.max(2.6, Math.min(8, W / 250));
    boat(W * 0.22, sea + 3 + Math.sin(T * 1.3) * 2, bs);
    for (let y = 0; y < sea; y += 4) R(0, y, W, 1, 'rgba(10,50,80,.045)');
  }
  let seaY = 0;

  /* ---- event buoys on the waterline. The events section sends its list (sea:events); RSVP asks it to open its own dialog (sea:rsvp). ---- */
  const buoys = document.createElement('div'), card = document.createElement('div');
  buoys.className = 'buoys'; card.className = 'buoy-card'; card.hidden = true;
  card.setAttribute('role', 'dialog'); card.id = 'buoy-card';
  let events = [], openBtn = null;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  function closeCard(refocus) {
    if (!openBtn) return;
    card.hidden = true; openBtn.setAttribute('aria-expanded', 'false');
    if (refocus) openBtn.focus();
    openBtn = null;
  }
  function openCard(ev, btn) {
    const again = openBtn === btn; closeCard();
    if (again) return;
    openBtn = btn; btn.setAttribute('aria-expanded', 'true');
    card.textContent = ''; card.setAttribute('aria-label', ev.title);
    card.append(el('b', '', ev.title));
    const facts = [ev.date, ev.time, ev.location].filter(Boolean);
    facts.forEach((f) => card.append(el('span', '', f)));
    if (ev.rsvpEnabled && ev.capacity && !ev.rsvpUrl) card.append(el('span', 'buoy-card__spots', ev.full ? 'Full, waitlist open' : ev.spotsLeft + (ev.spotsLeft === 1 ? ' spot left' : ' spots left')));
    let act;
    if (/^https?:\/\//i.test(ev.rsvpUrl || '')) { act = el('a', 'cp-btn cp-btn--gold', 'RSVP'); act.href = ev.rsvpUrl; act.target = '_blank'; act.rel = 'noopener noreferrer'; }
    else if (ev.rsvpEnabled) { act = el('button', 'cp-btn cp-btn--gold', ev.full ? 'Join waitlist' : 'RSVP'); act.type = 'button'; act.onclick = () => { closeCard(); dispatchEvent(new CustomEvent('sea:rsvp', { detail: ev.id })); }; }
    else { act = el('a', 'cp-btn', 'See details'); act.href = '#events'; act.onclick = () => closeCard(); }
    card.append(act);
    card.hidden = false;
    const r = btn.getBoundingClientRect(), half = card.offsetWidth / 2;
    card.style.left = Math.max(8, Math.min(innerWidth - half * 2 - 8, r.left + r.width / 2 - half)) + 'px';
    card.style.top = Math.max(8 + scrollY, r.top + scrollY - card.offsetHeight - 10) + 'px';
    act.focus({ preventScroll: true });
  }
  function renderBuoys() {
    closeCard(); buoys.textContent = '';
    const next = events.filter((e) => !e.past).sort((a, b) => String(a.startsAt || '9').localeCompare(String(b.startsAt || '9'))).slice(0, innerWidth < 700 ? 2 : 3);
    next.forEach((ev, i) => {
      const b = el('button', 'buoy'); b.type = 'button';
      b.style.left = (innerWidth < 700 ? [58, 82] : [66, 78, 90])[i] + '%';
      b.style.animationDelay = -i * 0.9 + 's';
      b.setAttribute('aria-label', 'Event: ' + [ev.title, ev.date].filter(Boolean).join(', '));
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'buoy-card');
      b.append(el('span', 'buoy__tag', ev.date || ev.title), el('i', 'buoy__float'));
      b.onclick = () => openCard(ev, b);
      buoys.append(b);
    });
  }
  function placeBuoys(level) {
    buoys.hidden = level === null;
    creditBox.hidden = level === null || !live;
    if (level !== null) creditBox.style.top = level + 'px';
    if (level === null) closeCard(); else buoys.style.top = level + 'px';
  }
  document.body.append(buoys, card);
  /* Open-Meteo asks for a credit link wherever its data is shown */
  const credit = el('a', 'sky-credit', 'Weather data by Open-Meteo.com');
  credit.href = 'https://open-meteo.com/'; credit.target = '_blank'; credit.rel = 'noopener noreferrer';
  const creditBox = el('div', 'sky-credit-box'); creditBox.append(credit); creditBox.hidden = true; document.body.append(creditBox);
  async function loadSky() {
    try {
      const d = await (await fetch('/api/sky', { headers: { Accept: 'application/json' } })).json();
      if (Number.isFinite(d.lat) && Number.isFinite(d.lon)) { here = { lat: d.lat, lon: d.lon }; astro = null; }
      if (!fake && d.weather && Number.isFinite(d.weather.cloud)) { weather = d.weather; live = true; }
      draw(last);
    } catch (e) { /* static hosting or offline: time zone guess, no weather */ }
  }
  setInterval(() => { if (!document.hidden) loadSky(); }, 15 * 60 * 1000);
  addEventListener('sea:events', (e) => { events = Array.isArray(e.detail) ? e.detail : []; renderBuoys(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCard(true); });
  addEventListener('pointerdown', (e) => { if (!card.contains(e.target) && !(openBtn && openBtn.contains(e.target))) closeCard(); });
  let wasNarrow = innerWidth < 700;
  addEventListener('resize', () => { closeCard(); if (wasNarrow !== innerWidth < 700) { wasNarrow = !wasNarrow; renderBuoys(); } });

  function draw(t) {
    depth += (scrollY - depth) * (still ? 1 : 0.1);
    const k = Math.min(1, depth / Math.max(1, document.documentElement.scrollHeight - innerHeight)), T = still ? 0 : t / 1000;
    const level = seaLevel();
    seaY = level === null ? 0 : level;
    update();
    document.body.dataset.sky = when;
    placeBuoys(level);
    const sea = level === null ? -60 : level - scrollY; /* follows the real scroll, so it stays glued to the text */
    document.body.classList.toggle('at-surface', sea > 70);
    if (sea > -12) surface(sea, T);
    x.save();
    x.beginPath(); x.moveTo(0, wave(0, sea, T));
    for (let a = 12; a <= W + 12; a += 12) x.lineTo(a, wave(a, sea, T));
    x.lineTo(W + 12, H); x.lineTo(0, H); x.closePath(); x.clip(); /* everything below is underwater */
    /* darkens gradually over the whole page: bright at the surface, deep navy only near the bottom */
    const span = Math.max(H, document.documentElement.scrollHeight - seaY);
    for (let y = Math.max(0, Math.floor(sea) - 8); y < H; y += 6) {
      const m = Math.max(0, Math.min(1, (y - sea) / span));
      R(0, y, W, 7, `rgb(${SKIES[when].water.map((v, i) => Math.round(v + ([5, 10, 20][i] - v) * m))})`);
    }
    if (k < 0.4) { x.globalAlpha = 0.12 * (1 - k / 0.4); for (let i = 0; i < 6; i++) for (let y = 0; y < H * 0.6; y += 6) R(n(i + 60) * W + y * 0.35 + Math.sin(T / 1.5 + i) * 10, Math.max(0, sea) + y, 16, 6, '#cff6ff'); x.globalAlpha = 1; }
    for (let i = 0; i < 90; i++) R(n(i) * W, wrap(n(i + 3) * H + T * (3 + n(i) * 8) - depth * 0.35, H), 2, 2, '#bee0f840');
    for (let i = 0; i < (W < 600 ? 12 : 24); i++) {
      const d = i % 2 ? 1 : -1, glow = k > 0.45 && i % 3 === 0;
      fish(wrap(n(i + 32) * W + T * (8 + n(i + 40) * 26) * d, W + 120) - 60, wrap(n(i + 7) * H - depth * 0.3, H), 1.2 + n(i + 9) * 2, d, glow ? '#0b515e' : i % 5 ? '#04192a' : '#0a3550', glow ? '#52cdd6' : '#3f7f9f');
    }
    deep(k, T);
    x.globalAlpha = sm(0.04, 0.2, k); /* seaweed only once you're down there */
    for (let i = 0; i < W / 40; i++) { const h = 40 + n(i) * 90; for (let y = 0; y < h; y += 4) R(i * 40 + Math.sin(T + i + y / 30) * y / 9, H - y, 5, 5, i % 3 ? '#1d6b55' : '#3fa36a'); }
    x.restore();
    if (sea > -12) { x.strokeStyle = 'rgba(205,240,250,.75)'; x.lineWidth = 2; x.beginPath(); for (let a = 0; a <= W + 12; a += 12) x.lineTo(a, wave(a, sea, T)); x.stroke(); }
    meter.textContent = Math.max(0, Math.round((depth - seaY) / 2)) + ' m';
  }
  function size() { W = innerWidth; H = innerHeight; c.width = W / 2; c.height = H / 2; x.setTransform(0.5, 0, 0, 0.5, 0, 0); draw(last); }
  addEventListener('resize', size); size(); loadSky();
  /* the hero is rendered by React after this file runs, so redraw once it shows up */
  const ready = new MutationObserver(() => { if (document.querySelector('.g-lead')) { ready.disconnect(); draw(last); } });
  ready.observe(document.getElementById('root'), { childList: true, subtree: true });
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


/* Submarine scroll indicator + depth facts */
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
  /* facts pop up at random spots on the left edge, at random times, then fade away */
  let lastFact = -1;
  const later = () => setTimeout(popFact, 4000 + Math.random() * 7000);
  function popFact() {
    if (document.hidden || document.body.classList.contains('at-surface')) return later();
    let i; do { i = Math.floor(Math.random() * FACTS.length); } while (i === lastFact && FACTS.length > 1);
    lastFact = i;
    fact.querySelector('b').textContent = FACTS[i][1]; fact.querySelector('span').textContent = FACTS[i][2];
    fact.style.top = (14 + Math.random() * 56).toFixed(1) + 'vh';
    fact.classList.add('on');
    setTimeout(() => { fact.classList.remove('on'); later(); }, 5500);
  }
  setTimeout(popFact, 2500);

  let lastY = scrollY, tilt = 0, vel = 0;
  (function loop() {
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight), k = Math.min(1, scrollY / max);
    vel += ((scrollY - lastY) - vel) * 0.2; lastY = scrollY;
    tilt += ((still ? 0 : Math.max(-1, Math.min(1, vel / 18))) - tilt) * 0.12;
    const top = 84 + k * Math.max(0, innerHeight - 84 - 130);
    sub.style.transform = `translateY(${top.toFixed(1)}px) rotate(${(-tilt * 38).toFixed(1)}deg)`;
    sub.style.setProperty('--lamp', Math.min(1, Math.max(0, (k - 0.12) / 0.2)).toFixed(2));
    requestAnimationFrame(loop);
  })();
})();
