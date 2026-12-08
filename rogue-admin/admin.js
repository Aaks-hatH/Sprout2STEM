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
let meta = null, events = [], cur = null, tab = 'run', pollT, monTeam = null, monMin = 'all', storyAns = false;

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
  cur = events.find((e) => e.id === id); if (!cur) return showList(); tab = t || tab; monTeam = null; render();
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
    el('div', { class: 'subtabs' }, [['run', 'Run live'], ['monitor', 'Monitor'], ['tasks', 'Tasks'], ['story', 'Story'], ['settings', 'Settings & words']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': tab === k, onclick: () => { tab = k; monTeam = null; render(); } }, l))),
    el('div', { id: 'pane' }));
  ({ run: renderRun, monitor: renderMonitor, tasks: renderTasks, story: renderStory, settings: renderSettings })[tab]();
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
    box.replaceChildren(el('h3', {}, `Teams (${rows.length})`), rows.length ? el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['Team', 'Sectors', 'Now on', 'Seen', 'Integrity', ''].map((x) => el('th', {}, x)))),
      el('tbody', {}, rows.map((t) => el('tr', {}, el('td', {}, el('b', {}, t.name), t.finishedAt ? badge('finished ' + fmt(t.elapsed), 'ok') : null), el('td', {}, `${t.done}/5`), el('td', {}, t.finishedAt ? '—' : `${t.current} ${t.currentSolved}`), el('td', {}, ago(t.lastSeen)),
        el('td', {}, el('button', { class: 'tlink', type: 'button', title: 'Open this team\'s activity', onclick: () => { tab = 'monitor'; monTeam = t.id; render(); } }, riskBadge(t.risk))),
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
      const wd = select([['', 'None (plain question)'], ['dna', 'DNA lab bench (Science)'], ['logic', 'Truth Gates puzzles (Logic). Answer: D-RS-YRBG'], ['echo', 'Echo memory game (Fun). Answer: BYRGRBYG'], ['floorplan', 'Floor Plan board (Logic). Answer: ACLGSV'], ['keygrid', 'Who Held Which Key logic grid (Logic). Answer: TMI-GWB'], ['patrol', 'Patrol Route map (Logic). Answer: ABCGFJKL'], ['smash', 'Glitch Smash (Fun). Answer: SQUASHED'], ['paddle', 'Paddle, Pong vs the AI (Fun). Answer: RALLY'], ['slide', 'Sliding tiles (Fun). Answer: THANKYOU'], ['grow', 'Growth Lab line-fitter (Math). Answer: 3 4 34'], ['vault', 'Seed Vault equation dials (Math). Answer: 8-9-7-12']], t?.widget || '');
      const q = el('div', { class: 'tool' }, field('Question', prompt), field('Interactive widget', wd, 'Shows a helper or game above the answer box. Players still type or submit the answer, and the server checks it. The built-in Logic and Fun widgets only work with the answer shown here.'), field('How to check', mode), field('Accepted answers', ans, 'Add every spelling you want to accept.'), field('Tolerance (number mode only)', tol), el('div', { class: 'bar' }, testIn, testBtn, testOut));
      testIn.setAttribute('placeholder', 'Try an answer…'); testIn.setAttribute('aria-label', 'Try an answer');
      /* decoder group */
      const plain = area(t?.plaintext, 'The full secret message players must decode. The checker compares their whole output to this.'), steps = area(t?.steps || 'shift 3', 'One scramble step per line');
      const assist = el('input', { type: 'checkbox' }); assist.checked = t?.assist !== false;
      const layered = el('input', { type: 'checkbox' }); layered.checked = !!t?.layered;
      const prev = el('div', {}), pbtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: async () => { try { const r = await api('/preview-cipher', { method: 'POST', body: { plaintext: plain.value, steps: steps.value } });
        prev.replaceChildren(el('p', { class: 'steps' }, 'Players will see:'), el('div', { class: 'pre' }, r.cipher), el('p', { class: 'steps' }, 'One possible solution program:'), el('div', { class: 'pre' }, r.solution)); } catch (x) { prev.replaceChildren(el('p', { class: 'bad-t' }, x.message)); } } }, 'Preview cipher & solution');
      const d = el('div', { class: 'tool' }, field('Secret message', plain), field('Scramble steps (applied in this order)', steps), field('Layered mission by grade level', layered, 'On: players pick a grade (K-2, 3-5, 6-9, 10-12) and unfold 3 to 6 layers, each its own block-coding level, using the built-in layers for that grade. The scramble steps below are then ignored. The message cannot contain _ # or @. Off: players solve one scramble made from the steps below.'), field('Guided mode: players get a step-by-step coach', assist, 'Recommended for younger players. Shows only the blocks they need and tells them what to tap next.'),
        el('p', { class: 'steps' }, 'One step per line: ', ...Object.values(meta.rules).map((h) => el('code', {}, h + ' · ')), ' Players write a block program (loops, if/else) that undoes them. Preview shows the solution.'), pbtn, prev);
      const toggle = () => { q.hidden = ty.value !== 'question'; d.hidden = ty.value !== 'decoder'; }; ty.addEventListener('change', toggle); toggle();
      f.replaceChildren(el('div', { class: 'grid2' }, field('Station', st), field('Type', ty)), field('Title', ti), field('Story / briefing', story), q, d, field('Hints', hints));
      const vals = () => ({ station: st.value, type: ty.value, title: ti.value, story: story.value, hints: hints.value.split('\n'), prompt: prompt.value, widget: wd.value, validation: { mode: mode.value, answers: ans.value.split('\n'), tolerance: tol.value }, plaintext: plain.value, steps: steps.value, assist: assist.checked, layered: layered.checked });
      return vals; },
    onSubmit: async (body) => { if (t) await api('/tasks/' + t.id, { method: 'PUT', body }); else await api(`/events/${cur.id}/tasks`, { method: 'POST', body }); toast('Saved.'); tab = 'tasks'; await open(cur.id, 'tasks'); } });
}

