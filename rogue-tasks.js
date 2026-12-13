'use strict';
/* ROGUE AI: the built-in tasks for the Science, Logic and Fun sectors (Coding has its own demo, Math is left empty on purpose).
   Edit the wording here, or change any task later in the admin page. Answers stay on the server.
   They are loaded into a new event when the database is first created, and they replace the old "Placeholder" tasks in the ROGUE demo event. */

const LABELS = '(?:5\\s*[′\'’]\\s*[-–—]?\\s*)?', END = '(?:\\s*[-–—]?\\s*3\\s*[′\'’])?';

/* The Science tasks are deliberately gentle and explained step by step: short words, no tricks, one new idea at a time.
   1 read codons   2 the STOP codon   3 swap to the partner letters   4 swap, then group into codons   5 write your own message
   The prompt keeps its line breaks, so the steps show as a list. */
const science = [
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 1: Read the code',
    story: 'The AI has found a living thing it cannot read. Its message is written in DNA. DNA only has four letters: A, T, C and G. Three letters in a row are called a codon. Each codon stands for one letter of the alphabet, and the code key tells you which one. For example, the codon ATG is the letter M. Every word you decode is a math word.',
    prompt: 'Your strand is already split into codons:   ATC   TAC   TAC\n\nWhat to do:\nStep 1. Take the first codon, ATC. Find it in the code key and write down its letter.\nStep 2. Do the same for the other two codons.\nStep 3. Put your letters in order. That is the math word.\n\nClue: this is what you do to numbers to get a sum.',
    validation: { mode: 'text', answers: ['add'] },
    hints: ['Open “Code key and rules”. Look for ATC in the list.', 'ATC is the letter A. TAC is the letter D.', 'The letters are A, D, D. Put them together: the word is ADD.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 2: Stop here',
    story: 'Every message has to end somewhere. In DNA, one special codon, TAA, means STOP. TAA is not a letter. It is a signal that says the message is over. When you reach TAA, you stop reading. It works like the full stop at the end of a sentence.',
    prompt: 'Your strand is already split into codons:   ATG   GGA   ATC   GCA   TAA\n\nWhat to do:\nStep 1. Read the codons from left to right and look each one up in the key.\nStep 2. When you reach TAA, stop. Do not write a letter for it.\nStep 3. Put your letters together to make the math word.\n\nClue: it is another word for the average.',
    validation: { mode: 'text', answers: ['mean'] },
    hints: ['Go one codon at a time. ATG is the letter M.', 'ATG = M, GGA = E, ATC = A, GCA = N.', 'The next codon is TAA, which means STOP. The letters are M, E, A, N, so the word is MEAN.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 3: The mirror strand',
    story: 'Sometimes the AI only leaves behind the template strand. The template is the mirror image of the message. DNA letters come in partner pairs: A goes with T, and C goes with G. To turn a template back into the message, swap every letter for its partner. For example, the codon AAG becomes TTC.',
    prompt: 'Your template strand is already split into codons:   3′ – AAC  GTA  TAC – 5′\n(The 3′ and 5′ marks only tell the lab bench which end is which. Copy them in if you use the bench.)\n\nPartner swaps:   A becomes T   T becomes A   C becomes G   G becomes C\n\nWhat to do:\nStep 1. Swap every letter for its partner. Start with the first codon, AAC, then do the other two.\nStep 2. You now have the message strand. Look up each new codon in the key.\nStep 3. Put the letters together to make the math word.\n\nClue: it is the answer to an adding problem.',
    validation: { mode: 'text', answers: ['sum'] },
    hints: ['Swap one letter at a time. A becomes T, A becomes T, C becomes G. So AAC becomes TTG.', 'Do the same for the other two codons. The new strand is TTG  CAT  ATG.', 'TTG = S, CAT = U, ATG = M. The word is SUM.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 4: Mirror, then group',
    story: 'Now the strand is one long line of letters with no gaps. You have two jobs. First, swap every letter for its partner. Second, cut the new strand into groups of three letters, because every codon has exactly three letters. Then look each codon up, just like before.',
    prompt: 'Your template strand:   3′ – TACCTGATGCCT – 5′\n(The 3′ and 5′ marks only tell the lab bench which end is which.)\n\nWhat to do:\nStep 1. Swap every letter for its partner (A and T, C and G).\nStep 2. Cut the new strand into groups of three, starting from the left.\nStep 3. Look up each codon in the key.\nStep 4. Put the letters together to make the math word.\n\nClue: it is the number that shows up most often in a list.',
    validation: { mode: 'text', answers: ['mode'] },
    hints: ['Swap the letters one at a time. T becomes A, A becomes T, C becomes G, and so on.', 'The partner strand is ATGGACTACGGA. Now cut it into threes: ATG  GAC  TAC  GGA.', 'ATG = M, GAC = O, TAC = D, GGA = E. The word is MODE.'],
  },
  {
    station: 'science', type: 'question', widget: 'dna', title: 'Specimen 5: Write your own message',
    story: 'Now it is your turn to write in the AI’s language. Writing is just reading in reverse. For each letter of your word, find its codon in the key and write it down, in order. At the end, add the STOP codon, TAA, so the reader knows the message is finished. For example, the word AD is written ATC TAC TAA.',
    prompt: 'Encode the word ODD.\n\nWhat to do:\nStep 1. Take the first letter, O. Find its codon in the key and write it down.\nStep 2. Do the same for each of the next letters, in order.\nStep 3. Finish with the STOP codon, TAA.\nStep 4. Type all the codons in the box. Spaces between codons are fine.',
    solution: 'GAC TAC TAC TAA',
    validation: { mode: 'regex', answers: [`^\\s*${LABELS}GAC[\\s-]*TAC[\\s-]*TAC[\\s-]*TAA${END}\\s*$`] },
    hints: ['Look up the letters O and D in the key. O is GAC and D is TAC.', 'ODD is the letters O, D, D. So the codons are GAC  TAC  TAC.', 'Add TAA at the end. The full answer is GAC TAC TAC TAA.'],
  },
];

/* The first version of the Science tasks. An event that still has exactly these gets the gentler tasks automatically. */
const oldScience = { titles: ['Specimen 1: First contact', 'Specimen 2: The hidden strand', 'Specimen 3: The mystery message', 'Specimen 4: The challenge strand', 'Specimen 5: Write your own message'], answers: ['mean', 'sum', 'slope', 'ratio'] };

/* The Logic tasks. The AI sealed the Archive behind three locks. None needs a key: each one opens when you reason it out.
   Every lock is short, has clear rules, and has exactly one answer (checked by brute force; every clue is needed).
   1 pattern: what comes next   2 lineup: put four robots in order from simple clues   3 lightgrid: fill a 4 × 4 grid, no color twice in a row or column */
const logic = [
  {
    station: 'logic', type: 'question', widget: 'pattern', title: 'Lock 1: The Pattern Lock',
    story: 'The Archive holds everything the AI has ever learned, and it has sealed the doors with three locks. None of them needs a key. Each one opens when you work it out. The first lock is made of patterns, and the last piece of every pattern is missing.',
    prompt: 'There are three rows. Each row is a pattern that repeats or grows, and the last spot is a question mark. Work out what belongs there and tap it from the four choices.\n\nYour answer is the three letters you tapped, in order: row 1, then row 2, then row 3.',
    solution: 'CBD',
    validation: { mode: 'regex', answers: ['^\\s*C\\W*B\\W*D\\s*$'] },
    hints: ['Look along a row and find the part that keeps coming back.', 'Row 1 swaps between two shapes. Row 2 gets bigger by the same amount every step.', 'Row 3: the arrow turns the same way every step, like the hand of a clock (up, right, down, left, and round again).', 'Row 1 is C, row 2 is B, row 3 is D. The answer is CBD.'],
  },
  {
    station: 'logic', type: 'question', widget: 'lineup', title: 'Lock 2: The Charging Line',
    story: 'The second lock is a line of four robots waiting at the charging dock. The AI shuffled them, and the robots only remember a few simple things about where they stood. The lock opens when the line is back in its true order.',
    prompt: 'Four robots wait to charge: Cog, Dot, Pip and Zap. Spot 1 is at the front, next to the charger. Spot 4 is at the back. Use the ◀ ▶ buttons to move the robots. Each clue turns green when your line agrees with it and red when it does not.\n\nYour answer is the first letter of each robot, from the front of the line to the back.',
    solution: 'PDCZ',
    validation: { mode: 'regex', answers: ['^\\s*P\\W*D\\W*C\\W*Z\\s*$'] },
    hints: ['Start with the clue that tells you exactly where one robot stands.', 'Pip is first. Cog and Zap stay together, with Zap right behind Cog. Where can that pair fit in spots 2, 3 and 4?', 'If Cog and Zap took spots 2 and 3, Dot would be last. But Dot is not last. So Cog and Zap take spots 3 and 4.', 'Front to back: Pip, Dot, Cog, Zap. The answer is PDCZ.'],
  },
  {
    station: 'logic', type: 'question', widget: 'lightgrid', title: 'Lock 3: The Light Grid',
    story: 'The last lock is a floor of sixteen panels, and the AI has only lit some of them. Every row and every column must show all four colors, red, green, blue and yellow, with no color twice. Light the dark panels and the way out opens.',
    prompt: 'Fill the grid so that every row and every column has each color exactly once: red (R), green (G), blue (B) and yellow (Y). The panels with a bright border are already lit and cannot be changed. Tap a dark panel to change its color. If a color repeats in a row or column, those panels get a red outline so you can find the mistake.\n\nYour answer is the bottom row, read left to right, as four letters.',
    solution: 'BYRG',
    validation: { mode: 'regex', answers: ['^\\s*B\\W*Y\\W*R\\W*G\\s*$'] },
    hints: ['Find a row or column that already has three colors. Only one color is missing, so only one color fits.', 'The third row (yellow, blue, green) is missing red, so its last panel is red. Now look at the right-hand column and the second row.', 'The right-hand column has yellow and red, so it still needs green and blue. The second row already has green, so its last panel cannot be green. It must be blue.', 'Keep going one panel at a time. The bottom row, left to right, is blue, yellow, red, green. The answer is BYRG.'],
  },
];

/* The first version of the Logic task. An event that still has exactly this gets the new locks automatically. */
const oldLogic = { title: 'The Three Gates', answer: 'D-RS-YRBG' };
/* The second version, "The Missing Map" (floor plan, key grid, patrol route). It was too hard and did not make sense.
   Any of these three that still has its stock title and answer is swapped, in place, for the matching new lock. */
const mapLogic = { titles: ['The Floor Plan', 'Who Held Which Key', 'The Patrol Route'], solutions: ['ACLGSV', 'TMI-GWB', 'ABCGFJKL'] };

/* The Fun sector is an arcade of three cabinets. Each game shows its code when you win and fills the answer box.
   1 smash: whack the glitches   2 paddle: a game of Pong the AI wants to lose   3 slide: a sliding tile puzzle with its last message */
const fun = [
  {
    station: 'fun', type: 'question', widget: 'smash', title: 'Cabinet 1: Glitch Smash',
    story: 'The AI built an arcade and filled it with games. The first one is broken. Glitches keep popping out of the machine and it cannot catch them on its own. It asks for help, a little embarrassed.',
    prompt: 'Smash 15 glitches before the timer runs out. Leave the green data bits alone: they belong to the AI, and hitting one costs you a point. When you win, the code appears and fills the answer box.',
    validation: { mode: 'text', answers: ['SQUASHED'] },
    hints: ['Watch the middle of the board, so you can see every hole out of the corner of your eye.', 'Each hole also has a number key: 1 2 3 on the top row, 4 5 6 in the middle, 7 8 9 on the bottom.', 'Run out of time? The AI cheats a little: every round you lose, the glitches stay out longer.'],
  },
  {
    station: 'fun', type: 'question', widget: 'paddle', title: 'Cabinet 2: Paddle',
    story: 'The second cabinet is the oldest game there is: two paddles and a ball. The AI takes the right paddle. It has read every rule of the game and has never once played it.',
    prompt: 'First to 5 points wins. Move your paddle (the left one) with the mouse, your finger, the arrow keys, or W and S. When you win, the code appears and fills the answer box.',
    validation: { mode: 'text', answers: ['RALLY'] },
    hints: ['Hit the ball near the end of your paddle to send it off at a steep angle. The AI is slow to follow those.', 'You do not have to chase the ball. Move to where it is going.', 'Every point you score makes the AI a little slower. It wants you to win.'],
  },
  {
    station: 'fun', type: 'question', widget: 'slide', title: 'Cabinet 3: The Last Game',
    story: 'The last cabinet is quiet. Eight tiles and one empty space. The AI scrambled a message on them and does not have the hands to put it back. It is the last thing it wants to say before the end.',
    prompt: 'Slide the tiles back into order to read the AI’s message, left to right and top to bottom, with the empty space last. Tap a tile next to the empty space to slide it, or use the arrow keys. The message is the code.',
    validation: { mode: 'text', answers: ['THANKYOU', 'THANK YOU'] },
    hints: ['Solve the top row first, then do not disturb it.', 'Then solve the left column of the two rows that are left. The last four tiles go round in a circle until they fit.', 'The message is two words, and it is what the AI says in its final log.'],
  },
];
/* The first Fun task (the Echo memory game). An unedited copy is swapped for the arcade automatically. */
const oldFun = { title: 'Echo', answer: 'BYRGRBYG' };

module.exports = { sectorTasks: { science, logic, fun }, oldScience, oldLogic, mapLogic, oldFun };
