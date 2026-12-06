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

/* The Logic tasks are paper puzzles. The AI locked the team in a room with nothing but a worn, half-missing map.
   The clues are on printed sheets (worker notes) that the team must find and read in person.
   1 placing rooms on the map   2 a logic grid (small, so the logic can be a little harder)   3 a path puzzle (a shortest route that dodges the cameras) */
const logic = [
  {
    station: 'logic', type: 'question', title: 'The Floor Plan',
    story: 'The AI has locked you in a room with nothing you can use against it. Nothing except a map. The map is old, worn out, and most of it is missing. The people who worked here left notes about what they remember. No single note is enough, but together they fill the map in.',
    prompt: 'Find the six worker notes marked FLOOR PLAN. The map has six rooms in two rows of three: Archive, Control, Generator, Lab, Server and Vault. Use the notes to place every room without breaking any note.\n\nYour answer is the first letter of each room, reading the top row left to right, then the bottom row left to right.',
    solution: 'ACLGSV',
    validation: { mode: 'regex', answers: ['^\\s*A\\W*C\\W*L\\W*G\\W*S\\W*V\\s*$'] },
    hints: ['Start with the one note that tells you an exact spot. Only one room is described that exactly.', 'The Control Room is top row, middle. The Archive is to its left, so it is top left. The Generator is directly below the Archive.', 'The Server shares a wall with the Generator, so it is bottom middle. The Vault is to its right. The Lab takes the last corner.', 'Top row: Archive, Control, Lab. Bottom row: Generator, Server, Vault. So the answer is ACLGSV.'],
  },
  {
    station: 'logic', type: 'question', title: 'Who Held Which Key',
    story: 'The next page of the map is a staff log, and most of it has been torn away. Three workers each worked one shift and carried one keycard. The log does not say who did what. The workers remember a few things, though, and a few things are enough.',
    prompt: 'Find the five notes marked STAFF LOG and the logic grid sheet. Three workers (Mara, Theo and Ines) each worked a different shift (morning, afternoon, night) and each carried a different keycard (gray, blue, white). Work out who worked when and with which card.\n\nYour answer has two parts joined by a dash. First, the first letter of each worker in order of shift: morning, afternoon, night. Then the first letter of each keycard in that same order (G for gray, B for blue, W for white).',
    solution: 'TMI-GWB',
    validation: { mode: 'regex', answers: ['^\\s*T\\W*M\\W*I\\W*G\\W*W\\W*B\\s*$'] },
    hints: ['Mark what is certain in the grid first. Put an X in a box when a note says it cannot be true, and a tick when a note says it must be.', 'The note about the blue card tells you which shift the blue card belongs to. The note about Mara then rules out some cards and shifts for her.', 'Mara has the white card and worked the afternoon. Theo worked earlier than Ines, so Theo has the morning and Ines has the night.', 'Morning: Theo with gray. Afternoon: Mara with white. Night: Ines with blue. So the answer is TMI-GWB.'],
  },
  {
    station: 'logic', type: 'question', title: 'The Patrol Route',
    story: 'You know the rooms now. The last page of the map shows the whole facility, and it shows something worse: the AI watches the rooms one at a time, on a schedule. To reach the exit you have to move when it is not looking, and you must stop at the override terminal on the way.',
    prompt: 'Find the notes marked PATROL ROUTE and the facility map. Find the shortest route from room A to the exit, room L, that stops at the override terminal and is never inside a watched room while it is watched. The notes explain the rules.\n\nYour answer is every room you stand in, in order, starting with A and ending with L. For example, a route that starts A, B, F would begin ABF.',
    solution: 'ABCGFJKL',
    validation: { mode: 'regex', answers: ['^\\s*A\\W*B\\W*C\\W*G\\W*F\\W*J\\W*K\\W*L\\s*$'] },
    hints: ['Count the minutes carefully. Your first step ends minute 1, your second step ends minute 2, and so on. Staying put also uses a minute.', 'Mark the sealed doors on the map first, then mark when each camera room is watched. Try the direct way and see where the cameras catch you.', 'Going through B and then F fails, because F is watched in minutes 2 and 3. You must go around instead, through C and G.', 'The route is A, B, C, G, F, J, K, L. That is 7 moves, and it stops at J, the override terminal. So the answer is ABCGFJKL.'],
  },
];

/* The first version of the Logic task. An event that still has exactly this gets the new puzzles automatically. */
const oldLogic = { title: 'The Three Gates', answer: 'D-RS-YRBG' };

const fun = [
  {
    station: 'fun', type: 'question', widget: 'echo', title: 'Echo',
    story: 'The AI built a game and hoped someone would play. It has never played one itself. It plays a pattern of colored lights, one flash more each round. You repeat the pattern back. If you slip, it cheats a little and shows you again.',
    prompt: 'Beat all 8 rounds of Echo. When you win, the winner’s code appears and fills the answer box. Press Submit to let the AI lose.',
    validation: { mode: 'text', answers: ['BYRGRBYG'] },
    hints: ['Watch the whole pattern before you press anything. Say the colors out loud with your team.', 'The pads also work from the keyboard: R, G, B, Y or 1, 2, 3, 4.', 'Stuck? The code is the first letter of each color in the winning pattern, in order.'],
  },
];

module.exports = { sectorTasks: { science, logic, fun }, oldScience, oldLogic };
