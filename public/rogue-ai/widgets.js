/* ROGUE AI: interactive task widgets.
   A "question" task can name a widget (task.widget). The player site draws the widget above the answer box.
   A widget only HELPS the player build an answer. The server is still the one that checks it.
   Each widget is a function: ({ h, sfx, beep, toast, task, setAnswer }) => HTMLElement.
     dna   (Science)  the codon key and a step-by-step decoding bench
     logic (Logic)    "Truth Gates": three deduction puzzles that build one code
     echo  (Fun)      an arcade memory game against the AI
     grow  (Math)     "Growth Lab": slide a line until it fits the sprout data
     vault (Math)     "Seed Vault": four dials, each one an equation that must balance
     floorplan, keygrid, patrol (Logic)   the three Missing Map boards: place rooms, a logic grid, a timed patrol route
     smash, paddle, slide (Fun)            the arcade: whack the glitches, Pong vs the AI, a sliding tile message
   To add a widget: add a function to window.RogueWidgets and put its name in WIDGETS in rogue.js (server). */
(() => {
'use strict';
const W = (window.RogueWidgets = window.RogueWidgets || {});
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('rogue_w_' + k)); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('rogue_w_' + k, JSON.stringify(v)); } catch { /* storage is optional */ } },
};

/* =====================================================================
   SCIENCE: DNA bench
   ===================================================================== */
const CODE = { A: 'ATC', C: 'CCA', D: 'TAC', E: 'GGA', G: 'TCC', I: 'GTA', L: 'GAA', M: 'ATG', N: 'GCA', O: 'GAC', P: 'CCG', R: 'CGT', S: 'TTG', T: 'ACT', U: 'CAT', Y: 'CTG' };
const STOP = 'TAA', BY_CODON = Object.fromEntries(Object.entries(CODE).map(([l, c]) => [c, l]));
const PAIR = { A: 'T', T: 'A', C: 'G', G: 'C' };
const complement = (s) => Array.from(s).map((b) => PAIR[b] || '?').join('');
const groups3 = (s) => s.match(/.{1,3}/g) || [];

W.dna = ({ h }) => {
  const st = { strand: '', dir: '5', codons: null }; /* dir = how the strand is written, left to right */
  const dirName = (d) => (d === '5' ? '5′→3′' : '3′→5′');
  const log = h('div', { class: 'bench-log term', 'aria-live': 'polite' }, 'Type or paste a strand, then use the buttons in order.');
  const say = (t, cls) => { if (log.dataset.fresh !== '1') { log.textContent = ''; log.dataset.fresh = '1'; } log.append(h('div', { class: cls || '' }, t)); log.scrollTop = log.scrollHeight; };
  const inp = h('input', { class: 'in mono', placeholder: 'e.g. 3′ – AACGTATAC – 5′', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'DNA strand' });
  const sel = h('select', { 'aria-label': 'Direction the strand is written' }, h('option', { value: '5' }, 'Written 5′ → 3′ (coding)'), h('option', { value: '3' }, 'Written 3′ → 5′ (template)'));
  const clean = (v) => {
    const raw = String(v || '').toUpperCase();
    const first = raw.match(/([35])\s*[′'’`]/); /* a pasted label like 3′ at the start sets the direction */
    const bases = raw.replace(/[35]\s*[′'’`]/g, '').replace(/[^ACGT]/g, '');
    return { bases, dir: first ? first[1] : null };
  };
  const load = () => { const c = clean(inp.value); if (c.dir) sel.value = c.dir; st.strand = c.bases; st.dir = sel.value; st.codons = null; return c.bases; };
  const need = () => { if (!st.strand) { say('Enter a strand first (only A, T, C and G count).', 'bad'); return false; } return true; };
  const btn = (label, fn, cls) => h('button', { class: 'btn alt sm ' + (cls || ''), type: 'button', onclick: fn }, label);
  const steps = h('div', { class: 'bench-btns' },
    btn('1 · Load strand', () => { if (!load()) { say('Enter a strand first (only A, T, C and G count).', 'bad'); return; } say(`Loaded ${st.strand.length} bases, written ${dirName(st.dir)}: ${st.strand}`); }),
    btn('2 · Complement', () => { if (!need()) return; st.strand = complement(st.strand); st.dir = st.dir === '5' ? '3' : '5'; st.codons = null; sel.value = st.dir; say(`Paired A↔T, C↔G → ${st.strand}  (now written ${dirName(st.dir)})`, 'ok'); }),
    btn('3 · Read 5′→3′', () => { if (!need()) return; if (st.dir === '5') { say('It is already written 5′→3′, so reading left to right is correct.'); return; } st.strand = Array.from(st.strand).reverse().join(''); st.dir = '5'; sel.value = '5'; say(`Flipped so it reads 5′→3′ → ${st.strand}`, 'ok'); }),
    btn('4 · Split into codons', () => { if (!need()) return; if (st.dir !== '5') { say('This strand is written 3′→5′. Use step 2 (complement) or step 3 (read 5′→3′) first.', 'bad'); return; } st.codons = groups3(st.strand); const odd = st.strand.length % 3; say(`Codons: ${st.codons.join(' ')}${odd ? `   (⚠ ${odd} base${odd > 1 ? 's' : ''} left over, check your strand)` : ''}`, odd ? 'bad' : 'ok'); }),
    btn('5 · Decode letters', () => { if (!st.codons) { say('Split into codons first (step 4).', 'bad'); return; } let word = ''; const parts = []; for (const c of st.codons) { if (c === STOP) { parts.push('STOP'); break; } const l = BY_CODON[c]; parts.push(l || '?'); word += l || '?'; } say(`${parts.join(' ')}  →  ${word || '(nothing)'}${word.includes('?') ? '   (? means that codon is not in the key)' : ''}`, 'ok'); }),
    btn('Clear', () => { st.strand = ''; st.codons = null; inp.value = ''; log.textContent = 'Cleared. Type or paste a strand, then use the buttons in order.'; log.dataset.fresh = ''; }, 'ghost'));
  sel.addEventListener('change', () => { if (st.strand) { st.dir = sel.value; say(`Marked as written ${dirName(st.dir)}.`); } });

  /* encoder: word -> coding strand -> template */
  const wordIn = h('input', { class: 'in mono', placeholder: 'a word, e.g. TOTAL', maxlength: 14, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Word to encode' }), encOut = h('div', { class: 'term', 'aria-live': 'polite' }, 'The coding strand and the template strand will show here.');
  const encode = () => {
    const w = wordIn.value.toUpperCase().replace(/[^A-Z]/g, ''); if (!w) { encOut.textContent = 'Type a word first.'; return; }
    const bad = Array.from(w).filter((l) => !CODE[l]);
    if (bad.length) { encOut.textContent = `The key has no codon for: ${[...new Set(bad)].join(' ')}. Pick a word that only uses letters from the key.`; return; }
    const cod = [...Array.from(w).map((l) => CODE[l]), STOP];
    encOut.replaceChildren(h('div', {}, `Letters → codons: ${Array.from(w).map((l, i) => `${l}=${cod[i]}`).join('  ')}  STOP=${STOP}`), h('div', { class: 'ok' }, `Coding strand   5′ – ${cod.join(' ')} – 3′`), h('div', { class: 'c-hl' }, `Template strand 3′ – ${cod.map(complement).join(' ')} – 5′`));
  };
  wordIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); encode(); } });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const l = load(); if (l) say(`Loaded ${l.length} bases, written ${dirName(st.dir)}: ${l}`); } });

  const key = h('div', { class: 'ckey', role: 'table', 'aria-label': 'Code key' }, Object.entries(CODE).map(([l, c]) => h('div', { class: 'ck', role: 'row' }, h('b', {}, l), h('span', {}, c))), h('div', { class: 'ck stop' }, h('b', {}, 'STOP'), h('span', {}, STOP)));
  return h('div', { class: 'wd dna' },
    h('details', { class: 'help', open: true }, h('summary', {}, 'Code key and rules'), h('div', {},
      h('p', {}, 'DNA is written with four letters: A, T, C and G. Three letters in a row make a ', h('b', {}, 'codon'), ', and each codon is one letter of the alphabet. The key below tells you which letter. Every word you decode is a math word.'),
      h('p', {}, 'Letters also have partners: ', h('b', {}, 'A goes with T'), ', and ', h('b', {}, 'C goes with G'), '. You only need partners for template strands.'),
      key,
      h('p', { class: 'cap', style: 'margin-top:1rem' }, '▸ What to do'),
      h('ol', { class: 'rules' }, ['If you are given a template strand, swap every letter for its partner (A↔T, C↔G). If it is already a coding strand, skip this step.', 'Make sure the letters are in groups of three. Each group is a codon.', 'Look up each codon in the key to get its letter.', 'Stop when you reach TAA. It means STOP and it is not a letter.'].map((t) => h('li', {}, t))),
      h('p', { class: 'mute', style: 'margin-top:.7rem' }, 'Example: ATG  GAC  TAA  →  M, O, STOP  →  the word MO.'))),
    h('details', { class: 'help' }, h('summary', {}, 'Lab bench (optional helper)'), h('div', { class: 'bench' },
      h('p', { class: 'mute' }, 'The bench does one step at a time, so you still decide which steps a puzzle needs, and in what order.'),
      h('div', { class: 'bench-in' }, inp, sel), steps, log,
      h('p', { class: 'cap', style: 'margin-top:1rem' }, '▸ Encoder (for building your own message)'),
      h('div', { class: 'bench-in' }, wordIn, btn('Encode', encode)), encOut)));
};

