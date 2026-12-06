/* Rogue AI: the cipher blocks. Shared by the browser (player's block editor) and the server (builds + checks ciphers). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RogueOps = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const mod = (n, m) => ((n % m) + m) % m;
  const mapLetters = (s, fn) => s.replace(/[A-Za-z]/g, (c) => { const r = A[fn(c.toUpperCase().charCodeAt(0) - 65)]; return c === c.toUpperCase() ? r : r.toLowerCase(); });
  const flip = (w) => Array.from(w).reverse().join('');

  /* label/desc are shown to players; args describe the inputs on each block */
  const DEFS = {
    reverse:      { label: 'Flip all text',       desc: 'Read the whole message backwards.', args: [], fn: (s) => flip(s) },
    reverseWords: { label: 'Flip each word',      desc: 'Reverse every word but keep word order.', args: [], fn: (s) => s.split(/(\s+)/).map((w) => (/^\s*$/.test(w) ? w : flip(w))).join('') },
    shift:        { label: 'Shift letters',       desc: 'Move every letter along the alphabet by N (negative goes back).', args: [{ k: 'n', kind: 'int', min: -25, max: 25, def: 1, label: 'by' }], fn: (s, a) => mapLetters(s, (i) => mod(i + a.n, 26)) },
    atbash:       { label: 'Mirror alphabet',     desc: 'A becomes Z, B becomes Y, and so on.', args: [], fn: (s) => mapLetters(s, (i) => 25 - i) },
    swap:         { label: 'Swap two letters',    desc: 'Every A becomes B and every B becomes A (any two letters).', args: [{ k: 'a', kind: 'char', def: 'E', label: '' }, { k: 'b', kind: 'char', def: 'T', label: '↔' }],
      fn: (s, a) => { const x = String(a.a || '').toUpperCase(), y = String(a.b || '').toUpperCase(); if (!/^[A-Z]$/.test(x) || !/^[A-Z]$/.test(y)) return s;
        return s.replace(/[A-Za-z]/g, (c) => { const u = c.toUpperCase(), r = u === x ? y : u === y ? x : u; return c === u ? r : r.toLowerCase(); }); } },
    swapCase:     { label: 'Flip upper/lower',    desc: 'Capitals become lowercase and lowercase become capitals.', args: [], fn: (s) => s.replace(/[A-Za-z]/g, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())) },
    repeat:       { label: 'Repeat',              desc: 'Run the blocks inside N times.', container: true, args: [{ k: 'n', kind: 'int', min: 1, max: 25, def: 2, label: '×' }] },
  };
  const clampInt = (v, d) => { let n = parseInt(v, 10); if (!Number.isFinite(n)) n = d.def; return Math.min(d.max, Math.max(d.min, n)); };

  function applyBlock(b, s, depth) {
    const d = DEFS[b && b.t]; if (!d) return s;
    const a = {}; for (const x of d.args) a[x.k] = x.kind === 'int' ? clampInt((b.a || {})[x.k], x) : String((b.a || {})[x.k] ?? '').slice(0, 1);
    if (d.container) { if (depth > 2) return s; let out = s; for (let i = 0; i < a.n; i++) out = run(b.c || [], out, depth + 1); return out; }
    return d.fn(s, a);
  }
  function run(prog, input, depth) { let s = String(input ?? ''); for (const b of prog || []) s = applyBlock(b, s, depth || 0); return s; }

  /* Admin "scramble steps" are plain text, one block per line: shift 3 / atbash / swap E T ... */
  function parseSteps(text) {
    const out = [];
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trim(); if (!line) continue;
      const [name, ...rest] = line.split(/\s+/), key = Object.keys(DEFS).find((k) => k.toLowerCase() === name.toLowerCase());
      if (!key || DEFS[key].container) throw new Error(`Unknown step "${name}". Use: reverse, reverseWords, shift N, atbash, swap A B, swapCase.`);
      const b = { t: key, a: {} };
      DEFS[key].args.forEach((x, i) => {
        if (x.kind === 'int') { const n = parseInt(rest[i], 10); if (!Number.isFinite(n) || n < x.min || n > x.max) throw new Error(`"${line}": give a number from ${x.min} to ${x.max}.`); b.a[x.k] = n; }
        else { if (!/^[A-Za-z]$/.test(rest[i] || '')) throw new Error(`"${line}": give two single letters, like swap E T.`); b.a[x.k] = rest[i].toUpperCase(); }
      });
      out.push(b);
    }
    return out;
  }
  const stringify = (prog) => (prog || []).map((b) => [b.t, ...DEFS[b.t].args.map((x) => b.a[x.k])].join(' ')).join('\n');
  /* The program a player would need to undo a scramble. */
  const invert = (prog) => prog.slice().reverse().map((b) => (b.t === 'shift' ? { t: 'shift', a: { n: -b.a.n } } : b));
  const fold = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
  /* 0..100: how many characters of the attempt are already in the right place. */
  function matchPct(attempt, target) {
    const a = fold(attempt), t = fold(target), n = Math.max(a.length, t.length); if (!n) return 0;
    let ok = 0; for (let i = 0; i < Math.min(a.length, t.length); i++) if (a[i] === t[i]) ok++;
    return Math.round((ok / n) * 100);
  }
  return { DEFS, ORDER: Object.keys(DEFS), run, parseSteps, stringify, invert, fold, matchPct };
});
