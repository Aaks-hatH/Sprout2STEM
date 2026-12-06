/* ROGUE AI player site. State lives on the server; this file only draws it. */
(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const O = window.RogueOps;
const h = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && c !== false && n.append(c)); return n;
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

/* ---------- Background: code rain ---------- */
(() => {
  const c = $('#rain'), x = c.getContext('2d'), size = 16, chars = '01ABCDEF<>/{}=+*;'; let w, hh, drops;
  const resize = () => { w = c.width = innerWidth; hh = c.height = innerHeight; drops = Array.from({ length: Math.ceil(w / size) }, () => Math.random() * hh / size); };
  resize(); addEventListener('resize', resize);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(() => { x.fillStyle = 'rgba(4,7,10,.12)'; x.fillRect(0, 0, w, hh); x.font = size + 'px monospace';
    drops.forEach((d, i) => { x.fillStyle = Math.random() > 0.97 ? '#fff' : 'rgba(61,255,138,.55)'; x.fillText(chars[Math.random() * chars.length | 0], i * size, d * size); if (d * size > hh && Math.random() > 0.975) drops[i] = 0; drops[i]++; }); }, 60);
})();

/* ---------- Shared bits ---------- */
const eye = () => { const d = document.createElement('div'); d.innerHTML = '<svg class="eye" viewBox="0 0 120 120" aria-hidden="true"><circle class="ring" cx="60" cy="60" r="55" fill="none" stroke="#ff3860" stroke-width="2" stroke-dasharray="6 10"/><path d="M8 60 Q60 8 112 60 Q60 112 8 60Z" fill="#12060a" stroke="#ff3860" stroke-width="3"/><g class="iris"><circle cx="60" cy="60" r="22" fill="#ff3860"/><circle cx="60" cy="60" r="9" fill="#12060a"/><circle cx="67" cy="53" r="4" fill="#fff" opacity=".8"/></g></svg>'; return d.firstChild; };
const title = (t) => h('h1', { class: 'glitch', 'data-t': t }, t);
const mount = (...kids) => { $('#app').replaceChildren(...kids.flat().filter(Boolean)); window.scrollTo(0, 0); };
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
function confetti() {
  const c = h('canvas', { id: 'conf' }); document.body.append(c); const x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const ps = Array.from({ length: 160 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height, v: 2 + Math.random() * 4, s: 4 + Math.random() * 6, r: Math.random() * 6, col: ['#3dff8a', '#35e0ff', '#a98bff', '#ffb938', '#ff6ad5'][Math.random() * 5 | 0] }));
  let f = 0; (function frame() { x.clearRect(0, 0, c.width, c.height); ps.forEach((p) => { p.y += p.v; p.r += 0.1; x.fillStyle = p.col; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.5); x.restore(); });
    if (++f < 400) requestAnimationFrame(frame); else c.remove(); })();
}

