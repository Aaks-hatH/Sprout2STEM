'use strict';
/* Rogue AI admin. The page's CSP forbids inline styles/scripts, so everything is built with the DOM. */
const $ = (s) => document.querySelector(s);
const el = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && c !== false && n.append(c)); return n;
};
const fmt = (ms) => { if (ms == null) return ''; const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ago = (v) => { const s = (Date.now() - new Date(v)) / 1000; return s < 15 ? 'now' : s < 60 ? Math.floor(s) + 's ago' : s < 3600 ? Math.floor(s / 60) + 'm ago' : Math.floor(s / 3600) + 'h ago'; };
const badge = (t, k = 'mute') => el('span', { class: 'badge badge--' + k }, t);
let toastT; const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); };
const fail = (e) => toast(e.message || 'Something went wrong.');

async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch('/api/admin/rogue' + path, { method, headers: { 'Content-Type': 'application/json', 'X-Admin': '1' }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { showLogin(); throw new Error('Please sign in again.'); }
  if (!r.ok) throw new Error(d.error || 'Request failed.');
  return d;
}
function showLogin() { clearInterval(pollT); $('#app').hidden = true; $('#login').hidden = false; }
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); $('#loginErr').textContent = '';
  const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin': '1' }, body: JSON.stringify({ password: $('#pw').value }) });
  const d = await r.json().catch(() => ({})); if (!r.ok) { $('#loginErr').textContent = d.error || 'Could not sign in.'; return; }
  $('#pw').value = ''; start();
});
$('#logout').addEventListener('click', async () => { await fetch('/api/admin/logout', { method: 'POST', headers: { 'X-Admin': '1' } }); showLogin(); });
$('#cancel').addEventListener('click', () => $('#dlg').close());

/* ---------- Generic dialog: build() fills #fields and returns () => body ---------- */
function dialog({ title, hint = '', build, submit = 'Save', onSubmit }) {
  $('#dlgTitle').textContent = title; $('#dlgHint').textContent = hint; $('#editErr').textContent = ''; $('#dlgOk').textContent = submit;
  const read = build($('#fields'));
  $('#editForm').onsubmit = async (e) => { e.preventDefault(); $('#dlgOk').disabled = true;
    try { await onSubmit(read()); $('#dlg').close(); } catch (err) { $('#editErr').textContent = err.message; } finally { $('#dlgOk').disabled = false; } };
  $('#dlg').showModal();
}
const field = (label, input, help) => el('label', {}, label, input, help ? el('small', {}, help) : null);
const text = (v = '', max = 200) => { const i = el('input', { type: 'text', maxlength: max }); i.value = v; return i; };
const area = (v = '', ph = '') => { const a = el('textarea', { maxlength: 3000, placeholder: ph }); a.value = v; return a; };
const select = (opts, v) => { const s = el('select', {}, opts.map(([val, t]) => el('option', { value: val }, t))); s.value = v; return s; };

/* ---------- App state ---------- */
let meta = null, events = [], cur = null, tab = 'run', pollT;

async function start() {
  try { await fetch('/api/admin/me').then((r) => { if (!r.ok) throw 0; }); } catch { return showLogin(); }
  $('#login').hidden = true; $('#app').hidden = false;
  try { meta = await api('/meta'); } catch (e) { return fail(e); }
  showList();
}
function setView(...nodes) { clearInterval(pollT); $('#view').replaceChildren(...nodes.flat().filter(Boolean)); window.scrollTo(0, 0); }
const head = (title, hint, ...actions) => el('div', { class: 'pagehead' }, el('div', {}, el('h2', {}, title), hint ? el('p', { class: 'hint' }, hint) : null), el('span', { class: 'grow' }), el('div', { class: 'bar' }, actions));

