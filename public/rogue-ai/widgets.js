/* ROGUE AI: interactive task widgets.
   A "question" task can name a widget (task.widget). The player site draws the widget above the answer box.
   A widget only HELPS the player build an answer. The server is still the one that checks it.
   Each widget is a function: ({ h, sfx, beep, toast, task, setAnswer }) => HTMLElement.
     dna   (Science)  the codon key and a step-by-step decoding bench
     logic (Logic)    "Truth Gates": three deduction puzzles that build one code
     echo  (Fun)      an arcade memory game against the AI
     grow  (Math)     "Growth Lab": slide a line until it fits the sprout data
     vault (Math)     "Seed Vault": four dials, each one an equation that must balance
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
})();
