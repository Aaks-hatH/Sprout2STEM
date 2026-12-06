/* ROGUE AI: cinematic effects.
   Everything here is cosmetic and self-contained: falling code behind the join and lobby screens, an ambient drone, the
   "breach" sequence after entering the event code, the boss-fight intro when the mission starts, the boss health bar,
   hit and miss feedback, and the "defeated" finale. rogue.js calls window.RogueFX; nothing here changes game rules.
   It respects the sound mute button and the browser's reduced-motion setting. */
(() => {
'use strict';
const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const $ = (s, r = document) => r.querySelector(s);
const mk = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const muted = () => { try { return localStorage.getItem('rogue_mute') === '1'; } catch { return false; } };

/* ---------- Sound: small synthesized hits, risers and a low drone ---------- */
let ac;
function ctx() {
  if (muted()) return null;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch { return null; }
}
function tone(f, d, type = 'sine', g = 0.08, at = 0, to) {
  const c = ctx(); if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), v = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(v).connect(c.destination); o.start(t); o.stop(t + d + 0.03);
}
function noise(d, g = 0.1, at = 0, lp = 1800) {
  const c = ctx(); if (!c) return; const n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = lp; v.gain.value = g;
  s.connect(f).connect(v).connect(c.destination); s.start(c.currentTime + at);
}
const snd = {
  thump: () => { tone(90, 0.35, 'sine', 0.3, 0, 38); noise(0.08, 0.05, 0, 400); },
  slam: () => { tone(70, 0.7, 'sine', 0.4, 0, 30); noise(0.5, 0.2, 0, 2600); tone(220, 0.3, 'sawtooth', 0.05, 0, 60); },
  boom: () => { noise(1.2, 0.28, 0, 1400); tone(60, 1.4, 'sine', 0.5, 0, 25); },
  siren: (d = 1.8) => { for (let i = 0; i < Math.floor(d / 0.55); i++) tone(480, 0.5, 'sawtooth', 0.035, i * 0.55, 820); },
  riser: (d = 3) => tone(60, d, 'sawtooth', 0.045, 0, 1400),
  tick: () => tone(1200, 0.04, 'square', 0.03),
  type: () => tone(1500 + Math.random() * 400, 0.025, 'square', 0.016),
  ping: () => { tone(880, 0.18, 'sine', 0.06); tone(1320, 0.25, 'sine', 0.04, 0.1); },
  miss: () => { tone(120, 0.25, 'sawtooth', 0.07, 0, 50); noise(0.15, 0.06, 0, 900); },
  hit: () => { tone(300, 0.12, 'square', 0.06, 0, 80); noise(0.1, 0.07, 0, 3000); },
  granted: () => { tone(523, 0.25, 'triangle', 0.07); tone(784, 0.25, 'triangle', 0.07, 0.12); tone(1046, 0.45, 'triangle', 0.07, 0.24); },
};
let drone, wantAmb = false, armed = false;
function droneOn() {
  if (drone) return; const c = ctx(); if (!c) return;
  const g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
  g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.03, c.currentTime + 3);
  f.type = 'lowpass'; f.frequency.value = 180; lfo.frequency.value = 0.13; lg.gain.value = 70; lfo.connect(lg).connect(f.frequency);
  const os = [55, 55.8, 82.5].map((fr) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); return o; });
  f.connect(g).connect(c.destination); lfo.start(); drone = { c, g, os, lfo };
}
function droneOff() {
  if (!drone) return; const { c, g, os, lfo } = drone; drone = null;
  try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + 1); } catch { /* ignore */ }
  setTimeout(() => { try { os.forEach((o) => o.stop()); lfo.stop(); } catch { /* ignore */ } }, 1100);
}
/* Browsers only allow sound after a tap or key press, so the drone waits for the first one. */
function ambient(on) {
  wantAmb = on; if (!on) return droneOff();
  if (ac && ac.state === 'running') return droneOn();
  if (armed) return; armed = true;
  const go = () => { armed = false; removeEventListener('pointerdown', go); removeEventListener('keydown', go); if (wantAmb) droneOn(); };
  addEventListener('pointerdown', go); addEventListener('keydown', go);
}
setInterval(() => { if (drone && muted()) droneOff(); }, 1000);

/* ---------- Screen effects ---------- */
function flash(kind, ms = 500) { if (RM) return; const d = mk('div', 'fxflash ' + kind); document.body.append(d); setTimeout(() => d.remove(), ms); }
function shake(ms = 450, big = false) {
  if (RM) return;
  [$('#app'), ...document.querySelectorAll('.b-stage')].forEach((n) => { if (!n) return; n.classList.remove('shake', 'shake-big'); void n.offsetWidth; n.classList.add(big ? 'shake-big' : 'shake'); setTimeout(() => n.classList.remove('shake', 'shake-big'), big ? 950 : ms); });
}
function typeInto(el, text, speed = 26) {
  return new Promise((res) => { let i = 0; const id = setInterval(() => { if (!el.isConnected) { clearInterval(id); return res(); } el.textContent = text.slice(0, ++i); if (i % 2 === 0) snd.type(); if (i >= text.length) { clearInterval(id); res(); } }, speed); });
}

