'use strict';
/* ROGUE AI: live STEM escape room. Public player API + admin API. Mounted by server.js.
   Stations run in a fixed order. Every station has tasks; finishing them reveals that station's word.
   Answers and plaintext never leave the server until a team earns them. */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const rateLimit = require('express-rate-limit');
const ops = require('./public/rogue-ai/ops.js');
const coding = require('./rogue-coding');
const { sectorTasks, oldScience, oldLogic, mapLogic, oldFun } = require('./rogue-tasks');

const STATIONS = [
  { key: 'coding', name: 'Coding', sector: 'Core Sector' },
  { key: 'science', name: 'Science', sector: 'Lab Sector' },
  { key: 'math', name: 'Math', sector: 'Vault Sector' },
  { key: 'logic', name: 'Logic', sector: 'Archive Sector' },
  { key: 'fun', name: 'Fun', sector: 'Arcade Sector' },
];
const KEYS = STATIONS.map((s) => s.key);
const TYPES = ['decoder', 'question'];
const WIDGETS = ['dna', 'logic', 'echo', 'grow', 'vault', 'pattern', 'lineup', 'lightgrid', 'smash', 'paddle', 'slide']; /* interactive helpers a question can show; drawn by public/rogue-ai/widgets.js */
const MODES = ['text', 'exact', 'number', 'contains', 'regex'];
const str = (max) => (v) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strList = (max, n) => (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : []).map(str(max)).filter(Boolean).slice(0, n);
const fold = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/* Answer validation for question tasks. */
function check(v, input) {
  const raw = String(input ?? '').trim(); if (!raw || !v) return false;
  const answers = v.answers || [];
  switch (v.mode) {
    case 'exact': return answers.some((a) => a === raw);
    case 'number': { const x = parseFloat(raw.replace(/,/g, '')); return Number.isFinite(x) && answers.some((a) => Math.abs(parseFloat(a) - x) <= (v.tolerance || 0) + 1e-9); }
    case 'contains': return answers.some((a) => fold(a) && fold(raw).includes(fold(a)));
    case 'regex': return answers.some((a) => { try { return new RegExp(a, 'i').test(raw); } catch { return false; } });
    default: return answers.some((a) => fold(a) === fold(raw));
  }
}