/* ---------- Join ---------- */
function renderJoin(code = '') {
  spectate = ''; const err = h('p', { class: 'err', role: 'alert' });
  const codeIn = h('input', { class: 'in', id: 'code', value: code, placeholder: 'ROGUE', maxlength: 12, autocomplete: 'off', required: true });
  const teamIn = h('input', { class: 'in', id: 'team', placeholder: 'The Debuggers', maxlength: 30, autocomplete: 'off', required: true });
  const go = h('button', { class: 'btn', type: 'submit' }, 'Breach the system');
  mount(h('main', { class: 'center' }, h('div', { class: 'card panel' }, eye(), h('span', { class: 'tag' }, '⚠ containment breach detected'), title('ROGUE AI'),
    h('p', { class: 'mute' }, 'The facility AI has locked every door. Five sectors. Five fragments. One way out.'),
    h('form', { class: 'form', onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; go.disabled = true;
      try { const d = await api('/join', { code: codeIn.value, team: teamIn.value }); token = d.token; localStorage.setItem('rogue_team', token); localStorage.setItem('rogue_code', d.code); sfx.ok(); await refresh(true); }
      catch (x) { err.textContent = x.message; sfx.bad(); } finally { go.disabled = false; } } },
      h('label', { class: 'lab', for: 'code' }, 'Event code', codeIn), h('label', { class: 'lab', for: 'team' }, 'Team name', teamIn), err, go),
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
    const sig = JSON.stringify([S.event.status, S.event.startedAt, S.team.finishedAt, S.team.allDone, S.stations.map((s) => [s.status, s.solved, s.total, s.tasks.length])]);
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
  if (ev.status === 'lobby') return mount(hud(), h('main', { class: 'center' }, h('div', { class: 'card panel' }, eye(), h('span', { class: 'tag' }, 'standby'), title('STAND BY'),
    h('p', {}, ev.intro), h('p', { class: 'ok' }, `Team ${tm.name} is registered.`), h('p', { class: 'mute' }, h('span', { class: 'blink' }, '█'), ' Waiting for the host to launch the mission…'), h('h3', { class: 'mute' }, `${S.board.length} team${S.board.length === 1 ? '' : 's'} connected`), boardEl(S.board, tm.name))));
  if (ev.status === 'ended') return mount(hud(), h('main', { class: 'center' }, h('div', { class: 'card panel' }, eye(), h('span', { class: 'tag' }, 'containment lost'), title('TIME'), h('p', {}, 'The event has ended. Thanks for playing!'), boardEl(S.board, tm.name))));
  /* playing */
  if (!viewKey || (viewKey !== 'final' && stOf(viewKey).status === 'locked')) viewKey = S.stations.find((s) => s.status === 'open')?.key || 'final';
  const nodes = [...S.stations.map((s) => ({ key: s.key, label: s.name, status: s.status })), { key: 'final', label: 'Override', status: tm.allDone ? 'open' : 'locked' }];
  const track = h('nav', { class: 'track', 'aria-label': 'Sectors' }, nodes.map((n, i) => [i ? h('span', { class: 'link-bar' + (nodes[i - 1].status === 'done' ? ' on' : '') }) : null,
    h('button', { class: `node c-${n.key === 'final' ? 'logic' : n.key} ${n.status}${viewKey === n.key ? ' view' : ''}`, type: 'button', 'aria-label': `${n.label}: ${n.status}`, onclick: () => { if (n.status === 'locked') { toast('Locked. Finish the previous sector first.'); sfx.bad(); return; } viewKey = n.key; renderGame(); } },
      h('span', { class: 'dot' }, n.status === 'locked' ? '🔒' : GLYPH[n.key]), h('small', {}, n.label))]));
  const slots = h('footer', { class: 'slots' }, S.stations.map((s) => h('div', { class: `slot c-${s.key}${s.word ? ' got' : ''}` }, h('small', {}, s.name), s.word || '▮▮▮▮▮')));
  mount(hud(), track, h('div', { class: 'main' }, h('section', { class: 'stage' }, stage()), h('aside', { class: 'side' }, h('div', { class: 'panel' }, h('h3', {}, 'Live board'), boardEl(S.board, tm.name)))), slots);
  tick();
}
function hud() { return h('header', { class: 'hud' }, h('span', { class: 'brand' }, h('i'), 'ROGUE//AI'), h('span', { class: 'grow' }), h('span', { class: 'chip' }, 'TEAM ', h('b', {}, S.team.name)), h('span', { id: 'timer', title: 'Mission time' }), muteBtn()); }

/* ---------- Stage ---------- */
function stage() {
  if (viewKey === 'final') return [finalView()];
  const st = stOf(viewKey), head = h('div', { class: `stage-h c-${st.key}` }, h('h2', {}, `${GLYPH[st.key]} ${st.name}`), h('span', {}, st.sector));
  if (st.status === 'done') return [head, h('div', { class: `panel c-${st.key}` }, h('p', { class: 'ok' }, '✔ Sector restored.'), h('p', {}, 'Fragment recovered:'), h('div', { class: 'word' }, st.word || '—'))];
  if (!st.total) return [head, h('div', { class: 'panel' }, h('h3', {}, 'Sector offline'), h('p', { class: 'mute' }, 'This challenge has not been loaded yet. Tell a host!'))];
  const tasks = st.tasks; if (!tasks.length) return [head, h('p', { class: 'mute' }, 'Loading…')];
  if (taskIdx[st.key] == null || !tasks[taskIdx[st.key]]) taskIdx[st.key] = Math.max(0, tasks.findIndex((t) => !t.solved));
  const t = tasks[taskIdx[st.key]];
  return [head, tasks.length > 1 ? h('div', { class: `tabs c-${st.key}` }, tasks.map((x, i) => h('button', { type: 'button', 'aria-pressed': i === taskIdx[st.key], onclick: () => { taskIdx[st.key] = i; renderGame(); } }, `${x.solved ? '✔ ' : ''}Task ${i + 1}`))) : null,
    h('div', { class: `panel c-${st.key}` }, h('h3', {}, t.title), t.story ? h('p', { class: 'story' }, t.story) : null, t.type === 'decoder' ? decoderView(t) : questionView(t))];
}
async function afterCorrect(res) {
  sfx.ok(); viewKey = null; await refresh(true);
  if (res.stationDone) showReveal(res.station, res.word);
}
function hintsView(t) {
  if (!t.hints.length) return null;
  const box = h('div', { class: 'hints' }), btn = h('button', { class: 'btn alt', type: 'button' });
  const draw = () => { const n = hintsShown[t.id] || 0; box.replaceChildren(...t.hints.slice(0, n).map((x, i) => h('div', { class: 'hint' }, `Hint ${i + 1}: ${x}`))); btn.textContent = `Request hint (${n}/${t.hints.length})`; btn.disabled = n >= t.hints.length; };
  btn.addEventListener('click', () => { hintsShown[t.id] = (hintsShown[t.id] || 0) + 1; draw(); }); draw();
  return h('div', { class: 'hints' }, btn, box);
}
function questionView(t) {
  if (t.solved) return h('div', { class: 'solved' }, '✔ Verified');
  const fb = h('p', { class: 'fb', role: 'status' }), inp = h('input', { class: 'in', placeholder: 'Enter answer…', autocomplete: 'off', 'aria-label': 'Answer' }), btn = h('button', { class: 'btn', type: 'submit' }, 'Submit');
  return h('div', { class: 'stack' }, h('p', {}, t.prompt), h('form', { class: 'ans', onsubmit: async (e) => { e.preventDefault(); if (!inp.value.trim()) return; btn.disabled = true;
    try { const r = await api('/submit', { taskId: t.id, answer: inp.value });
      if (r.correct) return afterCorrect(r);
      fb.className = 'fb bad'; fb.textContent = '✖ ACCESS DENIED. Try again.'; sfx.bad(); void fb.offsetWidth;
    } catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { btn.disabled = false; } } }, inp, btn), fb, hintsView(t));
}

/* ---------- The decoder lab (block coding) ---------- */
function decoderView(t) {
  if (t.solved) return h('div', { class: 'solved' }, '✔ Message decoded');
  const key = 'rogue_prog2_' + t.id, mkId = () => Math.random().toString(36).slice(2, 9), D = O.DEFS;
  const mk = (ty) => ({ id: mkId(), t: ty, a: O.defaultArgs(ty), c: D[ty].container ? [] : undefined, e: D[ty].hasElse ? [] : undefined });
  const clean = (arr, depth = 0) => (Array.isArray(arr) && depth < 5 ? arr : []).filter((b) => b && D[b.t]).slice(0, 80).map((b) => ({ id: mkId(), t: b.t, a: { ...O.defaultArgs(b.t), ...(b.a || {}) }, c: D[b.t].container ? clean(b.c, depth + 1) : undefined, e: D[b.t].hasElse ? clean(b.e, depth + 1) : undefined }));
  let prog; try { prog = clean(JSON.parse(localStorage.getItem(key))); } catch { prog = []; }
  if (!prog.length) prog = [mk('each')]; /* start with the loop in place */
  let focus = null; /* { id, w: 'c' | 'e' }: which list a tapped block goes into */
  const save = () => { try { localStorage.setItem(key, JSON.stringify(prog)); } catch { /* ignore */ } };
  const lists = (b) => [b.c, b.e].filter(Boolean);
  const find = (id, arr = prog) => { for (let i = 0; i < arr.length; i++) { if (arr[i].id === id) return { arr, i, block: arr[i] }; for (const l of lists(arr[i])) { const r = find(id, l); if (r) return r; } } return null; };
  const holds = (b, arr) => lists(b).some((l) => l === arr || l.some((x) => holds(x, arr)));
  const allowed = (ty, arr) => (D[ty].root ? arr === prog : arr !== prog);
  const whereMsg = (ty) => (D[ty].root ? 'That block goes outside the loops, at the top level.' : 'That block goes inside a "for each character" loop.');

  const outEl = h('div', { class: 'term out', 'aria-live': 'polite' }), fb = h('p', { class: 'fb', role: 'status' }), meter = h('div', { class: 'meter', hidden: true }, h('i')), ws = h('div', { class: 'ws' });
  const send = h('button', { class: 'btn', type: 'button' }, 'Transmit to core');
  const out = () => O.run(prog, t.cipher);
  function refreshOut() { outEl.textContent = out() || '(empty: your program has not added anything to the output yet)'; send.disabled = !prog.length; }
  function add(ty) {
    let target = null;
    if (D[ty].root) target = prog;
    else if (focus) { const f = find(focus.id); target = f && f.block[focus.w]; }
    if (!target) { const lp = prog.filter((b) => b.t === 'each').pop(); target = lp && lp.c; }
    if (!target) return toast('Put a "for each character" loop in first, then add blocks inside it.');
    target.push(mk(ty)); draw(); sfx.ok();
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
    const d = D[b.t], el = h('div', { class: `block t-${b.t}` });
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
  function draw() { ws.replaceChildren(h('div', { class: 'flow' }, '▼ INTERCEPTED SIGNAL ▼'), listEl(prog), h('div', { class: 'flow' }, '▼ OUTPUT ▼')); refreshOut(); save(); }

  const cats = []; O.ORDER.forEach((ty) => { const c = D[ty].cat; if (!cats.includes(c)) cats.push(c); });
  const pal = h('div', { class: 'pal' }, cats.map((c) => [h('p', { class: 'cap pc' }, c), O.ORDER.filter((ty) => D[ty].cat === c).map((ty) => { const b = h('button', { type: 'button', class: 't-' + ty, draggable: true, title: D[ty].desc }, D[ty].label, h('small', {}, D[ty].desc));
    b.addEventListener('click', () => add(ty)); b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ pal: ty })); e.dataTransfer.effectAllowed = 'copy'; }); return b; })]));
  send.addEventListener('click', async () => {
    send.disabled = true; fb.className = 'fb'; fb.textContent = 'Transmitting…';
    try { const r = await api('/submit', { taskId: t.id, answer: out() });
      if (r.correct) { fb.className = 'fb ok'; fb.textContent = '✔ SIGNATURE MATCH. ACCESS GRANTED.'; try { localStorage.removeItem(key); } catch { /* ignore */ } return afterCorrect(r); }
      fb.className = 'fb bad'; fb.textContent = `✖ SIGNATURE MISMATCH. ${r.match}% of the message is in the right place. Debug your program.`; meter.hidden = false; meter.firstChild.style.width = (r.match || 0) + '%'; sfx.bad(); void fb.offsetWidth;
    } catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { refreshOut(); } });
  draw();
  return h('div', { class: 'stack' },
    h('details', { class: 'help' }, h('summary', {}, 'How the decoder works (read this first)'), h('div', {},
      h('p', {}, 'You are writing a tiny program. A ', h('b', {}, 'for each character'), ' loop walks through the text one character at a time and builds a brand new text.'),
      h('ul', {}, h('li', {}, h('b', {}, 'ch'), ' is the current character. ', h('b', {}, 'i'), ' is its position, counting from 0.'), h('li', {}, 'Blocks run top to bottom. ', h('b', {}, 'if'), ' blocks choose what to do with ch.'), h('li', {}, 'A character only survives if you ', h('b', {}, 'add ch to output'), '.'), h('li', {}, 'Blocks on the top level (outside loops) run in order too, and each loop replaces the text with its output.'), h('li', {}, 'You can use more than one loop. The AI scrambled in several passes, so you will probably need to undo them in reverse.')))),
    h('div', {}, h('p', { class: 'cap' }, '▸ Intercepted signal (scrambled by the rogue AI)'), h('div', { class: 'term cipher' }, t.cipher)),
    h('div', { class: 'lab-grid' }, h('div', {}, h('p', { class: 'cap' }, '▸ Toolbox'), pal), h('div', {}, h('p', { class: 'cap' }, '▸ Your program (runs top to bottom)'), ws),
      h('div', { class: 'out-col' }, h('p', { class: 'cap' }, '▸ Program output (live preview)'), outEl, fb, meter,
        h('div', { class: 'ans' }, send, h('button', { class: 'btn alt', type: 'button', onclick: () => { prog = [mk('each')]; focus = null; draw(); } }, 'Start over')))),
    hintsView(t));
}

