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
  /* ---- smooth sky: colours are blended continuously by the sun's height above the horizon, so sunset slides
     through dusk into darkness (and back out through dawn) instead of snapping between presets.
     K(sun altitude in degrees, sky gradient top/middle/horizon, cloud light/shade, water rgb) ---- */
  const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mixC = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const K = (alt, sky, cloud, water) => ({ alt, sky: sky.map(hexRGB), cloud: cloud.map(hexRGB), water });
  const NIGHT = K(-18, ['#040920', '#0d1a40', '#263d6b'], ['#2c3d66', '#1f2e52'], [18, 58, 98]);
  const DAY = K(16, ['#81cbe8', '#a8dcef', '#f1f9ff'], ['#eef8fc', '#cfe4ec'], [40, 128, 174]);
  const EVENING = [NIGHT,
    K(-10, ['#0a1236', '#2a2a66', '#6a4580'], ['#3a3a68', '#2a2a52'], [28, 62, 106]),
    K(-4, ['#1c2158', '#7b4573', '#e8796f'], ['#c0707f', '#7e4a78'], [42, 68, 116]),
    K(0, ['#2c2a63', '#b25578', '#ffab66'], ['#e9909a', '#a95c86'], [52, 74, 124]),
    K(6, ['#4a68ad', '#df94a0', '#ffc994'], ['#f6c9c4', '#d09aae'], [46, 102, 150]), DAY];
  const MORNING = [NIGHT,
    K(-10, ['#0d1a45', '#2f3270', '#6a5290'], ['#3a4070', '#2c3258'], [28, 64, 108]),
    K(-4, ['#34457f', '#9a76a0', '#f0a58f'], ['#e6a9a8', '#a97c9a'], [40, 86, 138]),
    K(0, ['#8fb3e0', '#f3c3c9', '#ffe6c4'], ['#fff1ee', '#ecc9d2'], [46, 112, 158]),
    K(6, ['#86bfe6', '#c4dff0', '#fff0d8'], ['#fbf4f0', '#e2d6dc'], [44, 122, 168]), DAY];
  function palette(alt, morning) {
    const T = morning ? MORNING : EVENING;
    if (alt <= T[0].alt) return T[0];
    if (alt >= T[T.length - 1].alt) return T[T.length - 1];
    let i = 1; while (alt > T[i].alt) i++;
    const a = T[i - 1], b = T[i], t = (alt - a.alt) / (b.alt - a.alt);
    return { sky: a.sky.map((c, j) => mixC(c, b.sky[j], t)), cloud: a.cloud.map((c, j) => mixC(c, b.cloud[j], t)), water: mixC(a.water, b.water, t) };
  }
  const rgbStr = (c) => `rgb(${c.map(Math.round)})`;
  let pal = palette(30, false), sunAlt = 30, sunX = null, moonX = null;
  /* ?sky=dawn|day|sunset|night freezes the picture at one look: [sun altitude, morning?] */
  const FORCED = { dawn: [0, true], day: [30, false], sunset: [0, false], night: [-30, false] };

  /* ---- parameters. Any of these can go in the page URL (or in window.SKY_DEFAULTS, which the URL overrides):
     ?lat=35.68&lon=139.69        a position
     ?place=Tokyo                 a place name (looked up by /api/sky)
     ?ip=203.0.113.9              the position of an IP address (looked up by /api/sky)
     ?time=2026-06-21T20:30       a moment. Without a zone it is the local time at the place; ISO with Z or +hh:mm,
                                  a bare 18:30 (today, at the place) and epoch seconds/milliseconds also work
     ?speed=600                   how fast the clock runs (1 = real time, 0 = frozen), e.g. 600 = ten minutes per second
     ?weather=clear|cloudy|rain|snow|fog,  ?sky=dawn|day|sunset|night   ---- */
  const query = new URLSearchParams(location.search), DEF = window.SKY_DEFAULTS || {};
  const param = (k) => { const v = query.get(k); return v !== null && v !== '' ? v : DEF[k] != null ? String(DEF[k]) : null; };
  const forced = param('sky');
  const year = new Date().getFullYear();
  /* until /api/sky answers (or if it can't), guess the longitude from the time zone */
  let here = { lat: 40.4, lon: -Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset()) / 4, tz: null };
  const inRange = (v, lim) => v !== null && Number.isFinite(+v) && Math.abs(+v) <= lim;
  let explicit = inRange(param('lat'), 90) && inRange(param('lon'), 180);
  let skyDone; const skyReady = new Promise((r) => (skyDone = r)); /* settles once the first position/weather lookup has finished */
  if (explicit) here = { lat: +param('lat'), lon: +param('lon'), tz: param('tz') };
  const PREVIEW = { clear: { cloud: 0, code: 0 }, cloudy: { cloud: 100, code: 3 }, rain: { cloud: 90, code: 63 }, snow: { cloud: 90, code: 73 }, fog: { cloud: 100, code: 45 } };
  let fake = Object.hasOwn(PREVIEW, param('weather')) ? PREVIEW[param('weather')] : null;
  let weather = fake, live = false;

  /* ---- the clock: real time unless ?time= / ?speed= / SkyClock say otherwise. It is read from Date.now() every frame, so
     the sun keeps moving while the page stays open, even after a background tab wakes up. ---- */
  function zoneOffset(ms) { /* ms the place's clock is ahead of UTC at that instant */
    if (here.tz) try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: here.tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms).map((q) => [q.type, q.value]));
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
    } catch (e) { /* unknown zone name: fall through to the longitude */ }
    return Math.round(here.lon / 15 * 36e5);
  }
  const fromLocal = (localMs) => { const g = localMs - zoneOffset(localMs); return localMs - zoneOffset(g); };
  const clock = {
    anchor: Date.now(), wall: Date.now(), speed: 1, paused: false, loop: null,
    now() {
      let t = this.paused ? this.anchor : this.anchor + (Date.now() - this.wall) * this.speed;
      if (this.loop) t = this.loop.from + ((((t - this.loop.from) % this.loop.span) + this.loop.span) % this.loop.span);
      return t;
    },
    set(ms) { this.anchor = ms; this.wall = Date.now(); },
    setSpeed(v) { const t = this.now(); this.anchor = t; this.wall = Date.now(); this.speed = v; },
    pause() { this.anchor = this.now(); this.paused = true; },
    play() { this.wall = Date.now(); this.paused = false; },
  };
  const speedP = +param('speed');
  if (param('speed') !== null && Number.isFinite(speedP)) clock.speed = Math.max(0, Math.min(speedP, 2e5));
  /* a ?time= that is local to the place has to be re-worked once we learn the real time zone */
  let timeSpec = null, specUtc = 0;
  function resolveTime(spec) { /* -> UTC ms, or null */
    const s = spec.trim();
    if (/^\d{9,13}$/.test(s)) return { utc: s.length <= 10 ? +s * 1000 : +s };
    let m = /^(\d{1,2}):(\d{2})$/.exec(s);
    if (m) return { local: () => { const d = new Date(Date.now() + zoneOffset(Date.now())); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), +m[1], +m[2]); } };
    if (/(Z|[+-]\d\d:?\d\d)$/i.test(s) && !isNaN(Date.parse(s))) return { utc: Date.parse(s) };
    const loc = Date.parse(s.replace(' ', 'T') + 'Z'); /* read as if UTC, then it is the place's wall clock */
    return isNaN(loc) ? null : { local: () => loc };
  }
  function applyZone() {
    if (!timeSpec || !timeSpec.local) return;
    const u = fromLocal(timeSpec.local()); clock.anchor += u - specUtc; specUtc = u;
  }
  if (param('time')) {
    timeSpec = resolveTime(param('time'));
    if (timeSpec) { specUtc = timeSpec.local ? fromLocal(timeSpec.local()) : timeSpec.utc; clock.set(specUtc); }
  }

  /* standard low-precision astronomy formulas, as used by the SunCalc library */
  const rad = Math.PI / 180, tilt = 23.4397 * rad;
  const equatorial = (l, b) => ({ ra: Math.atan2(Math.sin(l) * Math.cos(tilt) - Math.tan(b) * Math.sin(tilt), Math.cos(l)), dec: Math.asin(Math.sin(b) * Math.cos(tilt) + Math.cos(b) * Math.sin(tilt) * Math.sin(l)) });
  function horizontal(d, c, loc) { /* az: 0 = south, positive = west */
    const H = rad * (280.16 + 360.9856235 * d) + loc.lon * rad - c.ra, phi = loc.lat * rad;
    return { az: Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi)) / rad, alt: Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H)) / rad };
  }
  function astronomy(time, loc = here) {
    const d = time / 864e5 - 10957.5;
    const M = rad * (357.5291 + 0.98560028 * d), L = M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 102.9372) + Math.PI;
    const sun = equatorial(L, 0);
    const mM = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
    const moon = equatorial(rad * (218.316 + 13.176396 * d) + rad * 6.289 * Math.sin(mM), rad * 5.128 * Math.sin(F));
    const far = 149598000, near = 385001 - 20905 * Math.cos(mM);
    const sep = Math.acos(Math.sin(sun.dec) * Math.sin(moon.dec) + Math.cos(sun.dec) * Math.cos(moon.dec) * Math.cos(sun.ra - moon.ra));
    const inc = Math.atan2(far * Math.sin(sep), near - far * Math.cos(sep));
    const side = Math.atan2(Math.cos(sun.dec) * Math.sin(sun.ra - moon.ra), Math.sin(sun.dec) * Math.cos(moon.dec) - Math.cos(sun.dec) * Math.sin(moon.dec) * Math.cos(sun.ra - moon.ra));
    return { sun: horizontal(d, sun, loc), moon: { ...horizontal(d, moon, loc), lit: (1 + Math.cos(inc)) / 2, waxing: side < 0 } };
  }
  let astro = astronomy(clock.now()), when = 'day', dark = 0;
  function update() { /* every frame: the maths is a few dozen operations, and this is what makes the sun visibly creep */
    astro = astronomy(clock.now());
    const f = Object.hasOwn(FORCED, forced) ? FORCED[forced] : null;
    sunAlt = f ? f[0] : astro.sun.alt;
    const morning = f ? f[1] : astro.sun.az < 0;
    pal = palette(sunAlt, morning);
    dark = sm(2, -12, sunAlt); /* 0 in daylight, 1 once it is properly dark */
    when = f ? forced : sunAlt > 6 ? 'day' : sunAlt < -6 ? 'night' : morning ? 'dawn' : 'sunset';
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
    const t = sm(2, 14, sunAlt), c = mixC([255, 150, 90], [255, 223, 133], t).map(Math.round).join(',');
    const halo = x.createRadialGradient(sx + s / 2, sy + s / 2, s / 3, sx + s / 2, sy + s / 2, s * 2);
    halo.addColorStop(0, `rgba(${c},.6)`); halo.addColorStop(1, `rgba(${c},0)`);
    R(sx - s * 1.5, sy - s * 1.5, s * 4, s * 4, halo);
    R(sx, sy, s, s, rgbStr(mixC([255, 154, 92], [255, 223, 133], t))); R(sx - s * 0.07, sy + s * 0.12, s * 1.14, s * 0.76, rgbStr(mixC([255, 180, 115], [255, 234, 167], t)));
  }
  function drawMoon(mx, my, size) { /* real phase, drawn as blocks; creamy and bright in the dark, pale in daylight */
    const N = 10, c = size / N, { lit, waxing } = astro.moon, lc = rgbStr(mixC([255, 255, 255], [244, 241, 208], dark)), la = lerp(0.85, 1, dark);
    x.save(); x.globalAlpha *= la;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const u = ((i + 0.5) / N) * 2 - 1, v = ((j + 0.5) / N) * 2 - 1;
      if (u * u + v * v > 1.04) continue;
      const side = (waxing ? u : -u) * (here.lat < 0 ? -1 : 1);
      const bright = side >= (1 - 2 * lit) * Math.sqrt(Math.max(0, 1 - v * v));
      if (bright) R(mx + i * c, my + j * c, c + 0.6, c + 0.6, lc);
      else if (dark > 0.02) R(mx + i * c, my + j * c, c + 0.6, c + 0.6, `rgba(160,180,220,${(0.14 * dark).toFixed(3)})`);
    }
    x.restore();
  }
  /* warm glow that spreads along the horizon around the setting / rising sun */
  function horizonGlow(gx, sea) {
    const g = sm(-14, -2, sunAlt) * (1 - sm(2, 14, sunAlt)); if (g < 0.01) return;
    const r = Math.max(W * 0.65, 420);
    x.save(); x.translate(gx, sea + 6); x.scale(1, 0.62);
    const gg = x.createRadialGradient(0, 0, 0, 0, 0, r);
    gg.addColorStop(0, `rgba(255,150,90,${(0.6 * g).toFixed(3)})`); gg.addColorStop(0.45, `rgba(235,95,120,${(0.25 * g).toFixed(3)})`); gg.addColorStop(1, 'rgba(255,120,100,0)');
    x.fillStyle = gg; x.fillRect(-r, -r, r * 2, r * 2); x.restore();
  }
  /* glittering path of the sun / moon across the water (called while clipped to the sea) */
  function glints(cx, sea, T, col, k) {
    if (cx === null || k < 0.02) return;
    const len = Math.min(H * 0.4, H - sea);
    for (let y = 8; y < len; y += 5) {
      const f = 1 - y / len, w = (10 + y * 0.5) * (0.35 + 0.65 * Math.abs(Math.sin(T * 1.7 + y * 0.9)));
      R(cx + Math.sin(T * 1.1 + y * 0.21) * y * 0.1 - w / 2, sea + y, w, 2, `rgba(${col},${(k * f * 0.8).toFixed(3)})`);
    }
  }
  /* ---- constellations: real star positions (J2000: RA in hours, Dec in degrees, magnitude), turned into sky positions for the
     place and moment on screen. Only drawn after the visitor taps the "i" button. [name, stars[[ra, dec, mag]], lines[[a, b]]] ---- */
  const CONST = [
    ['Orion', [[5.919, 7.407, 0.5], [5.242, -8.202, 0.1], [5.419, 6.350, 1.6], [5.533, -0.299, 2.2], [5.604, -1.202, 1.7], [5.679, -1.943, 1.8], [5.796, -9.670, 2.1], [5.585, 9.934, 3.4]], [[7, 0], [7, 2], [0, 5], [2, 3], [3, 4], [4, 5], [5, 6], [3, 1]]],
    ['Taurus', [[4.599, 16.509, 0.9], [5.438, 28.608, 1.7], [5.627, 21.143, 3.0], [4.330, 15.628, 3.6], [4.477, 19.180, 3.5], [3.791, 24.105, 1.6]], [[2, 0], [0, 3], [3, 4], [4, 1]]],
    ['Gemini', [[7.577, 31.888, 1.6], [7.755, 28.026, 1.1], [6.629, 16.399, 1.9], [6.732, 25.131, 2.9], [6.383, 22.514, 3.1], [6.248, 22.507, 3.3], [7.335, 21.982, 3.5]], [[0, 3], [3, 4], [4, 5], [1, 6], [6, 2]]],
    ['Canis Major', [[6.752, -16.716, -1.5], [6.378, -17.956, 2.0], [6.977, -28.972, 1.5], [7.140, -26.393, 1.8], [7.402, -29.303, 2.4]], [[1, 0], [0, 3], [3, 4], [3, 2]]],
    ['Leo', [[10.139, 11.967, 1.4], [10.333, 19.842, 2.1], [11.235, 20.524, 2.6], [11.818, 14.572, 2.1], [11.237, 15.430, 3.3], [10.122, 16.763, 3.5], [10.278, 23.417, 3.4], [9.764, 23.774, 3.0], [9.879, 26.007, 3.9]], [[0, 5], [5, 1], [1, 6], [6, 8], [8, 7], [0, 4], [4, 3], [3, 2], [2, 4], [2, 1]]],
    ['Bootes', [[14.261, 19.182, -0.05], [14.750, 27.074, 2.4], [14.535, 38.308, 3.0], [15.258, 33.315, 3.5], [14.531, 30.371, 3.6]], [[0, 4], [4, 2], [2, 3], [3, 1], [1, 0]]],
    ['Scorpius', [[16.490, -26.432, 1.0], [16.090, -19.805, 2.6], [16.006, -22.622, 2.3], [16.598, -28.216, 2.8], [16.836, -34.293, 2.3], [16.909, -42.362, 3.6], [17.203, -43.239, 3.3], [17.622, -42.998, 1.9], [17.560, -37.104, 1.6]], [[1, 2], [2, 0], [0, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]]],
    ['Lyra', [[18.616, 38.784, 0.0], [18.835, 33.363, 3.5], [18.982, 32.690, 3.2], [18.746, 37.605, 4.3], [18.908, 36.899, 4.2]], [[0, 3], [3, 4], [4, 2], [2, 1], [1, 3]]],
    ['Cygnus', [[20.690, 45.280, 1.3], [20.370, 40.257, 2.2], [19.512, 27.960, 3.2], [20.770, 33.970, 2.5], [19.750, 45.131, 2.9]], [[0, 1], [1, 2], [4, 1], [1, 3]]],
    ['Aquila', [[19.846, 8.868, 0.8], [19.922, 6.407, 3.7], [19.771, 10.613, 2.7]], [[2, 0], [0, 1]]],
    ['Pegasus', [[23.079, 15.205, 2.5], [23.063, 28.083, 2.4], [0.220, 15.184, 2.8], [0.140, 29.091, 2.1]], [[0, 1], [1, 3], [3, 2], [2, 0]]],
    ['Cassiopeia', [[0.153, 59.150, 2.3], [0.675, 56.537, 2.2], [0.945, 60.717, 2.5], [1.430, 60.235, 2.7], [1.907, 63.670, 3.4]], [[0, 1], [1, 2], [2, 3], [3, 4]]],
    ['Big Dipper', [[11.062, 61.751, 1.8], [11.031, 56.382, 2.4], [11.897, 53.695, 2.4], [12.257, 57.033, 3.3], [12.900, 55.960, 1.8], [13.399, 54.925, 2.2], [13.792, 49.313, 1.9]], [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]]],
    ['Southern Cross', [[12.443, -63.099, 0.8], [12.795, -59.689, 1.3], [12.519, -57.113, 1.6], [12.252, -58.749, 2.8]], [[0, 2], [1, 3]]],
  ].map(([name, st, lines]) => ({ name, lines, st: st.map(([ra, dec, mag]) => ({ ra: ra * 15 * rad, dec: dec * rad, mag })) }));
  let constOn = false, constNames = [], keepConst = false; /* keepConst: the demo page keeps the lines on through the daytime */
  function drawConstellations(sea, top, a, T) {
    const d = clock.now() / 864e5 - 10957.5, room = Math.max(120, sea - top - 80), seen = [];
    x.save(); x.lineCap = 'round';
    for (const cn of CONST) {
      const pts = cn.st.map((st) => {
        const h = horizontal(d, st, here); if (h.alt < 3 || Math.abs(h.az) > 128) return null;
        const az = here.lat < 0 ? -Math.sign(h.az) * (180 - Math.abs(h.az)) : h.az; /* same mirroring as the sun and moon */
        return { x: (0.5 + az / 250) * W, y: sea - Math.min(1.2, h.alt / 75) * room, mag: st.mag };
      });
      let drawn = 0;
      x.strokeStyle = `rgba(170,205,255,${(0.5 * a).toFixed(3)})`; x.lineWidth = 2; x.beginPath();
      for (const [i, j] of cn.lines) { const p = pts[i], q = pts[j]; if (p && q && p.y < sea - 6 && q.y < sea - 6) { x.moveTo(p.x, p.y); x.lineTo(q.x, q.y); drawn++; } }
      x.stroke();
      if (!drawn) continue;
      seen.push(cn.name);
      for (const p of pts) {
        if (!p || p.y > sea - 6) continue;
        const sz = p.mag < 1 ? 10 : p.mag < 2.2 ? 8 : p.mag < 3.2 ? 6 : 4;
        R(p.x - sz / 2, p.y - sz / 2, sz, sz, `rgba(235,244,255,${(0.95 * a).toFixed(3)})`);
      }
    }
    x.restore();
    constNames = seen;
  }
  const CLOUDS = [[0.08, 0.02, 20], [0.56, 0.01, 12], [0.38, 0.34, 15], [-0.07, 0.4, 11], [0.86, 0.45, 14], [0.22, 0.15, 13], [0.72, 0.2, 18], [0.47, 0.5, 10], [0.94, 0.05, 16], [0.14, 0.52, 12], [0.64, 0.42, 17], [0.31, 0.04, 22], [0.78, 0.55, 11], [0.02, 0.24, 19]];

  function cloud(a, b, s) {
    for (const [i, j, w, h] of PUFF) R(Math.round(a + i * s), Math.round(b + j * s), w * s, h * s, rgbStr(pal.cloud[0]));
    for (const [i, j, w, h] of SHADE) R(a + i * s, b + j * s, w * s, h * s, rgbStr(pal.cloud[1]));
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
    const g = x.createLinearGradient(0, sea - H * 0.75, 0, sea), [hi, mid, low] = pal.sky.map(rgbStr);
    g.addColorStop(0, hi); g.addColorStop(0.6, mid); g.addColorStop(1, low);
    R(0, 0, W, sea + 8, g);
    const top = sea - seaY, u = Math.max(0.5, Math.min(1.15, W / 1300)); /* top = where the page's first pixel is now */
    const clear = 1 - cover() * 0.85, preview = Object.hasOwn(FORCED, forced);
    const starK = sm(-5, -16, sunAlt); /* stars fade in as the sky darkens */
    if (starK > 0.01) for (let i = 0; i < 110; i++) R(n(i + 200) * W, top + n(i + 320) * seaY * 0.85, i % 9 ? 2 : 4, i % 9 ? 2 : 4, `rgba(232,241,255,${((0.35 + 0.55 * Math.abs(Math.sin(T * 0.8 + i))) * clear * starK).toFixed(3)})`);
    if (constOn && starK > 0.02) drawConstellations(sea, top, starK * clear, T);
    x.save(); x.globalAlpha = Math.max(0.15, 1 - Math.max(0, cover() - 0.5) * 1.6); /* heavy cloud hides sun and moon */
    const bu = W < 600 ? 0.85 : u; /* the sun and moon stay big enough to see on a phone */
    const ss = 100 * bu, ms = 70 * bu;
    sunX = moonX = null;
    if (preview) {
      if (when === 'night') { drawMoon(W * (W < 600 ? 0.06 : 0.83), W < 600 ? sea - 135 : top + 84, ms); moonX = W * (W < 600 ? 0.06 : 0.83) + ms / 2; }
      else {
        const px = W * (when === 'dawn' ? 0.06 : 0.82), py = when === 'day' ? (W < 600 ? sea - 135 : top + 62) : sea - ss * 0.75;
        horizonGlow(px + ss / 2, sea); drawSun(px, py, ss); sunX = px + ss / 2;
      }
    } else {
      /* bodies keep going below the horizon so they sink into the water (the sea is painted over them) */
      if (astro.moon.alt > -9) { const [mx, my] = place(astro.moon, sea, top, ms); drawMoon(mx, my, ms); moonX = mx + ms / 2; }
      if (astro.sun.alt > -14) { const [sx, sy] = place(astro.sun, sea, top, ss); horizonGlow(sx + ss / 2, sea); drawSun(sx, sy, ss); sunX = sx + ss / 2; }
    }
    x.restore();
    const grey = Math.max(0, cover() - 0.55) * 1.5 + (raining() ? 0.2 : 0);
    if (grey > 0) R(0, 0, W, sea + 8, `rgba(${when === 'night' ? '30,36,52' : '150,166,180'},${Math.min(0.62, grey)})`);
    const count = Math.round(1 + cover() * (CLOUDS.length - 1));
    for (const [cx, cy, cs] of CLOUDS.slice(0, W < 600 ? Math.ceil(count * 0.7) : count)) {
      const size = cs * u, span = W + size * 20;
      cloud(wrap(cx * W + T * cs * 0.25 + size * 20, span) - size * 20, top + cy * seaY + 18, size);
    }
    if (raining()) for (let i = 0; i < W / 9; i++) R(wrap(n(i + 400) * W - T * 60, W), wrap(n(i + 500) * sea + T * 620, Math.max(1, sea)), 2, 14, `rgba(${mixC([70,105,145],[210,235,255],dark).map(Math.round)},${lerp(0.75, 0.55, dark).toFixed(2)})`);
    if (snowing()) for (let i = 0; i < W / 9; i++) R(wrap(n(i + 400) * W + Math.sin(T + i) * 18, W), wrap(n(i + 500) * sea + T * (30 + n(i) * 30), Math.max(1, sea)), 4, 4, `rgba(${mixC([140,165,195],[255,255,255],dark).map(Math.round)},.9)`);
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

  /* ---- the "i" button + bubble for the constellations. Only offered at night, while the sky is on screen. ---- */
  const css = document.createElement('style');
  css.textContent = `.sky-i{position:fixed;left:14px;z-index:6;width:34px;height:34px;border-radius:50%;border:2px solid rgba(207,238,255,.6);background:rgba(8,28,48,.85);color:#cfeeff;font:italic 700 18px/1 Georgia,serif;cursor:pointer;padding:0;box-shadow:0 3px 10px rgba(0,0,0,.35)}
.sky-i[hidden],.sky-info[hidden]{display:none}.sky-i:hover,.sky-i[aria-expanded=true]{background:#1d4f7a}.sky-i:focus-visible,.sky-info button:focus-visible{outline:2px solid #ffd166;outline-offset:2px}
.sky-info{position:fixed;left:14px;z-index:6;width:min(300px,calc(100vw - 28px));overflow:auto;padding:12px 14px 12px;background:rgba(8,28,48,.92);border:2px solid rgba(207,238,255,.35);border-radius:16px;color:#e8f4ff;font:.82rem/1.45 system-ui,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,.4)}
.sky-info h3{margin:0 28px 6px 0;font:600 1rem "Pixelify Sans",system-ui,sans-serif;color:#ffd166}.sky-info p{margin:0 0 8px}.sky-info b{color:#cfeeff}
.sky-lapse{display:block;margin:2px 0 8px;padding:6px 12px;border-radius:999px;border:2px solid rgba(207,238,255,.5);background:rgba(255,255,255,.1);color:#e8f4ff;font:600 .8rem system-ui,sans-serif;cursor:pointer}.sky-lapse:hover,.sky-lapse[aria-pressed=true]{background:#1d4f7a}.sky-lapse:focus-visible{outline:2px solid #ffd166;outline-offset:2px}.sky-note{margin:0}
.sky-x{position:absolute;top:8px;right:8px;width:26px;height:26px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;font:600 16px/1 system-ui;cursor:pointer;padding:0}.sky-x:hover{background:rgba(255,255,255,.25)}`;
  document.head.append(css);
  const iBtn = el('button', 'sky-i', 'i'), info = el('div', 'sky-info');
  iBtn.type = 'button'; iBtn.hidden = true; iBtn.setAttribute('aria-label', 'What are these stars? Show constellations'); iBtn.setAttribute('aria-expanded', 'false'); iBtn.setAttribute('aria-controls', 'sky-info');
  info.id = 'sky-info'; info.hidden = true; info.setAttribute('role', 'region'); info.setAttribute('aria-label', 'About the night sky');
  const xBtn = el('button', 'sky-x', '\u00d7'); xBtn.type = 'button'; xBtn.setAttribute('aria-label', 'Close this panel (the constellations stay up)');
  const infoNow = el('p'), infoWhy = el('p');
  const lapseBtn = el('button', 'sky-lapse', 'Watch the sky turn'); lapseBtn.type = 'button'; lapseBtn.setAttribute('aria-pressed', 'false');
  infoWhy.innerHTML = 'The lines join real stars into <b>constellations</b>, patterns people have drawn for thousands of years. The stars in each one are really very far apart. They rise and set because <b>Earth spins</b> (15\u00b0 every hour), and the whole sky also slides about 1\u00b0 a night as Earth orbits the Sun, which is why winter and summer skies look different.';
  info.append(el('h3', '', 'Tonight\u2019s sky'), xBtn, infoNow, infoWhy, lapseBtn, el('p', 'sky-note', 'This view looks toward the equator, so some northern or southern constellations sit off the edge of the screen.'));
  document.body.append(iBtn, info);
  /* "Watch the sky turn": runs the clock fast so Earth's spin visibly carries the stars (and the Moon) across the sky,
     then puts the real time back exactly where it would have been */
  let lapse = null;
  function setLapse(on) {
    if (on && !lapse) { lapse = { wall: Date.now(), t: clock.now(), speed: clock.speed, paused: clock.paused }; clock.play(); clock.setSpeed(2400); }
    else if (!on && lapse) { clock.setSpeed(lapse.speed); clock.set(lapse.t + (lapse.paused ? 0 : (Date.now() - lapse.wall) * lapse.speed)); if (lapse.paused) clock.pause(); lapse = null; }
    lapseBtn.setAttribute('aria-pressed', String(!!lapse)); lapseBtn.textContent = lapse ? 'Back to real time' : 'Watch the sky turn';
  }
  lapseBtn.onclick = () => setLapse(!lapse);
  /* the lines and the "i" panel are separate: closing the panel leaves the constellations up, and they stay until
     "Hide constellations" is pressed (the choice is remembered on this device) */
  const KEY = 'sky-constellations';
  function setPanel(open) {
    infoOpen = open; info.hidden = !open; iBtn.setAttribute('aria-expanded', String(open));
    if (!open) setLapse(false);
  }
  function setConst(on) {
    constOn = on; if (!on) { keepConst = false; constNames = []; setPanel(false); }
    try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (e) { /* storage blocked: lines just last for this visit */ }
  }
  const hideBtn = el('button', 'sky-lapse', 'Hide constellations'); hideBtn.type = 'button';
  hideBtn.onclick = () => { setConst(false); iBtn.focus(); };
  lapseBtn.after(hideBtn);
  iBtn.onclick = () => { if (infoOpen) setPanel(false); else { setConst(true); setPanel(true); } };
  xBtn.onclick = () => { setPanel(false); iBtn.focus(); };
  try { if (localStorage.getItem(KEY)) constOn = true; } catch (e) { /* ignore */ }
  let shownNames = '', infoOpen = false;
  function skyUI(show, sea) {
    iBtn.hidden = !show;
    if (!show) { if (infoOpen) setPanel(false); return; }
    info.hidden = !infoOpen;
    iBtn.style.top = Math.max(64, sea - 52) + 'px';
    info.style.bottom = Math.max(8, innerHeight - (sea - 60)) + 'px'; info.style.maxHeight = Math.max(140, sea - 76) + 'px';
    if (infoOpen) {
      const t = constNames.length ? '<b>Above the horizon now:</b> ' + constNames.join(', ') + '.' : 'No named constellation is on screen right now.';
      if (t !== shownNames) { shownNames = t; infoNow.innerHTML = t; }
    }
  }
  /* Open-Meteo asks for a credit link wherever its data is shown */
  const credit = el('a', 'sky-credit', 'Weather data by Open-Meteo.com');
  credit.href = 'https://open-meteo.com/'; credit.target = '_blank'; credit.rel = 'noopener noreferrer';
  const creditBox = el('div', 'sky-credit-box'); creditBox.append(credit); creditBox.hidden = true; document.body.append(creditBox);
  async function loadSky() {
    /* the server turns ?place= / ?ip= into a position, and returns the weather and time zone for wherever we are */
    const ask = new URLSearchParams();
    if (explicit) { ask.set('lat', here.lat); ask.set('lon', here.lon); } else for (const k of ['place', 'ip']) if (param(k)) ask.set(k, param(k));
    if (explicit && fake) return skyDone(); /* nothing the server could add */
    try {
      const d = await (await fetch('/api/sky' + (String(ask) ? '?' + ask : ''), { headers: { Accept: 'application/json' } })).json();
      const moved = !explicit && Number.isFinite(d.lat) && Number.isFinite(d.lon);
      if (moved) here = { lat: d.lat, lon: d.lon, tz: here.tz };
      if (typeof d.tz === 'string') here.tz = d.tz;
      if (moved || d.tz) applyZone();
      if (!fake && d.weather && Number.isFinite(d.weather.cloud)) { weather = d.weather; live = true; }
      draw(last);
    } catch (e) { /* static hosting or offline: time zone guess, no weather */ }
    skyDone();
  }
  setInterval(() => { if (!document.hidden) loadSky(); }, 15 * 60 * 1000);
  addEventListener('sea:events', (e) => { events = Array.isArray(e.detail) ? e.detail : []; renderBuoys(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCard(true); if (infoOpen) { setPanel(false); iBtn.focus(); } } });
  addEventListener('pointerdown', (e) => { if (!card.contains(e.target) && !(openBtn && openBtn.contains(e.target))) closeCard(); });
  let wasNarrow = innerWidth < 700;
  addEventListener('resize', () => { closeCard(); if (wasNarrow !== innerWidth < 700) { wasNarrow = !wasNarrow; renderBuoys(); } });

  function draw(t) {
    if (window.SKY_NO_DRAW) { c.style.display = 'none'; return; } /* the look-around page only wants the sky maths, not the painted sea */
    depth += (scrollY - depth) * (still ? 1 : 0.1);
    const k = Math.min(1, depth / Math.max(1, document.documentElement.scrollHeight - innerHeight)), T = still ? 0 : t / 1000;
    const level = seaLevel();
    seaY = level === null ? 0 : level;
    update();
    document.body.dataset.sky = when;
    placeBuoys(level);
    const sea = level === null ? -60 : level - scrollY; /* follows the real scroll, so it stays glued to the text */
    document.body.classList.toggle('at-surface', sea > 70);
    skyUI(sea > 70 && sm(-5, -16, sunAlt) > 0.3, sea); /* the i only exists at night, with the sky in view */
    if (sea > -12) surface(sea, T);
    x.save();
    x.beginPath(); x.moveTo(0, wave(0, sea, T));
    for (let a = 12; a <= W + 12; a += 12) x.lineTo(a, wave(a, sea, T));
    x.lineTo(W + 12, H); x.lineTo(0, H); x.closePath(); x.clip(); /* everything below is underwater */
    /* darkens gradually over the whole page: bright at the surface, deep navy only near the bottom */
    const span = Math.max(H, document.documentElement.scrollHeight - seaY);
    for (let y = Math.max(0, Math.floor(sea) - 8); y < H; y += 6) {
      const m = Math.max(0, Math.min(1, (y - sea) / span));
      R(0, y, W, 7, `rgb(${pal.water.map((v, i) => Math.round(v + ([5, 10, 20][i] - v) * m))})`);
    }
    const clr = 1 - Math.min(1, Math.max(0, cover() - 0.3) * 1.4);
    glints(sunX, sea, T, mixC([255, 170, 100], [255, 238, 190], sm(2, 20, sunAlt)).map(Math.round).join(','), sm(-3, 2, sunAlt) * (1 - sm(25, 50, sunAlt)) * clr);
    if (astro.moon.alt > 0) glints(moonX, sea, T, '225,232,255', sm(0, 5, astro.moon.alt) * dark * (0.3 + 0.7 * astro.moon.lit) * clr);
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
  /* handle for the demo page (and the console): window.SkyClock */
  window.SkyClock = {
    get time() { return clock.now(); },
    get location() { return { ...here }; },
    get speed() { return clock.speed; },
    get paused() { return clock.paused; },
    set: (ms) => clock.set(ms), setSpeed: (v) => clock.setSpeed(v), play: () => clock.play(), pause: () => clock.pause(),
    loop: (from, span) => { clock.loop = from == null ? null : { from, span }; },
    ready: skyReady,
    get weather() { return { ...weather, live }; },
    /* a new position: the weather is looked up again for it */
    setLocation: (lat, lon, tz = null) => { here = { lat, lon, tz }; explicit = true; if (!fake) { weather = null; live = false; } applyZone(); return loadSky(); },
    constellations: (on) => { if (on) { constOn = true; keepConst = true; } else { keepConst = false; setConst(false); } },
    get constellationsOn() { return constOn; },
    setWeather: (name) => { fake = Object.hasOwn(PREVIEW, name) ? PREVIEW[name] : null; weather = fake; },
    astronomy: (ms, loc = here) => astronomy(ms, loc),
    /* every constellation star as a sky position for a place and moment (az 0 = south, positive = west; alt in degrees) */
    constellationData: (ms, loc = here) => { const d = ms / 864e5 - 10957.5; return CONST.map((cn) => ({ name: cn.name, lines: cn.lines, stars: cn.st.map((st) => ({ ...horizontal(d, st, loc), mag: st.mag })) })); },
    zoneOffset,
    info: () => ({ time: clock.now(), astro, when, sunAlt, dark, location: { ...here }, weather: weather && { ...weather, live } }),
  };
  addEventListener('resize', size); size(); loadSky();
  /* the hero is rendered by React after this file runs, so redraw once it shows up */
  const ready = new MutationObserver(() => { if (document.querySelector('.g-lead')) { ready.disconnect(); draw(last); } });
  ready.observe(document.getElementById('root'), { childList: true, subtree: true });
  if (still) { addEventListener('scroll', () => draw(0), { passive: true }); setInterval(() => { if (!document.hidden) draw(0); }, 1000); } /* reduced motion: no animation, but the sun still moves */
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
  /* each fact belongs to a depth (the first number in FACTS). When you dive into its zone the submarine "says" it in a small bubble;
     it fades after a few seconds, or as soon as you leave the zone, and comes back if you return. */
  const ZONE = 0.1;
  let shown = -1, hideTimer = 0;
  function factFor(k) { for (let i = FACTS.length - 1; i >= 0; i--) if (k >= FACTS[i][0] && k < FACTS[i][0] + ZONE) return i; return -1; }
  function setFact(i) {
    clearTimeout(hideTimer); shown = i;
    if (i < 0) return fact.classList.remove('on');
    fact.querySelector('b').textContent = FACTS[i][1]; fact.querySelector('span').textContent = FACTS[i][2];
    fact.classList.add('on');
    hideTimer = setTimeout(() => fact.classList.remove('on'), 7000);
  }

  let lastY = scrollY, tilt = 0, vel = 0;
  (function loop() {
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight), k = Math.min(1, scrollY / max);
    vel += ((scrollY - lastY) - vel) * 0.2; lastY = scrollY;
    tilt += ((still ? 0 : Math.max(-1, Math.min(1, vel / 18))) - tilt) * 0.12;
    const top = 84 + k * Math.max(0, innerHeight - 84 - 130);
    sub.style.transform = `translateY(${top.toFixed(1)}px) rotate(${(-tilt * 38).toFixed(1)}deg)`;
    /* the bubble rides beside the submarine, and only exists below the surface */
    const f = document.body.classList.contains('at-surface') ? -1 : factFor(k);
    if (f !== shown) setFact(f);
    fact.style.transform = `translateY(${(top - 8).toFixed(1)}px)`;
    sub.style.setProperty('--lamp', Math.min(1, Math.max(0, (k - 0.12) / 0.2)).toFixed(2));
    requestAnimationFrame(loop);
  })();
})();
