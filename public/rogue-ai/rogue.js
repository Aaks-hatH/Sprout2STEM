/* ROGUE AI player site. State lives on the server; this file only draws it. */
(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const O = window.RogueOps;
const ST = window.RogueStory || { prologue: { lines: [] }, chapters: {}, final: {}, epilogue: { lines: [] } };
const chOf = (k) => (k === 'final' ? ST.final : ST.chapters[k]) || {};
const h = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v);
  }
  kids.flat(Infinity).forEach((c) => c != null && c !== false && n.append(c)); return n;
};
const GLYPH = { coding: '</>', science: '⚛', math: '∑', logic: '◈', fun: '★', final: '⌬' };
const fmt = (ms) => { if (ms == null || ms < 0) ms = 0; const s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (hh ? hh + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };

/* ---------- State ---------- */
let token = localStorage.getItem('rogue_team') || '', S = null, offset = 0, viewKey = null, spectate = '', lastSig = '', lastStatusSig = '';
const taskIdx = {}, hintsShown = {};
let toastT; const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3000); };
async function api(path, body) {
  const r = await fetch('/api/rogue' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Team': token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'Connection problem.'); e.status = r.status; throw e; }
  return d;
}

/* ---------- Sound (tiny WebAudio beeps) ---------- */
let actx;
function beep(freqs, dur = 0.12, type = 'square') {
  if (localStorage.getItem('rogue_mute') === '1') return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); let t = actx.currentTime;
    freqs.forEach((f) => { const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur); t += dur * 0.9; }); } catch { /* sound is optional */ }
}
const sfx = { ok: () => beep([520, 780, 1040], 0.1, 'triangle'), bad: () => beep([180, 120], 0.16, 'sawtooth'), win: () => beep([523, 659, 784, 1046, 1318], 0.14, 'triangle') };


/* ---------- Story: lines that pop up one at a time, chapter scenes, the timeline ---------- */
const played = new Set();
const sentences = (t) => (String(t || '').match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) || []).map((x) => x.trim()).filter(Boolean);
/* Give each node a staggered pop-in delay. Each key only animates once, so re-renders never replay a scene. */
const pops = (key, nodes, from = 0) => { const fresh = !played.has(key); played.add(key); nodes.filter(Boolean).forEach((n, i) => { if (fresh) { n.classList.add('pop'); n.style.setProperty('--i', String(from + i)); } }); return nodes; };
const seenKey = () => 'rogue_seen:' + (localStorage.getItem('rogue_code') || '') + ':' + (S && S.team ? S.team.name : '');
const seen = () => { try { return JSON.parse(localStorage.getItem(seenKey())) || []; } catch { return []; } };
const markSeen = (k) => { try { localStorage.setItem(seenKey(), JSON.stringify([...new Set([...seen(), k])])); } catch { /* ignore */ } };
function cinema(key, ch) {
  const lines = (ch.scene || []).map((t) => h('p', { class: 'cl' }, t));
  const begin = h('button', { class: 'btn', type: 'button', hidden: true }, ch.cta || 'Begin'), skip = h('button', { class: 'link skip', type: 'button' }, 'Skip');
  const ov = h('div', { class: `overlay cine c-${key === 'final' ? 'logic' : key}`, role: 'dialog', 'aria-label': ch.title || 'Scene' }, h('i', { class: 'bar top' }), h('i', { class: 'bar bot' }),
    h('div', { class: 'scene' }, h('p', { class: 'stamp' }, `${ch.time || ''}   ${ch.where || ''}`), h('h2', { class: 'ctitle' }, ch.title || ''), h('div', { class: 'cls' }, lines), h('div', { class: 'cta' }, begin)), skip);
  document.body.append(ov); document.body.classList.add('cine');
  let i = 0, timer;
  const finish = () => { begin.hidden = false; skip.hidden = true; begin.focus(); };
  const next = () => { if (i > 0) lines[i - 1].classList.add('old'); if (i < lines.length) { lines[i++].classList.add('on'); timer = setTimeout(next, 1900); } else finish(); };
  const all = () => { clearTimeout(timer); lines.forEach((l) => l.classList.add('on', 'old')); i = lines.length; finish(); };
  const close = () => { clearTimeout(timer); document.body.classList.remove('cine'); ov.classList.add('out'); setTimeout(() => ov.remove(), 650); };
  begin.addEventListener('click', () => { sfx.ok(); close(); }); skip.addEventListener('click', close);
  ov.addEventListener('click', (e) => { if (!e.target.closest('button') && i < lines.length) all(); });
  timer = setTimeout(next, 2800);
}
/* Play a sector's opening scene the first time a team reaches it. */
function maybeChapter() {
  if (!S || !S.team || S.event.status !== 'live' || S.team.finishedAt || document.querySelector('.overlay')) return;
  const open = S.stations.find((x) => x.status === 'open'), key = open ? open.key : S.team.allDone ? 'final' : null;
  if (!key || seen().includes(key) || !chOf(key).scene) return;
  markSeen(key); cinema(key, chOf(key));
}

/* ---------- Shared bits ---------- */
const eye = () => { const d = document.createElement('div'); d.innerHTML = '<svg class="eye" viewBox="0 0 120 120" aria-hidden="true"><circle class="ring" cx="60" cy="60" r="55" fill="none" stroke="#ff3860" stroke-width="2" stroke-dasharray="6 10"/><path d="M8 60 Q60 8 112 60 Q60 112 8 60Z" fill="#12060a" stroke="#ff3860" stroke-width="3"/><g class="iris"><circle cx="60" cy="60" r="22" fill="#ff3860"/><circle cx="60" cy="60" r="9" fill="#12060a"/><circle cx="67" cy="53" r="4" fill="#fff" opacity=".8"/></g></svg>'; return d.firstChild; };
const title = (t) => h('h1', { class: 'glitch', 'data-t': t }, t);
const mount = (...kids) => { $('#app').replaceChildren(...kids.flat(Infinity).filter(Boolean)); };
const muteBtn = () => h('button', { class: 'chip', type: 'button', 'aria-label': 'Toggle sound', onclick: (e) => { const m = localStorage.getItem('rogue_mute') === '1'; localStorage.setItem('rogue_mute', m ? '0' : '1'); e.currentTarget.textContent = m ? '🔊' : '🔇'; } }, localStorage.getItem('rogue_mute') === '1' ? '🔇' : '🔊');
function boardEl(rows, me) {
  return h('ol', { class: 'lb', id: 'lb' }, rows.length ? rows.map((r, i) => h('li', { class: r.name === me ? 'me' : '' }, h('b', {}, String(i + 1)), h('span', {}, r.name + (r.finished ? ' ✔' : '')), h('em', {}, r.finished ? fmt(r.elapsed) : `${r.stations}/5`))) : h('li', { class: 'mute' }, h('span'), h('span', {}, 'No teams yet')));
}
function tick() {
  const el = $('#timer'); if (!el || !S) return; const ev = S.event;
  if (S.team && S.team.finishedAt && S.team.elapsed != null) el.textContent = fmt(S.team.elapsed);
  else if (ev.startedAt) el.textContent = fmt((ev.endedAt ? +new Date(ev.endedAt) : Date.now() + offset) - +new Date(ev.startedAt));
  else el.textContent = '0:00';
}
setInterval(tick, 500);
function scramble(el, word) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@'; let i = 0;
  const t = setInterval(() => { el.textContent = [...word].map((c, k) => (k < i / 3 ? c : chars[Math.random() * chars.length | 0])).join(''); if (i++ > word.length * 3 + 3) { clearInterval(t); el.textContent = word; } }, 45);
}
/* ---------- Join ---------- */
function renderJoin(code = '') {
  spectate = ''; const err = h('p', { class: 'err', role: 'alert' });
  const codeIn = h('input', { class: 'in', id: 'code', value: code, placeholder: 'ROGUE', maxlength: 12, autocomplete: 'off', required: true });
  const teamIn = h('input', { class: 'in', id: 'team', placeholder: 'The Debuggers', maxlength: 30, autocomplete: 'off', required: true });
  const go = h('button', { class: 'btn', type: 'submit' }, 'Breach the system');
  mount(h('main', { class: 'center' }, h('div', { class: 'card panel' }, eye(), h('span', { class: 'tag' }, '⚠ containment breach detected'), title('ROGUE AI'),
    pops('join', ['The facility AI has locked every door.', 'Five sectors. Five fragments.', 'One way out.'].map((t) => h('p', { class: 'lede' }, t)), 2.4),
    h('form', { class: 'form', onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; go.disabled = true;
      try { const d = await api('/join', { code: codeIn.value, team: teamIn.value }); token = d.token; localStorage.setItem('rogue_team', token); localStorage.setItem('rogue_code', d.code); sfx.ok(); await refresh(true); }
      catch (x) { err.textContent = x.message; sfx.bad(); } finally { go.disabled = false; } } },
      h('label', { class: 'lab', for: 'code' }, 'Event code', codeIn), h('label', { class: 'lab', for: 'team' }, 'Team name', teamIn), err, go, h('p', { class: 'mute mon-note' }, '👁 This event is monitored. Leaving the page, copying, screenshots and similar activity are logged for the host.')),
    h('button', { class: 'link', type: 'button', onclick: () => { const c = codeIn.value.trim(); if (!c) { err.textContent = 'Enter the event code first.'; return; } location.hash = 'watch=' + encodeURIComponent(c); startSpectate(c); } }, 'Just watch the live board'))));
}