/* ---------- Final override, reveal, victory ---------- */
function finalView() {
  const fb = h('p', { class: 'fb', role: 'status' }), inp = h('input', { class: 'in', placeholder: 'FRAGMENT FRAGMENT FRAGMENT…', autocomplete: 'off', 'aria-label': 'Master override phrase' }), btn = h('button', { class: 'btn red', type: 'submit' }, 'Execute override');
  return h('div', { class: 'panel' }, h('div', { class: 'stage-h' }, h('h2', {}, '⌬ Master override')),
    h('p', {}, 'Every sector is restored. Enter all five fragments, in the order you recovered them (Coding → Science → Math → Logic → Fun) to shut the AI down.'),
    h('form', { class: 'ans', onsubmit: async (e) => { e.preventDefault(); if (!inp.value.trim()) return; btn.disabled = true;
      try { const r = await api('/final', { answer: inp.value }); if (r.correct) { sfx.win(); viewKey = null; return refresh(true); } fb.className = 'fb bad'; fb.textContent = '✖ OVERRIDE REJECTED. Check the order and spelling of your fragments.'; sfx.bad(); void fb.offsetWidth; }
      catch (x) { fb.className = 'fb bad'; fb.textContent = x.message; } finally { btn.disabled = false; } } }, inp, btn), fb);
}
function showReveal(key, word) {
  const w = h('div', { class: 'word' }, ' '), ov = h('div', { class: `overlay c-${key}`, role: 'dialog', 'aria-label': 'Fragment recovered' },
    h('div', { class: 'reveal panel' }, h('span', { class: 'tag' }, 'sector restored'), h('h2', {}, 'Fragment recovered'), w, h('p', { class: 'mute' }, 'Remember this word. You will need all five at the end.'), h('button', { class: 'btn', type: 'button', onclick: () => ov.remove() }, 'Continue')));
  document.body.append(ov); scramble(w, word || '—'); sfx.win(); ov.querySelector('button').focus();
}
function renderVictory() {
  const tm = S.team; mount(hud(), h('main', { class: 'center' }, h('div', { class: 'card panel vict' }, eye(), h('span', { class: 'tag ok' }, 'override accepted'), title('YOU WIN'), h('p', {}, tm.winMessage), h('p', { class: 'mute' }, 'Your time'), h('div', { class: 'big-time' }, fmt(tm.elapsed)),
    h('h3', {}, 'Final board'), boardEl(S.board, tm.name))));
  if (!renderVictory.done) { renderVictory.done = true; confetti(); sfx.win(); }
}

/* ---------- Boot ---------- */
const watch = (location.hash.match(/watch=([A-Za-z0-9]+)/) || [])[1];
if (watch) startSpectate(watch);
else if (token) refresh(true); else renderJoin(new URLSearchParams(location.search).get('code') || localStorage.getItem('rogue_code') || '');
setInterval(() => refresh(false), 4000);
})();
