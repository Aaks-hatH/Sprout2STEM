'use strict';
/* ROGUE AI: the layered Coding mission.
   The rogue AI folded its message several times. Players unfold it one layer at a time, building a block program for each layer.
   The grade level decides how many layers there are, which scrambles they are, how much each layer is explained, and how much the coach helps.
   Each layer has a known undo (see public/rogue-ai/ops.js), so every cipher is always solvable. Nothing here is sent to players except
   the layer's input, its text, its warm-up question and (for bug-fix layers) a broken starter program. The targets stay on the server. */
const ops = require('./public/rogue-ai/ops.js');

/* rules[] are applied in this order to make the cipher. Players undo them from the LAST one to the first.
   debug = layer numbers (0 = the first layer players see) where the player gets a broken program to fix instead of an empty one. */
const TIERS = {
  1: { label: 'K–2', rules: ['mirror', 'reverse', 'shift 3'], debug: [], empty: false, explain: 'exact' },
  2: { label: 'Grades 3–5', rules: ['mirror', 'reverseWords', 'spaceTo _', 'shift 3'], debug: [], empty: false, explain: 'exact' },
  3: { label: 'Grades 6–9', rules: ['reverse', 'shiftOdd 2', 'mirror', 'spaceTo #', 'shiftEven 4'], debug: [1], empty: false, explain: 'kind' },
  4: { label: 'Grades 10–12', rules: ['mirror', 'reverseWords', 'shiftOdd 5', 'spaceTo @', 'reverse', 'shiftEven 7'], debug: [2, 3], empty: true, explain: 'clue' },
};

const NAMES = { shift: 'Slide the letters', shiftEven: 'Slide the even spots', shiftOdd: 'Slide the odd spots', spaceTo: 'Find the hidden spaces', mirror: 'Flip the alphabet', reverse: 'Flip the whole message', reverseWords: 'Flip each word' };

/* What the layer's briefing says. "exact": says what the AI did. "kind": says the kind of scramble, not the numbers. "clue": only what you can notice in the signal. */
function brief(rule, mode) {
  const n = rule.n, c = rule.c;
  const T = {
    shift: { exact: `The AI slid every letter forward ${n} spots along the alphabet. Slide each one back ${n}.`, kind: 'The AI slid every letter forward along the alphabet by the same amount. Test numbers in your block until English starts to appear.', clue: 'The words have the right length and shape, but the letters are wrong. Something slid them all by the same amount.' },
    shiftEven: { exact: `The AI only slid the letters at EVEN spots (0, 2, 4, …) forward ${n}. Slide just those back.`, kind: 'The AI slid only the letters at even positions (0, 2, 4, …) forward. Use an if block to touch only those, then find the number.', clue: 'Every other letter looks wrong, and the rest look right. Positions start at 0.' },
    shiftOdd: { exact: `The AI only slid the letters at ODD spots (1, 3, 5, …) forward ${n}. Slide just those back.`, kind: 'The AI slid only the letters at odd positions (1, 3, 5, …) forward. Use an if block to touch only those, then find the number.', clue: 'Every other letter looks wrong, and it is the other half this time. Positions start at 0.' },
    spaceTo: { exact: `The AI swapped every space for the symbol ${c}. Change each ${c} back into a space.`, kind: 'The AI swapped every space for a symbol. Find the symbol, then use an if block to turn it back into a space.', clue: 'There are no spaces in the signal at all. One odd symbol keeps showing up where they should be.' },
    mirror: { exact: 'The AI flipped the alphabet: A became Z, B became Y, and so on. Flip every letter back.', kind: 'The AI flipped the alphabet like a mirror. Find the block that undoes a flip.', clue: 'The letters look nothing like English, but common letters stay common. It is a mirror of the alphabet.' },
    reverse: { exact: 'The AI wrote the whole message backwards. Flip the whole thing around.', kind: 'The AI wrote the entire message backwards. This one does not need a loop.', clue: 'Read the signal from the right end. This layer does not look at single letters.' },
    reverseWords: { exact: 'The AI spelled every word backwards but kept the words in order. Flip each word.', kind: 'The AI spelled each word backwards but left the words in order.', clue: 'The words are in the right order, but each one is spelled backwards.' },
  };
  return T[rule.r][mode];
}
/* Warm-up question before each layer: predict what a block does. Same for every grade; it never gives away the layer's numbers. */
const QUIZ = {
  shift: { q: 'You run “shift ch by -2” on the letter D. What does ch become?', o: ['B', 'F', 'C', 'A'], a: 0, why: 'D back 2 spots: C, then B. A negative number moves letters backwards.' },
  shiftEven: { q: 'Positions start at 0. In the word CAT, which letters sit at EVEN positions?', o: ['C and T', 'A only', 'C and A', 'A and T'], a: 0, why: 'C is 0, A is 1, T is 2. Even means 0, 2, 4 …, so C and T.' },
  shiftOdd: { q: 'Positions start at 0. In the word DOGS, which letters sit at ODD positions?', o: ['O and S', 'D and G', 'D and O', 'G and S'], a: 0, why: 'D is 0, O is 1, G is 2, S is 3. Odd means 1, 3, 5 …, so O and S.' },
  spaceTo: { q: 'The AI turned every space into a symbol. In your program: if ch equals that symbol, then set ch to …', o: ['space', 'the symbol again', 'the letter A', 'nothing'], a: 0, why: 'You put the space back. In the block, type the word space.' },
  mirror: { q: 'A mirror flip swaps A↔Z and B↔Y. What does C become?', o: ['X', 'D', 'Z', 'B'], a: 0, why: 'A↔Z, B↔Y, C↔X. They are the same distance from opposite ends.' },
  reverse: { q: '“reverse the whole text” runs on TAC SIHT. What comes out?', o: ['THIS CAT', 'CAT THIS', 'TAC SIHT', 'TIHS TAC'], a: 0, why: 'Everything flips, even the order of the words: TAC SIHT becomes THIS CAT.' },
  reverseWords: { q: '“reverse each word” runs on OLLEH DLROW. What comes out?', o: ['HELLO WORLD', 'WORLD HELLO', 'DLROW OLLEH', 'HELOL WORLD'], a: 0, why: 'Each word flips, but the words stay in order.' },
};
const HINTS = {
  shift: (r) => [`The AI went forward ${r.n}. So you go back: use a negative number.`, 'Tap “shift ch by” and type the number. Watch the green box change.', `Type -${r.n}. It goes inside the loop, above “add ch to output”.`],
  shiftEven: (r) => ['Wrap “shift ch by” inside an “if” block so only some letters move.', 'In the “if” block choose “position i is even”.', `Put “shift ch by -${r.n}” under “then”.`],
  shiftOdd: (r) => ['Wrap “shift ch by” inside an “if” block so only some letters move.', 'In the “if” block choose “position i is odd”.', `Put “shift ch by -${r.n}” under “then”.`],
  spaceTo: (r) => ['Use an “if” block to look for the odd symbol.', `Choose “ch equals” and type ${r.c} in the box.`, 'Under “then”, add “set ch to” and type the word space.'],
  mirror: () => ['Look in the Change ch group for a block that flips the alphabet.', 'Mirror is its own undo: flipping twice gets you back.', 'Put “mirror ch” inside the loop, above “add ch to output”.'],
  reverse: () => ['This layer works on the whole message, not on single letters.', 'Look for the block in the Whole text group.', 'Drag “reverse the whole text” outside the loops, at the top level.'],
  reverseWords: () => ['This layer works on whole words, not on single letters.', 'Look for the block in the Whole text group.', 'Drag “reverse each word” outside the loops, at the top level.'],
};
const clueHints = (rule) => HINTS[rule.r](rule).slice(0, 2);