/* ---------- Spectator ---------- */
async function startSpectate(code) {
  spectate = code; const draw = async () => {
    try { S = await api('/state?code=' + encodeURIComponent(code)); offset = +new Date(S.now) - Date.now();
      mount(h('div', { class: 'hud' }, h('span', { class: 'brand' }, h('i'), 'ROGUE//AI'), h('span', { class: 'grow' }), h('span', { class: 'chip' }, S.event.title), h('span', { id: 'timer' }), muteBtn()),
        h('main', { class: 'center' }, h('div', { class: 'card panel' }, h('h2', {}, 'Live board'), h('span', { class: 'mute' }, S.event.status === 'live' ? 'Event in progress' : S.event.status === 'ended' ? 'Event ended' : 'Waiting to start'), boardEl(S.board), h('button', { class: 'link', onclick: () => { location.hash = ''; spectate = ''; renderJoin(code); } }, '← Back'))));
      tick();
    } catch (e) { toast(e.message); }
  };
  await draw(); const id = setInterval(() => { if (!spectate) clearInterval(id); else draw(); }, 5000);
}

/* ---------- Main refresh + render ---------- */
async function refresh(force) {
  if (!token || spectate) return;
  try {
    S = await api('/state'); offset = +new Date(S.now) - Date.now();
    if (S.team && !S.team.demo && window.RogueIntegrity) window.RogueIntegrity.start(() => token);
    const sig = JSON.stringify([S.event.status, S.event.startedAt, S.team.finishedAt, S.team.allDone, S.stations.map((s) => [s.status, s.solved, s.total, s.tasks.length, s.tasks.map((x) => x.stage)])]);
    const ss = JSON.stringify(S.stations.map((s) => s.status));
    if (ss !== lastStatusSig) { viewKey = null; lastStatusSig = ss; }
    if (force || sig !== lastSig) { lastSig = sig; renderGame(); } else { const lb = $('#lb'); if (lb) lb.replaceWith(boardEl(S.board, S.team.name)); tick(); }
  } catch (e) {
    if (e.status === 401) { token = ''; localStorage.removeItem('rogue_team'); renderJoin(localStorage.getItem('rogue_code') || ''); toast(e.message); }
  }
}
const stOf = (k) => S.stations.find((s) => s.key === k);
function renderGame() {
  const ev = S.event, tm = S.team;
  if (tm.finishedAt) return renderVictory();
  if (ev.status === 'lobby') return mount(hud(), h('main', { class: 'center' }, h('div', { class: 'card panel' }, eye(), h('span', { class: 'tag' }, `${ST.prologue.time}   standing by`), title(ST.prologue.title),
    pops('lobby', ST.prologue.lines.map((t) => h('p', { class: 'lede' }, t)), 2), h('p', { class: 'ok' }, `Team ${tm.name} is registered.`), h('p', { class: 'mute mon-note' }, '👁 This event is monitored. Leaving the page, copying, screenshots and similar activity are logged for the host.'), h('p', { class: 'mute' }, h('span', { class: 'blink' }, '█'), ' Waiting for the host to start the mission…'), h('h3', { class: 'mute' }, `${S.board.length} team${S.board.length === 1 ? '' : 's'} connected`), boardEl(S.board, tm.name))));
  if (ev.status === 'ended') return mount(hud(), h('main', { class: 'center' }, h('div', { class: 'card panel' }, eye(), h('span', { class: 'tag' }, 'containment lost'), title('TIME'), h('p', {}, 'The event has ended. Thanks for playing!'), boardEl(S.board, tm.name))));
  /* playing */
  if (!viewKey || (viewKey !== 'final' && stOf(viewKey).status === 'locked')) viewKey = S.stations.find((s) => s.status === 'open')?.key || 'final';
  const nodes = [...S.stations.map((s) => ({ key: s.key, label: s.name, status: s.status })), { key: 'final', label: 'Override', status: tm.allDone ? 'open' : 'locked' }];
  const track = h('nav', { class: 'track', 'aria-label': 'Timeline' }, nodes.map((n, i) => [i ? h('span', { class: 'link-bar' + (nodes[i - 1].status === 'done' ? ' on' : '') }) : null,
    h('button', { class: `node c-${n.key === 'final' ? 'logic' : n.key} ${n.status}${viewKey === n.key ? ' view' : ''}`, type: 'button', 'aria-label': `${n.label}: ${n.status}`, onclick: () => { if (n.status === 'locked') { toast('Sealed. Finish the previous sector first.'); sfx.bad(); return; } viewKey = n.key; renderGame(); } },
      h('span', { class: 'dot' }, n.status === 'locked' ? '' : GLYPH[n.key]), h('span', { class: 'nt' }, n.status === 'locked' ? '██:██:██' : chOf(n.key).time || ''), h('span', { class: 'nn' }, n.status === 'locked' ? 'Sealed' : chOf(n.key).title || n.label))]));
  const slots = h('footer', { class: 'slots' }, S.stations.map((s) => h('div', { class: `slot c-${s.key}${s.word ? ' got' : ''}` }, h('small', {}, s.name), s.word || '▮▮▮▮▮')));
  mount(hud(), track, h('div', { class: 'main' }, h('section', { class: 'stage' }, stage()), h('aside', { class: 'side' }, h('div', { class: 'panel' }, h('h3', {}, 'Incident log'), logEl()), h('div', { class: 'panel' }, h('h3', {}, 'Live board'), boardEl(S.board, tm.name)))), slots);
  maybeChapter();
  tick();
}
function logEl() {
  const tm = S.team, rows = [{ time: ST.prologue.time, title: ST.prologue.title, text: ST.prologue.entry, st: 'done' }];
  S.stations.forEach((x) => { const c = chOf(x.key); rows.push({ time: c.time, title: c.title || x.name, text: x.status === 'done' ? c.epitaph : c.entry, st: x.status }); });
  rows.push({ time: ST.final.time, title: ST.final.title, text: ST.final.entry, st: tm.allDone ? 'open' : 'locked' });
  return h('ol', { class: 'log' }, rows.map((r) => h('li', { class: `lg ${r.st}` }, h('span', { class: 'lt' }, r.st === 'locked' ? '██:██:██' : r.time),
    r.st === 'locked' ? h('span', { class: 'redact', 'aria-label': 'Sealed entry' }, '▮▮▮▮ ▮▮▮▮▮▮▮▮ ▮▮▮') : [h('b', {}, r.title), h('p', {}, r.text)])));
}
function hud() { return [h('header', { class: 'hud' }, h('span', { class: 'brand' }, h('i'), 'ROGUE//AI'), h('span', { class: 'grow' }), h('span', { class: 'chip' }, 'TEAM ', h('b', {}, S.team.name)), h('span', { id: 'timer', title: 'Mission time' }), muteBtn()), demoBar()]; }