/* =====================================================================
   LOGIC: Truth Gates
   Three deduction puzzles. The widget only SHOWS whether each statement holds for the player's current guess;
   the code it builds is checked by the server.
   ===================================================================== */
W.logic = ({ h, sfx, setAnswer, task }) => {
  const sid = 'logic:' + task.id;
  const S = Object.assign({ g1: '', g2: {}, g3: ['R', 'G', 'B', 'Y'], g3moved: false }, store.get(sid, {}));
  const save = () => store.set(sid, S);
  const mark = (ok) => h('span', { class: ok ? 'ok' : 'bad', 'aria-label': ok ? 'true' : 'false' }, ok ? '✔ true' : '✖ false');

  /* Gate 1: four doors, exactly one sign is true */
  const DOORS = ['A', 'B', 'C', 'D'];
  const SIGN = {
    A: ['“The exit is behind B or C.”', (e) => e === 'B' || e === 'C'],
    B: ['“The exit is behind A or D.”', (e) => e === 'A' || e === 'D'],
    C: ['“The exit is behind A.”', (e) => e === 'A'],
    D: ['“The exit is not behind D.”', (e) => e !== 'D'],
  };
  const gate1 = h('div', { class: 'gate' });
  const draw1 = () => {
    const e = S.g1, n = e ? DOORS.filter((d) => SIGN[d][1](e)).length : 0;
    gate1.replaceChildren(
      h('p', { class: 'gq' }, 'Four doors. The exit is behind exactly one. ', h('b', {}, 'Exactly one of the four signs is true'), ' and the other three are false. Which door hides the exit?'),
      h('div', { class: 'signs' }, DOORS.map((d) => h('div', { class: 'sign' }, h('b', {}, 'Door ' + d), h('span', {}, SIGN[d][0]), e ? mark(SIGN[d][1](e)) : h('span', { class: 'mute' }, '–')))),
      h('div', { class: 'pick' }, h('span', { class: 'mute' }, 'Test: the exit is behind'), DOORS.map((d) => h('button', { type: 'button', class: 'chipbtn' + (e === d ? ' on' : ''), 'aria-pressed': e === d, onclick: () => { S.g1 = d; save(); sfx.ok(); draw1(); sum(); } }, d))),
      e ? h('p', { class: n === 1 ? 'ok' : 'mute' }, `With the exit behind ${e}, ${n} sign${n === 1 ? ' is' : 's are'} true.${n === 1 ? ' That fits the rule.' : ' The rule needs exactly 1.'}`) : null);
  };

  /* Gate 2: four guards, knights always tell the truth, knaves always lie */
  const G = ['P', 'Q', 'R', 'S'];
  const SAY = {
    P: ['“Q and S are both knights.”', (k) => k.Q && k.S],
    Q: ['“P is a knight.”', (k) => k.P],
    R: ['“P and S are different kinds.”', (k) => k.P !== k.S],
    S: ['“At least one of P and Q is a knave.”', (k) => !k.P || !k.Q],
  };
  const gate2 = h('div', { class: 'gate' });
  const draw2 = () => {
    const all = G.every((g) => g in S.g2), K = S.g2;
    gate2.replaceChildren(
      h('p', { class: 'gq' }, 'Four guards. ', h('b', {}, 'Knights always tell the truth. Knaves always lie.'), ' Decide who is who. The code is the guards who are knights, in alphabetical order.'),
      h('div', { class: 'signs' }, G.map((g) => {
        const set = g in K, truth = all ? SAY[g][1](K) : null, consistent = all ? truth === K[g] : null;
        return h('div', { class: 'sign guard' }, h('b', {}, 'Guard ' + g), h('span', {}, SAY[g][0]),
          h('div', { class: 'tog' }, ['knight', 'knave'].map((r) => h('button', { type: 'button', class: 'chipbtn' + (set && (K[g] ? 'knight' : 'knave') === r ? ' on' : ''), 'aria-pressed': set && (K[g] ? 'knight' : 'knave') === r, onclick: () => { K[g] = r === 'knight'; save(); sfx.ok(); draw2(); sum(); } }, r))),
          all ? h('span', { class: consistent ? 'ok' : 'bad' }, consistent ? '✔ fits' : (K[g] ? '✖ a knight said something false' : '✖ a knave said something true')) : null);
      })));
  };

  /* Gate 3: put four lights in order, using the clues */
  const COL = { R: ['Red', '#ff3b4a'], G: ['Green', '#5dffa0'], B: ['Blue', '#4d8bff'], Y: ['Yellow', '#ffc04d'] };
  const pos = (o, c) => o.indexOf(c) + 1;
  const CLUES = [
    ['Red is somewhere to the left of Blue.', (o) => pos(o, 'R') < pos(o, 'B')],
    ['Green is not next to Red.', (o) => Math.abs(pos(o, 'G') - pos(o, 'R')) !== 1],
    ['Yellow is at one of the two ends.', (o) => pos(o, 'Y') === 1 || pos(o, 'Y') === 4],
    ['Blue is not in the last spot.', (o) => pos(o, 'B') !== 4],
    ['Green is somewhere to the right of Yellow.', (o) => pos(o, 'G') > pos(o, 'Y')],
  ];
  const gate3 = h('div', { class: 'gate' });
  const draw3 = () => {
    const o = S.g3, move = (i, d) => { const j = i + d; if (j < 0 || j > 3) return; [o[i], o[j]] = [o[j], o[i]]; S.g3moved = true; save(); sfx.ok(); draw3(); sum(); };
    gate3.replaceChildren(
      h('p', { class: 'gq' }, 'Four lights sit in four spots, left to right. Use the clues to put them in order. The code is the colors’ first letters, left to right.'),
      h('div', { class: 'lights' }, o.map((c, i) => h('div', { class: 'light', style: `--lc:${COL[c][1]}` }, h('i', {}), h('b', {}, COL[c][0]), h('div', { class: 'mv' }, h('button', { type: 'button', 'aria-label': `Move ${COL[c][0]} left`, disabled: i === 0, onclick: () => move(i, -1) }, '◀'), h('button', { type: 'button', 'aria-label': `Move ${COL[c][0]} right`, disabled: i === 3, onclick: () => move(i, 1) }, '▶')), h('small', { class: 'mute' }, 'spot ' + (i + 1))))),
      h('ul', { class: 'clues' }, CLUES.map(([t, f]) => h('li', { class: f(o) ? 'ok' : 'bad' }, (f(o) ? '✔ ' : '✖ ') + t))));
  };

  /* Put the three parts together */
  const out = h('div', { class: 'lock' });
  const code = () => (S.g1 && G.every((g) => g in S.g2) ? `${S.g1}-${G.filter((g) => S.g2[g]).join('') || 'NONE'}-${S.g3.join('')}` : '');
  function sum() {
    const c = code();
    out.replaceChildren(h('p', { class: 'cap' }, '▸ Your code so far'), h('div', { class: 'term codeline' }, c || 'Finish gate 1 and gate 2 to build the code (gate 3 starts in an order you can change).'),
      h('button', { class: 'btn alt sm', type: 'button', disabled: !c, onclick: () => { setAnswer(c); sfx.ok(); } }, 'Put this code in the answer box'));
  }
  const gate = (n, name, body) => h('section', { class: 'gate-wrap' }, h('h4', {}, h('span', {}, n), name), body);
  draw1(); draw2(); draw3(); sum();
  return h('div', { class: 'wd logic' }, gate(1, 'The Doors', gate1), gate(2, 'The Guards', gate2), gate(3, 'The Lights', gate3), out);
};