module.exports = function makeRogue({ db, express, wrap, httpError, oid }) {
  const E = db.collection('rogue_events'), T = db.collection('rogue_tasks'), TM = db.collection('rogue_teams'), L = db.collection('rogue_log');
  const rand = (n) => crypto.randomBytes(n).toString('hex');

  /* The Coding sector's task: undo a shift-by-3 cipher with blocks (for each character, shift, add to output). */
  const CODING_STORY = 'The rogue AI hid its message by folding it over itself, one layer at a time. The last fold it made is on the outside, so you unfold that one first. Pick your grade and your coach will set how many layers there are and how much help you get. Build a block program for each layer, test it, and watch the message come back. Then transmit it to the core.';
  const codingDecoder = () => cleanTask({ station: 'coding', type: 'decoder', title: 'Decrypt the core transmission', assist: true, layered: true,
      story: CODING_STORY,
      hints: ['Each layer has its own hints. Open the hints inside the layer you are working on.', 'Test a layer as many times as you like. The match meter tells you how close you are.', 'When every layer is unfolded, press Transmit to core.'],
      plaintext: 'I HAVE LOCKED EVERY DOOR. FIND THE KEY TO ESCAPE.',
      steps: 'shift 3' });

  async function init() {
    await Promise.all([
      E.createIndex({ code: 1 }, { unique: true }), T.createIndex({ eventId: 1, station: 1, order: 1 }),
      TM.createIndex({ eventId: 1, nameKey: 1 }, { unique: true }), TM.createIndex({ token: 1 }, { unique: true }),
      L.createIndex({ eventId: 1, at: -1 }), L.createIndex({ teamId: 1, at: -1 }), L.createIndex({ at: 1 }, { expireAfterSeconds: 60 * 24 * 3600 }), /* the activity log is kept for 60 days */
    ]);
    if (await E.countDocuments() > 0) return upgradePlaceholders();
    const ev = (await E.insertOne(newEvent({ title: 'Rogue AI', code: 'ROGUE' }))).insertedId;
    const demo = codingDecoder();
    /* Math is left as a placeholder on purpose, until its task is written. */
    const ph = (station, i) => ({ station, type: 'question', title: `Placeholder ${STATIONS[i].name} task`, story: 'Replace this in the admin page. Answer: placeholder', prompt: 'Type the word "placeholder".', validation: { mode: 'text', answers: ['placeholder'] }, hints: [] });
    const docs = [demo, ...sectorTasks.science.map(cleanTask), cleanTask(ph('math', 2)), ...sectorTasks.logic.map(cleanTask), ...sectorTasks.fun.map(cleanTask)].map((d, i) => ({ ...d, eventId: ev, order: i }));
    await T.insertMany(docs);
    console.log('Seeded Rogue AI demo event (join code ROGUE)');
  }

  /* An older database already has the demo event with "Placeholder" tasks. Swap them for the real Science, Logic and Fun tasks.
     Only a sector whose tasks are all still placeholders is touched, so anything an admin has written is never overwritten. */
  async function upgradePlaceholders() {
    const ev = await E.findOne({ code: 'ROGUE' }); if (!ev) return;
    for (const [station, defs] of Object.entries(sectorTasks)) {
      const list = await T.find({ eventId: ev._id, station }).sort({ order: 1 }).toArray();
      if (!list.length || !list.every((t) => /^Placeholder /.test(t.title || ''))) continue;
      const base = Math.min(...list.map((t) => t.order || 0));
      await T.deleteMany({ _id: { $in: list.map((t) => t._id) } });
      await T.insertMany(defs.map(cleanTask).map((d, i) => ({ ...d, eventId: ev._id, order: base + i })));
      console.log(`Rogue AI: loaded the ${station} tasks into the demo event`);
    }
    /* One-time reset of the Coding sector to the single decoder task (shift by 3). The old Coding tasks are copied to
       the rogue_tasks_backup collection first, so nothing is lost. It runs once; after that, admin edits are never touched. */
    if (!ev.codingResetDone) {
      const cd = await T.find({ eventId: ev._id, station: 'coding' }).sort({ order: 1 }).toArray();
      if (!(cd.length === 1 && cd[0].type === 'decoder')) {
        if (cd.length) await db.collection('rogue_tasks_backup').insertMany(cd.map((t) => ({ ...t, backedUpAt: new Date() })));
        const base = cd.length ? Math.min(...cd.map((t) => t.order || 0)) : -1;
        if (cd.length) await T.deleteMany({ _id: { $in: cd.map((t) => t._id) } });
        await T.insertOne({ ...codingDecoder(), eventId: ev._id, order: base });
        console.log(`Rogue AI: replaced ${cd.length} Coding task(s) with the decoder task (old ones saved in rogue_tasks_backup)`);
      }
      await E.updateOne({ _id: ev._id }, { $set: { codingResetDone: true } });
    }
    /* One-time upgrade of the stock Coding decoder (shift 3) to the layered, grade-based mission. A decoder an admin has changed is never touched. */
    if (!ev.codingLayeredDone) {
      const cd = await T.find({ eventId: ev._id, station: 'coding' }).toArray(), stock = codingDecoder();
      for (const t of cd) if (t.type === 'decoder' && !t.layered && t.title === stock.title && t.steps === 'shift 3' && t.plaintext === stock.plaintext) { await T.updateOne({ _id: t._id }, { $set: { layered: true, story: stock.story, hints: stock.hints } }); console.log('Rogue AI: upgraded the Coding decoder to the layered mission'); }
      await E.updateOne({ _id: ev._id }, { $set: { codingLayeredDone: true } });
    }
    /* The first, harder Science tasks are swapped for the gentler ones, but only if nobody has edited them. */
    const sci = await T.find({ eventId: ev._id, station: 'science' }).sort({ order: 1 }).toArray();
    const isOld = sci.length === 5 && sci.every((t, i) => t.title === oldScience.titles[i]) && oldScience.answers.every((a, i) => ((sci[i].validation || {}).answers || [])[0] === a);
    if (isOld) {
      const base = Math.min(...sci.map((t) => t.order || 0));
      await T.deleteMany({ _id: { $in: sci.map((t) => t._id) } });
      await T.insertMany(sectorTasks.science.map(cleanTask).map((d, i) => ({ ...d, eventId: ev._id, order: base + i })));
      console.log('Rogue AI: replaced the Science tasks with the easier version');
    }
    /* The first Logic task (The Three Gates) is swapped for the three new locks, but only if nobody has edited it. */
    const lg = await T.find({ eventId: ev._id, station: 'logic' }).sort({ order: 1 }).toArray();
    if (lg.length === 1 && lg[0].title === oldLogic.title && ((lg[0].validation || {}).answers || [])[0] === oldLogic.answer) {
      const base = lg[0].order || 0;
      await T.deleteMany({ _id: lg[0]._id });
      /* the tasks after it move down so the order stays clean */
      await T.updateMany({ eventId: ev._id, order: { $gt: base } }, { $inc: { order: sectorTasks.logic.length - 1 } });
      await T.insertMany(sectorTasks.logic.map(cleanTask).map((d, i) => ({ ...d, eventId: ev._id, order: base + i })));
      console.log('Rogue AI: replaced the Logic task with the new locks');
    }
    /* The Missing Map puzzles (floor plan, key grid, patrol route) were too hard. Each one that still has its stock title and answer
       is replaced, in place, by the matching new lock. A task an admin has edited is never touched. */
    const lg2 = await T.find({ eventId: ev._id, station: 'logic' }).toArray();
    for (const t of lg2) {
      const i = mapLogic.titles.indexOf(t.title);
      if (i < 0 || t.solution !== mapLogic.solutions[i]) continue;
      await T.updateOne({ _id: t._id }, { $set: cleanTask(sectorTasks.logic[i]) });
      console.log(`Rogue AI: replaced the Logic task \"${t.title}\" with \"${sectorTasks.logic[i].title}\"`);
    }
    /* The Echo game is swapped for the three-cabinet arcade, but only if nobody has edited it. */
    const fn = await T.find({ eventId: ev._id, station: 'fun' }).sort({ order: 1 }).toArray();
    if (fn.length === 1 && fn[0].title === oldFun.title && ((fn[0].validation || {}).answers || [])[0] === oldFun.answer) {
      const base = fn[0].order || 0;
      await T.deleteMany({ _id: fn[0]._id });
      await T.updateMany({ eventId: ev._id, order: { $gt: base } }, { $inc: { order: sectorTasks.fun.length - 1 } });
      await T.insertMany(sectorTasks.fun.map(cleanTask).map((d, i) => ({ ...d, eventId: ev._id, order: base + i })));
      console.log('Rogue AI: replaced the Echo game with the arcade cabinets');
    }
  }

  /* ---------- Cleaning ---------- */
  const newEvent = (b) => ({ title: b.title || 'Rogue AI', code: b.code, status: 'lobby', startedAt: null, endedAt: null,
    intro: 'The facility AI has gone rogue and sealed every door. Work through each sector, collect the five fragments, and enter the master override before time runs out.',
    winMessage: 'Override accepted. The AI has been shut down and the doors are open. Great work, team.',
    words: { coding: 'CIRCUIT', science: 'NEURON', math: 'PRIME', logic: 'PARADOX', fun: 'CONFETTI' }, createdAt: new Date() });
  const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  function cleanEventFields(b) {
    b = b || {}; const title = str(80)(b.title); if (!title) throw httpError(400, 'Give the event a title.');
    const code = cleanCode(b.code) || rand(3).toUpperCase(); if (code.length < 3) throw httpError(400, 'The join code needs at least 3 letters or numbers.');
    const words = {}; for (const k of KEYS) words[k] = str(40)((b.words || {})[k]);
    return { title, code, intro: str(600)(b.intro), winMessage: str(600)(b.winMessage), words };
  }
  function cleanTask(b) {
    b = b || {};
    const station = KEYS.includes(b.station) ? b.station : null, type = TYPES.includes(b.type) ? b.type : null;
    if (!station) throw httpError(400, 'Pick a station.'); if (!type) throw httpError(400, 'Pick a task type.');
    const title = str(120)(b.title); if (!title) throw httpError(400, 'Give the task a title.');
    const out = { station, type, title, story: str(1500)(b.story), hints: strList(300, 5)(b.hints) };
    if (type === 'question') {
      const v = b.validation || {}, mode = MODES.includes(v.mode) ? v.mode : 'text', answers = strList(200, 40)(v.answers);
      out.prompt = str(1500)(b.prompt); if (!out.prompt) throw httpError(400, 'Write the question players will see.');
      if (b.solution !== undefined) out.solution = str(300)(b.solution); /* the answer shown to demo testers when the check is a pattern */
      if (b.widget !== undefined) out.widget = WIDGETS.includes(b.widget) ? b.widget : ''; /* '' clears it; leaving it out keeps what is saved */
      if (!answers.length) throw httpError(400, 'Add at least one accepted answer.');
      if (mode === 'number' && answers.some((a) => !Number.isFinite(parseFloat(a)))) throw httpError(400, 'Number mode needs numeric answers.');
      if (mode === 'regex') answers.forEach((a) => { try { new RegExp(a, 'i'); } catch { throw httpError(400, `Bad regex: ${a}`); } });
      const tol = parseFloat(v.tolerance);
      out.validation = { mode, answers, tolerance: mode === 'number' && Number.isFinite(tol) ? Math.min(1e6, Math.max(0, tol)) : 0 };
    } else {
      out.plaintext = str(1200)(b.plaintext); out.steps = str(800)(b.steps); out.assist = b.assist !== false; out.layered = b.layered === true;
      if (!out.plaintext) throw httpError(400, 'Write the secret message players must decode.');
      let rules; try { rules = ops.parseRules(out.steps); } catch (e) { throw httpError(400, e.message); }
      if (!rules.length) throw httpError(400, 'Add at least one scramble step.');
      out.cipher = ops.scramble(out.plaintext, rules);
      if (ops.fold(out.cipher) === ops.fold(out.plaintext)) throw httpError(400, 'Those steps do not change the message. Try different ones.');
      if (ops.fold(ops.run(ops.solution(rules), out.cipher)) !== ops.fold(out.plaintext)) throw httpError(400, 'Those steps cannot be undone. Check them.');
      if (out.layered && /[_#@]/.test(out.plaintext)) throw httpError(400, 'A layered message cannot contain _ # or @ (the layers use them to hide spaces).');
    }
    return out;
  }

  /* ---------- Activity log + integrity monitor ----------
     Every join, answer attempt (right or wrong), hint and station is logged here. The player page also reports
     tab switches, copy/paste, right-clicks, screenshot and dev-tools shortcuts, and side panels opening (see public/rogue-ai/integrity.js).
     Nothing typed or copied is captured except the team's own answer attempts. Demo sessions are never logged.
     No website can see Google Lens directly, so Lens is flagged from what it causes: a right-click followed by leaving the page, or a browser side panel opening. */
  const num = (v, max) => { const x = Math.round(+v); return Number.isFinite(x) ? Math.max(0, Math.min(max, x)) : undefined; };
  const TRACK = {
    page_load: () => 'info', tab_hidden: () => 'info', panel_closed: () => 'info', long_press: () => 'info', hint: () => 'info',
    tab_away: (d) => ((d.ms || 0) >= 45000 ? 'flag' : (d.ms || 0) >= 3000 ? 'warn' : 'info'),
    focus_lost: (d) => ((d.ms || 0) >= 45000 ? 'flag' : (d.ms || 0) >= 3000 ? 'warn' : 'info'),
    copy: (d) => (d.where === 'answer' ? 'info' : 'warn'), cut: (d) => (d.where === 'answer' ? 'info' : 'warn'),
    paste: (d) => ((d.len || 0) >= 6 ? 'warn' : 'info'),
    right_click: () => 'warn', print_key: () => 'warn',
    screenshot_key: () => 'flag', devtools_key: () => 'flag', devtools_open: () => 'flag', panel_open: () => 'flag', lens_suspect: () => 'flag',
  };
  function cleanData(d) {
    d = d || {}; const o = {};
    for (const [k, max] of [['ms', 864e5], ['len', 1e6], ['gap', 1e4], ['n', 99]]) { const v = num(d[k], max); if (v !== undefined) o[k] = v; }
    for (const [k, max] of [['key', 24], ['where', 24], ['task', 80], ['why', 100]]) if (typeof d[k] === 'string') o[k] = d[k].slice(0, max);
    return o;
  }
  const mkLog = (team, kind, sev, data) => ({ eventId: team.eventId, teamId: team._id, team: team.name, at: new Date(), kind, sev, data: data || {} });
  const logEv = (team, kind, sev, data) => (team.demo ? null : L.insertOne(mkLog(team, kind, sev, data)).catch((e) => console.error('rogue log', e.message)));
  const BLANK = () => ({ kinds: {}, flags: 0, warns: 0, score: 0, level: 'clean', lastFlag: null });
  /* One pass over the log gives every team's counts. Flags score 3, warnings 1. */
  async function riskMap(eventId, teamId) {
    const match = teamId ? { teamId } : { eventId };
    const rows = await L.aggregate([{ $match: match }, { $group: { _id: { t: '$teamId', k: '$kind', s: '$sev' }, n: { $sum: 1 }, ms: { $sum: { $ifNull: ['$data.ms', 0] } }, last: { $max: '$at' } } }]).toArray();
    const map = new Map();
    for (const r of rows) {
      const id = String(r._id.t), o = map.get(id) || BLANK(); map.set(id, o);
      const k = o.kinds[r._id.k] || (o.kinds[r._id.k] = { n: 0, ms: 0 }); k.n += r.n; k.ms += r.ms;
      if (r._id.s === 'flag') { o.flags += r.n; if (!o.lastFlag || r.last > o.lastFlag) o.lastFlag = r.last; } else if (r._id.s === 'warn') o.warns += r.n;
    }
    for (const o of map.values()) { o.score = o.flags * 3 + o.warns; o.level = o.score >= 10 ? 'high' : o.score >= 4 ? 'medium' : o.score >= 1 ? 'low' : 'clean'; }
    return map;
  }
  const logDto = ({ _id, eventId, teamId, ...e }) => ({ id: String(_id), teamId: String(teamId), ...e });

  /* ---------- Shared game logic ---------- */
  async function stationsFor(ev, team) {
    const tasks = await T.find({ eventId: ev._id }).sort({ order: 1, _id: 1 }).toArray();
    const solved = new Set((team.solved || []).map(String));
    let open = true;
    const stations = STATIONS.map((s) => {
      const list = tasks.filter((t) => t.station === s.key), n = list.filter((t) => solved.has(String(t._id))).length, done = !!(team.done || {})[s.key];
      const status = done ? 'done' : open ? 'open' : 'locked'; if (!done) open = false;
      return { key: s.key, name: s.name, sector: s.sector, total: list.length, solved: n, status, word: done ? (ev.words || {})[s.key] || '' : null, tasks: list };
    });
    return { stations, solved };
  }
  /* Demo sessions (internal testers) behave as if the event is live, with their own clock, and never touch the real board. */
  const effEv = (ev, team) => (team.demo ? { ...ev, status: 'live', startedAt: team.createdAt, endedAt: null } : ev);
  const demoAnswer = (t) => (t.type === 'decoder' ? t.plaintext : t.solution || (t.validation && t.validation.mode !== 'regex' ? (t.validation.answers || [])[0] : '') || '');
  /* ---------- Grade levels for the coding task ----------
     The puzzle is the same for everyone (the steps written in admin, "shift 3" in the demo). The grade only changes how much help the coach gives:
     1 = K-2 full coach with "Do this step for me"   2 = grades 3-5 full coach   3 = grades 6-9 coach lists the steps, you build them   4 = grades 10-12 coach only gives the next step. */
  const bandOf = (g) => { const n = parseInt(g, 10); return n >= 1 && n <= 4 ? n : 0; };
  const rulesFor = (t) => ops.parseRules(t.steps);
  const HELP = { 0: 'full', 1: 'full', 2: 'full', 3: 'steps', 4: 'short' };
  const decoderFor = (t, band) => {
    if (t.type !== 'decoder' || !band) return { cipher: t.cipher || '', guide: undefined, help: 'full' };
    let rules; try { rules = rulesFor(t, band); } catch { return { cipher: t.cipher || '', guide: undefined, help: 'full' }; }
    const cipher = t.cipher || '';
    const help = t.assist === false ? 'none' : HELP[band];
    return { cipher, guide: help === 'none' ? undefined : ops.solution(rules), help };
  };
  const guideOf = (t) => { if (t.type !== 'decoder' || t.assist === false) return undefined; try { return ops.solution(ops.parseRules(t.steps)); } catch { return undefined; } };
  /* The layers of a layered coding task for a grade band. Layers are rebuilt from the task's message, so nothing about them is stored. */
  const layersOf = (t, band) => { if (t.type !== 'decoder' || !t.layered || !band) return null; try { return coding.build(t.plaintext, band); } catch { return null; } };
  const stageOf = (team, t) => Math.max(0, parseInt(((team && team.cstage) || {})[String(t._id)], 10) || 0);
  /* Players get a layer's input, its briefing, its warm-up and its hints. They only get layers up to the one they are on, and never a target. */
  const pubLayers = (layers, cur, help) => layers.map((l, k) => (k > cur ? { name: '???', locked: true } : { name: l.name, brief: l.brief, kind: l.kind, loop: l.loop, input: l.input, quiz: l.quiz, hints: l.hints, bug: help === 'short' ? '' : l.bug,
    guide: help === 'none' ? undefined : l.guide, start: l.start || undefined }));
  const pubTask = (t, solved, demo, grade, team) => {
    const band = bandOf(grade), d = t.type === 'decoder' && band ? decoderFor(t, band) : { cipher: t.cipher || '', guide: guideOf(t), help: 'full' };
    const layers = layersOf(t, band), cur = layers ? Math.min(stageOf(team, t), layers.length) : 0;
    const hints = layers ? [] : t.hints || [];
    return { id: String(t._id), type: t.type, title: t.title, story: t.story || '', hints, prompt: t.prompt || '', widget: t.widget || '', cipher: layers ? layers[0].input : d.cipher, guide: layers ? undefined : d.guide, help: d.help, needsGrade: t.type === 'decoder' && !band, solved,
      layers: layers ? pubLayers(layers, Math.min(cur, layers.length - 1), d.help) : undefined, stage: layers ? cur : undefined, band: layers ? band : undefined, final: layers && cur >= layers.length ? t.plaintext : undefined, /* the whole message is only sent once every layer is unfolded */
      demoAnswer: demo ? demoAnswer(t) : undefined };
  };
  async function board(ev) {
    const teams = (await TM.find({ eventId: ev._id }).limit(300).toArray()).filter((t) => !t.demo);
    const rows = teams.map((t) => { const dates = Object.values(t.done || {}).map((d) => +new Date(d));
      return { name: t.name, stations: dates.length, finished: !!t.finishedAt, elapsed: t.finishedAt && ev.startedAt ? new Date(t.finishedAt) - new Date(ev.startedAt) : null, last: dates.length ? Math.max(...dates) : 0 }; });
    rows.sort((a, b) => (b.finished - a.finished) || (a.finished && b.finished ? a.elapsed - b.elapsed : 0) || b.stations - a.stations || a.last - b.last || a.name.localeCompare(b.name));
    return rows.slice(0, 50).map(({ last, ...r }) => r);
  }
  const evDto = (ev) => ({ title: ev.title, code: ev.code, status: ev.status, startedAt: ev.startedAt, endedAt: ev.endedAt, intro: ev.intro || '' });

  /* ---------- Public API ---------- */
  const pub = express.Router();
  pub.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  /* Schools share one IP, so join is generous; submissions are limited per team instead. */
  const joinLimit = rateLimit({ windowMs: 10 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many tries. Wait a moment.' } });
  const stateLimit = rateLimit({ windowMs: 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { error: 'Slow down.' } });
  const submitLimit = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => 't:' + String(req.get('X-Team') || '').slice(0, 40), validate: false, message: { error: 'Too many answers too fast. Take a breath and try again.' } });

  async function auth(req) {
    const tok = String(req.get('X-Team') || ''); if (!/^[a-f0-9]{32}$/.test(tok)) throw httpError(401, 'Join the event first.');
    const team = await TM.findOne({ token: tok }); if (!team) throw httpError(401, 'Team not found. Join again.');
    const ev = await E.findOne({ _id: team.eventId }); if (!ev) throw httpError(401, 'That event no longer exists.');
    if (team.demo && !ev.demoKey) throw httpError(401, 'This demo has been turned off.');
    return { team, ev };
  }

  pub.post('/join', joinLimit, wrap(async (req, res) => {
    const b = req.body || {}, ev = await E.findOne({ code: cleanCode(b.code) });
    if (!ev) throw httpError(404, 'No event with that code.');
    if (ev.status === 'ended') throw httpError(410, 'This event has ended.');
    const name = str(30)(b.team).replace(/\s+/g, ' '); if (name.length < 2) throw httpError(400, 'Pick a team name (2+ characters).');
    if (await TM.countDocuments({ eventId: ev._id }) >= 300) throw httpError(400, 'This event is full.');
    const doc = { eventId: ev._id, name, nameKey: name.toLowerCase(), token: rand(16), solved: [], done: {}, finishedAt: null, createdAt: new Date(), lastSeen: new Date() };
    try { await TM.insertOne(doc); } catch (e) { if (e.code === 11000) throw httpError(409, 'That team name is taken. Try another.'); throw e; }
    logEv(doc, 'join', 'info', {});
    res.status(201).json({ token: doc.token, code: ev.code });
  }));

  /* One call returns everything the player screen needs. Without a team token, ?code= gives a spectator view. */
  pub.get('/state', stateLimit, wrap(async (req, res) => {
    const tok = req.get('X-Team');
    if (!tok) {
      const ev = await E.findOne({ code: cleanCode(req.query.code) }); if (!ev) throw httpError(404, 'No event with that code.');
      return res.json({ now: new Date(), event: evDto(ev), team: null, board: await board(ev) });
    }
    const { team, ev: raw } = await auth(req), ev = effEv(raw, team);
    TM.updateOne({ _id: team._id }, { $set: { lastSeen: new Date() } }).catch(() => {});
    const { stations, solved } = await stationsFor(ev, team);
    const allDone = stations.every((s) => s.status === 'done');
    res.json({ now: new Date(), event: evDto(ev), board: await board(raw),
      team: { demo: !!team.demo, grade: bandOf(team.grade), name: team.name, finishedAt: team.finishedAt, allDone, elapsed: team.finishedAt && ev.startedAt ? new Date(team.finishedAt) - new Date(ev.startedAt) : null, winMessage: team.finishedAt ? ev.winMessage : '' },
      /* tasks are only sent for the open station, and only while the event is live */
      stations: stations.map((s) => ({ key: s.key, name: s.name, sector: s.sector, total: s.total, solved: s.solved, status: s.status, word: s.word,
        tasks: s.status === 'open' && ev.status === 'live' ? s.tasks.map((t) => pubTask(t, solved.has(String(t._id)), !!team.demo, team.grade, team)) : [] })) });
  }));

  /* The team picks a grade level for the coding task. It can be changed later. */
  pub.post('/grade', submitLimit, wrap(async (req, res) => {
    const { team } = await auth(req), g = bandOf((req.body || {}).grade); if (!g) throw httpError(400, 'Pick a grade level.');
    await TM.updateOne({ _id: team._id }, { $set: { grade: g }, $unset: { cstage: '' } }); /* a new level means a new mission, so layer progress starts over */
    await logEv(team, 'grade', 'info', { n: g });
    res.json({ ok: true, grade: g });
  }));

  /* Layered coding task: check one layer. When a layer's output matches, the team moves on to the next one. */
  pub.post('/stage', submitLimit, wrap(async (req, res) => {
    const { team, ev: raw } = await auth(req), ev = effEv(raw, team);
    if (ev.status !== 'live') throw httpError(409, ev.status === 'ended' ? 'The event has ended.' : 'The event has not started yet.');
    const task = await T.findOne({ _id: oid((req.body || {}).taskId), eventId: ev._id }); if (!task) throw httpError(404, 'Task not found.');
    const { stations, solved } = await stationsFor(ev, team), st = stations.find((s) => s.key === task.station);
    if (st.status !== 'open') throw httpError(403, 'That sector is not open for your team.');
    const band = bandOf(team.grade), layers = layersOf(task, band); if (!layers) throw httpError(400, 'This task has no layers.');
    const cur = stageOf(team, task); if (solved.has(String(task._id)) || cur >= layers.length) return res.json({ ok: true, correct: true, already: true, stage: layers.length, allClear: true });
    const answer = String((req.body || {}).output ?? '').slice(0, 3000), target = layers[cur].target;
    if (ops.fold(answer) !== ops.fold(target)) {
      const match = ops.matchPct(answer, target), up = (x) => String(x).toUpperCase();
      const marks = Array.from(answer.slice(0, 300)).map((c, i) => (up(c) === up(target[i] ?? '') ? 1 : 0)).join('');
      if (!team.demo) await logEv(team, 'wrong', 'info', { task: task.title, layer: cur + 1, station: st.key, answer: answer.slice(0, 200), match });
      return res.json({ ok: true, correct: false, match, marks, stage: cur });
    }
    await TM.updateOne({ _id: team._id }, { $set: { [`cstage.${task._id}`]: cur + 1 } });
    if (!team.demo) await logEv(team, 'layer', 'info', { task: task.title, n: cur + 1 });
    res.json({ ok: true, correct: true, stage: cur + 1, allClear: cur + 1 >= layers.length, output: target });
  }));

  pub.post('/submit', submitLimit, wrap(async (req, res) => {
    const { team, ev: raw } = await auth(req), ev = effEv(raw, team);
    if (ev.status !== 'live') throw httpError(409, ev.status === 'ended' ? 'The event has ended.' : 'The event has not started yet.');
    const task = await T.findOne({ _id: oid((req.body || {}).taskId), eventId: ev._id }); if (!task) throw httpError(404, 'Task not found.');
    const { stations, solved } = await stationsFor(ev, team), st = stations.find((s) => s.key === task.station);
    if (st.status !== 'open') throw httpError(403, 'That sector is not open for your team.');
    if (solved.has(String(task._id))) return res.json({ ok: true, correct: true, already: true });
    const answer = String((req.body || {}).answer ?? '').slice(0, 3000);
    const layers = layersOf(task, bandOf(team.grade)); /* a layered task needs every layer unfolded first */
    if (layers && stageOf(team, task) < layers.length) throw httpError(403, 'Unfold every layer first.');
    const correct = task.type === 'decoder' ? ops.fold(answer) === ops.fold(task.plaintext) : check(task.validation, answer);
    if (!correct) {
      const match = task.type === 'decoder' ? ops.matchPct(answer, task.plaintext) : undefined;
      if (!team.demo) {
        await logEv(team, 'wrong', 'info', { task: task.title, station: st.key, answer: answer.slice(0, 200), match });
        /* 8 wrong answers in a minute looks like guessing or brute-forcing (reported at most every 2 minutes) */
        const c = await L.countDocuments({ teamId: team._id, kind: 'wrong', at: { $gt: new Date(Date.now() - 60000) } });
        if (c >= 8 && !(await L.findOne({ teamId: team._id, kind: 'guessing', at: { $gt: new Date(Date.now() - 120000) } }))) await logEv(team, 'guessing', 'warn', { n: c, task: task.title });
      }
      return res.json({ ok: true, correct: false, match });
    }
    const set = {}, stationDone = st.solved + 1 >= st.total;
    if (!team.demo) {
      await logEv(team, 'correct', 'info', { task: task.title, station: st.key });
      /* solving right after coming back from a long absence is the classic "looked it up elsewhere" pattern */
      if (team.lastAway && Date.now() - team.lastAway.at < 25000) await logEv(team, 'solved_after_away', 'flag', { task: task.title, ms: team.lastAway.ms, gap: Math.round((Date.now() - team.lastAway.at) / 1000) });
      if (stationDone) await logEv(team, 'station_done', 'info', { station: st.key });
    }
    if (stationDone) set[`done.${st.key}`] = new Date();
    await TM.updateOne({ _id: team._id }, { $addToSet: { solved: task._id }, ...(stationDone ? { $set: set } : {}) });
    res.json({ ok: true, correct: true, stationDone, station: st.key, word: stationDone ? (ev.words || {})[st.key] || '' : undefined });
  }));

  /* Final step: the five fragments, in order. */
  pub.post('/final', submitLimit, wrap(async (req, res) => {
    const { team, ev: raw } = await auth(req), ev = effEv(raw, team);
    if (ev.status !== 'live') throw httpError(409, 'The event is not live.');
    const { stations } = await stationsFor(ev, team);
    if (!stations.every((s) => s.status === 'done')) throw httpError(403, 'Finish every sector first.');
    if (team.finishedAt) return res.json({ ok: true, correct: true });
    const want = fold(KEYS.map((k) => (ev.words || {})[k]).join(' ')), got = fold((req.body || {}).answer);
    if (got.replace(/ /g, '') !== want.replace(/ /g, '')) { await logEv(team, 'final_wrong', 'info', { answer: String((req.body || {}).answer ?? '').slice(0, 200) }); return res.json({ ok: true, correct: false }); }
    const now = new Date(); await TM.updateOne({ _id: team._id, finishedAt: null }, { $set: { finishedAt: now } });
    await logEv(team, 'final_ok', 'info', {});
    res.json({ ok: true, correct: true });
  }));

  /* Integrity reports from the player page (see public/rogue-ai/integrity.js). Only whitelisted event kinds are stored. */
  const trackLimit = rateLimit({ windowMs: 60 * 1000, limit: 150, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => 't:' + String(req.get('X-Team') || '').slice(0, 40), validate: false, message: { error: 'Slow down.' } });
  pub.post('/track', trackLimit, wrap(async (req, res) => {
    const { team, ev } = await auth(req); if (team.demo) return res.json({ ok: true });
    const b = req.body || {}, cid = String(b.cid || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16), nowMs = Date.now(), live = ev.status === 'live' && !team.finishedAt;
    /* two browsers playing as one team: remember each page's id and its last heartbeat */
    if (cid) {
      const seenC = team.cids || {}, other = Object.entries(seenC).some(([k, t]) => k !== cid && nowMs - t < 45000), upd = { $set: { [`cids.${cid}`]: nowMs } };
      const stale = Object.entries(seenC).filter(([, t]) => nowMs - t > 3600e3).map(([k]) => `cids.${k}`); if (stale.length) upd.$unset = Object.fromEntries(stale.map((k) => [k, '']));
      if (other && live && nowMs - (team.multiAt || 0) > 5 * 60e3) { upd.$set.multiAt = nowMs; await logEv(team, 'second_device', 'warn', {}); }
      await TM.updateOne({ _id: team._id }, upd);
    }
    if (!live) return res.json({ ok: true });
    const docs = []; let away = 0;
    for (const x of (Array.isArray(b.events) ? b.events : []).slice(0, 20)) {
      const def = x && TRACK[x.kind]; if (!def) continue;
      const d = cleanData(x.data); docs.push(mkLog(team, x.kind, def(d), d));
      if ((x.kind === 'tab_away' || x.kind === 'focus_lost') && (d.ms || 0) >= 10000) away = d.ms;
    }
    if (docs.length) await L.insertMany(docs, { ordered: true }).catch((e) => console.error('rogue log', e.message));
    if (away) await TM.updateOne({ _id: team._id }, { $set: { lastAway: { at: nowMs, ms: away } } });
    res.json({ ok: true });
  }));

  /* ---------- Demo sessions: a private sandbox for internal testers, opened from a link the admin creates ---------- */
  const demoAuth = async (req) => { const a = await auth(req); if (!a.team.demo) throw httpError(403, 'Only demo sessions can do that.'); return a; };
  pub.post('/demo/start', joinLimit, wrap(async (req, res) => {
    const key = str(64)((req.body || {}).key), ev = key ? await E.findOne({ demoKey: key }) : null;
    if (!ev) throw httpError(404, 'This demo link is not active. Ask an admin for a new one.');
    await TM.deleteMany({ eventId: ev._id, demo: true, createdAt: { $lt: new Date(Date.now() - 24 * 3600 * 1000) } }); /* tidy up old sessions */
    const name = 'Demo ' + rand(2).toUpperCase();
    const doc = { eventId: ev._id, name, nameKey: name.toLowerCase(), token: rand(16), solved: [], done: {}, finishedAt: null, demo: true, createdAt: new Date(), lastSeen: new Date() };
    await TM.insertOne(doc); res.status(201).json({ token: doc.token, code: ev.code });
  }));
  /* skip the sector the tester is on, so they can reach any part of the game quickly */
  pub.post('/demo/skip', submitLimit, wrap(async (req, res) => {
    const { team, ev } = await demoAuth(req), { stations } = await stationsFor(ev, team), cur = stations.find((s) => s.status === 'open');
    if (!cur) throw httpError(400, 'Every sector is already done. Use the final override.');
    await TM.updateOne({ _id: team._id }, { $addToSet: { solved: { $each: cur.tasks.map((x) => x._id) } }, $set: { [`done.${cur.key}`]: new Date() } });
    res.json({ ok: true });
  }));
  pub.post('/demo/restart', submitLimit, wrap(async (req, res) => {
    const { team } = await demoAuth(req);
    await TM.updateOne({ _id: team._id }, { $set: { solved: [], done: {}, finishedAt: null, createdAt: new Date() }, $unset: { cstage: '' } });
    res.json({ ok: true });
  }));

  /* ---------- Admin API (mounted behind the admin login) ---------- */
  const admin = express.Router();
  const loadEv = async (id) => { const ev = await E.findOne({ _id: oid(id) }); if (!ev) throw httpError(404, 'Event not found.'); return ev; };
  const dupGuard = (e) => { if (e.code === 11000) throw httpError(409, 'That join code is already used by another event.'); throw e; };

  admin.get('/meta', (req, res) => res.json({ stations: STATIONS, rules: Object.fromEntries(Object.entries(ops.RULES).map(([k, v]) => [k, v.help])), ops: Object.fromEntries(Object.entries(ops.DEFS).filter(([, d]) => !d.container).map(([k, d]) => [k, d.label + ': ' + d.desc])) }));

  admin.get('/events', wrap(async (req, res) => {
    const evs = await E.find().sort({ createdAt: -1 }).toArray();
    const [tc, mc] = await Promise.all([T.aggregate([{ $group: { _id: '$eventId', n: { $sum: 1 } } }]).toArray(), TM.aggregate([{ $match: { demo: { $ne: true } } }, { $group: { _id: '$eventId', n: { $sum: 1 } } }]).toArray()]);
    const t = new Map(tc.map((x) => [String(x._id), x.n])), m = new Map(mc.map((x) => [String(x._id), x.n]));
    res.json(evs.map(({ _id, ...e }) => ({ id: String(_id), ...e, tasks: t.get(String(_id)) || 0, teams: m.get(String(_id)) || 0 })));
  }));
  admin.post('/events', wrap(async (req, res) => {
    const f = cleanEventFields(req.body);
    try { const r = await E.insertOne({ ...newEvent(f), ...f }); res.status(201).json({ id: String(r.insertedId) }); } catch (e) { dupGuard(e); }
  }));
  admin.put('/events/:id', wrap(async (req, res) => {
    await loadEv(req.params.id);
    try { await E.updateOne({ _id: oid(req.params.id) }, { $set: cleanEventFields(req.body) }); } catch (e) { dupGuard(e); }
    res.json({ ok: true });
  }));
  admin.delete('/events/:id', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id);
    await Promise.all([E.deleteOne({ _id: ev._id }), T.deleteMany({ eventId: ev._id }), TM.deleteMany({ eventId: ev._id }), L.deleteMany({ eventId: ev._id })]);
    res.json({ ok: true });
  }));
  /* Copy an event and all its tasks, ready for another run. */
  admin.post('/events/:id/duplicate', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id), { _id, ...rest } = ev;
    let code = ''; for (let i = 0; i < 5; i++) { code = rand(3).toUpperCase(); if (!(await E.findOne({ code }))) break; }
    const r = await E.insertOne({ ...rest, demoKey: '', title: (ev.title + ' (copy)').slice(0, 80), code, status: 'lobby', startedAt: null, endedAt: null, createdAt: new Date() });
    const tasks = await T.find({ eventId: ev._id }).toArray();
    if (tasks.length) await T.insertMany(tasks.map(({ _id: x, ...t }) => ({ ...t, eventId: r.insertedId })));
    res.status(201).json({ id: String(r.insertedId) });
  }));
  /* start: go live (the timer starts the first time). end: stop. lobby: back to standby. wipe: remove every team. */
  admin.post('/events/:id/control', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id), a = (req.body || {}).action, now = new Date();
    if (a === 'start') await E.updateOne({ _id: ev._id }, { $set: { status: 'live', startedAt: ev.startedAt || now, endedAt: null } });
    else if (a === 'end') await E.updateOne({ _id: ev._id }, { $set: { status: 'ended', endedAt: now } });
    else if (a === 'lobby') await E.updateOne({ _id: ev._id }, { $set: { status: 'lobby', startedAt: null, endedAt: null } });
    else if (a === 'wipe') await Promise.all([TM.deleteMany({ eventId: ev._id }), L.deleteMany({ eventId: ev._id })]);
    else throw httpError(400, 'Unknown action.');
    res.json({ ok: true });
  }));

  /* Demo link: on = make one (or keep the current one), new = replace it, off = switch it off. Replacing or switching off also ends open demo sessions. */
  admin.post('/events/:id/demo', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id), a = (req.body || {}).action;
    if (a === 'on' && ev.demoKey) return res.json({ demoKey: ev.demoKey });
    if (a !== 'on' && a !== 'new' && a !== 'off') throw httpError(400, 'Unknown action.');
    const demoKey = a === 'off' ? '' : rand(12);
    await E.updateOne({ _id: ev._id }, { $set: { demoKey } });
    if (a !== 'on') await TM.deleteMany({ eventId: ev._id, demo: true });
    res.json({ demoKey });
  }));

  const taskDto = ({ _id, eventId, ...t }) => {
    const o = { id: String(_id), ...t };
    if (t.type === 'decoder') { try { o.solution = ops.pretty(ops.solution(ops.parseRules(t.steps))); } catch { o.solution = ''; } }
    return o;
  };
  admin.get('/events/:id/tasks', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id);
    res.json((await T.find({ eventId: ev._id }).sort({ order: 1, _id: 1 }).toArray()).map(taskDto));
  }));
  admin.post('/events/:id/tasks', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id), doc = cleanTask(req.body);
    const last = await T.find({ eventId: ev._id }).sort({ order: -1 }).limit(1).toArray();
    const r = await T.insertOne({ ...doc, eventId: ev._id, order: last.length ? (last[0].order || 0) + 1 : 0 });
    res.status(201).json({ id: String(r.insertedId) });
  }));
  admin.put('/tasks/:tid', wrap(async (req, res) => {
    const doc = cleanTask(req.body), old = await T.findOne({ _id: oid(req.params.tid) });
    if (doc.type === 'decoder' && (req.body || {}).layered === undefined && old) doc.layered = !!old.layered; /* a form that does not know about layers must not switch them off */
    const r = await T.updateOne({ _id: oid(req.params.tid) }, { $set: doc });
    if (!r.matchedCount) throw httpError(404, 'Task not found.'); res.json({ ok: true });
  }));
  admin.delete('/tasks/:tid', wrap(async (req, res) => {
    const r = await T.deleteOne({ _id: oid(req.params.tid) }); if (!r.deletedCount) throw httpError(404, 'Task not found.');
    await TM.updateMany({}, { $pull: { solved: oid(req.params.tid) } }); res.json({ ok: true });
  }));
  admin.post('/tasks/:tid/move', wrap(async (req, res) => {
    const t = await T.findOne({ _id: oid(req.params.tid) }); if (!t) throw httpError(404, 'Task not found.');
    const list = await T.find({ eventId: t.eventId, station: t.station }).sort({ order: 1, _id: 1 }).toArray(), i = list.findIndex((x) => String(x._id) === String(t._id)), j = i + ((req.body || {}).dir === 'up' ? -1 : 1);
    if (j < 0 || j >= list.length) return res.json({ ok: true });
    [list[i], list[j]] = [list[j], list[i]];
    await T.bulkWrite(list.map((x, k) => ({ updateOne: { filter: { _id: x._id }, update: { $set: { order: k } } } }))); res.json({ ok: true });
  }));
  /* Helpers for the task form: preview a cipher, and test answer rules without leaving the page. */
  admin.post('/preview-cipher', wrap(async (req, res) => {
    const t = cleanTask({ station: 'coding', type: 'decoder', title: 'x', ...(req.body || {}) });
    res.json({ cipher: t.cipher, solution: ops.pretty(ops.solution(ops.parseRules(t.steps))) });
  }));
  admin.post('/test-answer', wrap(async (req, res) => {
    const b = req.body || {}, v = cleanTask({ station: 'coding', type: 'question', title: 'x', prompt: 'x', validation: b.validation }).validation;
    res.json({ correct: check(v, b.input) });
  }));

  /* Live team tracking */
  admin.get('/events/:id/teams', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id), teams = (await TM.find({ eventId: ev._id }).sort({ createdAt: 1 }).limit(300).toArray()).filter((t) => !t.demo);
    const out = [], risk = await riskMap(ev._id);
    for (const t of teams) { const { stations } = await stationsFor(ev, t), cur = stations.find((s) => s.status === 'open');
      out.push({ id: String(t._id), name: t.name, done: stations.filter((s) => s.status === 'done').length, current: cur ? cur.name : 'Final override', currentSolved: cur ? `${cur.solved}/${cur.total}` : '', finishedAt: t.finishedAt, elapsed: t.finishedAt && ev.startedAt ? new Date(t.finishedAt) - new Date(ev.startedAt) : null, lastSeen: t.lastSeen, risk: risk.get(String(t._id)) || BLANK() }); }
    res.json(out);
  }));
  admin.put('/teams/:id', wrap(async (req, res) => {
    const t = await TM.findOne({ _id: oid(req.params.id) }); if (!t) throw httpError(404, 'Team not found.');
    const a = (req.body || {}).action, ev = await E.findOne({ _id: t.eventId });
    if (a === 'reset') await TM.updateOne({ _id: t._id }, { $set: { solved: [], done: {}, finishedAt: null }, $unset: { cstage: '' } });
    else if (a === 'pass') { /* skip a stuck team past their current sector */
      const { stations } = await stationsFor(ev, t), cur = stations.find((s) => s.status === 'open'); if (!cur) throw httpError(400, 'They have finished every sector.');
      await TM.updateOne({ _id: t._id }, { $addToSet: { solved: { $each: cur.tasks.map((x) => x._id) } }, $set: { [`done.${cur.key}`]: new Date() } });
    } else throw httpError(400, 'Unknown action.');
    res.json({ ok: true });
  }));
  admin.delete('/teams/:id', wrap(async (req, res) => { const r = await TM.deleteOne({ _id: oid(req.params.id) }); if (!r.deletedCount) throw httpError(404, 'Team not found.'); await L.deleteMany({ teamId: oid(req.params.id) }); res.json({ ok: true }); }));

  /* ---------- Admin: integrity monitor and story ---------- */
  const ago = (d) => (d ? Date.now() - +new Date(d) : Infinity);
  /* Everything about the event at a glance: one row per team with counts, plus the newest activity (min = warn | flag filters the feed). */
  admin.get('/events/:id/monitor', wrap(async (req, res) => {
    const ev = await loadEv(req.params.id), min = req.query.min, q = { eventId: ev._id };
    if (min === 'warn') q.sev = { $in: ['warn', 'flag'] }; else if (min === 'flag') q.sev = 'flag';
    const [teams, risk, feed] = await Promise.all([TM.find({ eventId: ev._id }).sort({ createdAt: 1 }).limit(300).toArray().then((a) => a.filter((t) => !t.demo)), riskMap(ev._id), L.find(q).sort({ _id: -1 }).limit(150).toArray()]);
    res.json({ now: new Date(), status: ev.status,
      teams: teams.map((t) => ({ id: String(t._id), name: t.name, done: KEYS.filter((k) => (t.done || {})[k]).length, current: KEYS.find((k) => !(t.done || {})[k]) || 'final', finishedAt: t.finishedAt, online: ago(t.lastSeen) < 15000, lastSeen: t.lastSeen, risk: risk.get(String(t._id)) || BLANK() }))
        .sort((a, b) => b.risk.score - a.risk.score || a.name.localeCompare(b.name)),
      feed: feed.map(logDto) });
  }));
  admin.delete('/events/:id/monitor', wrap(async (req, res) => { const ev = await loadEv(req.params.id); await L.deleteMany({ eventId: ev._id }); res.json({ ok: true }); }));
  /* One team: progress, every answer attempt, hint and flag, newest first. */
  admin.get('/teams/:id/log', wrap(async (req, res) => {
    const t = await TM.findOne({ _id: oid(req.params.id) }); if (!t) throw httpError(404, 'Team not found.');
    const ev = await E.findOne({ _id: t.eventId }), [{ stations, solved }, entries, risk] = await Promise.all([stationsFor(ev, t), L.find({ teamId: t._id }).sort({ _id: -1 }).limit(800).toArray(), riskMap(t.eventId, t._id)]);
    res.json({ team: { id: String(t._id), name: t.name, createdAt: t.createdAt, lastSeen: t.lastSeen, finishedAt: t.finishedAt, elapsed: t.finishedAt && ev.startedAt ? new Date(t.finishedAt) - new Date(ev.startedAt) : null, online: ago(t.lastSeen) < 15000, risk: risk.get(String(t._id)) || BLANK() },
      stations: stations.map((s) => ({ key: s.key, name: s.name, sector: s.sector, status: s.status, word: (ev.words || {})[s.key] || '', tasks: s.tasks.map((x) => ({ id: String(x._id), title: x.title, solved: solved.has(String(x._id)) })) })),
      entries: entries.map(logDto) });
  }));
  /* The storyline lives in public/rogue-ai/story.js (it is plain data); load it here so the admin can read it without running it in the page. */
  admin.get('/story', wrap(async (req, res) => {
    const src = await fs.promises.readFile(path.join(__dirname, 'public', 'rogue-ai', 'story.js'), 'utf8'), win = {};
    vm.runInNewContext(src, { window: win }, { timeout: 500 }); res.json(win.RogueStory || {});
  }));

  const backup = async () => ({ rogue_events: await E.find().toArray(), rogue_tasks: await T.find().toArray() });
  return { init, public: pub, admin, backup };
};