/* ---------- Monitor: integrity, answers, everything a team does ---------- */
const clock = (v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const dur = (ms) => { const s = Math.round((ms || 0) / 1000); return s < 60 ? s + 's' : Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'; };
const LEVEL = { high: ['High', 'bad'], medium: ['Medium', 'warn'], low: ['Low', 'mute'], clean: ['Clean', 'ok'] };
const riskBadge = (r) => badge(r.level === 'clean' ? 'Clean' : `${LEVEL[r.level][0]} · ${r.score}`, LEVEL[r.level][1]);
const kn = (r, ...ks) => ks.reduce((a, k) => a + ((r.kinds[k] || {}).n || 0), 0);
const kms = (r, ...ks) => ks.reduce((a, k) => a + ((r.kinds[k] || {}).ms || 0), 0);
const SEV = { flag: '⚑', warn: '▲', info: '•' };
function describe(e) {
  const d = e.data || {}, q = (t) => `“${t || '?'}”`;
  switch (e.kind) {
    case 'join': return 'Joined the event.';
    case 'page_load': return d.where === 'reload' ? 'Reloaded the game page.' : 'Opened the game page.';
    case 'tab_hidden': return 'Left the game: switched tab, minimised, or another app covered the browser.';
    case 'tab_away': return `Came back to the tab after ${dur(d.ms)} away.`;
    case 'focus_lost': return `Clicked outside the game page for ${dur(d.ms)} (another window, split screen or a browser panel).`;
    case 'copy': return d.where === 'answer' ? 'Copied text from the answer box.' : `Copied ${d.len ? d.len + ' characters of ' : ''}the page text. This is how a question gets pasted into another tool.`;
    case 'cut': return d.where === 'answer' ? 'Cut text from the answer box.' : `Cut text from the page${d.len ? ' (' + d.len + ' characters)' : ''}.`;
    case 'paste': return `Pasted ${d.len ? d.len + ' characters' : 'text'} into the ${d.where === 'answer' ? 'answer box' : 'page'}.`;
    case 'right_click': return `Right-clicked the page (${d.where || 'page'}). That menu offers “Search with Google Lens”.`;
    case 'long_press': return 'Long-pressed the screen (phones offer copy and Google Lens this way).';
    case 'screenshot_key': return `Pressed a screenshot shortcut (${d.key}).`;
    case 'devtools_key': return `Pressed a developer-tools shortcut (${d.key}).`;
    case 'devtools_open': return `Developer tools look open (the page shrank by ${d.gap}px).`;
    case 'print_key': return 'Tried to print the page.';
    case 'panel_open': return `A browser side panel opened (the page lost ${d.gap}px of width). Google Lens results open in this panel.`;
    case 'panel_closed': return 'The side panel closed again.';
    case 'lens_suspect': return `Possible Google Lens use: ${d.why}.`;
    case 'grade': return `Chose grade level ${['', 'K-2', '3-5', '6-9', '10-12'][d.n] || d.n} for the coding task.`;
    case 'hint': return `Opened hint ${d.n} on ${q(d.task)}.`;
    case 'layer': return `Unfolded layer ${d.n} of ${q(d.task)}.`;
    case 'wrong': return `Wrong answer on ${q(d.task)}${d.layer ? ' (layer ' + d.layer + ')' : ''}: ${d.answer ? '“' + d.answer + '”' : '(blank)'}${d.match != null ? ` (${d.match}% of the message right)` : ''}`;
    case 'correct': return `Solved ${q(d.task)}.`;
    case 'station_done': return `Finished the ${d.station} sector.`;
    case 'final_wrong': return `Wrong master override: ${d.answer ? '“' + d.answer + '”' : '(blank)'}`;
    case 'final_ok': return 'Entered the correct master override.';
    case 'guessing': return `${d.n} wrong answers in one minute on ${q(d.task)}. Looks like guessing.`;
    case 'solved_after_away': return `Solved ${q(d.task)} ${d.gap}s after coming back from ${dur(d.ms)} away.`;
    case 'second_device': return 'A second browser or tab is playing as this team.';
    default: return e.kind;
  }
}
const feedRow = (e, withTeam) => el('li', { class: 'frow sev-' + e.sev }, el('span', { class: 'ft' }, clock(e.at)), el('span', { class: 'fs', title: e.sev }, SEV[e.sev] || '•'),
  withTeam ? el('button', { class: 'tlink fteam', type: 'button', onclick: () => { monTeam = e.teamId; render(); } }, e.team) : null, el('span', { class: 'fmsg' }, describe(e)));
const filterSel = (v, onChange) => { const f = select([['all', 'Everything'], ['warn', 'Warnings and flags'], ['flag', 'Flags only']], v); f.addEventListener('change', () => onChange(f.value)); f.setAttribute('aria-label', 'Filter activity'); return f; };

async function renderMonitor() {
  if (monTeam) return renderTeamLog();
  const e = cur, pane = $('#pane'), teamsBox = el('div'), feedBox = el('div');
  const clear = el('button', { class: 'btn btn--ghost btn--danger btn--sm', type: 'button', onclick: async () => { if (!confirm('Clear the whole activity log for this event? Team progress is kept.')) return; try { await api(`/events/${e.id}/monitor`, { method: 'DELETE' }); draw(); } catch (x) { fail(x); } } }, 'Clear log');
  pane.replaceChildren(
    el('section', { class: 'panel' }, el('h3', {}, 'Integrity monitor'),
      el('p', { class: 'hint' }, 'Every join, answer attempt (right and wrong), hint and sector is logged, and each player page reports when a team leaves the page, copies or pastes, right-clicks, presses a screenshot or developer-tools shortcut, or opens a browser side panel. Players see a notice that this happens. Demo sessions are never logged.'),
      el('p', { class: 'hint' }, 'Google Lens: no website can see Lens directly. The monitor flags what it usually causes: a right-click followed by leaving the page, or a side panel opening (Lens results open in one). Treat flags as a reason to look, not as proof.'),
      el('div', { class: 'bar legend' }, badge('⚑ flag = 3 points', 'bad'), badge('▲ warning = 1 point', 'warn'), badge('• info = 0', 'mute'), badge('Medium 4+ · High 10+', 'mute'))),
    el('section', { class: 'panel' }, el('h3', {}, 'Teams, most suspicious first'), teamsBox),
    el('section', { class: 'panel' }, el('div', { class: 'bar' }, el('h3', {}, 'Live activity'), el('span', { class: 'grow' }), filterSel(monMin, (v) => { monMin = v; draw(); }), clear), feedBox));
  const th = (x) => el('th', {}, x), cell = (n, f) => el('td', { class: n ? 'hot' : 'zero' }, n ? (f ? f(n) : String(n)) : '–');
  async function draw() {
    let d; try { d = await api(`/events/${e.id}/monitor?min=${monMin}`); } catch { return; } if (!teamsBox.isConnected) return;
    teamsBox.replaceChildren(d.teams.length ? el('div', { class: 'scroll' }, el('table', { class: 'tbl mon' }, el('thead', {}, el('tr', {}, [['Team', ''], ['Risk', 'Flags score 3 points, warnings 1'], ['Sectors', 'Sectors finished'], ['Left', 'Times they left the page'], ['Away', 'Total time away from the page'], ['Copy', 'Copy, cut and paste'], ['R-click', 'Right-clicks (the menu that offers Google Lens)'], ['Lens', 'Possible Google Lens signs'], ['Keys', 'Screenshot, developer-tools and print shortcuts'], ['', '']].map(([x, tip]) => el('th', { title: tip }, x)))),
      el('tbody', {}, d.teams.map((t) => { const r = t.risk;
        return el('tr', {}, el('td', {}, el('span', { class: 'pres ' + (t.online ? 'on' : '') , title: t.online ? 'Online now' : 'Last seen ' + ago(t.lastSeen) }), el('b', {}, t.name), t.finishedAt ? badge('finished', 'ok') : null), el('td', {}, riskBadge(r)), el('td', {}, `${t.done}/5`),
          cell(kn(r, 'tab_hidden', 'focus_lost')), cell(kms(r, 'tab_away', 'focus_lost'), dur), cell(kn(r, 'copy', 'cut', 'paste')), cell(kn(r, 'right_click')), cell(kn(r, 'lens_suspect', 'panel_open')), cell(kn(r, 'screenshot_key', 'devtools_key', 'devtools_open', 'print_key')),
          el('td', {}, el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => { monTeam = t.id; render(); } }, 'Details'))); })))) : el('p', { class: 'empty' }, 'No teams yet.'));
    feedBox.replaceChildren(d.feed.length ? el('ol', { class: 'feed' }, d.feed.map((x) => feedRow(x, true))) : el('p', { class: 'empty' }, monMin === 'all' ? 'Nothing logged yet. Activity appears here once teams join and the event is live.' : 'No warnings or flags. Good.'));
  }
  draw(); pollT = setInterval(draw, 4000);
}