/* A broken starter program for bug-fix layers. Each bug is a real mistake beginners make. */
function broken(rule, good) {
  const strip = (x) => JSON.parse(JSON.stringify(x));
  const g = strip(good), loop = g.find((b) => b.t === 'each');
  if (!loop) return null;
  const c = loop.c;
  switch (rule.r) {
    case 'shift': { const k = c.findIndex((b) => b.t === 'shift'); const add = c.pop(); c.splice(0, 0, add); return { prog: g, bug: 'The letters are being added before they are changed. Order matters!' }; }
    case 'shiftEven': case 'shiftOdd': { const i = c.find((b) => b.t === 'if'); i.a.k = rule.r === 'shiftEven' ? 'odd' : 'even'; return { prog: g, bug: 'The program changes the wrong letters. Check the condition.' }; }
    case 'spaceTo': { const i = c.find((b) => b.t === 'if'); i.c[0].a.v = '-'; return { prog: g, bug: 'The spaces never come back. Check what the if block sets ch to.' }; }
    case 'mirror': { const m = c.find((b) => b.t === 'mirror'); c.splice(c.indexOf(m), 0, strip(m)); return { prog: g, bug: 'The alphabet gets flipped, then flipped back. Count your mirrors.' }; }
    default: return null;
  }
}

/* Build the layers for a grade band. Returns null when the grade has no mission. */
function build(plaintext, band) {
  const tier = TIERS[band]; if (!tier) return null;
  const rules = ops.parseRules(tier.rules.join('\n')), n = rules.length;
  const stage = (k) => ops.scramble(plaintext, rules.slice(0, k)); /* the text after the first k scrambles */
  const out = [];
  for (let k = 0; k < n; k++) {
    const rule = rules[n - 1 - k], input = stage(n - k), target = stage(n - 1 - k);
    const guide = ops.solution([rule]), loopy = rule.r !== 'reverse' && rule.r !== 'reverseWords';
    const isDebug = tier.debug.includes(k) && loopy;
    const bug = isDebug ? broken(rule, guide) : null;
    out.push({
      rule, input, target, guide, loop: loopy,
      name: NAMES[rule.r], brief: brief(rule, tier.explain), kind: bug ? 'debug' : 'build', start: bug ? bug.prog : null, bug: bug ? bug.bug : '',
      quiz: QUIZ[rule.r], hints: tier.explain === 'clue' ? clueHints(rule) : HINTS[rule.r](rule),
    });
  }
  return out;
}
const LABELS = Object.fromEntries(Object.entries(TIERS).map(([k, v]) => [k, v.label]));
module.exports = { TIERS, build, LABELS };