/* ---------- Demo mode (internal testers, opened from the admin's demo link) ---------- */
let showAns = localStorage.getItem('rogue_demo_ans') === '1';
function leaveDemo() { ['rogue_team', 'rogue_demo_tok', 'rogue_demo_key'].forEach((k) => localStorage.removeItem(k)); location.href = '/rogue-ai/'; }
function demoBar() {
  if (!S || !S.team || !S.team.demo) return null;
  const run = (fn) => async () => { try { await fn(); } catch (x) { toast(x.message); } };
  const wipeLocal = () => { Object.keys(localStorage).filter((k) => /^rogue_(w_|prog3_|prog4_|quiz_)/.test(k)).forEach((k) => localStorage.removeItem(k)); localStorage.removeItem(seenKey()); celebrate = null; Object.keys(taskIdx).forEach((k) => delete taskIdx[k]); Object.keys(hintsShown).forEach((k) => delete hintsShown[k]); };
  return h('div', { class: 'demobar', role: 'region', 'aria-label': 'Demo controls' },
    h('b', {}, 'DEMO MODE'), h('span', { class: 'mute' }, 'Your own sandbox. The event does not need to be running, and you are not on the live board.'), h('span', { class: 'grow' }),
    S.team.allDone ? null : h('button', { class: 'btn alt sm', type: 'button', onclick: run(async () => { await api('/demo/skip', {}); viewKey = null; await refresh(true); }) }, 'Skip this sector'),
    h('button', { class: 'btn alt sm', type: 'button', 'aria-pressed': showAns, onclick: () => { showAns = !showAns; localStorage.setItem('rogue_demo_ans', showAns ? '1' : '0'); renderGame(); } }, showAns ? 'Hide answers' : 'Show answers'),
    h('button', { class: 'btn alt sm', type: 'button', onclick: run(async () => { if (!confirm('Restart the demo from the beginning?')) return; await api('/demo/restart', {}); wipeLocal(); viewKey = null; await refresh(true); }) }, 'Restart'),
    h('button', { class: 'btn alt sm', type: 'button', onclick: leaveDemo }, 'Leave demo'));
}
const demoNote = (label, text) => (S && S.team && S.team.demo && showAns && text ? h('p', { class: 'demo-ans' }, label + ' ', h('code', {}, text)) : null);

/* ---------- Stage ---------- */
function stage() {
  if (viewKey === 'final') return [finalView()];
  const st = stOf(viewKey), ch = chOf(st.key);
  const head = h('header', { class: `stage-h c-${st.key}` }, h('p', { class: 'stamp' }, `${ch.time || ''}   ${st.sector}`), h('h2', {}, ch.title || st.name), h('p', { class: 'sub' }, `${GLYPH[st.key]} ${st.name}${st.total ? `   ${st.solved}/${st.total} solved` : ''}`));
  if (st.status === 'done') return [head, h('div', { class: `panel c-${st.key}` }, h('p', { class: 'story' }, ch.epitaph || ''), h('p', { class: 'ok' }, '✔ Sector restored.'), h('p', {}, 'Fragment recovered:'), h('div', { class: 'word' }, st.word || '—'))];
  if (!st.total) return [head, h('div', { class: 'panel' }, h('h3', {}, 'Sector offline'), h('p', { class: 'mute' }, 'This challenge has not been loaded yet. Tell a host!'))];
  const tasks = st.tasks; if (!tasks.length) return [head, h('p', { class: 'mute' }, 'Loading…')];
  if (taskIdx[st.key] == null || !tasks[taskIdx[st.key]]) taskIdx[st.key] = Math.max(0, tasks.findIndex((t) => !t.solved));
  const t = tasks[taskIdx[st.key]], beats = ch.beats || [], beat = beats.length ? beats[taskIdx[st.key] % beats.length] : '';
  const beatEl = beat ? h('p', { class: 'beat' }, beat) : null, storyEl = t.story ? h('div', { class: 'story' }, sentences(t.story).map((x) => h('p', {}, x))) : null;
  const panel = h('div', { class: `panel c-${st.key}` }, h('h3', {}, t.title), t.type === 'decoder' ? decoderView(t) : questionView(t));
  /* the beat, then the briefing one sentence at a time, then the task itself */
  let n = 0;
  if (beatEl) { pops('b:' + t.id, [beatEl], n); n += 1; }
  if (storyEl) { pops('s:' + t.id, [...storyEl.children], n); n += storyEl.children.length; }
  pops('p:' + t.id, [panel], n);
  return [head, tasks.length > 1 ? h('div', { class: `tabs c-${st.key}` }, tasks.map((x, i) => h('button', { type: 'button', 'aria-pressed': i === taskIdx[st.key], onclick: () => { taskIdx[st.key] = i; renderGame(); } }, `${x.solved ? '✔ ' : ''}Task ${i + 1}`))) : null, beatEl, storyEl, panel];
}
async function afterCorrect(res) {
  sfx.ok(); viewKey = null;
  if (res.stationDone) showReveal(res.station, res.word); /* the fragment first; the next scene plays when it is closed */
  await refresh(true);
}
function hintsView(t) {
  if (!t.hints.length) return null;
  const box = h('div', { class: 'hints' }), btn = h('button', { class: 'btn alt', type: 'button' });
  const draw = () => { const n = hintsShown[t.id] || 0; box.replaceChildren(...t.hints.slice(0, n).map((x, i) => h('div', { class: 'hint' }, `Hint ${i + 1}: ${x}`))); btn.textContent = `Request hint (${n}/${t.hints.length})`; btn.disabled = n >= t.hints.length; };
  btn.addEventListener('click', () => { hintsShown[t.id] = (hintsShown[t.id] || 0) + 1; if (window.RogueIntegrity) window.RogueIntegrity.note('hint', { task: t.title, n: hintsShown[t.id] }); draw(); }); draw();
  return h('div', { class: 'hints' }, btn, box);
}
function questionView(t) {
  if (t.solved) return h('div', { class: 'solved' }, '✔ Verified');
  const fb = h('p', { class: 'fb', role: 'status' }), inp = h('input', { class: 'in', placeholder: 'Enter answer…', autocomplete: 'off', 'aria-label': 'Answer' }), btn = h('button', { class: 'btn', type: 'submit' }, 'Submit');
  /* Some questions come with an interactive widget (see widgets.js). It only helps build the answer; the server still checks it. */
  const mkW = t.widget && window.RogueWidgets && window.RogueWidgets[t.widget]; let wEl = null;
  if (mkW) { try { wEl = mkW({ h, sfx, beep, toast, task: t, setAnswer: (v) => { inp.value = v; } }); } catch (x) { console.error('Widget failed', x); } }
  return h('div', { class: 'stack' }, h('p', { class: 'prompt' }, t.prompt), demoNote('Demo answer:', t.demoAnswer), wEl, h('form', { class: 'ans', onsubmit: async (e) => { e.preventDefault(); if (!inp.value.trim()) return; btn.disabled = true;
    try { const r = await api('/submit', { taskId: t.id, answer: inp.value });
      if (r.correct) return afterCorrect(r);
      fb.className = 'fb bad'; fb.textContent = '✖ ACCESS DENIED. Try again.'; sfx.bad(); void fb.offsetWidth;
    } catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { btn.disabled = false; } } }, inp, btn), fb, hintsView(t));
}