/* =====================================================================
   FUN: Echo (a memory game against the AI)
   Watch the pads flash, then repeat them. The AI "cheats a little": a mistake just replays the round.
   ===================================================================== */
W.echo = ({ h, sfx, beep, setAnswer, task }) => {
  const SEQ = ['B', 'Y', 'R', 'G', 'R', 'B', 'Y', 'G'], PADS = { R: ['Red', 392], G: ['Green', 330], B: ['Blue', 262], Y: ['Yellow', 523] };
  const KEYS = { r: 'R', g: 'G', b: 'B', y: 'Y', 1: 'R', 2: 'G', 3: 'B', 4: 'Y' };
  const sid = 'echo:' + task.id;
  const st = { round: 0, input: 0, mode: 'idle', slips: 0, won: !!store.get(sid, false), gen: 0 }; /* gen cancels an old replay */
  const msg = h('p', { class: 'echo-msg', role: 'status', 'aria-live': 'polite' }), dots = h('div', { class: 'dots', 'aria-hidden': 'true' });
  const pads = {}; const grid = h('div', { class: 'pads', role: 'group', 'aria-label': 'Echo pads' }, Object.keys(PADS).map((k) => (pads[k] = h('button', { type: 'button', class: 'pad p-' + k, disabled: true, 'aria-label': PADS[k][0] + ' pad', onclick: () => press(k) }, h('span', {}, k)))));
  const go = h('button', { class: 'btn', type: 'button' }, 'Start the game'), result = h('div', { class: 'echo-win', hidden: true });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = h('div', { class: 'wd echo' }, h('div', { class: 'echo-top' }, dots, msg), grid, h('div', { class: 'echo-bar' }, go, h('span', { class: 'mute' }, 'Tip: you can also press R, G, B, Y or 1–4 on the keyboard.')), result);
  const flash = (k, ms = 380) => { pads[k].classList.add('lit'); beep([PADS[k][1]], ms / 1000, 'triangle'); setTimeout(() => pads[k].classList.remove('lit'), ms); };
  const drawDots = () => dots.replaceChildren(...SEQ.map((_, i) => h('i', { class: i < st.round ? 'done' : i === st.round && st.mode !== 'idle' ? 'now' : '' })));
  const lock = (on) => Object.values(pads).forEach((p) => { p.disabled = on; });
  async function play() {
    const g = ++st.gen; st.mode = 'show'; st.input = 0; lock(true); drawDots(); go.disabled = true;
    msg.textContent = `Round ${st.round + 1} of ${SEQ.length}. Watch…`; await sleep(700);
    const speed = Math.max(230, 520 - st.round * 35);
    for (let i = 0; i <= st.round; i++) { if (g !== st.gen || !root.isConnected) return; flash(SEQ[i], speed - 60); await sleep(speed + 160); }
    if (g !== st.gen || !root.isConnected) return;
    st.mode = 'input'; lock(false); msg.textContent = `Your turn: repeat ${st.round + 1} flash${st.round ? 'es' : ''}.`; pads.R.focus({ preventScroll: true });
  }
  function press(k) {
    if (st.mode !== 'input') return; flash(k, 220);
    if (k !== SEQ[st.input]) {
      st.slips++; st.mode = 'wait'; lock(true); sfx.bad(); msg.textContent = `Wrong pad (${st.slips} slip${st.slips > 1 ? 's' : ''}). The AI cheats a little and replays the round…`;
      setTimeout(() => { if (root.isConnected) play(); }, 1400); return;
    }
    st.input++; if (st.input <= st.round) return; /* more flashes to repeat this round */
    st.round++; if (st.round >= SEQ.length) return win();
    st.mode = 'wait'; lock(true); drawDots(); msg.textContent = 'Good. It speeds up…'; sfx.ok(); setTimeout(() => { if (root.isConnected) play(); }, 900);
  }
  function win() {
    st.mode = 'idle'; st.won = true; store.set(sid, true); lock(true); drawDots(); sfx.win(); go.disabled = false; go.textContent = 'Play again';
    const c = SEQ.join(''); msg.textContent = 'You beat it. It lets out something like a laugh.'; setAnswer(c);
    result.hidden = false; result.replaceChildren(h('p', { class: 'cap' }, '▸ Winner’s code (already in the answer box)'), h('div', { class: 'term codeline' }, c), h('p', { class: 'mute' }, `Slips: ${st.slips}. Press Submit to let the AI lose.`));
  }
  go.addEventListener('click', () => { st.round = 0; st.slips = 0; result.hidden = true; play(); });
  const onKey = (e) => { if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; } if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const k = KEYS[e.key.toLowerCase()]; if (k) { e.preventDefault(); press(k); } };
  document.addEventListener('keydown', onKey);
  msg.textContent = st.won ? 'You have beaten it before. Play again to see the code.' : 'The AI has never played. It will go first. Repeat the flashes, one more each round.'; drawDots();
  return root;
};

/* =====================================================================
   MATH: Growth Lab. Drag two sliders (start height, growth per day) until the line fits the sprout's measurements.
   ===================================================================== */