/* One team: progress, every answer they tried, every hint, every flag */
async function renderTeamLog() {
  const pane = $('#pane'), box = el('div'); let min = 'all', data = null;
  pane.replaceChildren(el('div', { class: 'bar' }, el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => { monTeam = null; render(); } }, '← All teams')), box);
  const paint = () => {
    const { team, stations, entries } = data, r = team.risk, byTask = {};
    entries.forEach((x) => { const k = (x.data || {}).task; if (!k) return; const o = byTask[k] || (byTask[k] = { wrong: [], solved: null, hints: 0 }); if (x.kind === 'wrong') o.wrong.push(x); else if (x.kind === 'correct') o.solved = x.at; else if (x.kind === 'hint') o.hints++; });
    const stat = (k, v) => el('div', { class: 'kv' }, el('span', {}, k), el('b', {}, String(v)));
    const shown = entries.filter((x) => min === 'all' || (min === 'warn' ? x.sev !== 'info' : x.sev === 'flag'));
    box.replaceChildren(
      el('section', { class: 'panel' }, el('h3', {}, team.name, ' ', riskBadge(r), ' ', team.online ? badge('online now', 'ok') : badge('last seen ' + ago(team.lastSeen), 'mute'), team.finishedAt ? [' ', badge('finished ' + fmt(team.elapsed), 'ok')] : null),
        stat('Joined', new Date(team.createdAt).toLocaleString()), stat('Times left the page', kn(r, 'tab_hidden', 'focus_lost')), stat('Total time away from the page', dur(kms(r, 'tab_away', 'focus_lost'))),
        stat('Copy / cut / paste', kn(r, 'copy', 'cut', 'paste')), stat('Right-clicks (Google Lens menu)', kn(r, 'right_click')), stat('Possible Google Lens signs', kn(r, 'lens_suspect', 'panel_open')),
        stat('Screenshot / developer-tools / print keys', kn(r, 'screenshot_key', 'devtools_key', 'devtools_open', 'print_key')), stat('Hints opened', kn(r, 'hint')), stat('Wrong answers', kn(r, 'wrong', 'final_wrong')),
        stat('Solved right after coming back from away', kn(r, 'solved_after_away')), stat('Guessing bursts', kn(r, 'guessing')), stat('Second browser or tab seen', kn(r, 'second_device'))),
      el('section', { class: 'panel' }, el('h3', {}, 'Progress and answers'),
        ...stations.map((s) => el('div', { class: 'pstat' }, el('div', { class: 'bar' }, el('b', {}, `${s.name} · ${s.sector}`), badge(s.status, s.status === 'done' ? 'ok' : s.status === 'open' ? 'warn' : 'mute'), s.status === 'done' && s.word ? el('small', {}, 'word: ' + s.word) : null),
          s.tasks.length ? el('ul', { class: 'plain' }, s.tasks.map((t) => { const o = byTask[t.title] || { wrong: [], hints: 0 };
            return el('li', { class: 'ptask' }, el('span', {}, (t.solved ? '✔ ' : '○ ') + t.title), el('small', {}, `${o.wrong.length} wrong · ${o.hints} hint${o.hints === 1 ? '' : 's'}${o.solved ? ' · solved ' + clock(o.solved) : ''}`),
              o.wrong.length ? el('small', { class: 'tries' }, 'Tried: ' + [...new Set(o.wrong.map((x) => x.data.answer || '(blank)'))].slice(0, 6).map((a) => '“' + (a.length > 60 ? a.slice(0, 60) + '…' : a) + '”').join('  ')) : null); })) : el('p', { class: 'hint' }, 'No tasks in this sector.')))),
      el('section', { class: 'panel' }, el('div', { class: 'bar' }, el('h3', {}, `Full timeline (${shown.length})`), el('span', { class: 'grow' }), filterSel(min, (v) => { min = v; paint(); })),
        shown.length ? el('ol', { class: 'feed' }, shown.map((x) => feedRow(x, false))) : el('p', { class: 'empty' }, 'Nothing here.')));
  };
  const load = async () => { try { data = await api(`/teams/${monTeam}/log`); } catch (x) { if (!data) { monTeam = null; fail(x); render(); } return; } if (box.isConnected) paint(); };
  await load(); pollT = setInterval(load, 4000);
}