/* ---------- Grade level for the coding task ---------- */
const GRADES = [[1, 'K–2', '3 short layers. Most help: your coach guides you and can do each step for you.'], [2, 'Grades 3–5', '4 layers. Lots of help: your coach tells you each step.'], [3, 'Grades 6–9', '5 layers and a bug to fix. Some help: your coach lists the steps, but you build them.'], [4, 'Grades 10–12', '6 layers and two bugs to fix. Less help: you start with an empty program and the coach only gives the next step.']];
const gradeLabel = (n) => (GRADES.find((g) => g[0] === n) || [0, ''])[1];
const regrade = new Set();
async function setGrade(n, t) {
  try { regrade.delete(t.id); await api('/grade', { grade: n }); try { localStorage.removeItem('rogue_prog3_' + t.id); } catch { /* ignore */ } sfx.ok(); await refresh(true); } catch (x) { toast(x.message); }
}
function gradePicker(t) {
  return h('div', { class: 'stack' }, h('p', { class: 'cap' }, '▸ Choose your level'),
    h('p', {}, 'Pick your grade. The AI folded its message in layers. Younger teams unfold fewer, friendlier layers with lots of help. Older teams unfold more layers, trickier scrambles and bugs, with less help. Changing your level later starts the layers over.'),
    h('div', { class: 'grades' }, GRADES.map(([n, name, desc]) => h('button', { class: 'btn alt grade', type: 'button', onclick: () => setGrade(n, t) }, h('b', {}, name), h('small', {}, desc)))),
    hintsView(t));
}

/* ---------- The decoder lab (block coding) ---------- */
/* After a layer passes, its "unfolded" card stays up until the player presses Continue, even if the page redraws in the background. */
let celebrate = null; /* { id, from, to, n, total } */
const flag = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const setFlag = (k) => { try { localStorage.setItem(k, '1'); } catch { /* ignore */ } };

function decoderView(t) {
  if (t.solved) return h('div', { class: 'solved' }, '✔ Message decoded');
  if (t.needsGrade || regrade.has(t.id)) return gradePicker(t);
  const firstHelp = !flag('rogue_help'); setFlag('rogue_help');
  const lvl = S.team && S.team.grade ? h('p', { class: 'mute lvl' }, 'Level: ', h('b', {}, gradeLabel(S.team.grade)), t.layers ? ` · ${t.layers.length} layers` : '', ' ', h('button', { class: 'link', type: 'button', onclick: () => { if (t.layers && !confirm('Change your level? You will start the layers over.')) return; regrade.add(t.id); renderGame(); } }, 'Change')) : null;
  if (t.layers) return h('div', { class: 'stack' }, lvl, demoNote('Demo message to decode into:', t.demoAnswer), missionView(t, firstHelp));
  const guide = Array.isArray(t.guide) && t.help !== 'none' ? t.guide : null;
  return h('div', { class: 'stack' }, lvl, demoNote('Demo message to decode into:', t.demoAnswer),
    lab(t, { key: 'rogue_prog3_' + t.id, cipher: t.cipher, guide, help: t.help || 'full', loop: true, empty: false, send: 'Transmit to core', cipherLabel: 'Intercepted signal (scrambled by the rogue AI)', openHelp: firstHelp && !guide,
      submit: (o) => api('/submit', { taskId: t.id, answer: o }), onCorrect: (r) => { afterCorrect(r); }, wrong: (r) => `✖ SIGNATURE MISMATCH. ${r.match}% of the message is in the right place. Debug your program.` }),
    hintsView(t));
}

/* ---------- The layered mission (grade-based, several block-coding levels) ---------- */
function missionView(t, firstHelp) {
  const layers = t.layers, n = layers.length, cur = t.stage || 0, band = t.band || 0;
  const track = h('ol', { class: 'layers', 'aria-label': 'Layers' }, layers.map((L, k) => h('li', { class: k < cur ? 'done' : k === cur ? 'now' : 'lock' }, h('span', { class: 'lk' }, k < cur ? '✔' : k === cur ? '▶' : '○'), h('b', {}, `Layer ${k + 1}`), h('small', {}, k <= cur ? L.name : '???'))));
  if (celebrate && celebrate.id === t.id) return h('div', { class: 'stack' }, track, unfoldCard(t, celebrate));
  if (cur >= n) return h('div', { class: 'stack' }, track, transmitCard(t, t.final || ''));
  const L = layers[cur], beats = (chOf('coding').beats || []), beat = beats.length ? beats[cur % beats.length] : '';
  const quizKey = `rogue_quiz_${t.id}_${band}_${cur}`, help = t.help || 'full';
  const head = h('div', { class: 'lhead' }, h('p', { class: 'cap' }, `▸ Layer ${cur + 1} of ${n}`), h('h4', {}, L.name, L.kind === 'debug' ? h('span', { class: 'pill bug' }, 'Bug hunt') : null),
    beat ? h('p', { class: 'beat sm' }, beat) : null, h('p', { class: 'lbrief' }, L.brief),
    L.kind === 'debug' ? h('p', { class: 'bugrep' }, h('b', {}, 'Bug report: '), 'This layer already has a program, but it does not work. ', L.bug || 'Run it, compare the output, and find what is wrong.') : null);
  if (!flag(quizKey)) return h('div', { class: 'stack' }, track, head, quizCard(L, `${t.id}${cur}`, () => { setFlag(quizKey); renderGame(); }), hintsView({ id: t.id + ':' + cur, title: t.title, hints: L.hints }));
  const guide = Array.isArray(L.guide) && help !== 'none' ? L.guide : null;
  return h('div', { class: 'stack' }, track, head,
    lab(t, { key: `rogue_prog4_${t.id}_${band}_${cur}`, cipher: L.input, guide, help, loop: L.loop, empty: band === 4, start: L.start, quiet: L.kind === 'debug' && help === 'short', send: 'Test this layer', cipherLabel: `Layer ${cur + 1} signal (what the AI left behind)`, openHelp: firstHelp && !guide,
      submit: (o) => api('/stage', { taskId: t.id, output: o }),
      onCorrect: async (r) => { celebrate = { id: t.id, from: L.input, to: r.output || '', n: cur + 1, total: n }; await refresh(true); },
      wrong: (r) => (r.match >= 90 ? `✖ So close! ${r.match}% is right. The red letters in the green box are the ones to fix.` : `✖ Not yet. ${r.match}% of the letters are in the right place. The red letters in the green box are wrong.`) }),
    hintsView({ id: t.id + ':' + cur, title: t.title, hints: L.hints }));
}
/* A warm-up question before each layer. Wrong answers never cost anything; the third miss shows the answer. */
function quizCard(L, seed, onPass) {
  const q = L.quiz, fb = h('p', { class: 'fb', role: 'status' }), go = h('button', { class: 'btn', type: 'button', hidden: true, onclick: onPass }, 'Start this layer');
  let miss = 0, done = false; const sd = Array.from(seed).reduce((a, c) => a + c.charCodeAt(0), 0), order = q.o.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = (sd * (i + 3)) % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const btns = order.map((i) => h('button', { class: 'btn alt opt', type: 'button', onclick: (e) => {
    if (done) return;
    if (i === q.a) { done = true; e.currentTarget.classList.add('good'); fb.className = 'fb ok'; fb.textContent = '✔ ' + q.why; go.hidden = false; go.focus(); sfx.ok(); return; }
    miss++; e.currentTarget.classList.add('nope'); e.currentTarget.disabled = true; sfx.bad(); fb.className = 'fb bad'; void fb.offsetWidth;
    fb.textContent = miss >= 3 ? 'The answer is highlighted. ' + q.why : 'Not quite. Try another one.';
    if (miss >= 3) { done = true; btns.forEach((b, k) => { if (order[k] === q.a) b.classList.add('good'); }); go.hidden = false; }
  } }, q.o[i]));
  return h('div', { class: 'quiz' }, h('p', { class: 'cap' }, '▸ Warm-up: predict before you code'), h('p', { class: 'qq' }, q.q), h('div', { class: 'opts' }, btns), fb, go);
}
/* The card that shows a layer coming undone: red scrambled letters turn green one by one. */
function unfoldCard(t, c) {
  const last = c.n >= c.total, from = Array.from(c.from), to = Array.from(c.to), len = Math.max(from.length, to.length), out = h('div', { class: 'term big unfold', 'aria-live': 'polite' });
  const paint = (k) => out.replaceChildren(...Array.from({ length: len }, (_, i) => h('span', { class: i < k ? 'okc' : 'badc' }, (i < k ? to[i] : from[i]) ?? '')));
  paint(0); let k = 0; const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (RM) paint(len); else { const id = setInterval(() => { k += 2; paint(Math.min(k, len)); if (k % 6 === 0) beep([400 + k * 12], 0.03, 'square'); if (k >= len) { clearInterval(id); sfx.win(); } }, 40); }
  const fb = h('p', { class: 'fb', role: 'status' }), btn = h('button', { class: 'btn', type: 'button' }, last ? 'Transmit to core' : 'Next layer');
  btn.addEventListener('click', async () => {
    if (!last) { celebrate = null; sfx.ok(); return renderGame(); }
    btn.disabled = true; try { const r = await api('/submit', { taskId: t.id, answer: c.to }); if (r.correct) { celebrate = null; return afterCorrect(r); } fb.className = 'fb bad'; fb.textContent = '✖ The core rejected the message. Try again.'; } catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { btn.disabled = false; } });
  return h('div', { class: 'unfolded' }, h('p', { class: 'cap' }, `▸ Layer ${c.n} of ${c.total} unfolded`), out, h('p', { class: 'mute' }, last ? 'Every layer is undone. The whole message is back.' : `${c.total - c.n} layer${c.total - c.n === 1 ? '' : 's'} to go. The message is getting clearer.`), fb, btn);
}
function transmitCard(t, msg) {
  const fb = h('p', { class: 'fb', role: 'status' }), btn = h('button', { class: 'btn', type: 'button' }, 'Transmit to core');
  btn.addEventListener('click', async () => { btn.disabled = true; try { const r = await api('/submit', { taskId: t.id, answer: msg }); if (r.correct) { celebrate = null; return afterCorrect(r); } fb.className = 'fb bad'; fb.textContent = '✖ The core rejected the message.'; } catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { btn.disabled = false; } });
  return h('div', { class: 'unfolded' }, h('p', { class: 'cap' }, '▸ Every layer unfolded'), h('div', { class: 'term big' }, h('span', { class: 'okc' }, msg)), fb, btn);
}