W.grow = ({ h, sfx, task }) => {
  const sid = 'grow:' + task.id;
  const S = Object.assign({ m: 1, b: 0 }, store.get(sid, {}));
  const DATA = [[0, 4], [2, 10], [4, 16], [6, 22]]; /* day, height in cm */
  const X0 = 44, Y0 = 266, SX = 50, SY = 6; /* pixel origin and cm-to-pixel scales */
  const px = (x) => X0 + x * SX, py = (y) => Y0 - y * SY;
  const plot = h('div', { class: 'grow-plot', role: 'img', 'aria-label': 'Graph of the sprout measurements and your line' });
  const say = h('p', { class: 'mute', 'aria-live': 'polite' }), eq = h('div', { class: 'term codeline' });
  const mOut = h('b', {}), bOut = h('b', {});
  let wasPerfect = false;
  const draw = () => {
    const m = S.m, b = S.b, miss = DATA.reduce((t, [x, y]) => t + Math.abs(m * x + b - y), 0), perfect = miss === 0;
    let g = '';
    for (let x = 0; x <= 10; x += 2) g += `<line x1="${px(x)}" y1="${py(0)}" x2="${px(x)}" y2="${py(40)}" stroke="#ffffff" stroke-opacity=".08"/><text x="${px(x)}" y="${py(0) + 18}" fill="#9aa6ad" font-size="12" text-anchor="middle">${x}</text>`;
    for (let y = 0; y <= 40; y += 10) g += `<line x1="${px(0)}" y1="${py(y)}" x2="${px(10)}" y2="${py(y)}" stroke="#ffffff" stroke-opacity=".08"/><text x="${px(0) - 8}" y="${py(y) + 4}" fill="#9aa6ad" font-size="12" text-anchor="end">${y}</text>`;
    const yEnd = Math.min(40, m * 10 + b), xEnd = m ? Math.min(10, (yEnd - b) / m) : 10;
    g += `<line x1="${px(0)}" y1="${py(b)}" x2="${px(xEnd)}" y2="${py(m * xEnd + b)}" stroke="${perfect ? '#5dffa0' : '#5fd8ee'}" stroke-width="3"/>`;
    g += DATA.map(([x, y]) => `<circle cx="${px(x)}" cy="${py(y)}" r="6" fill="#ffc04d"/>`).join('');
    g += `<text x="${px(5)}" y="${py(0) + 38}" fill="#9aa6ad" font-size="12" text-anchor="middle">day</text><text x="12" y="${py(20)}" fill="#9aa6ad" font-size="12" text-anchor="middle" transform="rotate(-90 12 ${py(20)})">height (cm)</text>`;
    plot.innerHTML = `<svg viewBox="0 0 560 310" xmlns="http://www.w3.org/2000/svg">${g}</svg>`;
    mOut.textContent = m; bOut.textContent = b;
    eq.textContent = `height = ${m} × day + ${b}`;
    say.className = perfect ? 'ok' : 'mute';
    say.textContent = perfect
      ? '✔ The line passes through every measurement. This is the rule that fits. Now answer the questions below.'
      : `Your line misses the measurements by ${miss} cm in total. Slide until the amber dots sit on the line.`;
    if (perfect && !wasPerfect) sfx.ok(); wasPerfect = perfect;
  };
  const slider = (label, key, max, out) => h('div', { class: 'sl' }, h('label', {}, label), h('input', { type: 'range', min: 0, max, step: 1, value: S[key], 'aria-label': label, oninput: (e) => { S[key] = +e.target.value; store.set(sid, S); draw(); } }), out);
  draw();
  return h('div', { class: 'wd grow' },
    h('p', { class: 'cap' }, '▸ Growth Lab: the amber dots are the sprout’s real measurements'), plot,
    h('div', { class: 'sliders' }, slider('Growth per day (cm)', 'm', 6, mOut), slider('Starting height (cm)', 'b', 12, bOut)),
    eq, say);
};

/* =====================================================================
   MATH: Seed Vault. Four dials. Each one is an equation, and the dial is right when both sides balance.
   ===================================================================== */
W.vault = ({ h, sfx, setAnswer, task }) => {
  const sid = 'vault:' + task.id;
  const S = Object.assign({ v: [0, 0, 0, 0] }, store.get(sid, {}));
  const D = [
    { eq: 'x + 7 = 15', left: (x) => `${x} + 7`, f: (x) => x + 7, rhs: 15 },
    { eq: '3 × x = 27', left: (x) => `3 × ${x}`, f: (x) => 3 * x, rhs: 27 },
    { eq: '2 × x + 4 = 18', left: (x) => `2 × ${x} + 4`, f: (x) => 2 * x + 4, rhs: 18 },
    { eq: 'x ÷ 2 − 1 = 5', left: (x) => `${x} ÷ 2 − 1`, f: (x) => x / 2 - 1, rhs: 5 },
  ];
  const wrap = h('div', { class: 'dials' }), foot = h('p', { class: 'mute', 'aria-live': 'polite' });
  const draw = () => {
    wrap.replaceChildren(...D.map((d, i) => {
      const x = S.v[i], l = d.f(x), ok = l === d.rhs;
      const step = (n) => () => { S.v[i] = Math.max(0, Math.min(30, x + n)); store.set(sid, S); sfx.ok(); draw(); };
      return h('div', { class: 'dial' + (ok ? ' okd' : '') },
        h('b', { class: 'cap' }, `Dial ${i + 1}`), h('div', { class: 'eq' }, d.eq),
        h('div', { class: 'val' }, h('button', { type: 'button', class: 'chipbtn', 'aria-label': `Dial ${i + 1} down`, onclick: step(-1) }, '−'), h('b', {}, String(x)), h('button', { type: 'button', class: 'chipbtn', 'aria-label': `Dial ${i + 1} up`, onclick: step(1) }, '+')),
        h('p', { class: ok ? 'ok' : 'mute' }, `Check: ${d.left(x)} = ${l}`, ok ? ' ✔ balanced' : ` ✖ needs to be ${d.rhs}`));
    }));
    const all = D.every((d, i) => d.f(S.v[i]) === d.rhs);
    foot.className = all ? 'ok' : 'mute';
    foot.textContent = all ? '✔ All four dials balance. The vault code is ready.' : 'Set each dial so that the check line balances. Checking your answer by putting it back into the equation is how mathematicians catch mistakes.';
  };
  draw();
  return h('div', { class: 'wd vault' }, h('p', { class: 'cap' }, '▸ Seed Vault: four dials, four equations'), wrap, foot,
    h('button', { type: 'button', class: 'btn alt sm', onclick: () => { setAnswer(S.v.join('-')); sfx.ok(); } }, 'Put this code in the answer box'));
};

/* =====================================================================
   LOGIC 1: The Floor Plan. Place six rooms on a 2 × 3 map. Each worker note shows live whether the map agrees with it.
   ===================================================================== */
