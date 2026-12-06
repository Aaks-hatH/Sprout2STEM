'use strict';
/* ROGUE AI: the built-in tasks for the Science, Logic and Fun sectors (Coding has its own demo, Math is left empty on purpose).
   Edit the wording here, or change any task later in the admin page. Answers stay on the server.
   They are loaded into a new event when the database is first created, and they replace the old "Placeholder" tasks in the ROGUE demo event. */

const LABELS = '(?:5\\s*[′\'’]\\s*[-–—]?\\s*)?', END = '(?:\\s*[-–—]?\\s*3\\s*[′\'’])?';

const science = [
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 1: First contact',
    story: 'The AI has found a living thing it cannot read. DNA is built from four bases: A, T, C and G. A always pairs with T, and C always pairs with G. Every three bases make a codon, and in this lab each codon is one letter. Every word you decode is a math term.',
    prompt: 'This coding strand is already written 5′→3′ and grouped into codons:  5′ – ATG GGA ATC GCA – 3′.  Look each codon up in the key. What math word is it?',
    validation: { mode: 'text', answers: ['mean'] },
    hints: ['Each codon is one letter. Start with ATG.', 'ATG = M, GGA = E, ATC = A, GCA = N.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 2: The hidden strand',
    story: 'This time the AI only found the template strand, the mirror image of the message. To read the message you have to rebuild the other half.',
    prompt: 'Only the template strand is given:  3′ – AACGTATAC – 5′.  Step 1: write the complementary strand. Step 2: read it 5′→3′. Step 3: split it into codons and decode. What math word did you find?',
    validation: { mode: 'text', answers: ['sum'] },
    hints: ['Pair every base: A with T, C with G.', 'The complement is TTGCATATG. Split it three at a time.', 'TTG = S, CAT = U, ATG = M.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 3: The mystery message',
    story: 'The AI repeats the experiment, hoping for a different ending. This strand is longer. Watch for the codon that tells the cell to stop reading.',
    prompt: 'Decode this strand and stop at the STOP codon:  5′ – TTG GAA GAC CCG GGA TAA – 3′.  Hint: this word describes how steep a line is.',
    validation: { mode: 'text', answers: ['slope'] },
    hints: ['TAA is the STOP codon. It is not a letter.', 'The word has five letters: S, L, O, P and E.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 4: The challenge strand',
    story: 'Everything here is made of something smaller. The AI hands you a template strand with no grouping and no hints about where the words start. Bonus thought for your team (not graded): write the word you find as a ratio of two numbers, and say why it is useful.',
    prompt: 'Template strand:  3′ – GCATAGTGACATCTGATT – 5′.  Find the complementary strand first, then decode it. Hint: five letters plus a STOP codon, and it compares two quantities. What is the word?',
    validation: { mode: 'text', answers: ['ratio'] },
    hints: ['The complement is CGTATCACTGTAGACTAA.', 'Split into six codons: CGT ATC ACT GTA GAC TAA.', 'CGT = R, ATC = A, ACT = T, GTA = I, GAC = O.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 5: Write your own message',
    story: 'It is almost ready to understand. Now the AI wants to see whether you can write in its language, not only read it. To encode a word, write each letter as its codon, join them in order, and add TAA at the end. That is your coding strand.',
    prompt: 'Encode the word TOTAL. Type its coding strand (5′→3′): one codon for each letter, then the STOP codon. Spaces between codons are fine.',
    solution: 'ACT GAC ACT ATC GAA TAA',
    validation: { mode: 'regex', answers: [`^\\s*${LABELS}ACT[\\s-]*GAC[\\s-]*ACT[\\s-]*ATC[\\s-]*GAA[\\s-]*TAA${END}\\s*$`] },
    hints: ['T = ACT, O = GAC, A = ATC, L = GAA.', 'TOTAL is T, O, T, A, L, so the codons are ACT GAC ACT ATC GAA.', 'Do not forget TAA at the end.'],
  },
];

const logic = [
  {
    station: 'logic', type: 'question', widget: 'logic', title: 'The Three Gates',
    story: 'The corridors fold themselves. Every wall is a statement, and some of the statements are false. The AI is not trying to trap you. It is trying to be disproved. Three gates stand between you and the next corridor. Each one is a puzzle with exactly one answer.',
    prompt: 'Solve all three gates. Your code has three parts joined by dashes: the door letter, the knights in alphabetical order, and the four light colors left to right. Press “Put this code in the answer box”, then Submit.',
    validation: { mode: 'text', answers: ['D-RS-YRBG'] },
    hints: ['Gate 1: try each door as the exit and count the true signs. The right door gives exactly one.', 'Gate 2: pick one guard to be a knight, follow what that forces, and look for a contradiction.', 'Gate 3: Yellow must be at an end. The green clue tells you which end.'],
  },
];

const fun = [
  {
    station: 'fun', type: 'question', widget: 'echo', title: 'Echo',
    story: 'The AI built a game and hoped someone would play. It has never played one itself. It plays a pattern of colored lights, one flash more each round. You repeat the pattern back. If you slip, it cheats a little and shows you again.',
    prompt: 'Beat all 8 rounds of Echo. When you win, the winner’s code appears and fills the answer box. Press Submit to let the AI lose.',
    validation: { mode: 'text', answers: ['BYRGRBYG'] },
    hints: ['Watch the whole pattern before you press anything. Say the colors out loud with your team.', 'The pads also work from the keyboard: R, G, B, Y or 1, 2, 3, 4.', 'Stuck? The code is the first letter of each color in the winning pattern, in order.'],
  },
];

module.exports = { sectorTasks: { science, logic, fun } };