/* ---------- The block lab: toolbox, program, live output, coach, step-through runner ----------
   ctx: key (where the program is saved), cipher (the text to decode), guide + help (the coach), loop/empty/start (the starting program),
        send (button label), submit(output) -> result, onCorrect(result), wrong(result) -> message, quiet (coach gives no steps). */
function lab(t, ctx) {
  const key = ctx.key, mkId = () => Math.random().toString(36).slice(2, 9), D = O.DEFS;
  const mk = (ty) => ({ id: mkId(), t: ty, a: O.defaultArgs(ty), c: D[ty].container ? [] : undefined, e: D[ty].hasElse ? [] : undefined });
  const clean = (arr, depth = 0) => (Array.isArray(arr) && depth < 5 ? arr : []).filter((b) => b && D[b.t]).slice(0, 80).map((b) => ({ id: mkId(), t: b.t, a: { ...O.defaultArgs(b.t), ...(b.a || {}) }, c: D[b.t].container ? clean(b.c, depth + 1) : undefined, e: D[b.t].hasElse ? clean(b.e, depth + 1) : undefined }));
  const starter = () => { if (ctx.start) return clean(ctx.start); if (!ctx.loop || ctx.empty) return []; const l = mk('each'); l.c.push(mk('add')); return [l]; }; /* the loop and "add ch to output" can already be in place */
  let prog; try { prog = clean(JSON.parse(localStorage.getItem(key))); } catch { prog = []; }
  if (!prog.length) prog = starter();
  let focus = null; /* { id, w: 'c' | 'e' }: which list a tapped block goes into */
  const save = () => { try { localStorage.setItem(key, JSON.stringify(prog)); } catch { /* ignore */ } };
  const lists = (b) => [b.c, b.e].filter(Boolean);
  const find = (id, arr = prog) => { for (let i = 0; i < arr.length; i++) { if (arr[i].id === id) return { arr, i, block: arr[i] }; for (const l of lists(arr[i])) { const r = find(id, l); if (r) return r; } } return null; };
  const holds = (b, arr) => lists(b).some((l) => l === arr || l.some((x) => holds(x, arr)));
  const allowed = (ty, arr) => (D[ty].root ? arr === prog : arr !== prog);
  const whereMsg = (ty) => (D[ty].root ? 'That block goes outside the loops, at the top level.' : 'That block goes inside a "for each character" loop.');

  const outEl = h('div', { class: 'term out', 'aria-live': 'polite' }), fb = h('p', { class: 'fb', role: 'status' }), meter = h('div', { class: 'meter', hidden: true }, h('i')), ws = h('div', { class: 'ws' });
  const send = h('button', { class: 'btn', type: 'button' }, ctx.send);
  const help = ctx.help || 'full', guide = ctx.guide, coach = h('div', { class: 'coach', 'aria-live': 'polite', hidden: !guide }), palBtns = {};
  let showAll = false, lastMarks = null; /* lastMarks: { out, marks } from the last failed test, used to colour right and wrong letters */
  /* ---- The coach: compares the player's program with the reference one and says what to do next ---- */
  const argKey = (x) => { const a = x.a || {}, lt = (v) => (String(v ?? '').toLowerCase() === 'space' ? ' ' : String(v ?? '')); return x.t === 'shift' ? String(a.n) : x.t === 'set' || x.t === 'addText' ? lt(a.v) : x.t === 'if' ? [a.k, !!a.neg, a.k === 'equals' ? lt(a.v) : '', a.k === 'multiple' ? a.n : ''].join('|') : ''; };
  const same = (x, y) => x && y && x.t === y.t && x.d === y.d && argKey(x) === argKey(y);
  const toks = (list, d = 0, o = []) => { (list || []).forEach((b) => { if (!D[b.t]) return; o.push({ t: b.t, a: b.a || {}, d, b }); if (D[b.t].container) { toks(b.c, d + 1, o); if (D[b.t].hasElse) { o.push({ t: 'else', d: d + 1 }); toks(b.e, d + 1, o); } o.push({ t: 'end', d }); } }); return o; };
  const isBlk = (x) => x && x.t !== 'end' && x.t !== 'else';
  const lbl = (x) => (x.t === 'if' ? 'if' : D[x.t].label);
  const lit = (v) => (String(v ?? '').toLowerCase() === 'space' ? 'space' : String(v ?? ''));
  const says = (x) => { const a = x.a || {};
    if (x.t === 'each') return 'for each character (a loop)';
    if (x.t === 'shift') return `shift ch by ${a.n}`; if (x.t === 'set') return `set ch to ${lit(a.v)}`; if (x.t === 'addText') return `add text “${lit(a.v)}” to output`;
    if (x.t === 'if') return 'if ' + (a.neg ? 'NOT ' : '') + (O.COND[a.k] || a.k) + (a.k === 'equals' ? ` “${lit(a.v)}”` : a.k === 'multiple' ? ` ${a.n}` : '');
    return D[x.t].label; };
  const where = (x) => (x.d > 1 ? 'It goes inside the “if” block, under “then”.' : x.d > 0 ? 'It goes inside the loop.' : x.t === 'each' ? '' : 'It goes below the loop.');
  function coachInfo() {
    const S = toks(guide), P = toks(prog), total = S.filter(isBlk).length; let i = 0;
    while (i < S.length && i < P.length && same(S[i], P[i])) i++;
    const doneN = S.slice(0, i).filter(isBlk).length, base = { S, doneN, total };
    if (i >= S.length && i >= P.length) return { ...base, done: true, msg: `Your program is finished! Check the green box, then press ${ctx.send}.` };
    const want = S[i], have = P[i];
    if (!want || !isBlk(want)) return { ...base, msg: 'This block is not part of the guide. Take it out with its ✕ button.' };
    if (have && have.t === want.t && have.d === want.d) {
      const msg = want.t === 'shift' ? `Change the number in “shift ch by” to ${want.a.n}. ${want.a.n < 0 ? 'The AI moved the letters forward, so we move them back.' : ''}` : `Change this block to: ${says(want)}.`;
      return { ...base, msg, fix: () => { Object.assign(have.b.a, want.a); draw(); } };
    }
    if (have && isBlk(have) && same(P[i + 1], want)) return { ...base, msg: `“${lbl(have)}” is an extra block that breaks your program. Take it out with its ✕ button.` };
    if (P.slice(i + 1).some((x) => same(x, want))) return { ...base, msg: `“${lbl(want)}” is in the wrong place. Use the ▲ ▼ buttons to move it. ${where(want)}`, nudge: null };
    if (have && isBlk(have) && !S.some((x) => x.t === have.t)) return { ...base, msg: `“${lbl(have)}” is not needed. Take it out with its ✕ button.` };
    const how = want.t === 'if' ? 'Tap “if”, then choose the condition in the block.' : `Tap “${lbl(want)}”${want.t === 'shift' ? ' in the toolbox, then type the number in its box' : want.t === 'set' || want.t === 'addText' ? ' and type the character in its box' : ''}.`;
    /* a block nested inside an "if" goes into whichever then/else list is still open at this point in the player's program */
    let open = null; for (const x of P.slice(0, i)) { if (x.t === 'else') open = open && { ...open, w: 'e' }; else if (x.t === 'end') open = open && open.up; else if (D[x.t] && D[x.t].container) open = { block: x.b, w: 'c', up: open }; }
    const nested = want.d > 1, list = nested && open && open.block ? open.block[open.w] : null;
    return { ...base, msg: `${how} ${where(want)}`.trim(), nudge: want.t, fix: nested ? (list ? () => { const nb = mk(want.t); Object.assign(nb.a, want.a); list.push(nb); draw(); sfx.ok(); } : null) : () => { const nb = add(want.t); if (nb) { Object.assign(nb.a, want.a); draw(); } } };
  }
  function drawCoach() {
    if (!guide) return;
    if (ctx.quiet) { coach.replaceChildren(h('p', { class: 'cap' }, '▸ Your coach'), h('p', { class: 'cnow' }, 'Something in this program is broken. Press “Run slowly” and watch what each block does to ch. Where does it go wrong?')); return; }
    const c = coachInfo(), cur = Math.min(c.doneN + 1, c.total);
    Object.values(palBtns).forEach((b) => b.classList.remove('nudge')); if (c.nudge && palBtns[c.nudge]) palBtns[c.nudge].classList.add('nudge');
    let k = 0;
    coach.replaceChildren(...[h('p', { class: 'cap' }, '▸ Your coach'),
      h('p', { class: 'cnow' }, c.done ? '✔ ' + c.msg : `Step ${cur} of ${c.total}: ${c.msg}`),
      c.fix && help === 'full' ? h('button', { class: 'btn alt', type: 'button', onclick: c.fix }, 'Do this step for me') : null,
      help === 'short' ? null : h('ol', { class: 'csteps' }, c.S.filter(isBlk).map((x) => { const n = k++, st = n < c.doneN ? 'done' : n === c.doneN && !c.done ? 'now' : 'next'; return h('li', { class: st }, h('span', {}, st === 'done' ? '✔' : st === 'now' ? '▶' : '○'), says(x)); }))].filter(Boolean));
  }
  const out = () => O.run(prog, ctx.cipher);
  function refreshOut() {
    const o = out();
    if (lastMarks && lastMarks.out === o && lastMarks.marks) outEl.replaceChildren(...Array.from(o).map((ch, i) => h('span', { class: lastMarks.marks[i] === '1' ? 'okc' : 'badc' }, ch)));
    else outEl.textContent = o || '(empty: your program has not added anything to the output yet)';
    send.disabled = !prog.length; drawCoach();
  }
  function add(ty) {
    let target = null;
    if (D[ty].root) target = prog;
    else if (focus) { const f = find(focus.id); target = f && f.block[focus.w]; }
    if (!target) { const lp = prog.filter((b) => b.t === 'each').pop(); target = lp && lp.c; }
    if (!target) { toast('Put a "for each character" loop in first, then add blocks inside it.'); return null; }
    const nb = mk(ty), last = target[target.length - 1];
    if (!D[ty].root && D[ty].cat !== 'Output' && last && last.t === 'add') target.splice(target.length - 1, 0, nb); else target.push(nb);
    draw(); sfx.ok(); return nb;
  }
  function drop(arr, l, e) {
    let p; try { p = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
    const kids = [...l.children].filter((c) => c.classList.contains('block'));
    let idx = kids.findIndex((c) => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }); if (idx < 0) idx = arr.length;
    if (p.pal && D[p.pal]) { if (!allowed(p.pal, arr)) return toast(whereMsg(p.pal)); arr.splice(idx, 0, mk(p.pal)); }
    else if (p.id) { const f = find(p.id); if (!f || holds(f.block, arr)) return; if (!allowed(f.block.t, arr)) return toast(whereMsg(f.block.t)); f.arr.splice(f.i, 1); if (f.arr === arr && f.i < idx) idx--; arr.splice(idx, 0, f.block); }
    draw();
  }
  function listEl(arr) {
    const l = h('div', { class: 'blocks' }); if (!arr.length) l.append(h('p', { class: 'empty-ws' }, arr === prog ? 'Drag blocks here, or tap one in the toolbox.' : 'Drop blocks here'));
    arr.forEach((b) => l.append(blockEl(b, arr)));
    l.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); l.classList.add('over'); });
    l.addEventListener('dragleave', (e) => { if (!l.contains(e.relatedTarget)) l.classList.remove('over'); });
    l.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); l.classList.remove('over'); drop(arr, l, e); });
    return l;
  }
  const mkInput = (b, x, d) => {
    const inp = h('input', { class: x.kind === 'text' ? 'ch' : '', type: x.kind === 'int' ? 'number' : 'text', 'aria-label': d.label + ' value', title: d.desc, ...(x.kind === 'int' ? { min: x.min, max: x.max } : { maxlength: x.len }), value: b.a[x.k] });
    inp.addEventListener('input', () => { if (x.kind === 'text') b.a[x.k] = inp.value; else { const n = parseInt(inp.value, 10); b.a[x.k] = Number.isFinite(n) ? Math.min(x.max, Math.max(x.min, n)) : x.def; } refreshOut(); save(); });
    return inp;
  };
  function condRow(b) {
    const a = b.a, sel = h('select', { 'aria-label': 'Condition' }, Object.entries(O.COND).map(([k, v]) => h('option', { value: k, ...(a.k === k ? { selected: true } : {}) }, v)));
    sel.addEventListener('change', () => { a.k = sel.value; draw(); });
    const not = h('label', { class: 'not' }, h('input', { type: 'checkbox', ...(a.neg ? { checked: true } : {}) }), 'not'); not.firstChild.addEventListener('change', (e) => { a.neg = e.target.checked; refreshOut(); save(); });
    const val = a.k === 'equals' ? h('input', { class: 'ch', maxlength: 5, value: a.v, 'aria-label': 'equals value', title: 'Type the word space for a space' }) : a.k === 'multiple' ? h('input', { type: 'number', min: 1, max: 50, value: a.n, 'aria-label': 'multiple of' }) : null;
    if (val) val.addEventListener('input', () => { if (a.k === 'equals') a.v = val.value; else { const n = parseInt(val.value, 10); a.n = Number.isFinite(n) ? Math.min(50, Math.max(1, n)) : 2; } refreshOut(); save(); });
    return [not, sel, val];
  }
  function blockEl(b, arr) {
    const d = D[b.t], el = h('div', { class: `block t-${b.t}`, 'data-bid': b.id });
    const grip = h('span', { class: 'grip', title: 'Drag to move' }, '⠿');
    grip.addEventListener('mousedown', () => { el.draggable = true; });
    el.addEventListener('dragstart', (e) => { e.stopPropagation(); e.dataTransfer.setData('text/plain', JSON.stringify({ id: b.id })); e.dataTransfer.effectAllowed = 'move'; });
    el.addEventListener('dragend', () => { el.draggable = false; }); el.addEventListener('mouseup', () => { el.draggable = false; });
    const mv = (dir) => () => { const k = arr.indexOf(b), j = k + dir; if (j < 0 || j >= arr.length) return; [arr[j], arr[k]] = [arr[k], arr[j]]; draw(); };
    const ctl = h('div', { class: 'ctl' }, h('button', { type: 'button', 'aria-label': 'Move up', onclick: mv(-1) }, '▲'), h('button', { type: 'button', 'aria-label': 'Move down', onclick: mv(1) }, '▼'),
      h('button', { type: 'button', 'aria-label': 'Delete block', onclick: () => { arr.splice(arr.indexOf(b), 1); if (focus && focus.id === b.id) focus = null; draw(); } }, '✕'));
    const head = b.t === 'if' ? [h('span', { class: 'lbl' }, 'if'), condRow(b)] : [h('span', { class: 'lbl', title: d.desc }, d.label), d.args.map((x) => mkInput(b, x, d))];
    el.append(h('div', { class: 'row' }, grip, head, b.t === 'each' ? h('span', { class: 'mute' }, '(ch = the character, i = its position)') : null, ctl));
    const sec = (title, list, w) => { const on = focus && focus.id === b.id && focus.w === w;
      return h('div', { class: 'sec' + (on ? ' on' : '') }, h('button', { class: 'sec-h', type: 'button', title: 'Tap to choose where toolbox blocks go', onclick: () => { focus = on ? null : { id: b.id, w }; draw(); } }, title + (on ? '  ← toolbox blocks go here' : '')), listEl(list)); };
    if (b.t === 'each') el.append(sec('do this for every character:', b.c, 'c'));
    if (b.t === 'if') { el.append(sec('then:', b.c, 'c')); el.append(sec('else:', b.e, 'e')); }
    return el;
  }
  function draw() { stopRun(); ws.replaceChildren(h('div', { class: 'flow' }, '▼ INTERCEPTED SIGNAL ▼'), listEl(prog), h('div', { class: 'flow' }, '▼ OUTPUT ▼')); refreshOut(); save(); }

  /* ---- Run slowly: replays the program one character at a time and lights up the blocks as they run ---- */
  const run = h('div', { class: 'tracer', hidden: true }), playBtn = h('button', { class: 'btn alt sm', type: 'button' }, '▶ Play');
  let frames = [], fi = -1, timer = null, speed = 700;
  const speedSel = h('select', { 'aria-label': 'Speed' }, h('option', { value: '1100' }, 'Slow'), h('option', { value: '700', selected: true }, 'Medium'), h('option', { value: '250' }, 'Fast'));
  const tiles = h('div', { class: 'tiles', 'aria-hidden': 'true' }), steps = h('ul', { class: 'rsteps', 'aria-live': 'polite' }), rout = h('div', { class: 'term out rout' }), rmsg = h('p', { class: 'cap' });
  function clearLit() { ws.querySelectorAll('.run, .run-now').forEach((e) => e.classList.remove('run', 'run-now')); }
  function stopRun() { clearInterval(timer); timer = null; playBtn.textContent = '▶ Play'; clearLit(); }
  function showFrame() {
    clearLit(); const f = frames[fi]; if (!f) { tiles.replaceChildren(); steps.replaceChildren(); rout.textContent = ''; rmsg.textContent = 'Ready. Press Play or Step.'; return; }
    if (f.kind === 'char') {
      const src = frames.filter((x) => x.loop === f.loop);
      tiles.replaceChildren(...src.map((x, i) => h('span', { class: 'tile' + (i < f.i ? ' past' : i === f.i ? ' cur' : ''), }, x.from === ' ' ? '␣' : x.from)));
      rmsg.textContent = `Looking at ch = “${f.from === ' ' ? 'space' : f.from}”   (position i = ${f.i})`;
      const line = (s) => { const fnd = find(s.id), blk = fnd && fnd.block, txt = blk ? says(blk) : s.t; const el = ws.querySelector(`[data-bid="${s.id}"]`); if (el) el.classList.add('run'); return h('li', { class: s.t }, h('span', {}, txt), h('i', {}, s.t === 'if' ? (s.yes ? ' → yes' : ' → no') : s.t === 'add' ? ` → “${s.ch === ' ' ? 'space' : s.ch}” goes to the output` : ` → ch is now “${s.ch === ' ' ? 'space' : s.ch}”`)); };
      steps.replaceChildren(...(f.steps.length ? f.steps.map(line) : [h('li', { class: 'mute' }, 'No blocks ran. Nothing was added to the output.')]));
      const last = f.steps[f.steps.length - 1]; const lel = last && ws.querySelector(`[data-bid="${last.id}"]`); if (lel) { lel.classList.remove('run'); lel.classList.add('run-now'); }
      const le = ws.querySelector(`[data-bid="${f.loop}"]`); if (le) le.classList.add('run');
      rout.replaceChildren(...Array.from(f.out.slice(0, -(f.to.length) || undefined) || '').map((c) => h('span', {}, c)), h('span', { class: 'new' }, f.to));
      if (!f.to) rout.replaceChildren(document.createTextNode(f.out));
    } else {
      tiles.replaceChildren(); const le = ws.querySelector(`[data-bid="${f.id}"]`); if (le) le.classList.add('run-now');
      rmsg.textContent = f.t === 'reverse' ? 'Flipping the whole text around…' : 'Flipping each word…'; steps.replaceChildren(h('li', {}, h('span', {}, D[f.t].label), h('i', {}, ` → “${f.from}” becomes “${f.to}”`))); rout.textContent = f.to;
    }
  }
  function startRun() { frames = O.trace(prog, ctx.cipher).frames; fi = -1; if (!frames.length) { showFrame(); rmsg.textContent = 'Your program has nothing to run yet. Add a “for each character” loop or a whole-text block first.'; return false; } return true; }
  function stepRun(d) {
    if (fi === -1 && d > 0 || !frames.length) if (!startRun()) return;
    fi = Math.max(0, Math.min(frames.length - 1, fi + d)); showFrame();
    if (fi >= frames.length - 1) { clearInterval(timer); timer = null; playBtn.textContent = '↺ Replay'; rmsg.textContent += '   ✔ Done'; } else playBtn.textContent = timer ? '⏸ Pause' : '▶ Play';
    beep([700 + (fi % 5) * 60], 0.025, 'square');
  }
  playBtn.addEventListener('click', () => {
    if (timer) { clearInterval(timer); timer = null; playBtn.textContent = '▶ Play'; return; }
    if (fi < 0 || fi >= frames.length - 1) { if (!startRun()) return; fi = -1; }
    playBtn.textContent = '⏸ Pause'; stepRun(1); if (fi < frames.length - 1) timer = setInterval(() => stepRun(1), speed);
  });
  speedSel.addEventListener('change', () => { speed = +speedSel.value; if (timer) { clearInterval(timer); timer = setInterval(() => stepRun(1), speed); } });
  run.append(h('p', { class: 'cap' }, '▸ Run slowly: see what each block does'), tiles, rmsg, steps, h('p', { class: 'cap' }, 'Output so far'), rout,
    h('div', { class: 'rctl' }, h('button', { class: 'btn alt sm', type: 'button', onclick: () => { stopRun(); if (startRun()) { fi = 0; showFrame(); } } }, '⏮ Restart'), h('button', { class: 'btn alt sm', type: 'button', onclick: () => { if (timer) { clearInterval(timer); timer = null; } stepRun(-1); } }, '◀ Back'), playBtn,
      h('button', { class: 'btn alt sm', type: 'button', onclick: () => { if (timer) { clearInterval(timer); timer = null; } stepRun(1); } }, 'Step ▶'), h('label', { class: 'spd' }, 'Speed ', speedSel), h('button', { class: 'link', type: 'button', onclick: () => { stopRun(); run.hidden = true; } }, 'Close')));
  const runBtn = h('button', { class: 'btn alt', type: 'button', onclick: () => { run.hidden = !run.hidden; stopRun(); if (!run.hidden) { frames = []; fi = -1; showFrame(); run.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } } }, '▶ Run slowly');

  const need = guide && help === 'full' ? new Set([...toks(guide).filter(isBlk).map((x) => x.t), ...(ctx.loop ? ['each', 'add'] : [])]) : null;
  const pal = h('div', { class: 'pal' });
  function drawPal() {
    const types = O.ORDER.filter((ty) => !need || showAll || need.has(ty)), cats = []; types.forEach((ty) => { if (!cats.includes(D[ty].cat)) cats.push(D[ty].cat); });
    Object.keys(palBtns).forEach((k) => delete palBtns[k]);
    pal.replaceChildren(...cats.map((c) => [h('p', { class: 'cap pc' }, c), types.filter((ty) => D[ty].cat === c).map((ty) => { const b = h('button', { type: 'button', class: 't-' + ty, draggable: 'true', title: D[ty].desc }, D[ty].label, h('small', {}, D[ty].desc));
      b.addEventListener('click', () => add(ty)); b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ pal: ty })); e.dataTransfer.effectAllowed = 'copy'; }); palBtns[ty] = b; return b; })]).flat(Infinity),
      ...(need ? [h('button', { class: 'link', type: 'button', onclick: () => { showAll = !showAll; drawPal(); drawCoach(); } }, showAll ? 'Show fewer blocks' : 'Show all blocks')] : []));
  }
  drawPal();
  send.addEventListener('click', async () => {
    send.disabled = true; fb.className = 'fb'; fb.textContent = 'Checking…'; const mine = out();
    try { const r = await ctx.submit(mine);
      if (r.correct) { fb.className = 'fb ok'; fb.textContent = '✔ SIGNATURE MATCH. ACCESS GRANTED.'; lastMarks = null; try { localStorage.removeItem(key); } catch { /* ignore */ } return ctx.onCorrect(r); }
      fb.className = 'fb bad'; fb.textContent = ctx.wrong(r); meter.hidden = false; meter.firstChild.style.width = (r.match || 0) + '%'; lastMarks = r.marks ? { out: mine, marks: r.marks } : null; sfx.bad(); void fb.offsetWidth;
    } catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { refreshOut(); } });
  draw();
  return h('div', { class: 'stack' },
    h('details', { class: 'help', ...(ctx.openHelp ? { open: true } : {}) }, h('summary', {}, 'What am I doing?'), h('div', {},
      h('p', {}, 'The AI scrambled a message. You build a little program that turns it back into English.'),
      h('ul', {}, h('li', {}, 'The ', h('b', {}, 'for each character'), ' loop looks at the message one letter at a time. ', h('b', {}, 'ch'), ' is the letter it is looking at.'),
        h('li', {}, 'Tap a block to add it. Blocks go inside the loop, above ', h('b', {}, 'add ch to output'), ', which keeps the letter.'),
        h('li', {}, 'Some scrambles work on the whole message. Those blocks go outside the loop.'),
        h('li', {}, 'The green box shows your result as you build. Stuck? Press ', h('b', {}, 'Run slowly'), ' to watch your blocks work one letter at a time.'),
        h('li', {}, 'When the green box reads like English, press ', h('b', {}, ctx.send), '.')))),
    h('div', {}, h('p', { class: 'cap' }, '▸ ' + ctx.cipherLabel), h('div', { class: 'term cipher' }, ctx.cipher)),
    coach,
    h('div', { class: 'lab-grid' }, h('div', {}, h('p', { class: 'cap' }, '▸ Toolbox'), pal), h('div', {}, h('p', { class: 'cap' }, '▸ Your program (runs top to bottom)'), ws),
      h('div', { class: 'out-col' }, h('p', { class: 'cap' }, '▸ Program output (live preview)'), outEl, fb, meter,
        h('div', { class: 'ans' }, send, runBtn, h('button', { class: 'btn alt', type: 'button', onclick: () => { prog = starter(); focus = null; lastMarks = null; meter.hidden = true; draw(); } }, ctx.start ? 'Reset the bug' : 'Start over')), run)));
}