W.floorplan = ({ h, sfx, setAnswer, task }) => {
  const sid = 'floor:' + task.id, ROOMS = { A: 'Archive', C: 'Control Room', G: 'Generator', L: 'Lab', S: 'Server', V: 'Vault' };
  const S = Object.assign({ cells: ['', '', '', '', '', ''], pick: '' }, store.get(sid, {}));
  if (!Array.isArray(S.cells) || S.cells.length !== 6) S.cells = ['', '', '', '', '', ''];
  const rc = (i) => [Math.floor(i / 3), i % 3], touch = (i, j) => { const [a, b] = rc(i), [c, d] = rc(j); return Math.abs(a - c) + Math.abs(b - d) === 1; };
  const corner = (i) => [0, 2, 3, 5].includes(i);
  const NOTES = [
    ['The Control Room was in the middle of the top row.', 'C', (p) => p.C === 1],
    ['The Archive was in one of the four corners.', 'A', (p) => corner(p.A)],
    ['The Server shared a wall with the Generator.', 'SG', (p) => touch(p.S, p.G)],
    ['From the Lab, the stairs went straight down into the Vault.', 'LV', (p) => p.V === p.L + 3],
    ['The Vault and the Generator never shared a wall.', 'VG', (p) => !touch(p.V, p.G)],
    ['The Lab was on the right-hand edge of the map.', 'L', (p) => p.L % 3 === 2],
  ];
  const board = h('div', { class: 'fp-map', role: 'grid', 'aria-label': 'Map, two rows of three' }), tray = h('div', { class: 'fp-tray' });
  const notes = h('ul', { class: 'notes' }), out = h('div', { class: 'lock' });
  const save = () => store.set(sid, S);
  function tap(i) {
    if (S.pick) { const old = S.cells[i]; S.cells[i] = S.pick; S.pick = old || ''; sfx.ok(); }
    else if (S.cells[i]) { S.pick = S.cells[i]; S.cells[i] = ''; }
    save(); draw();
  }
  function draw() {
    const p = {}; S.cells.forEach((r, i) => { if (r) p[r] = i; });
    const left = Object.keys(ROOMS).filter((r) => !S.cells.includes(r));
    tray.replaceChildren(h('span', { class: 'mute' }, left.length ? (S.pick ? `Now tap a spot for the ${ROOMS[S.pick]}.` : 'Tap a room:') : 'Every room is on the map.'),
      ...left.map((r) => h('button', { type: 'button', class: 'chipbtn' + (S.pick === r ? ' on' : ''), 'aria-pressed': S.pick === r, onclick: () => { S.pick = S.pick === r ? '' : r; save(); draw(); } }, ROOMS[r])));
    board.replaceChildren(...S.cells.map((r, i) => h('button', { type: 'button', class: 'fp-cell' + (r ? ' full' : '') + (S.pick && !r ? ' open' : ''), 'aria-label': `${i < 3 ? 'Top' : 'Bottom'} row, ${['left', 'middle', 'right'][i % 3]}: ${r ? ROOMS[r] : 'empty'}`, onclick: () => tap(i) },
      r ? [h('b', {}, r), h('span', {}, ROOMS[r])] : h('span', { class: 'mute' }, S.pick ? 'Place here' : 'Unknown'))));
    let agree = 0;
    notes.replaceChildren(...NOTES.map(([t, need, f], n) => {
      const ready = Array.from(need).every((r) => r in p), ok = ready && f(p); if (ok) agree++;
      return h('li', { class: 'note' + (ready ? (ok ? ' yes' : ' no') : '') }, h('small', {}, 'Note ' + (n + 1)), h('span', {}, t), h('em', {}, ready ? (ok ? '✔ agrees' : '✖ broken') : '· waiting'));
    }));
    const full = S.cells.every(Boolean), code = full ? S.cells.join('') : '';
    out.replaceChildren(h('p', { class: full && agree === 6 ? 'ok' : 'mute' }, full ? (agree === 6 ? '✔ Every note agrees. The map is whole.' : `${agree} of 6 notes agree. Keep moving rooms.`) : 'Place all six rooms to read the map.'),
      h('div', { class: 'bar' }, h('button', { class: 'btn alt sm', type: 'button', disabled: !full, onclick: () => { setAnswer(code); sfx.ok(); } }, 'Put this map in the answer box'),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { S.cells = ['', '', '', '', '', '']; S.pick = ''; save(); draw(); } }, 'Clear the map')));
  }
  draw();
  return h('div', { class: 'wd fp' }, h('p', { class: 'cap' }, '▸ The worn map'), tray, board, h('p', { class: 'cap' }, '▸ Worker notes'), notes, out);
};

/* =====================================================================
   LOGIC 2: Who Held Which Key. A classic logic grid. One tap = ✖, two taps = ●.
   A ● crosses out the rest of its row and column. Once every worker has one shift and one card, the notes are checked.
   ===================================================================== */
W.keygrid = ({ h, sfx, setAnswer, task }) => {
  const sid = 'keys:' + task.id;
  const WK = [['M', 'Mara'], ['T', 'Theo'], ['I', 'Ines']], SH = [['m', 'Morning'], ['a', 'Afternoon'], ['n', 'Night']], CD = [['G', 'Gray'], ['B', 'Blue'], ['W', 'White']];
  const S = Object.assign({ ws: {}, wc: {}, cs: {} }, store.get(sid, {}));
  const ORD = { m: 0, a: 1, n: 2 };
  const NOTES = [
    ['The blue card only ever opened the night doors.', (sh, cd) => WK.every(([w]) => cd[w] !== 'B' || sh[w] === 'n')],
    ['Mara never took the night shift. She hated the dark.', (sh) => sh.M !== 'n'],
    ['Mara never once touched the gray card.', (sh, cd) => cd.M !== 'G'],
    ['Theo always clocked out before Ines clocked in.', (sh) => ORD[sh.T] < ORD[sh.I]],
    ['Nobody used the gray card in the afternoon.', (sh, cd) => WK.every(([w]) => cd[w] !== 'G' || sh[w] !== 'a')],
  ];
  const wrap = h('div', { class: 'kg' }), notes = h('ul', { class: 'notes' }), out = h('div', { class: 'lock' });
  const save = () => store.set(sid, S);
  function click(g, rows, cols, r, c) {
    const G = S[g], k = r + c, v = G[k] || '', nx = v === '' ? 'x' : v === 'x' ? 'o' : '';
    if (nx) G[k] = nx; else delete G[k];
    if (nx === 'o') { rows.forEach(([rr]) => { if (rr !== r && !G[rr + c]) G[rr + c] = 'x'; }); cols.forEach(([cc]) => { if (cc !== c && !G[r + cc]) G[r + cc] = 'x'; }); sfx.ok(); }
    save(); draw();
  }
  const grid = (g, title, rows, cols) => h('div', { class: 'kg-box' }, h('p', { class: 'cap' }, title),
    h('table', { class: 'kg-t' }, h('thead', {}, h('tr', {}, h('th', {}), cols.map(([, n]) => h('th', { scope: 'col' }, n)))),
      h('tbody', {}, rows.map(([r, rn]) => h('tr', {}, h('th', { scope: 'row' }, rn), cols.map(([c, cn]) => {
        const v = S[g][r + c] || '';
        return h('td', {}, h('button', { type: 'button', class: 'kg-c ' + v, 'aria-label': `${rn} and ${cn}: ${v === 'o' ? 'yes' : v === 'x' ? 'no' : 'unknown'}`, onclick: () => click(g, rows, cols, r, c) }, v === 'o' ? '●' : v === 'x' ? '✖' : ''));
      }))))));
  const pick = (G, cols) => { const m = {}; for (const [w] of WK) { const hit = cols.filter(([c]) => G[w + c] === 'o'); if (hit.length !== 1) return null; m[w] = hit[0][0]; } return new Set(Object.values(m)).size === 3 ? m : null; };
  function draw() {
    wrap.replaceChildren(grid('ws', 'Workers and shifts', WK, SH), grid('wc', 'Workers and cards', WK, CD), grid('cs', 'Cards and shifts (scratch)', CD, SH));
    const sh = pick(S.ws, SH), cd = pick(S.wc, CD), done = sh && cd;
    let agree = 0;
    notes.replaceChildren(...NOTES.map(([t, f], n) => { const ok = done && f(sh, cd); if (ok) agree++; return h('li', { class: 'note' + (done ? (ok ? ' yes' : ' no') : '') }, h('small', {}, 'Staff log ' + (n + 1)), h('span', {}, t), h('em', {}, done ? (ok ? '✔ agrees' : '✖ broken') : '· waiting')); }));
    const code = done ? SH.map(([s]) => WK.find(([w]) => sh[w] === s)[0]).join('') + '-' + SH.map(([s]) => cd[WK.find(([w]) => sh[w] === s)[0]]).join('') : '';
    out.replaceChildren(h('p', { class: done && agree === 5 ? 'ok' : 'mute' }, done ? (agree === 5 ? '✔ Every note agrees.' : `${agree} of 5 notes agree with your grid.`) : 'Give every worker exactly one ● for a shift and one ● for a card.'),
      h('div', { class: 'term codeline' }, code || '—'),
      h('div', { class: 'bar' }, h('button', { class: 'btn alt sm', type: 'button', disabled: !code, onclick: () => { setAnswer(code); sfx.ok(); } }, 'Put this code in the answer box'),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { S.ws = {}; S.wc = {}; S.cs = {}; save(); draw(); } }, 'Clear the grid')));
  }
  draw();
  return h('div', { class: 'wd keys' }, h('p', { class: 'cap' }, '▸ Staff log notes'), notes, wrap, out);
};