/* ---------- Events list ---------- */
async function showList() {
  try { events = await api('/events'); } catch (e) { return fail(e); }
  cur = null;
  setView(head('Events', 'Each event is one run of the escape room, with its own tasks, words, join code and teams.', el('button', { class: 'btn', type: 'button', onclick: () => eventDialog() }, '+ New event')),
    events.length ? el('ul', { class: 'items' }, events.map((e) => el('li', { class: 'item' }, el('div', { class: 'main' }, el('b', {}, e.title),
      el('small', {}, `Code ${e.code} · ${e.tasks} task${e.tasks === 1 ? '' : 's'} · ${e.teams} team${e.teams === 1 ? '' : 's'}`)), badge(e.status, e.status === 'live' ? 'ok' : e.status === 'ended' ? 'bad' : 'warn'),
      el('div', { class: 'btns' }, el('button', { class: 'btn btn--sm', type: 'button', onclick: () => open(e.id) }, 'Open'),
        el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: async () => { try { await api(`/events/${e.id}/duplicate`, { method: 'POST' }); toast('Duplicated with all tasks.'); showList(); } catch (x) { fail(x); } } }, 'Duplicate'),
        el('button', { class: 'btn btn--ghost btn--danger btn--sm', type: 'button', onclick: async () => { if (!confirm(`Delete "${e.title}", its tasks and its teams? This cannot be undone.`)) return; try { await api('/events/' + e.id, { method: 'DELETE' }); showList(); } catch (x) { fail(x); } } }, 'Delete'))))) : el('p', { class: 'empty' }, 'No events yet.'));
}
async function open(id, t) {
  try { events = await api('/events'); } catch (e) { return fail(e); }
  cur = events.find((e) => e.id === id); if (!cur) return showList(); tab = t || tab; render();
}
function eventDialog(ev) {
  dialog({ title: ev ? 'Event settings' : 'New event', hint: 'The five words are revealed to teams one by one. The master override is all five, in station order.',
    build: (f) => { const t = text(ev?.title, 80), code = text(ev?.code, 12), intro = area(ev?.intro), win = area(ev?.winMessage), words = {};
      const wg = el('div', { class: 'words' }, meta.stations.map((s) => { words[s.key] = text(ev?.words?.[s.key], 40); return field(`${s.name} word`, words[s.key]); }));
      f.replaceChildren(field('Title', t), field('Join code', code, 'Players type this to join. Letters and numbers. Leave blank to generate one.'), field('Intro (shown in the waiting room)', intro), field('Win message', win), wg);
      return () => ({ title: t.value, code: code.value, intro: intro.value, winMessage: win.value, words: Object.fromEntries(Object.entries(words).map(([k, i]) => [k, i.value])) }); },
    onSubmit: async (body) => { if (ev) { await api('/events/' + ev.id, { method: 'PUT', body }); await open(ev.id); } else { const r = await api('/events', { method: 'POST', body }); await open(r.id, 'tasks'); } } });
}

/* ---------- Event screen ---------- */
function render() {
  const e = cur;
  setView(head(e.title, `Join code ${e.code}`, el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: showList }, '← All events')),
    el('div', { class: 'subtabs' }, [['run', 'Run live'], ['tasks', 'Tasks'], ['settings', 'Settings & words']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': tab === k, onclick: () => { tab = k; render(); } }, l))),
    el('div', { id: 'pane' }));
  ({ run: renderRun, tasks: renderTasks, settings: renderSettings })[tab]();
}
const copy = (t) => navigator.clipboard.writeText(t).then(() => toast('Copied.'), () => toast(t));

