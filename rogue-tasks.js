'use strict';
/* ROGUE AI: the built-in tasks for the Science, Logic and Fun sectors (Coding has its own demo, Math is left empty on purpose).
   Edit the wording here, or change any task later in the admin page. Answers stay on the server.
   They are loaded into a new event when the database is first created, and they replace the old "Placeholder" tasks in the ROGUE demo event. */

/* The Science tasks are deliberately easy: everyday school science for grades 5 to 9 (states of matter, food chains, circuits,
   what plants need, the water cycle). No new vocabulary beyond what the question explains, no tricks. Players only need to read
   carefully and think. Each task has a short story, a clear question, and three hints that get more direct. */
const science = [
  {
    station: 'science', type: 'question', title: 'Specimen 1: Ice, water, steam',
    story: 'The AI has found a puddle in the lab and it is confused. Yesterday the puddle was a block of ice. Now it is water. It cannot tell how one thing can look so different. You know the answer: matter comes in three states, solid, liquid and gas.',
    prompt: 'A pot of ice sits on a hot stove.\n\nFirst the ice melts into water. Then the water boils and rises into the air as steam.\n\nSolid is hard and keeps its shape. Liquid flows. Gas spreads out into the air.\n\nWhat state of matter is steam? Type one word.',
    validation: { mode: 'text', answers: ['gas'] },
    hints: ['Ice is a solid. Water is a liquid. Steam is the third one.', 'Steam is not hard and it does not pour. It floats away into the air.', 'The answer is gas.'],
  },
  {
    station: 'science', type: 'question', title: 'Specimen 2: The food chain',
    story: 'The AI watches a field on a camera. A frog eats a grasshopper. A snake eats the frog. The AI wants to know where all that energy comes from in the first place.',
    prompt: 'Here is a food chain. The arrows mean “is eaten by”.\n\nGrass → Grasshopper → Frog → Snake\n\nA producer is a living thing that makes its own food from sunlight.\n\nWhich living thing in this chain is the producer? Type one word.',
    validation: { mode: 'text', answers: ['grass'] },
    hints: ['Look at the animals first. Animals have to eat other living things.', 'Which one in the chain does not eat anything? It makes its own food from sunlight.', 'The answer is grass.'],
  },
  {
    station: 'science', type: 'question', title: 'Specimen 3: The dark bulb',
    story: 'The AI built a tiny circuit and wants to see a light bulb glow. It connected a battery, a bulb and some wire, but the bulb stays dark. The AI cannot find the problem. It needs a human to look.',
    prompt: 'A circuit is a loop that electricity can travel around.\n\nThe loop is: battery → wire → switch → bulb → wire → back to the battery.\n\nEvery wire and part is connected well. The only problem is that the switch is OPEN, which means there is a gap in the loop.\n\nWhat do you need to do to the switch so the bulb lights up? Type one word: open or close.',
    validation: { mode: 'contains', answers: ['close'] },
    hints: ['Electricity needs a full loop with no gaps.', 'An open switch is a gap in the loop. You want to fill the gap.', 'You need to close the switch. The answer is close.'],
  },
  {
    station: 'science', type: 'question', title: 'Specimen 4: Three plants',
    story: 'The AI is growing three plants to learn what living things need. It forgot to take care of two of them. Help it work out which plant is doing fine.',
    prompt: 'Plants need sunlight, water and air to grow well.\n\nPlant A: sits by a sunny window and gets water every few days.\nPlant B: gets water every few days, but it is kept in a dark closet.\nPlant C: sits by a sunny window, but it never gets any water.\n\nOne week later, which plant is still healthy? Type A, B or C.',
    validation: { mode: 'text', answers: ['a', 'plant a'] },
    hints: ['Check each plant. Does it get both sunlight and water?', 'Plant B has no light. Plant C has no water.', 'Only Plant A has both. The answer is A.'],
  },
  {
    station: 'science', type: 'question', title: 'Specimen 5: Where does rain come from?',
    story: 'The last experiment is outside. The AI watches a cloud and wonders where its water came from. The water cycle has four steps and it just needs the right word for one of them.',
    prompt: 'Here is the water cycle:\n\nStep 1. The sun heats water in the ocean, and it rises into the air as invisible water vapor.\nStep 2. High up, the air is cold. The vapor cools down and turns back into tiny drops of water. The drops gather and make clouds.\nStep 3. The drops grow heavy and fall as rain or snow.\nStep 4. The water flows back to the ocean and it starts again.\n\nThe name for Step 2, when vapor cools and turns into drops, starts with C and ends with “-tion”. What is it called? Type one word.',
    solution: 'condensation',
    validation: { mode: 'contains', answers: ['condensation', 'condensing', 'condense'] },
    hints: ['Think about a cold glass of water on a hot day. Little drops appear on the outside of the glass.', 'Those drops come from vapor in the air that cooled down. The same thing happens high up when clouds form.', 'The word is condensation.'],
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