/* =====================================================================
   LOGIC 3: The Patrol Route. Walk the facility one minute at a time. Cameras watch some rooms at set minutes.
   The widget refuses a move into a watched room, and only fills the answer for a fastest route that stops at J.
   ===================================================================== */
W.patrol = ({ h, sfx, setAnswer, task }) => {
  const sid = 'patrol:' + task.id, CELLS = 'ABCDEFGHIJKL', SEALED = ['AE', 'GK'], CAM = { F: [2, 3], B: [3] }, BEST = 7;
  const S = Object.assign({ path: ['A'], caught: 0 }, store.get(sid, {}));
  if (!Array.isArray(S.path) || !S.path.length || S.path[0] !== 'A') S.path = ['A'];
  const save = () => store.set(sid, S), pos = (c) => [Math.floor(CELLS.indexOf(c) / 4), CELLS.indexOf(c) % 4];
  const nb = (c) => Array.from(CELLS).filter((d) => { const [a, b] = pos(c), [x, y] = pos(d); return Math.abs(a - x) + Math.abs(b - y) === 1 && !SEALED.includes([c, d].sort().join('')); });
  const watched = (c, m) => (CAM[c] || []).includes(m);
  const minute = () => S.path.length - 1, here = () => S.path[S.path.length - 1], done = () => here() === 'L' && S.path.includes('J');
  const map = h('div', { class: 'pt-map', role: 'group', 'aria-label': 'Facility map' }), info = h('div', { class: 'pt-info' }), msg = h('p', { class: 'mute', role: 'status', 'aria-live': 'polite' });
  function move(d) {
    if (done()) return;
    const m = minute() + 1;
    if (watched(d, m)) { S.caught++; save(); sfx.bad(); msg.className = 'bad'; msg.textContent = `Caught! The camera in ${d} is watching at minute ${m}. The AI lets you step back. Try another way.`; draw(); return; }
    S.path.push(d); save(); sfx.ok();
    if (d === 'L' && !S.path.includes('J')) { msg.className = 'bad'; msg.textContent = 'The exit stays locked. You never stopped at J, the override terminal.'; }
    else if (done() && minute() === BEST) { msg.className = 'ok'; msg.textContent = `✔ Out in ${BEST} minutes, unseen, by way of the override. That is the fastest route. It is in the answer box.`; setAnswer(S.path.join('')); sfx.win(); }
    else if (done()) { msg.className = 'bad'; msg.textContent = `You got out in ${minute()} minutes. The patrol log shows a route that takes only ${BEST}. Undo or start over to find it.`; }
    else { msg.className = 'mute'; msg.textContent = d === here() && S.path[S.path.length - 2] === d ? `You wait in ${d}. Minute ${m}.` : `Minute ${m}: you are in ${d}.`; }
    draw();
  }
  function draw() {
    const c = here(), m = minute(), next = done() ? [] : nb(c);
    map.replaceChildren(...Array.from(CELLS).map((r) => {
      const cam = CAM[r], cls = ['pt-cell'];
      if (r === c) cls.push('here'); else if (next.includes(r)) cls.push('reach');
      if (S.path.includes(r)) cls.push('been'); if (watched(r, m)) cls.push('watch'); else if (watched(r, m + 1)) cls.push('soon');
      if (SEALED.some((p) => p[0] === r)) cls.push('seal-b'); if (SEALED.some((p) => p[1] === r)) cls.push('seal-t');
      const tag = r === 'A' ? 'Start' : r === 'J' ? 'Override' : r === 'L' ? 'Exit' : cam ? `Camera, minute${cam.length > 1 ? 's' : ''} ${cam.join(' and ')}` : '';
      return h('button', { type: 'button', class: cls.join(' '), disabled: !next.includes(r), 'aria-label': `Room ${r}${tag ? ', ' + tag : ''}${r === c ? ', you are here' : ''}`, onclick: () => move(r) }, h('b', {}, r), tag ? h('small', {}, cam ? '◉ ' + cam.join(', ') : tag) : null, r === c ? h('i', { class: 'you', 'aria-hidden': 'true' }, '●') : null);
    }));
    info.replaceChildren(h('div', { class: 'pt-clock' }, h('small', {}, 'Minute'), h('b', {}, String(m))),
      h('div', { class: 'pt-path term' }, S.path.map((r, i) => `${i}:${r}`).join('  ')),
      h('div', { class: 'bar' }, h('button', { class: 'btn alt sm', type: 'button', disabled: done(), onclick: () => move(c) }, 'Wait 1 minute'),
        h('button', { class: 'btn ghost sm', type: 'button', disabled: S.path.length < 2, onclick: () => { S.path.pop(); save(); msg.className = 'mute'; msg.textContent = `Back to minute ${minute()}.`; draw(); } }, 'Undo'),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { S.path = ['A']; save(); msg.className = 'mute'; msg.textContent = 'Back at A, minute 0.'; draw(); } }, 'Start over')));
  }
  const rules = h('ul', { class: 'notes' }, [
    'Every move into the next room takes 1 minute. Waiting where you are also takes 1 minute. You start in A at minute 0.',
    'Two doors are welded shut: between A and E, and between G and K. Red bars on the map.',
    'The camera in F watches during minutes 2 and 3. The camera in B watches during minute 3.',
    'Stand in a room while its camera is watching and you are caught. Rooms about to be watched glow faintly.',
    'Stop at J, the override terminal, before you leave through L.',
  ].map((t, n) => h('li', { class: 'note' }, h('small', {}, 'Patrol note ' + (n + 1)), h('span', {}, t))));
  draw();
  msg.textContent = 'Tap a glowing room next to you to move there.';
  return h('div', { class: 'wd patrol' }, h('p', { class: 'cap' }, '▸ Patrol notes'), rules, map, info, msg);
};

/* =====================================================================
   FUN 1: Glitch Smash. Hit 15 glitches in 30 seconds, leave the green data bits alone.
   Every lost round, the AI "cheats" and lets the glitches stay out longer.
   ===================================================================== */