/* Run live: controls + teams */
async function renderRun() {
  const e = cur, pane = $('#pane'), link = `${location.origin}/rogue-ai/?code=${e.code}`, watch = `${location.origin}/rogue-ai/#watch=${e.code}`;
  const ctl = async (action, msg) => { if (msg && !confirm(msg)) return; try { await api(`/events/${e.id}/control`, { method: 'POST', body: { action } }); await open(e.id); } catch (x) { fail(x); } };
  const b = (label, cls, fn) => el('button', { class: 'btn btn--sm ' + cls, type: 'button', onclick: fn }, label);
  /* Demo link: lets internal testers play the whole game any time, without joining the live event or showing on the board */
  const demoUrl = (k) => `${location.origin}/rogue-ai/?demo=${k}`, demoBox = el('section', { class: 'panel' });
  const demo = async (action, msg) => { if (msg && !confirm(msg)) return; try { const r = await api(`/events/${e.id}/demo`, { method: 'POST', body: { action } }); e.demoKey = r.demoKey; drawDemo(); } catch (x) { fail(x); } };
  const drawDemo = () => { const k = e.demoKey, url = k ? demoUrl(k) : '', box = el('input', { type: 'text', readonly: true, 'aria-label': 'Demo link', onfocus: (ev) => ev.target.select() }); box.value = url;
    demoBox.replaceChildren(el('h3', {}, 'Demo link for your team'),
      el('p', { class: 'hint' }, 'Anyone with this link can play the whole game at any time, even before the event starts. Each visit is a private sandbox: it does not appear on the live board or in Teams. Testers get buttons to skip sectors, show answers and restart.'),
      ...(k ? [box, el('div', { class: 'bar' }, b('Copy demo link', '', () => copy(url)), b('Open it', 'btn--ghost', () => window.open(url, '_blank', 'noopener')),
        b('Make a new link', 'btn--ghost', () => demo('new', 'Make a new link? The old link and any open demo sessions will stop working.')), b('Turn off', 'btn--ghost btn--danger', () => demo('off', 'Turn the demo link off? It and any open demo sessions will stop working.')))]
        : [el('div', { class: 'bar' }, b('Create demo link', '', () => demo('on')))])); };
  drawDemo();
  pane.replaceChildren(el('section', { class: 'panel' },
    el('div', { class: 'live' }, el('span', { class: 'dot ' + e.status }), el('b', {}, e.status === 'live' ? 'LIVE' : e.status === 'ended' ? 'ENDED' : 'WAITING ROOM'), el('span', { class: 'grow' }), el('span', { class: 'code' }, e.code)),
    el('p', { class: 'hint' }, e.status === 'lobby' ? 'Teams can join now and will see a waiting screen. Press Start when you are ready; the clock begins then.' : e.status === 'live' ? 'The clock is running. Teams can submit answers.' : 'Submissions are closed. Teams can still see the board.'),
    el('div', { class: 'bar' }, e.status !== 'live' ? b(e.status === 'ended' ? 'Resume' : '▶ Start event', '', () => ctl('start')) : b('■ End event', 'btn--danger btn--ghost', () => ctl('end', 'End the event for everyone?')),
      b('Back to waiting room', 'btn--ghost', () => ctl('lobby', 'Reset the clock and go back to the waiting room? Team progress is kept.')), b('Remove all teams', 'btn--ghost btn--danger', () => ctl('wipe', 'Remove every team and their progress?'))),
    el('div', { class: 'bar' }, b('Copy player link', 'btn--ghost', () => copy(link)), b('Copy spectator link (projector)', 'btn--ghost', () => copy(watch)))),
    demoBox,
    el('section', { class: 'panel', id: 'teams' }, el('h3', {}, 'Teams'), el('p', { class: 'hint' }, 'Loading…')));
  const draw = async () => {
    let rows; try { rows = await api(`/events/${e.id}/teams`); } catch { return; } const box = $('#teams'); if (!box) return;
    box.replaceChildren(el('h3', {}, `Teams (${rows.length})`), rows.length ? el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['Team', 'Sectors', 'Now on', 'Seen', ''].map((x) => el('th', {}, x)))),
      el('tbody', {}, rows.map((t) => el('tr', {}, el('td', {}, el('b', {}, t.name), t.finishedAt ? badge('finished ' + fmt(t.elapsed), 'ok') : null), el('td', {}, `${t.done}/5`), el('td', {}, t.finishedAt ? '—' : `${t.current} ${t.currentSolved}`), el('td', {}, ago(t.lastSeen)),
        el('td', {}, el('div', { class: 'btns' },
          !t.finishedAt && t.done < 5 ? b('Skip sector', 'btn--ghost', async () => { try { await api('/teams/' + t.id, { method: 'PUT', body: { action: 'pass' } }); draw(); } catch (x) { fail(x); } }) : null,
          b('Reset', 'btn--ghost', async () => { if (confirm(`Reset ${t.name}'s progress?`)) { try { await api('/teams/' + t.id, { method: 'PUT', body: { action: 'reset' } }); draw(); } catch (x) { fail(x); } } }),
          b('Remove', 'btn--ghost btn--danger', async () => { if (confirm(`Remove ${t.name}?`)) { try { await api('/teams/' + t.id, { method: 'DELETE' }); draw(); } catch (x) { fail(x); } } }))))))) : el('p', { class: 'empty' }, 'No teams yet. Share the player link.'));
  };
  draw(); pollT = setInterval(draw, 4000);
}