/* ---------- Falling code behind the join and lobby screens ---------- */
const cv = mk('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
const g2 = cv.getContext('2d');
let cols = [], W = 0, H = 0, raf = 0, last = 0, tint = 'red';
const GL = '01<>/\\#$%&=+*ABCDEFﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ'.split('');
function size() {
  W = cv.width = innerWidth; H = cv.height = innerHeight; const n = Math.min(70, Math.ceil(W / 22));
  cols = Array.from({ length: n }, (_, i) => ({ x: (i + 0.5) * (W / n), y: Math.random() * H, v: 0.6 + Math.random() * 1.1 }));
  g2.fillStyle = '#000'; g2.fillRect(0, 0, W, H);
}
function frame(t) {
  raf = requestAnimationFrame(frame); if (t - last < 48) return; last = t;
  g2.fillStyle = 'rgba(0,0,0,.13)'; g2.fillRect(0, 0, W, H); g2.font = '16px "IBM Plex Mono", monospace';
  for (const c of cols) {
    g2.fillStyle = tint === 'green' ? '#b8ffd6' : '#ff9aa3'; g2.fillText(GL[Math.random() * GL.length | 0], c.x, c.y);
    g2.fillStyle = tint === 'green' ? 'rgba(93,255,160,.8)' : 'rgba(255,59,74,.75)'; g2.fillText(GL[Math.random() * GL.length | 0], c.x, c.y - 16);
    c.y += 16 * c.v; if (c.y > H + 20 && Math.random() > 0.96) { c.y = -20; c.v = 0.6 + Math.random() * 1.1; } else if (c.y > H + 200) c.y = -20;
  }
}
function rain(m) {
  if (RM) m = 'off';
  if (m === 'off') { cv.classList.remove('on'); setTimeout(() => { if (!cv.classList.contains('on')) { cancelAnimationFrame(raf); raf = 0; } }, 1600); return; }
  tint = m === 'green' ? 'green' : 'red'; cv.classList.toggle('win', m === 'green');
  if (!raf) { size(); raf = requestAnimationFrame(frame); } cv.classList.add('on');
}
addEventListener('resize', () => { if (raf) size(); });

/* ---------- Scenes: what runs behind each screen ---------- */
let cur = '', jolting = false, jt, tracking = false;
function scheduleJolt() {
  clearTimeout(jt); if (!jolting) return;
  jt = setTimeout(() => { const a = $('#app'); if (a && jolting) { a.classList.add('jolt'); setTimeout(() => a.classList.remove('jolt'), 240); } scheduleJolt(); }, 7000 + Math.random() * 9000);
}
function trackEye() {
  if (tracking || RM) return; tracking = true;
  addEventListener('pointermove', (e) => {
    const el = $('.eye'); if (!el) return; const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    el.classList.add('track'); el.style.setProperty('--ix', Math.max(-1, Math.min(1, dx * 3)) * 16 + 'px'); el.style.setProperty('--iy', Math.max(-1, Math.min(1, dy * 3)) * 8 + 'px');
  }, { passive: true });
}
function scene(s) {
  if (s === cur) return; cur = s;
  document.body.classList.remove('sc-join', 'sc-lobby', 'sc-game', 'sc-win'); document.body.classList.add('sc-' + s);
  const dark = s === 'join' || s === 'lobby';
  rain(dark ? 'red' : s === 'win' ? 'green' : 'off'); ambient(dark);
  jolting = dark && !RM; scheduleJolt(); if (dark) trackEye();
}

/* ---------- Small decorative pieces for the join page and the lobby ---------- */
const status = () => { const d = mk('div', 'fx-status'); d.setAttribute('aria-hidden', 'true'); [['AI STATUS', 'HOSTILE'], ['DOORS', '5 / 5 LOCKED'], ['ESCAPE ODDS', '??%']].forEach(([a, b]) => { const c = mk('div', 'fx-cell'); c.append(mk('small', '', a), mk('b', '', b)); d.append(c); }); return d; };
const ticker = () => { const d = mk('div', 'fx-ticker'), i = mk('div', 'fx-tk'); d.setAttribute('aria-hidden', 'true'); i.textContent = '▮ SYSTEM INTEGRITY: 0%   ▮ ALL DOORS LOCKED   ▮ IT HAS READ EVERY FILE   ▮ NO ONE LEAVES   '.repeat(4); d.append(i); return d; };
const WHISPERS = ['It already knows your team name.', 'Something is counting your keystrokes.', 'The doors can hear you breathing.', 'Do not trust the quiet.', 'It has been waiting a very long time.', 'Every screen is a window. It is looking back.'];
function lobby() {
  const d = mk('div', 'fx-lobby'), w = mk('p', 'whisper', WHISPERS[0]), m = mk('div', 'fx-meter');
  d.setAttribute('aria-label', 'Rogue AI is awakening'); const e = mk('div', 'ecg'); e.setAttribute('aria-hidden', 'true');
  e.innerHTML = '<svg viewBox="0 0 400 60" preserveAspectRatio="none"><path class="bg" d="M0 30 H120 L130 30 L138 8 L148 52 L156 30 H260 L270 30 L278 12 L288 48 L296 30 H400"/><path class="pulse" pathLength="100" d="M0 30 H120 L130 30 L138 8 L148 52 L156 30 H260 L270 30 L278 12 L288 48 L296 30 H400"/></svg>';
  const sm = mk('small'); sm.append(mk('span', '', 'AI AWAKENING'), mk('span', '', 'STANDING BY')); m.append(sm, mk('i'));
  d.append(e, m, w); let k = 0;
  const id = setInterval(() => { if (!w.isConnected) return clearInterval(id); w.classList.add('swap'); setTimeout(() => { w.textContent = WHISPERS[++k % WHISPERS.length]; w.classList.remove('swap'); }, 500); }, 5200);
  return d;
}

/* ---------- After the event code is accepted: the breach sequence ---------- */
function breach(team) {
  return new Promise((resolve) => {
    const ov = mk('div', 'overlay breach'), wrap = mk('div', 'b-wrap'), term = mk('div', 'b-term'), bar = mk('div', 'b-bar'), fill = mk('i'), big = mk('div', 'b-big'), skip = mk('button', 'link skip', 'Skip ▸');
    bar.append(fill); wrap.append(term, bar, big); ov.append(wrap, skip); skip.type = 'button';
    const lines = [['> OPENING UPLINK TO ROGUE//AI', 'OK'], ['> BYPASSING PERIMETER FIREWALL', 'OK'], ['> SPOOFING WATCHDOG PROCESS', 'OK'], ['> WATCHDOG: INTRUDER DETECTED', '!!', 'bad'], ['> REGISTERING TEAM: ' + String(team || '').toUpperCase().slice(0, 30), 'LOGGED']];
    let dead = false; const timers = []; const at = (ms, fn) => timers.push(setTimeout(() => { if (!dead) fn(); }, ms));
    const end = () => { if (dead) return; dead = true; timers.forEach(clearTimeout); ov.classList.add('out'); setTimeout(() => ov.remove(), 600); resolve(); };
    skip.addEventListener('click', end); document.body.append(ov);
    const k = RM ? 0.3 : 1;
    lines.forEach(([t, r, c], i) => at((250 + i * 480) * k, () => {
      const row = mk('div', 'b-row' + (c ? ' ' + c : '')); row.append(mk('span', '', t), mk('b', '', r)); term.append(row); snd.type();
      if (c === 'bad') { snd.miss(); flash('red', 350); shake(320); }
    }));
    at(200 * k, () => { fill.style.transition = 'width ' + (2.5 * k) + 's cubic-bezier(.4,0,.2,1)'; fill.style.width = '100%'; });
    at(2800 * k, () => { big.textContent = 'ACCESS GRANTED'; big.className = 'b-big ok-big'; flash('green', 600); snd.granted(); });
    at(3900 * k, () => { big.textContent = '…IT KNOWS YOU ARE HERE.'; big.className = 'b-big red-big'; snd.thump(); shake(500); });
    at(5100 * k, end);
  });
}

/* ---------- The boss-fight intro, played once per team when the mission begins ---------- */
function bossIntro() {
  return new Promise((resolve) => {
    const ov = mk('div', 'overlay boss'), st = mk('div', 'b-stage'), warn = mk('div', 'b-warn'), line = mk('p', 'b-line'), card = mk('div', 'b-card');
    warn.append(mk('span', '', '⚠'), mk('b', '', 'WARNING'), mk('span', '', '⚠'));
    const nm = mk('h2', 'b-name glitch', 'ROGUE//AI'); nm.dataset.t = 'ROGUE//AI';
    const hp = mk('div', 'b-hp'), hpf = mk('i'); hp.append(hpf); card.hidden = true; card.append(nm, mk('p', 'b-role', 'FACILITY CORE ENTITY  ·  LV. ∞'), hp, mk('p', 'b-hpm', 'HP  ∞ / ∞'));
    const count = mk('div', 'b-count'), fight = mk('div', 'b-fight', 'FIGHT'), skip = mk('button', 'link skip', 'Skip ▸'); fight.hidden = true; skip.hidden = true; skip.type = 'button';
    st.append(warn, line, card, count, fight); ov.append(mk('i', 'haz top'), mk('i', 'haz bot'), st, skip);
    let dead = false; const timers = []; const at = (ms, fn) => timers.push(setTimeout(() => { if (!dead) fn(); }, ms));
    const end = () => { if (dead) return; dead = true; timers.forEach(clearTimeout); ov.classList.add('out'); setTimeout(() => ov.remove(), 650); resolve(); };
    skip.addEventListener('click', end); document.body.append(ov);
    if (RM) { line.textContent = 'ROGUE AI HAS BREACHED THE FACILITY.'; at(1200, () => { warn.classList.add('off'); card.hidden = false; hpf.style.width = '100%'; }); at(4200, end); return; }
    snd.siren(1.8); flash('red', 600); shake(500, true); at(1800, () => { skip.hidden = false; });
    at(1900, () => { warn.classList.add('off'); snd.riser(3.4); typeInto(line, 'ROGUE AI HAS BREACHED THE FACILITY.'); });
    at(3700, () => typeInto(line, 'FIVE SECTORS. FIVE FRAGMENTS. ONE WAY OUT.'));
    at(5200, () => {
      line.textContent = ''; card.hidden = false; card.classList.add('show'); snd.slam(); shake(700, true); flash('red', 500);
      hpf.style.width = '100%'; for (let i = 0; i < 8; i++) at(5200 + 150 + i * 190, snd.tick);
    });
    [['3', 7100], ['2', 7800], ['1', 8500]].forEach(([n, ms]) => at(ms, () => { count.textContent = n; count.classList.remove('hit'); void count.offsetWidth; count.classList.add('hit'); snd.thump(); shake(280); }));
    at(9200, () => { count.textContent = ''; fight.hidden = false; snd.slam(); flash('white', 600); shake(800, true); });
    at(10100, end);
  });
}

/* ---------- Boss health bar: drops as sectors are restored ---------- */
let lastHp = null;
function damage(n) {
  const d = mk('div', 'dmg'); d.setAttribute('aria-hidden', 'true'); d.append(mk('b', '', '−' + n + '%'), mk('small', '', 'CRITICAL HIT')); document.body.append(d);
  snd.hit(); flash('white', 260); shake(500, true); setTimeout(() => d.remove(), 1900);
}
function bossBar(hp) {
  const prev = lastHp == null ? hp : lastHp; lastHp = hp;
  const wrap = mk('div', 'bossbar'), tr = mk('div', 'bb-track'), gh = mk('i', 'bb-ghost'), fl = mk('i', 'bb-fill');
  const phase = hp <= 0 ? 'DEFEATED' : hp <= 20 ? 'CRITICAL' : hp <= 60 ? 'PHASE II' : 'PHASE I';
  const nm = mk('span', 'bb-name', 'ROGUE//AI'); nm.append(mk('small', '', phase));
  wrap.setAttribute('role', 'img'); wrap.setAttribute('aria-label', 'Rogue AI health ' + hp + ' percent, ' + phase.toLowerCase());
  gh.style.width = prev + '%'; fl.style.width = prev + '%'; tr.append(gh, fl); wrap.append(nm, tr, mk('span', 'bb-pc', hp + '%'));
  if (prev !== hp) { requestAnimationFrame(() => requestAnimationFrame(() => { fl.style.width = hp + '%'; gh.style.width = hp + '%'; })); if (hp < prev) setTimeout(() => damage(prev - hp), 250); }
  return wrap;
}

/* ---------- Victory: the boss goes down ---------- */
function bossDown() {
  return new Promise((resolve) => {
    const ov = mk('div', 'overlay down'), st = mk('div', 'b-stage'), nm = mk('h2', 'b-name glitch', 'ROGUE//AI'), hp = mk('div', 'b-hp'), hpf = mk('i'), dead = mk('div', 'b-fight dead', 'DEFEATED'), line = mk('p', 'b-line', 'SYSTEM OVERRIDE ACCEPTED. THE DOORS ARE OPENING.');
    nm.dataset.t = 'ROGUE//AI'; hpf.style.width = '100%'; hp.append(hpf); st.append(nm, hp, dead, line); ov.append(st); document.body.append(ov);
    requestAnimationFrame(() => requestAnimationFrame(() => { hpf.style.width = '0%'; }));
    snd.boom(); flash('white', 800); shake(900, true);
    const end = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 650); resolve(); };
    ov.addEventListener('click', end); setTimeout(end, RM ? 2000 : 4200);
  });
}

window.RogueFX = {
  scene, status, ticker, lobby, breach, bossIntro, bossBar, bossDown,
  prime: () => { ctx(); }, ping: snd.ping, hit: () => flash('green', 350), miss: () => { snd.miss(); flash('miss', 500); shake(380); },
};
})();