W.smash = ({ h, sfx, beep, setAnswer, task }) => {
  const sid = 'smash:' + task.id, GOAL = 15, TIME = 30, CODE = 'SQUASHED';
  const st = { on: false, hits: 0, left: TIME, cell: -1, kind: '', gen: 0, ease: 1, timers: [] };
  const holes = [], board = h('div', { class: 'sm-board', role: 'group', 'aria-label': 'Glitch Smash board' });
  for (let i = 0; i < 9; i++) holes.push(board.appendChild(h('button', { type: 'button', class: 'sm-hole', 'aria-label': 'Hole ' + (i + 1), onclick: () => hit(i) }, h('span', {}))));
  const score = h('b', {}), clock = h('b', {}), bar = h('i', {}), msg = h('p', { class: 'echo-msg', role: 'status', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn', type: 'button' }, 'Start'), result = h('div', { class: 'echo-win', hidden: true });
  const root = h('div', { class: 'wd echo smash' }, h('div', { class: 'sm-hud' }, h('span', {}, 'Smashed ', score, ` / ${GOAL}`), h('span', { class: 'sm-bar' }, bar), h('span', {}, clock, ' s')), board, msg, h('div', { class: 'echo-bar' }, go, h('span', { class: 'mute' }, 'Keys 1–9 hit the holes, top-left to bottom-right.')), result);
  const later = (fn, ms) => { const g = st.gen; st.timers.push(setTimeout(() => { if (g === st.gen && root.isConnected) fn(); }, ms)); };
  const hud = () => { score.textContent = st.hits; clock.textContent = Math.ceil(st.left); bar.style.width = (st.left / TIME) * 100 + '%'; };
  const clear = () => { if (st.cell >= 0) holes[st.cell].className = 'sm-hole'; st.cell = -1; };
  function pop() {
    if (!st.on) return; clear();
    let i; do { i = Math.floor(Math.random() * 9); } while (i === st.last); st.last = i;
    st.cell = i; st.kind = Math.random() < 0.22 ? 'bit' : 'bug';
    holes[i].className = 'sm-hole up ' + st.kind; holes[i].firstChild.textContent = st.kind === 'bug' ? '✸' : '◆';
    const life = Math.max(560, 1150 - st.hits * 30) * st.ease;
    later(() => { clear(); later(pop, 140 + Math.random() * 260); }, life);
  }
  function hit(i) {
    if (!st.on || i !== st.cell) return;
    const k = st.kind; holes[i].className = 'sm-hole ' + (k === 'bug' ? 'smashed' : 'oops'); st.cell = -1;
    if (k === 'bug') { st.hits++; beep([880, 1320], 0.06, 'square'); } else { st.hits = Math.max(0, st.hits - 1); sfx.bad(); msg.textContent = 'That was a data bit. The AI flinches. −1'; }
    hud(); if (st.hits >= GOAL) return end(true);
    st.gen++; st.timers.forEach(clearTimeout); st.timers = []; later(pop, 220); tick();
  }
  function tick() { const t0 = performance.now(), from = st.left; const step = () => { st.left = Math.max(0, from - (performance.now() - t0) / 1000); hud(); if (st.left <= 0) end(false); else later(step, 100); }; later(step, 100); }
  function end(won) {
    st.on = false; st.gen++; st.timers.forEach(clearTimeout); st.timers = []; clear(); go.disabled = false;
    if (won) { store.set(sid, true); sfx.win(); go.textContent = 'Play again'; msg.textContent = 'Board clear. The machine stops sparking.'; setAnswer(CODE); result.hidden = false; result.replaceChildren(h('p', { class: 'cap' }, '▸ Winner’s code (already in the answer box)'), h('div', { class: 'term codeline' }, CODE), h('p', { class: 'mute' }, 'Press Submit.')); }
    else { st.ease = Math.min(1.9, st.ease + 0.2); go.textContent = 'Try again'; msg.textContent = `Time. You smashed ${st.hits}. The AI cheats a little: the glitches will stay out longer next round.`; }
  }
  go.addEventListener('click', () => { st.gen++; st.on = true; st.hits = 0; st.left = TIME; result.hidden = true; go.disabled = true; msg.textContent = 'Go!'; hud(); later(pop, 400); tick(); });
  const onKey = (e) => { if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; } if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const n = parseInt(e.key, 10); if (n >= 1 && n <= 9 && st.on) { e.preventDefault(); hit(n - 1); } };
  document.addEventListener('keydown', onKey);
  hud(); msg.textContent = store.get(sid, false) ? 'You have cleared this board before. Play again to see the code.' : 'Glitches pop out of the holes. Smash them before they hide.';
  return root;
};

/* =====================================================================
   FUN 2: Paddle. Pong against the AI, first to 5. The AI gets slower with every point you score.
   ===================================================================== */
W.paddle = ({ h, sfx, beep, setAnswer, task }) => {
  const sid = 'paddle:' + task.id, CODE = 'RALLY', WIN = 5, Wd = 640, Ht = 380, PH = 78, PW = 10, R = 7;
  const cv = h('canvas', { class: 'pd-cv', width: Wd, height: Ht, 'aria-label': 'Paddle game. Your paddle is on the left.' }), ctx = cv.getContext('2d');
  const msg = h('p', { class: 'echo-msg', role: 'status', 'aria-live': 'polite' }), go = h('button', { class: 'btn', type: 'button' }, 'Serve'), result = h('div', { class: 'echo-win', hidden: true });
  const root = h('div', { class: 'wd echo paddle' }, cv, msg, h('div', { class: 'echo-bar' }, go, h('span', { class: 'mute' }, 'Mouse, finger, ↑ ↓ or W S.')), result);
  const st = { me: Ht / 2, ai: Ht / 2, bx: Wd / 2, by: Ht / 2, vx: 0, vy: 0, sc: [0, 0], live: false, keys: {}, err: 0, raf: 0, t: 0 };
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function serve(dir) { st.bx = Wd / 2; st.by = Ht / 2; const a = (Math.random() - 0.5) * 0.9, sp = 290; st.vx = Math.cos(a) * sp * dir; st.vy = Math.sin(a) * sp; st.err = (Math.random() - 0.5) * 70; st.live = true; }
  function draw() {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, Wd, Ht);
    ctx.strokeStyle = 'rgba(232,236,239,.16)'; ctx.setLineDash([8, 12]); ctx.beginPath(); ctx.moveTo(Wd / 2, 0); ctx.lineTo(Wd / 2, Ht); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '500 44px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,122,217,.8)'; ctx.fillText(st.sc[0], Wd / 2 - 60, 56); ctx.fillStyle = 'rgba(255,59,74,.7)'; ctx.fillText(st.sc[1], Wd / 2 + 60, 56);
    ctx.fillStyle = '#ff7ad9'; ctx.fillRect(18, st.me - PH / 2, PW, PH);
    ctx.fillStyle = '#ff3b4a'; ctx.fillRect(Wd - 18 - PW, st.ai - PH / 2, PW, PH);
    if (st.live) { ctx.fillStyle = '#e8ecef'; ctx.beginPath(); ctx.arc(st.bx, st.by, R, 0, Math.PI * 2); ctx.fill(); }
  }
  const clampP = (y) => Math.max(PH / 2, Math.min(Ht - PH / 2, y));
  function bounce(py, dir) {
    const off = Math.max(-1, Math.min(1, (st.by - py) / (PH / 2))), sp = Math.min(640, Math.hypot(st.vx, st.vy) * 1.06), a = off * 1.0;
    st.vx = Math.cos(a) * sp * dir; st.vy = Math.sin(a) * sp; beep([dir > 0 ? 660 : 440], 0.05, 'square');
  }
  function point(who) {
    st.sc[who]++; st.live = false;
    if (st.sc[0] >= WIN) { store.set(sid, true); sfx.win(); msg.textContent = 'You win. The AI holds its paddle still for a long moment, then claps.'; setAnswer(CODE); go.textContent = 'Play again'; go.disabled = false; result.hidden = false; result.replaceChildren(h('p', { class: 'cap' }, '▸ Winner’s code (already in the answer box)'), h('div', { class: 'term codeline' }, CODE), h('p', { class: 'mute' }, 'Press Submit.')); return; }
    if (st.sc[1] >= WIN) { sfx.bad(); msg.textContent = 'The AI won and looks embarrassed. It quietly resets the score.'; st.sc = [0, 0]; go.textContent = 'Serve'; go.disabled = false; return; }
    if (who === 0) { sfx.ok(); msg.textContent = `Point to you. ${WIN - st.sc[0]} more. The AI gets a little slower.`; } else { beep([200], 0.15, 'sawtooth'); msg.textContent = 'Point to the AI. It looks sorry about it.'; }
    setTimeout(() => { if (root.isConnected && !st.live && st.sc[0] < WIN) serve(who === 0 ? 1 : -1); }, 900);
  }
  function frame(now) {
    if (!root.isConnected) return;
    const dt = Math.min(0.033, (now - (st.t || now)) / 1000); st.t = now;
    const k = st.keys; if (k.up) st.me = clampP(st.me - 420 * dt); if (k.down) st.me = clampP(st.me + 420 * dt);
    const aiSpeed = Math.max(120, 250 - st.sc[0] * 28), target = st.vx > 0 && st.live ? st.by + st.err : Ht / 2;
    st.ai = clampP(st.ai + Math.max(-aiSpeed * dt, Math.min(aiSpeed * dt, target - st.ai)));
    if (st.live) {
      st.bx += st.vx * dt; st.by += st.vy * dt;
      if (st.by < R) { st.by = R; st.vy = Math.abs(st.vy); } if (st.by > Ht - R) { st.by = Ht - R; st.vy = -Math.abs(st.vy); }
      if (st.vx < 0 && st.bx - R <= 18 + PW && st.bx > 18 && Math.abs(st.by - st.me) <= PH / 2 + R) { st.bx = 18 + PW + R; bounce(st.me, 1); }
      if (st.vx > 0 && st.bx + R >= Wd - 18 - PW && st.bx < Wd - 18 && Math.abs(st.by - st.ai) <= PH / 2 + R) { st.bx = Wd - 18 - PW - R; bounce(st.ai, -1); st.err = (Math.random() - 0.5) * (70 + st.sc[0] * 22); }
      if (st.bx < -R) point(1); else if (st.bx > Wd + R) point(0);
    }
    draw(); st.raf = requestAnimationFrame(frame);
  }
  const toY = (e) => { const r = cv.getBoundingClientRect(); return clampP(((e.clientY - r.top) / r.height) * Ht); };
  cv.addEventListener('pointermove', (e) => { st.me = toY(e); });
  cv.addEventListener('pointerdown', (e) => { st.me = toY(e); try { cv.setPointerCapture(e.pointerId); } catch { /* optional */ } });
  cv.style.touchAction = 'none';
  const KEY = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
  const onKey = (e) => { if (!root.isConnected) { document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKey); return; } if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const k = KEY[e.key]; if (!k) return; if (!st.live) { st.keys = {}; return; } e.preventDefault(); st.keys[k] = e.type === 'keydown'; };
  document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKey);
  go.addEventListener('click', () => { if (st.sc[0] >= WIN) st.sc = [0, 0]; result.hidden = true; go.disabled = true; msg.textContent = 'First to 5.'; serve(1); });
  msg.textContent = (store.get(sid, false) ? 'You have beaten it before. ' : '') + 'You are the pink paddle on the left. Press Serve.' + (reduce ? ' (This game needs motion to play.)' : '');
  draw(); st.raf = requestAnimationFrame(frame);
  return root;
};