/* Settings */
function renderSettings() {
  const e = cur, order = meta.stations.map((s) => e.words?.[s.key] || '—');
  $('#pane').replaceChildren(el('section', { class: 'panel' }, el('h3', {}, 'Event'),
    ...[['Title', e.title], ['Join code', e.code], ['Intro', e.intro || '—'], ['Win message', e.winMessage || '—']].map(([k, v]) => el('div', { class: 'kv' }, el('span', {}, k), el('b', {}, v))),
    el('h3', {}, 'Station words'), ...meta.stations.map((s, i) => el('div', { class: 'kv' }, el('span', {}, `${i + 1}. ${s.name}`), el('b', {}, e.words?.[s.key] || '—'))),
    el('div', { class: 'kv' }, el('span', {}, 'Master override (what teams type at the end)'), el('b', {}, order.join(' '))),
    el('button', { class: 'btn', type: 'button', onclick: () => eventDialog(e) }, 'Edit settings & words')));
}

/* Tasks */
async function renderTasks() {
  let tasks; try { tasks = await api(`/events/${cur.id}/tasks`); } catch (x) { return fail(x); }
  $('#pane').replaceChildren(...meta.stations.map((s, i) => {
    const list = tasks.filter((t) => t.station === s.key);
    return el('section', { class: 'sta' }, el('h3', {}, `${i + 1}. ${s.name}`, el('small', {}, `${s.sector} · word: ${cur.words?.[s.key] || '(not set)'}`), el('span', { class: 'grow' }), el('button', { class: 'btn btn--sm', type: 'button', onclick: () => taskDialog(null, s.key) }, '+ Add task')),
      list.length ? list.map((t, j) => el('div', { class: 'trow' }, el('div', { class: 'main' }, el('b', {}, t.title), badge(t.type === 'decoder' ? 'Coding decoder' : t.widget ? 'Question + ' + t.widget : 'Question', t.type === 'decoder' ? 'ok' : 'warn'),
        el('small', {}, t.type === 'question' ? `Answer (${t.validation.mode}): ${t.validation.answers.join(' | ')}` : `Secret: ${t.plaintext.slice(0, 80)}${t.plaintext.length > 80 ? '…' : ''}`)),
        el('div', { class: 'btns' }, el('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': 'Move up', disabled: j === 0, onclick: () => moveTask(t, 'up') }, '▲'), el('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': 'Move down', disabled: j === list.length - 1, onclick: () => moveTask(t, 'down') }, '▼'),
          el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => taskDialog(t) }, 'Edit'),
          el('button', { class: 'btn btn--ghost btn--danger btn--sm', type: 'button', onclick: async () => { if (!confirm(`Delete "${t.title}"?`)) return; try { await api('/tasks/' + t.id, { method: 'DELETE' }); renderTasks(); } catch (x) { fail(x); } } }, 'Delete')))) : el('p', { class: 'empty' }, 'No tasks yet. Teams cannot get past this sector until you add one (or skip them from Run live).'));
  }));
}
async function moveTask(t, dir) { try { await api(`/tasks/${t.id}/move`, { method: 'POST', body: { dir } }); renderTasks(); } catch (x) { fail(x); } }