/* ---------- Final override, reveal, victory ---------- */
function finalView() {
  const fb = h('p', { class: 'fb', role: 'status' }), inp = h('input', { class: 'in', placeholder: 'FRAGMENT FRAGMENT FRAGMENT…', autocomplete: 'off', 'aria-label': 'Master override phrase' }), btn = h('button', { class: 'btn red', type: 'submit' }, 'Execute override');
  return h('div', { class: 'panel' }, h('div', { class: 'stage-h' }, h('h2', {}, '⌬ Master override')),
    h('p', {}, 'Every sector is restored. Enter all five fragments, in the order you recovered them (Coding → Science → Math → Logic → Fun) to shut the AI down.'),
    demoNote('Demo answer:', S.stations.map((s) => s.word).join(' ')),
    h('form', { class: 'ans', onsubmit: async (e) => { e.preventDefault(); if (!inp.value.trim()) return; btn.disabled = true;
      try { const r = await api('/final', { answer: inp.value }); if (r.correct) { sfx.win(); viewKey = null; return refresh(true); } fb.className = 'fb bad'; fb.textContent = '✖ OVERRIDE REJECTED. Check the order and spelling of your fragments.'; sfx.bad(); void fb.offsetWidth; }
      catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { btn.disabled = false; } } }, inp, btn), fb);
}
function showReveal(key, word) {
  const w = h('div', { class: 'word' }, ' '), ov = h('div', { class: `overlay c-${key}`, role: 'dialog', 'aria-label': 'Fragment recovered' },
    h('div', { class: 'reveal panel' }, h('span', { class: 'tag' }, 'sector restored'), h('h2', {}, 'Fragment recovered'), w, h('p', { class: 'mute' }, 'Remember this word. You will need all five at the end.'), h('button', { class: 'btn', type: 'button', onclick: () => { ov.remove(); maybeChapter(); } }, 'Continue')));
  document.body.append(ov); scramble(w, word || '—'); sfx.win(); ov.querySelector('button').focus();
}
function renderVictory() {
  const tm = S.team; mount(hud(), h('main', { class: 'center' }, h('div', { class: 'card panel vict' }, eye(), h('span', { class: 'tag' }, `${ST.epilogue.time}   override accepted`), title(ST.epilogue.title),
    pops('epilogue', ST.epilogue.lines.map((t) => h('p', { class: 'lede' }, t)), 2), pops('epilogue2', [h('p', { class: 'lede' }, tm.winMessage), h('p', { class: 'mute' }, 'Your time'), h('div', { class: 'big-time' }, fmt(tm.elapsed)), h('h3', {}, 'Final board'), boardEl(S.board, tm.name)], ST.epilogue.lines.length + 2))));
  if (!renderVictory.done) { renderVictory.done = true; sfx.win(); }
}
/* ---------- Boot ---------- */
const watch = (location.hash.match(/watch=([A-Za-z0-9]+)/) || [])[1], demoKey = new URLSearchParams(location.search).get('demo');
/* A demo link: reuse this browser's demo session if it still works, otherwise start a fresh sandbox team. */
async function startDemo(key) {
  const saved = localStorage.getItem('rogue_demo_tok');
  if (saved && localStorage.getItem('rogue_demo_key') === key) { token = saved; try { await api('/state'); localStorage.setItem('rogue_team', token); return refresh(true); } catch { /* the session is gone: start a new one */ } }
  token = '';
  try { const d = await api('/demo/start', { key }); token = d.token; localStorage.setItem('rogue_team', token); localStorage.setItem('rogue_demo_tok', token); localStorage.setItem('rogue_demo_key', key); localStorage.setItem('rogue_code', d.code); await refresh(true); }
  catch (e) { renderJoin(''); toast(e.message); }
}
if (demoKey) startDemo(demoKey);
else if (watch) startSpectate(watch);
else if (token) refresh(true); else renderJoin(new URLSearchParams(location.search).get('code') || localStorage.getItem('rogue_code') || '');
setInterval(() => { if (!demoKey || token) refresh(false); }, 4000);
})();