/* =====================================================================
   FUN 3: The Last Game. A 3 × 3 sliding puzzle. Put the AI's message back in order.
   The board is scrambled with legal moves only, so it can always be solved.
   ===================================================================== */
W.slide = ({ h, sfx, setAnswer, task }) => {
  const sid = 'slide:' + task.id, GOAL = ['T', 'H', 'A', 'N', 'K', 'Y', 'O', 'U', ''];
  const nbrs = (i) => [i - 3, i + 3, i % 3 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1].filter((j) => j >= 0 && j < 9);
  const solved = (b) => b.every((t, i) => t === GOAL[i]);
  const scramble = () => { const b = GOAL.slice(); let e = 8, prev = -1; for (let n = 0; n < 60 || solved(b); n++) { const opts = nbrs(e).filter((j) => j !== prev), j = opts[Math.floor(Math.random() * opts.length)]; [b[e], b[j]] = [b[j], b[e]]; prev = e; e = j; } return b; };
  const S = Object.assign({ b: null, moves: 0, won: false }, store.get(sid, {}));
  if (!Array.isArray(S.b) || S.b.length !== 9 || [...S.b].sort().join() !== [...GOAL].sort().join()) { S.b = scramble(); S.moves = 0; }
  const grid = h('div', { class: 'sl-board', role: 'group', 'aria-label': 'Sliding tiles' }), msg = h('p', { class: 'echo-msg', role: 'status', 'aria-live': 'polite' }), result = h('div', { class: 'echo-win', hidden: true });
  const save = () => store.set(sid, S);
  function slide(i) {
    const e = S.b.indexOf(''); if (S.won || !nbrs(e).includes(i)) return;
    [S.b[e], S.b[i]] = [S.b[i], S.b[e]]; S.moves++; sfx.ok();
    if (solved(S.b)) { S.won = true; sfx.win(); setAnswer('THANKYOU'); }
    save(); draw();
  }
  function draw() {
    const e = S.b.indexOf('');
    grid.replaceChildren(...S.b.map((t, i) => t ? h('button', { type: 'button', class: 'sl-tile' + (t === GOAL[i] ? ' home' : '') + (nbrs(e).includes(i) ? ' can' : ''), 'aria-label': `Tile ${t}`, onclick: () => slide(i) }, t) : h('div', { class: 'sl-gap', 'aria-hidden': 'true' })));
    msg.textContent = S.won ? 'THANK YOU. The screen holds the words for a long time.' : `Moves: ${S.moves}. Tiles in the right spot glow.`;
    result.hidden = !S.won; if (S.won) result.replaceChildren(h('p', { class: 'cap' }, '▸ The message (already in the answer box)'), h('div', { class: 'term codeline' }, 'THANK YOU'), h('p', { class: 'mute' }, 'Press Submit.'));
  }
  const root = h('div', { class: 'wd echo slide' }, grid, msg, h('div', { class: 'echo-bar' }, h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { S.b = scramble(); S.moves = 0; S.won = false; save(); draw(); } }, 'Scramble again'), h('span', { class: 'mute' }, 'Arrow keys slide a tile into the gap.')), result);
  const onKey = (e) => { if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; } if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const d = { ArrowUp: 3, ArrowDown: -3, ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (d == null || !root.contains(document.activeElement)) return; e.preventDefault();
    const gap = S.b.indexOf(''), j = gap + d; if (j >= 0 && j < 9 && (Math.abs(d) === 3 || Math.floor(j / 3) === Math.floor(gap / 3))) slide(j); };
  document.addEventListener('keydown', onKey);
  draw();
  return root;
};
})();