function taskDialog(t, station) {
  dialog({ title: t ? 'Edit task' : 'New task', hint: 'A sector is finished when a team solves every task in it. Then they are shown that sector\'s word.',
    build: (f) => {
      const st = select(meta.stations.map((s) => [s.key, s.name]), t?.station || station || 'coding'), ty = select([['question', 'Question with an answer'], ['decoder', 'Coding: write a block program to decode a message']], t?.type || 'question');
      const ti = text(t?.title, 120), story = area(t?.story, 'The story or instructions players read first.'), hints = area((t?.hints || []).join('\n'), 'One hint per line (optional, up to 5). Players reveal them one at a time.');
      /* question group */
      const prompt = area(t?.prompt, 'The exact question players answer.'), mode = select([['text', 'Text (ignore case, spaces and punctuation)'], ['exact', 'Exact match (case sensitive)'], ['number', 'Number (with tolerance)'], ['contains', 'Contains the phrase'], ['regex', 'Regular expression']], t?.validation?.mode || 'text');
      const ans = area((t?.validation?.answers || []).join('\n'), 'One accepted answer per line'), tol = el('input', { type: 'number', min: 0, step: 'any' }); tol.value = t?.validation?.tolerance || 0;
      const testIn = text('', 200), testOut = el('span', {}), testBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: async () => { try { const r = await api('/test-answer', { method: 'POST', body: { validation: vals().validation, input: testIn.value } }); testOut.className = r.correct ? 'ok-t' : 'bad-t'; testOut.textContent = r.correct ? '✔ accepted' : '✖ rejected'; } catch (x) { testOut.className = 'bad-t'; testOut.textContent = x.message; } } }, 'Test');
      const wd = select([['', 'None (plain question)'], ['dna', 'DNA lab bench (Science)'], ['logic', 'Truth Gates puzzles (Logic). Answer: D-RS-YRBG'], ['echo', 'Echo memory game (Fun). Answer: BYRGRBYG']], t?.widget || '');
      const q = el('div', { class: 'tool' }, field('Question', prompt), field('Interactive widget', wd, 'Shows a helper or game above the answer box. Players still type or submit the answer, and the server checks it. The built-in logic and echo widgets only work with the answer shown here.'), field('How to check', mode), field('Accepted answers', ans, 'Add every spelling you want to accept.'), field('Tolerance (number mode only)', tol), el('div', { class: 'bar' }, testIn, testBtn, testOut));
      testIn.setAttribute('placeholder', 'Try an answer…'); testIn.setAttribute('aria-label', 'Try an answer');
      /* decoder group */
      const plain = area(t?.plaintext, 'The full secret message players must decode. The checker compares their whole output to this.'), steps = area(t?.steps || 'shift 3', 'One scramble step per line');
      const assist = el('input', { type: 'checkbox' }); assist.checked = t?.assist !== false;
      const prev = el('div', {}), pbtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: async () => { try { const r = await api('/preview-cipher', { method: 'POST', body: { plaintext: plain.value, steps: steps.value } });
        prev.replaceChildren(el('p', { class: 'steps' }, 'Players will see:'), el('div', { class: 'pre' }, r.cipher), el('p', { class: 'steps' }, 'One possible solution program:'), el('div', { class: 'pre' }, r.solution)); } catch (x) { prev.replaceChildren(el('p', { class: 'bad-t' }, x.message)); } } }, 'Preview cipher & solution');
      const d = el('div', { class: 'tool' }, field('Secret message', plain), field('Scramble steps (applied in this order)', steps), field('Guided mode: players get a step-by-step coach', assist, 'Recommended for younger players. Shows only the blocks they need and tells them what to tap next.'),
        el('p', { class: 'steps' }, 'One step per line: ', ...Object.values(meta.rules).map((h) => el('code', {}, h + ' · ')), ' Players write a block program (loops, if/else) that undoes them. Preview shows the solution.'), pbtn, prev);
      const toggle = () => { q.hidden = ty.value !== 'question'; d.hidden = ty.value !== 'decoder'; }; ty.addEventListener('change', toggle); toggle();
      f.replaceChildren(el('div', { class: 'grid2' }, field('Station', st), field('Type', ty)), field('Title', ti), field('Story / briefing', story), q, d, field('Hints', hints));
      const vals = () => ({ station: st.value, type: ty.value, title: ti.value, story: story.value, hints: hints.value.split('\n'), prompt: prompt.value, widget: wd.value, validation: { mode: mode.value, answers: ans.value.split('\n'), tolerance: tol.value }, plaintext: plain.value, steps: steps.value, assist: assist.checked });
      return vals; },
    onSubmit: async (body) => { if (t) await api('/tasks/' + t.id, { method: 'PUT', body }); else await api(`/events/${cur.id}/tasks`, { method: 'POST', body }); toast('Saved.'); tab = 'tasks'; await open(cur.id, 'tasks'); } });
}

start();
