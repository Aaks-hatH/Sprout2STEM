/* ROGUE AI: the decoder language. Shared by the browser (the player's block editor) and the server (builds + checks ciphers).
   A program is a list of blocks. "for each character" loops over the text; inside it, `ch` is the current character and
   `i` is its position (starting at 0). Nothing reaches the new text unless the program says "add ch to output". */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RogueOps = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', LIMIT = 200000, MAXLEN = 3000;
  const mod = (n, m) => ((n % m) + m) % m;
  const flip = (w) => Array.from(w).reverse().join('');
  const flipWords = (s) => s.split(/(\s+)/).map((w) => (/^\s*$/.test(w) ? w : flip(w))).join('');
  const isLetter = (c) => /^[A-Za-z]$/.test(c);
  const rot = (c, f) => { if (!isLetter(c)) return c; const r = A[mod(f(c.toUpperCase().charCodeAt(0) - 65), 26)]; return c === c.toUpperCase() ? r : r.toLowerCase(); };
  const shiftCh = (c, n) => rot(c, (i) => i + n), mirrorCh = (c) => rot(c, (i) => 25 - i);
  const lit = (v, max) => { const s = String(v ?? ''); return s.toLowerCase() === 'space' ? ' ' : Array.from(s).slice(0, max).join(''); }; /* typing the word "space" means a space */
  const clampInt = (v, lo, hi, def) => { let n = parseInt(v, 10); if (!Number.isFinite(n)) n = def; return Math.min(hi, Math.max(lo, n)); };

  /* The conditions an "if" block can test. */
  const COND = {
    letter: 'ch is a letter', vowel: 'ch is a vowel (A E I O U)', digit: 'ch is a digit', space: 'ch is a space',
    equals: 'ch equals', even: 'position i is even', odd: 'position i is odd', multiple: 'position i is a multiple of',
  };
  const DEFS = {
    each:  { cat: 'Loops', root: true, container: true, label: 'for each character', desc: 'Loop over every character of the text. Inside the loop, ch is the current character and i is its position (the first is 0). Whatever you add to output becomes the new text.', args: [] },
    if:    { cat: 'Decisions', container: true, hasElse: true, label: 'if', desc: 'Run the blocks under "then" when the condition is true, otherwise run the blocks under "else".', args: [] },
    shift: { cat: 'Change ch', label: 'shift ch by', desc: 'Move the letter along the alphabet by N. Negative goes backwards. Digits and symbols are left alone.', args: [{ k: 'n', kind: 'int', min: -25, max: 25, def: 1 }] },
    mirror:{ cat: 'Change ch', label: 'mirror ch (A↔Z)', desc: 'A becomes Z, B becomes Y, and so on.', args: [] },
    set:   { cat: 'Change ch', label: 'set ch to', desc: 'Replace ch with this character. Type the word space to make it a space.', args: [{ k: 'v', kind: 'text', len: 5, def: 'A' }] },
    add:   { cat: 'Output', label: 'add ch to output', desc: 'Put the current ch on the end of the new text. If you forget this, the character is thrown away!', args: [] },
    addText:{ cat: 'Output', label: 'add text to output', desc: 'Put this text on the end of the new text. Type the word space for a space.', args: [{ k: 'v', kind: 'text', len: 8, def: ' ' }] },
    reverse:{ cat: 'Whole text', root: true, label: 'reverse the whole text', desc: 'Flip the entire text backwards. Goes outside the loops.', args: [] },
    reverseWords:{ cat: 'Whole text', root: true, label: 'reverse each word', desc: 'Flip every word but keep the words in order. Goes outside the loops.', args: [] },
  };
  const ORDER = Object.keys(DEFS);
  const defaultArgs = (t) => { if (t === 'if') return { k: 'even', v: '', n: 2, neg: false }; const a = {}; DEFS[t].args.forEach((x) => { a[x.k] = x.def; }); return a; };

  function test(a, ch, i) {
    let r;
    switch (a.k) {
      case 'letter': r = isLetter(ch); break;
      case 'vowel': r = /^[AEIOUaeiou]$/.test(ch); break;
      case 'digit': r = /^[0-9]$/.test(ch); break;
      case 'space': r = ch === ' '; break;
      case 'equals': r = ch === lit(a.v, 1); break;
      case 'even': r = i % 2 === 0; break;
      case 'odd': r = i % 2 === 1; break;
      case 'multiple': r = i % clampInt(a.n, 1, 50, 2) === 0; break;
      default: r = false;
    }
    return a.neg ? !r : r;
  }
  const STOP = new Error('limit');
  function exec(list, st, d) {
    if (d > 5) return;
    for (const b of list || []) {
      if (++st.s.n > LIMIT) throw STOP;
      const a = b.a || {};
      switch (b.t) {
        case 'if': { const r = test(a, st.ch, st.i); if (st.log) st.log(b, st.ch, r); exec(r ? b.c : b.e, st, d + 1); break; }
        case 'shift': st.ch = shiftCh(st.ch, clampInt(a.n, -25, 25, 0)); if (st.log) st.log(b, st.ch); break;
        case 'mirror': st.ch = mirrorCh(st.ch); if (st.log) st.log(b, st.ch); break;
        case 'set': st.ch = lit(a.v, 1); if (st.log) st.log(b, st.ch); break;
        case 'add': st.out += st.ch; if (st.log) st.log(b, st.ch); break;
        case 'addText': st.out += lit(a.v, 8); if (st.log) st.log(b, lit(a.v, 8)); break;
        default: break; /* loops and whole-text blocks only work at the top level */
      }
    }
  }
  /* Run a program on some text. Top-level blocks run in order; each loop builds a brand new text from the old one. */
  function run(prog, input) {
    let text = String(input ?? '').slice(0, MAXLEN); const s = { n: 0 };
    try {
      for (const b of prog || []) {
        if (b.t === 'each') { const st = { ch: '', i: 0, out: '', s }; Array.from(text).forEach((c, i) => { st.ch = c; st.i = i; exec(b.c, st, 0); if (st.out.length > MAXLEN * 2) throw STOP; }); text = st.out; }
        else if (b.t === 'reverse') text = flip(text);
        else if (b.t === 'reverseWords') text = flipWords(text);
      }
    } catch (e) { if (e === STOP) return '⚠ Your program ran for too long. Check your loops.'; throw e; }
    return text;
  }

  /* Same as run(), but records what happened so the page can replay it slowly. Whole-text blocks give one frame each;
     a loop gives one frame per character: { i, from, steps: [{ id, t, ch, yes }], to (what was added), out (the new text so far) }. */
  function trace(prog, input) {
    let text = String(input ?? '').slice(0, 300); const s = { n: 0 }, frames = [];
    try {
      for (const b of prog || []) {
        if (b.t === 'each') {
          const st = { ch: '', i: 0, out: '', s, log: null }, loop = b.id;
          Array.from(text).forEach((c, i) => {
            st.ch = c; st.i = i; const before = st.out.length, steps = [];
            st.log = (blk, ch, yes) => steps.push({ id: blk.id, t: blk.t, ch, yes });
            exec(b.c, st, 0);
            frames.push({ kind: 'char', loop, i, from: c, steps, to: st.out.slice(before), out: st.out });
          });
          text = st.out;
        } else if (b.t === 'reverse' || b.t === 'reverseWords') {
          const to = b.t === 'reverse' ? flip(text) : flipWords(text); frames.push({ kind: 'whole', id: b.id, t: b.t, from: text, to, out: to }); text = to;
        }
      }
    } catch (e) { if (e !== STOP) throw e; }
    return { frames, text };
  }

  /* ---------- Scramble rules (admin side). Each has a known undo, so a cipher is always solvable. ---------- */
  const RULES = {
    shift: { int: true, help: 'shift 3: move every letter forward 3' }, shiftEven: { int: true, help: 'shiftEven 4: move letters at even positions (0, 2, 4…) forward 4' },
    shiftOdd: { int: true, help: 'shiftOdd 2: move letters at odd positions (1, 3, 5…) forward 2' }, spaceTo: { char: true, help: 'spaceTo _: replace every space with a symbol' },
    mirror: { help: 'mirror: A↔Z, B↔Y…' }, reverse: { help: 'reverse: flip the whole text' }, reverseWords: { help: 'reverseWords: flip each word' },
  };
  function parseRules(text) {
    const out = [];
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trim(); if (!line) continue;
      const [name, arg] = line.split(/\s+/); let key = Object.keys(RULES).find((k) => k.toLowerCase() === name.toLowerCase()); if (name.toLowerCase() === 'atbash') key = 'mirror';
      if (!key) throw new Error(`Unknown step "${name}". Use: ${Object.keys(RULES).join(', ')}.`);
      const r = { r: key };
      if (RULES[key].int) { const n = parseInt(arg, 10); if (!Number.isFinite(n) || n < 1 || n > 25) throw new Error(`"${line}": give a number from 1 to 25.`); r.n = n; }
      if (RULES[key].char) { if (!arg || Array.from(arg).length !== 1 || /[A-Za-z\s]/.test(arg)) throw new Error(`"${line}": give one symbol that is not a letter, like spaceTo _`); r.c = arg; }
      out.push(r);
    }
    return out;
  }
  function scramble(text, rules) {
    let s = String(text ?? '');
    for (const r of rules) {
      if (r.r === 'shift') s = Array.from(s).map((c) => shiftCh(c, r.n)).join('');
      else if (r.r === 'shiftEven') s = Array.from(s).map((c, i) => (i % 2 === 0 ? shiftCh(c, r.n) : c)).join('');
      else if (r.r === 'shiftOdd') s = Array.from(s).map((c, i) => (i % 2 === 1 ? shiftCh(c, r.n) : c)).join('');
      else if (r.r === 'spaceTo') s = s.replace(/ /g, r.c);
      else if (r.r === 'mirror') s = Array.from(s).map(mirrorCh).join('');
      else if (r.r === 'reverse') s = flip(s);
      else if (r.r === 'reverseWords') s = flipWords(s);
    }
    return s;
  }
  const blk = (t, a, c, e) => ({ t, a: { ...defaultArgs(t), ...(a || {}) }, c, e });
  /* A reference decoder: undo the rules in reverse order. */
  function solution(rules) {
    return rules.slice().reverse().map((r) => {
      const pass = (...body) => blk('each', {}, [...body, blk('add')]);
      switch (r.r) {
        case 'shift': return pass(blk('shift', { n: -r.n }));
        case 'shiftEven': return pass(blk('if', { k: 'even' }, [blk('shift', { n: -r.n })], []));
        case 'shiftOdd': return pass(blk('if', { k: 'odd' }, [blk('shift', { n: -r.n })], []));
        case 'spaceTo': return pass(blk('if', { k: 'equals', v: r.c }, [blk('set', { v: 'space' })], []));
        case 'mirror': return pass(blk('mirror'));
        case 'reverse': return blk('reverse');
        default: return blk('reverseWords');
      }
    });
  }
  const condText = (a) => { const base = COND[a.k] || a.k; return (a.neg ? 'NOT ' : '') + base + (a.k === 'equals' ? ` "${lit(a.v, 1)}"` : a.k === 'multiple' ? ` ${a.n}` : ''); };
  function pretty(prog, ind = '') {
    const out = [];
    for (const b of prog || []) {
      const a = b.a || {};
      if (b.t === 'each') { out.push(`${ind}for each character ch (position i):`); out.push(pretty(b.c, ind + '  ')); }
      else if (b.t === 'if') { out.push(`${ind}if ${condText(a)}:`); out.push(pretty(b.c, ind + '  ')); if ((b.e || []).length) { out.push(`${ind}else:`); out.push(pretty(b.e, ind + '  ')); } }
      else if (b.t === 'shift') out.push(`${ind}shift ch by ${a.n}`);
      else if (b.t === 'set') out.push(`${ind}set ch to "${lit(a.v, 1) === ' ' ? 'space' : lit(a.v, 1)}"`);
      else if (b.t === 'addText') out.push(`${ind}add "${lit(a.v, 8)}" to output`);
      else out.push(ind + DEFS[b.t].label);
    }
    return out.filter((x) => x !== '').join('\n');
  }
  const fold = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
  /* 0..100: how many characters of the attempt are already in the right place. */
  function matchPct(attempt, target) {
    const a = fold(attempt), t = fold(target), n = Math.max(a.length, t.length); if (!n) return 0;
    let ok = 0; for (let i = 0; i < Math.min(a.length, t.length); i++) if (a[i] === t[i]) ok++;
    return Math.round((ok / n) * 100);
  }
  return { DEFS, ORDER, COND, defaultArgs, run, trace, RULES, parseRules, scramble, solution, pretty, fold, matchPct };
});