/* ---------- Story: read the whole storyline in order ---------- */
async function renderStory() {
  let st, tasks; try { [st, tasks] = await Promise.all([api('/story'), api(`/events/${cur.id}/tasks`)]); } catch (x) { return fail(x); }
  const body = el('article', { class: 'story' }), chk = el('input', { type: 'checkbox' }); chk.checked = storyAns; let plain = '';
  const build = () => {
    const txt = [], para = (t, cls) => { txt.push(t); return el('p', { class: cls }, t); };
    const head = (c, label) => { const sub = [c.time, c.where || label].filter(Boolean).join(' · '); txt.push('', `=== ${c.title || label} (${sub}) ===`); return el('header', {}, el('h3', {}, c.title || label), el('small', {}, sub)); };
    const sec = [], P = st.prologue || {};
    sec.push(el('section', { class: 'chap' }, head(P, 'Prologue'), (P.lines || []).map((t) => para(t, 'scene')), P.entry ? para('Incident log: ' + P.entry, 'logline') : null));
    meta.stations.forEach((s, si) => {
      const c = (st.chapters || {})[s.key] || {}, list = tasks.filter((t) => t.station === s.key), kids = [head(c, s.sector)];
      txt.push(`(Opening scene, button: “${c.cta || 'Begin'}”)`); (c.scene || []).forEach((t) => kids.push(para(t, 'scene')));
      if (c.entry) kids.push(para('Incident log while sealed: ' + c.entry, 'logline'));
      list.forEach((t, i) => {
        const beat = (c.beats || []).length ? c.beats[i % c.beats.length] : '', box = el('div', { class: 'tblock' }); txt.push('', `-- Task ${i + 1} of ${list.length}: ${t.title}`);
        box.append(el('small', {}, `Task ${i + 1} of ${list.length}: ${t.title}`)); if (beat) box.append(para(beat, 'beat')); if (t.story) box.append(para(t.story, 'tstory'));
        if (chk.checked) {
          if (t.type === 'question') { box.append(para('Question: ' + t.prompt, 'qa'), para('Accepted answer(s): ' + t.validation.answers.join(' | '), 'qa')); } else box.append(para('Secret message to decode: ' + t.plaintext, 'qa'));
          (t.hints || []).forEach((h, k) => box.append(para(`Hint ${k + 1}: ${h}`, 'qa')));
        }
        kids.push(box);
      });
      if (!list.length) kids.push(el('p', { class: 'hint' }, 'No tasks in this sector yet.'));
      if (c.epitaph) kids.push(para('When the sector is restored: ' + c.epitaph, 'epi'));
      if (chk.checked && cur.words && cur.words[s.key]) kids.push(para(`Fragment given: ${cur.words[s.key]}`, 'qa'));
      sec.push(el('section', { class: 'chap' }, kids));
    });
    const F = st.final || {}, fk = [head(F, 'Master override')]; (F.scene || []).forEach((t) => fk.push(para(t, 'scene')));
    if (F.entry) fk.push(para('Incident log: ' + F.entry, 'logline')); if (F.epitaph) fk.push(para('When the override is spoken: ' + F.epitaph, 'epi'));
    if (chk.checked) fk.push(para('Master override phrase: ' + meta.stations.map((s) => (cur.words || {})[s.key] || '—').join(' '), 'qa'));
    sec.push(el('section', { class: 'chap' }, fk));
    const E = st.epilogue || {}; sec.push(el('section', { class: 'chap' }, head(E, 'Epilogue'), (E.lines || []).map((t) => para(t, 'scene'))));
    plain = txt.join('\n').trim(); body.replaceChildren(...sec);
  };
  chk.addEventListener('change', () => { storyAns = chk.checked; build(); });
  $('#pane').replaceChildren(el('section', { class: 'panel' }, el('h3', {}, 'The storyline, in the order players read it'),
    el('p', { class: 'hint' }, 'Opening scenes, the lines that pop up between tasks, each task\'s briefing, and how every sector ends. The chapter text lives in public/rogue-ai/story.js (edit that file and restart to change it); each task\'s briefing is edited under Tasks.'),
    el('div', { class: 'bar' }, el('label', { class: 'check' }, chk, el('span', {}, 'Also show questions, answers, hints and fragments')), el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => copy(plain) }, 'Copy as plain text'))), el('section', { class: 'panel' }, body));
  build();
}

start();
