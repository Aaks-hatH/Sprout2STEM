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

/* The Logic tasks. The AI locked the team in a room with nothing but a worn, half-missing map.
   The workers' notes are now on screen, inside an interactive board for each puzzle (see widgets.js), so no printing is needed.
   1 floorplan: place the rooms on the map   2 keygrid: a logic grid   3 patrol: walk a route past timed cameras
   Every puzzle was checked by brute force: exactly one answer fits, and every note is needed to get it. */
const logic = [
  {
    station: 'logic', type: 'question', widget: 'floorplan', title: 'The Floor Plan',
    story: 'The AI has locked you in a room with nothing you can use against it. Nothing except a map. The map is old, worn out, and most of it is missing. The people who worked here left notes about what they remember. No single note is enough, but together they fill the map in.',
    prompt: 'The six worker notes are pinned under the map. Tap a room, then tap a spot on the map to put it there. Tap a placed room to pick it back up. Each note turns green when your map agrees with it and red when your map breaks it.\n\nYour answer is the first letter of each room, reading the top row left to right, then the bottom row left to right.',
    solution: 'ACLGSV',
    validation: { mode: 'regex', answers: ['^\\s*A\\W*C\\W*L\\W*G\\W*S\\W*V\\s*$'] },
    hints: ['Start with the one note that gives an exact spot.', 'The Lab is on the right edge, and the Vault is straight below it. On a map with two rows, only one place works for both.', 'The Generator cannot be bottom middle, because it would touch the Vault. Try the Archive in each corner that is left, and keep the Server touching the Generator.', 'Top row: Archive, Control, Lab. Bottom row: Generator, Server, Vault. So the answer is ACLGSV.'],
  },
  {
    station: 'logic', type: 'question', widget: 'keygrid', title: 'Who Held Which Key',
    story: 'The next page of the map is a staff log, and most of it has been torn away. Three workers each worked one shift and carried one keycard. The log does not say who did what. The workers remember a few things, though, and a few things are enough.',
    prompt: 'Three workers (Mara, Theo and Ines) each worked a different shift (morning, afternoon, night) and each carried a different keycard (gray, blue, white). Use the five notes and the logic grid to work out who worked when, and with which card. Tap a box once for ✖ (cannot be) and twice for ● (must be).\n\nYour answer has two parts joined by a dash. First, the first letter of each worker in order of shift: morning, afternoon, night. Then the first letter of each keycard in that same order (G for gray, B for blue, W for white).',
    solution: 'TMI-GWB',
    validation: { mode: 'regex', answers: ['^\\s*T\\W*M\\W*I\\W*G\\W*W\\W*B\\s*$'] },
    hints: ['Mark what is certain first. Put a ✖ when a note says something cannot be true, and a ● when it must be.', 'The blue card belongs to the night shift, and Mara never worked at night, so Mara never had blue. She never had gray either.', 'Mara has the white card. The gray card is not used in the afternoon, so gray is the morning card and white is the afternoon card. That puts Mara in the afternoon.', 'Morning: Theo with gray. Afternoon: Mara with white. Night: Ines with blue. So the answer is TMI-GWB.'],
  },
  {
    station: 'logic', type: 'question', widget: 'patrol', title: 'The Patrol Route',
    story: 'You know the rooms now. The last page of the map shows the whole facility, and it shows something worse: the AI watches the rooms one at a time, on a schedule. To reach the exit you have to move when it is not looking, and you must stop at the override terminal on the way.',
    prompt: 'Walk from room A to the exit, room L. Tap a room next to you to move there, or press Wait to stay put. Every move and every wait takes one minute. Stop at J, the override terminal, on the way, and never stand in a room while its camera is watching. Find the fastest route.\n\nYour answer is every room you stand in, in order, starting with A and ending with L. For example, a route that starts A, B, F would begin ABF.',
    solution: 'ABCGFJKL',
    validation: { mode: 'regex', answers: ['^\\s*A\\W*B\\W*C\\W*G\\W*F\\W*J\\W*K\\W*L\\s*$'] },
    hints: ['Count the minutes carefully. Your first move ends minute 1, your second move ends minute 2, and so on. Waiting also uses a minute.', 'Look at the sealed doors first, then at when each camera watches. Try the direct way and see where the cameras catch you.', 'Going through B and then F fails, because F is watched in minutes 2 and 3, and you cannot wait in B either. Go around instead, through C and G.', 'The route is A, B, C, G, F, J, K, L. That is 7 moves, and it stops at J, the override terminal. So the answer is ABCGFJKL.'],
  },
];

/* The first version of the Logic task. An event that still has exactly this gets the new puzzles automatically. */
const oldLogic = { title: 'The Three Gates', answer: 'D-RS-YRBG' };
/* The paper version of the Logic puzzles (same titles and answers, no widget). An unedited copy gets the boards added in place. */
const paperLogic = { titles: ['The Floor Plan', 'Who Held Which Key', 'The Patrol Route'], solutions: ['ACLGSV', 'TMI-GWB', 'ABCGFJKL'] };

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

module.exports = { sectorTasks: { science, logic, fun }, oldScience, oldLogic, paperLogic, oldFun };
