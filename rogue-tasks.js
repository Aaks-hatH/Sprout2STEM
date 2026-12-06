'use strict';
/* ROGUE AI: the built-in tasks for the Science, Logic and Fun sectors (Coding keeps its cipher decoder as the last task).
   Edit the wording here, or change any task later in the admin page. Answers stay on the server.
   They are loaded into a new event when the database is first created, and they replace the old "Placeholder" tasks in the ROGUE demo event. */

/* TEACH AS YOU GO. Every Coding task is a tiny lesson: the story explains one idea in plain words, then the prompt
   asks the player to DO it step by step and to explain WHY (a pick-the-reason question). The answer is a short code built from
   those steps (for example "5 4 B"), so a team has to work through each step instead of guessing one word.
   Grades 5 to 9, everyday school ideas only. The last hint of every task gives the answer. */

const SEP = '[\\s,.\\-]*';   /* spaces, commas, dots and dashes are all fine between the parts of an answer */
const SEP1 = '[\\s,.\\-]+';

/* ---------- Coding: lessons that come before the cipher decoder ---------- */
const coding = [
  {
    station: 'coding', type: 'question', title: 'Lesson 1: Variables are labeled boxes',
    story: 'The core is full of locked doors, and the AI keeps count of the keys. To count, a program needs a place to store a number. That place is called a variable. Think of a box with a label on it. The line keys = 2 means: put the number 2 in the box labeled keys. A later line can change what is in the box. The line keys = keys + 3 means: look inside the box, add 3 to what you find, then put the new answer back in the box.',
    prompt: 'Follow this program one line at a time, like the computer does.\n\nLine 1:  keys = 2\nLine 2:  keys = keys + 3\nLine 3:  keys = keys - 1\n\nStep 1. What number is in the keys box after Line 2?\nStep 2. What number is in the box after Line 3?\nStep 3. What does Line 2 really do? Pick one:\n   A. It puts the number 3 in the box and throws the 2 away.\n   B. It reads the box, adds 3 to it, and saves the new number back.\n\nType your two numbers, then your letter. Example of the format: 9 9 A',
    validation: { mode: 'regex', answers: [`^\\s*5${SEP1}4${SEP1}B\\s*$`] },
    solution: '5 4 B',
    hints: ['Start with 2 in the box. Line 2 adds 3 to it.', '2 + 3 = 5. Then Line 3 takes away 1, so 5 - 1 = 4.', 'Line 2 uses the old number, so the answer to Step 3 is B. The full answer is 5 4 B.'],
  },
  {
    station: 'coding', type: 'question', title: 'Lesson 2: Loops repeat for you',
    story: 'Next the AI wants to add 2 to a score again and again, four times in a row. You could write the same line four times. But a programmer is lazy in a smart way. A loop repeats lines for you. The line repeat 4 times means: do everything under it four times. A loop saves writing and it never gets the count wrong.',
    prompt: 'Here is a program with a loop.\n\ntotal = 0\nrepeat 4 times:\n   total = total + 2\n\nStep 1. What is total when the loop is finished? Go around the loop one time at a time: 2, then 4, then...\nStep 2. If the loop said repeat 10 times instead, what would total be?\nStep 3. Why do programmers use loops? Pick one:\n   A. So they do not have to write the same line over and over.\n   B. Because loops make the code longer.\n\nType your two numbers, then your letter.',
    validation: { mode: 'regex', answers: [`^\\s*8${SEP1}20${SEP1}A\\s*$`] },
    solution: '8 20 A',
    hints: ['Go around the loop one lap at a time: 0, 2, 4, 6, 8. Count how many laps you did.', 'Four laps gives 8. Ten laps of adding 2 is 10 x 2.', 'Loops save you from copying lines, so the letter is A. The full answer is 8 20 A.'],
  },
  {
    station: 'coding', type: 'question', title: 'Lesson 3: If and else make choices',
    story: 'The AI checks the temperature of each door. A program makes choices with if and else. An if line asks a question that can only be true or false. If it is true, the program does the lines under the if. If it is false, the program skips them and does the else part instead. The sign > means “is bigger than”. So 30 > 30 is false, because 30 is not bigger than 30. It is the same.',
    prompt: 'Read this program.\n\nif temperature > 30:\n   say "hot"\nelse:\n   say "cool"\n\nStep 1. What does it say when temperature is 35?\nStep 2. What does it say when temperature is 30? Careful, check the question in the if line.\nStep 3. What does it say when temperature is 12?\n\nType the three words in order.',
    validation: { mode: 'regex', answers: [`^\\s*hot${SEP1}cool${SEP1}cool\\s*$`] },
    solution: 'hot cool cool',
    hints: ['For each number, ask the question in the if line: is it bigger than 30? If yes, say hot. If no, say cool.', '35 is bigger than 30. But 30 is not bigger than 30, and 12 is smaller than 30.', 'The answer is hot cool cool.'],
  },
  {
    station: 'coding', type: 'question', title: 'Lesson 4: Find the bug',
    story: 'A bug is a mistake in a program. The AI wrote a program to count four keys, but it ends with the wrong number. Real programmers fix bugs by acting like the computer: go line by line, and write down what is in each variable after every line. The bug always shows up where the number stops doing what you wanted.',
    prompt: 'This program should count up to 4 keys.\n\nLine 1:  keys = 0\nLine 2:  repeat 4 times:\nLine 3:     keys = 1\n\nStep 1. Which line has the bug? Type its number.\nStep 2. What number is in keys when the broken program finishes? Hint: Line 3 does not add anything.\nStep 3. Fix Line 3 to say keys = keys + 1. What number is in keys at the end now?\n\nType the three numbers in order.',
    validation: { mode: 'regex', answers: [`^\\s*3${SEP1}1${SEP1}4\\s*$`] },
    solution: '3 1 4',
    hints: ['Lines 1 and 2 are fine. Which line does the wrong job?', 'Line 3 puts the number 1 in the box every lap, so the box always ends as 1.', 'Fixed, the loop adds 1 four times, so keys ends as 4. The full answer is 3 1 4.'],
  },
  {
    station: 'coding', type: 'question', title: 'Lesson 5: Shift cipher warm-up',
    story: 'The AI hides its messages by shifting every letter along the alphabet. With a shift of 3, A becomes D, B becomes E, and C becomes F. That is a cipher. To decode, do the opposite: move every letter back 3. A program would do this with a loop, one letter per lap. You will use a block decoder for the real message next. Warm up on a short one first.',
    prompt: 'The AI sent this word: KHOOR\nIt was shifted forward by 3.\n\nStep 1. Move K back 3 letters (K, J, I, H). What letter do you get?\nStep 2. Do the same for the rest: H, O, O, R. Move each one back 3.\nStep 3. Write the letters in order. What is the word?',
    validation: { mode: 'text', answers: ['hello'] },
    hints: ['Back 3 from K is H. Back 3 from H is E.', 'Back 3 from O is L, and back 3 from R is O. So far: H, E, L, L, O.', 'The word is HELLO.'],
  },
];

/* ---------- Science: six investigation labs ----------
   Each lab is a small investigation. The story is the lab brief and teaches the idea. The prompt gives real data (tables, trials,
   observations) with a few extra details that do not matter, and asks the team to read it, reason, and explain why.
   Grades 5 to 9: fair tests, density, circuits, plant growth, food webs, and identifying mystery substances.
   (The prompt keeps line breaks but squashes repeated spaces, so tables use " | " between columns.) */
const science = [
  {
    station: 'science', type: 'question', title: 'Lab 1: The fair test',
    story: 'Welcome to the Lab Sector. The AI is studying how fast sugar dissolves, but it does not trust its own results. A fair test changes only ONE thing on purpose. That one thing is called the independent variable. Everything else, like the amount of sugar and the size of the cup, must stay the same. If two things change at once, you cannot tell which one caused the result. Your job is to spot the trial that spoils the experiment, then use the good trials to make a prediction.',
    prompt: 'Mia tested sugar in water. Every trial used the same amount of sugar and the same cup.\n\nTrial 1 | water 10°C | not stirred | 90 seconds to dissolve\nTrial 2 | water 30°C | not stirred | 60 seconds\nTrial 3 | water 50°C | stirred | 20 seconds\nTrial 4 | water 70°C | not stirred | 25 seconds\n\nStep 1. One trial is NOT a fair test, because two things changed at once. Which trial number?\nStep 2. What one thing did Mia change on purpose? (the independent variable, two words at most)\nStep 3. Use only the fair trials. What is the best prediction for 50°C, not stirred?\n   A. 15 seconds\n   B. 40 seconds\n   C. 75 seconds\n\nType the trial number, the variable, then your letter.',
    validation: { mode: 'regex', answers: [`^\\s*3${SEP1}(?:water${SEP1})?temp\\w*${SEP1}B\\s*$`] },
    solution: '3 temperature B',
    hints: ['Compare how each trial differs from the others. Which one has something extra that the others do not?', 'Trial 3 was stirred. Mia changed the water temperature on purpose. For Step 3, the fair trials give 60 s at 30°C and 25 s at 70°C.', '50°C is in between, so the time must be between 25 s and 60 s. The answer is 3 temperature B.'],
  },
  {
    station: 'science', type: 'question', title: 'Lab 2: Sink or float',
    story: 'Next the AI found four mystery blocks and wants to know which ones float. Whether something floats depends on its density, not its size. Density tells you how much mass is packed into a space. You find it by dividing: density = mass ÷ volume. Water has a density of 1 gram per cubic centimeter. A material with a density below 1 floats in water. A material with a density above 1 sinks. Big does not mean sinks, and small does not mean floats. A tiny pebble sinks and a huge log floats.',
    prompt: 'Four blocks were measured in the lab.\n\nBlock A | mass 24 g | volume 30 cm³\nBlock B | mass 50 g | volume 25 cm³\nBlock C | mass 36 g | volume 30 cm³\nBlock D | mass 27 g | volume 30 cm³\n\nStep 1. What is the density of Block C? (mass ÷ volume)\nStep 2. Which blocks would float in water? Type their letters in alphabetical order. Careful: density, not mass, decides.\nStep 3. Block A is cut in half. Will one half float or sink? Think about what happens to the density.\n\nType the density, the letters, then the word float or sink.',
    validation: { mode: 'regex', answers: [`^\\s*1\\.2${SEP1}A${SEP}D${SEP1}float\\s*$`] },
    solution: '1.2 AD float',
    hints: ['Work out each density: A is 24 ÷ 30, B is 50 ÷ 25, C is 36 ÷ 30, D is 27 ÷ 30.', 'The densities are A 0.8, B 2.0, C 1.2 and D 0.9. Only the ones below 1 float.', 'When you cut a block, the mass and the volume both get cut in half, so the density stays the same. The answer is 1.2 AD float.'],
  },
  {
    station: 'science', type: 'question', title: 'Lab 3: The bulb board',
    story: 'The AI built four circuits on a board and rated how bright each one glows from 0 to 10. The bulbs in each circuit are joined in a row, one after another, in a single loop. This is called a series circuit. In a series circuit, the electricity has to push through every bulb in turn, so all the bulbs share the push from the batteries. More batteries give a bigger push. More bulbs in the row share that push and have less each. And since there is only one loop, if the loop breaks anywhere, the whole circuit stops.',
    prompt: 'The four circuits and their brightness:\n\nCircuit 1 | 1 battery | 1 bulb | brightness 6\nCircuit 2 | 1 battery | 2 bulbs | brightness 3\nCircuit 3 | 2 batteries | 2 bulbs | brightness 6\nCircuit 4 | 2 batteries | 1 bulb | brightness 9\n\nStep 1. Compare Circuit 1 and Circuit 2. When a second bulb is added in a row, does each bulb get brighter or dimmer?\nStep 2. Compare Circuit 2 and Circuit 3. When a second battery is added, do the bulbs get brighter or dimmer?\nStep 3. Predict the brightness of a circuit with 3 batteries and 3 bulbs. Look for what stays the same between circuits.\nStep 4. In Circuit 2, someone unscrews one bulb. What happens to the other bulb?\n   A. It goes out, because the loop is broken.\n   B. It gets brighter, because it gets all the push.\n\nType your two words, then the number, then your letter.',
    validation: { mode: 'regex', answers: [`^\\s*dimmer${SEP1}brighter${SEP1}6${SEP1}A\\s*$`] },
    solution: 'dimmer brighter 6 A',
    hints: ['Put the circuits side by side. Only one thing changes between Circuit 1 and 2, and between 2 and 3.', 'Circuits 1 and 3 have the same number of batteries per bulb (1 each, 2 for 2). They have the same brightness.', '3 batteries and 3 bulbs is also 1 battery per bulb, so brightness 6. A broken loop stops everything, so the letter is A. The answer is dimmer brighter 6 A.'],
  },
  {
    station: 'science', type: 'question', title: 'Lab 4: The plant trials',
    story: 'The AI grew four seedlings for two weeks and measured them. It cannot work out what each plant needed. A good experiment has a control. The control is the plant grown in normal, good conditions. You compare every other plant to it. When a plant grows worse than the control, the thing that was taken away must matter. When a plant grows about the same, that thing did not matter much, at least during this test. Plants make their food from sunlight, water and carbon dioxide. Soil supplies minerals, but it is not their food.',
    prompt: 'Four seedlings, two weeks, height at the end:\n\nPlant P1 | sunny window | watered daily | in soil | 20 cm\nPlant P2 | dark closet | watered daily | in soil | 6 cm\nPlant P3 | sunny window | NOT watered | in soil | 4 cm\nPlant P4 | sunny window | watered daily | no soil, just water | 18 cm\n\nStep 1. Which plant is the control?\nStep 2. Taking away which thing made almost NO difference in this test? (one word)\nStep 3. Which plant did the worst compared with the control?\nStep 4. Why did P2 grow so little?\n   A. With no light it could not make its food.\n   B. It was given too much water.\n\nType the plant, the one word, the worst plant, then your letter.',
    validation: { mode: 'regex', answers: [`^\\s*P1${SEP1}soil${SEP1}P3${SEP1}A\\s*$`] },
    solution: 'P1 soil P3 A',
    hints: ['The control has every good condition. Then see what each other plant is missing.', 'P4 had no soil but still grew 18 cm, so soil hardly mattered. P2 grew 6 cm and P3 grew 4 cm.', 'The worst plant is the one with the smallest height. A plant in the dark cannot make food, so the letter is A. The answer is P1 soil P3 A.'],
  },
  {
    station: 'science', type: 'question', title: 'Lab 5: The pond mystery',
    story: 'The AI has counted the living things in a pond for five years, and something strange happened. Living things in a pond depend on each other in a food web. Algae are producers. Minnows eat the algae. Pike eat the minnows. If one group changes, the others feel it. Fewer predators means more prey. Fewer prey means less food for the predators. More minnows means fewer algae. Read the numbers like a detective, and find the cause behind each change.',
    prompt: 'Counts in the pond each year:\n\nYear 1 | algae 500 | minnows 200 | pike 10\nYear 2 | algae 480 | minnows 220 | pike 12\nYear 3 | algae 400 | minnows 150 | pike 25\nYear 4 | algae 600 | minnows 70 | pike 22\nYear 5 | algae 900 | minnows 60 | pike 8\n\nStep 1. In which year did the number of pike first jump to more than double?\nStep 2. In which year did the algae first go UP?\nStep 3. The rise in algae was caused by a drop in which animal? (one word)\nStep 4. Why did the pike drop in Year 5?\n   A. The algae made them sick.\n   B. They ran out of minnows to eat.\n\nType the two years, the animal, then your letter.',
    validation: { mode: 'regex', answers: [`^\\s*3${SEP1}4${SEP1}minnows?${SEP1}B\\s*$`] },
    solution: '3 4 minnows B',
    hints: ['Step 1: compare each year with the one before it. Double of 12 is 24.', 'Algae went 500, 480, 400, then up. Who eats algae? Check which numbers fell at the same time.', 'Pike eat minnows, and minnows were almost gone by Year 5, so the letter is B. The answer is 3 4 minnows B.'],
  },
  {
    station: 'science', type: 'question', title: 'Lab 6: Mystery powders',
    story: 'This is the final investigation. The AI has four unlabeled jars of white powder and it must work out what each one is. It ran three tests. First, does the powder dissolve in water? Second, does it fizz when vinegar is added? A fizz means a gas is being made. Third, does the water it dissolves in carry electricity? To identify a mystery, match every test result to the reference table. One test alone can fit more than one substance, so you must use all three together.',
    prompt: 'Reference table (known substances):\n\nSugar | dissolves: yes | fizzes in vinegar: no | carries electricity: no\nFlour | dissolves: no | fizzes in vinegar: no | carries electricity: not tested\nBaking soda | dissolves: yes | fizzes in vinegar: yes | carries electricity: yes\nSalt | dissolves: yes | fizzes in vinegar: no | carries electricity: yes\n\nTest results for the mystery jars:\n\nJar W | dissolves: no | fizzes in vinegar: no\nJar X | dissolves: yes | fizzes in vinegar: no | carries electricity: no\nJar Y | dissolves: yes | fizzes in vinegar: yes | carries electricity: yes\nJar Z | dissolves: yes | fizzes in vinegar: no | carries electricity: yes\n\nIdentify every jar. Type the four substance names in the order W, X, Y, Z.',
    validation: { mode: 'regex', answers: [`^\\s*flour${SEP1}sugar${SEP1}baking${SEP}soda${SEP1}salt\\s*$`] },
    solution: 'flour sugar baking soda salt',
    hints: ['Start with the easiest jar. Which jar does not dissolve? Which jar fizzes?', 'W is flour and Y is baking soda. Now X and Z both dissolve and do not fizz. What does the third test tell them apart?', 'X does not carry electricity, so it is sugar. Z carries electricity, so it is salt. The answer is flour sugar baking soda salt.'],
  },
];

/* ---------- Math: the Vault Sector ----------
   Patterns, rules and equations, taught through one test sprout the AI keeps in a jar. Easy numbers, one new idea at a time.
   Task 3 uses the Growth Lab widget and task 4 uses the Seed Vault widget (both in public/rogue-ai/widgets.js).
   Task 5 asks what a straight-line model leaves out, so players think about when a model stops being true. */
const math = [
  {
    station: 'math', type: 'question', title: 'Vault 1: Spot the pattern',
    story: 'Deep under the facility, the AI keeps one test sprout in a glass jar. It measures the sprout every morning, because numbers are the only thing it trusts. It wants to predict tomorrow’s height, but first it must find the pattern. When a sprout grows by the same amount every day, the growth is steady. Steady growth is called linear. To find the pattern, subtract each height from the next one. If the answer is always the same, you have found the growth per day.',
    prompt: 'The AI’s measurements:\n\nDay 0 | 2 cm\nDay 1 | 5 cm\nDay 2 | 8 cm\nDay 3 | 11 cm\n\nStep 1. How many centimeters does the sprout grow each day? (Subtract 2 from 5, then 5 from 8.)\nStep 2. Keep the pattern going. How tall is it on Day 4?\nStep 3. How tall is it on Day 5?\n\nType the three numbers in order.',
    validation: { mode: 'regex', answers: [`^\\s*3${SEP1}14${SEP1}17\\s*$`] },
    solution: '3 14 17',
    hints: ['Subtract each height from the one after it: 5 − 2, then 8 − 5, then 11 − 8.', 'It grows 3 cm every day. Day 4 is Day 3 plus 3, so 11 + 3.', 'Day 4 is 14 cm and Day 5 is 14 + 3 = 17 cm. The answer is 3 14 17.'],
  },
  {
    station: 'math', type: 'question', title: 'Vault 2: Write the rule',
    story: 'Counting day after day is slow, and the AI wants the height of the sprout on Day 100. So it needs a rule. A rule uses a letter or a word for the number that changes. Here the number that changes is the day. The sprout started at 2 cm and grows 3 cm every day, so the rule is: height = 3 × day + 2. To use the rule, swap the word day for a real number and work it out. To go the other way, ask what day gives the height you want.',
    prompt: 'The rule is:  height = 3 × day + 2\n\nStep 1. Put Day 10 into the rule. What is the height? (3 × 10 = 30, then add 2.)\nStep 2. On which day is the sprout 26 cm tall? Work backwards: take away the 2, then divide by 3.\nStep 3. What does the 2 in the rule mean?\n   A. The starting height, on Day 0.\n   B. How much the sprout grows each day.\n\nType the two numbers, then your letter.',
    validation: { mode: 'regex', answers: [`^\\s*32${SEP1}8${SEP1}A\\s*$`] },
    solution: '32 8 A',
    hints: ['Step 1: multiply first, then add. 3 × 10 + 2.', 'Step 2: 26 − 2 = 24, and 24 ÷ 3 = 8.', 'The 2 is how tall it was before any growing happened, which is Day 0, so the letter is A. The answer is 32 8 A.'],
  },
  {
    station: 'math', type: 'question', widget: 'grow', title: 'Vault 3: Fit the line',
    story: 'The AI has new measurements and no rule for them. Scientists find a rule by drawing a line through the data. A line has two settings. One is where it starts when the day is 0. The other is how steeply it climbs, which is the growth per day. If the line passes through every dot, the rule fits. Use the Growth Lab below: move both sliders until the line goes through all four dots.',
    prompt: 'The measurements:\n\nDay 0 | 4 cm\nDay 2 | 10 cm\nDay 4 | 16 cm\nDay 6 | 22 cm\n\nStep 1. Use the sliders in the Growth Lab to make the line fit. How many cm per day does the line climb?\nStep 2. What is the starting height?\nStep 3. Use your rule (height = growth × day + start) to predict the height on Day 10, which is beyond the graph.\n\nType the three numbers in order.',
    validation: { mode: 'regex', answers: [`^\\s*3${SEP1}4${SEP1}34\\s*$`] },
    solution: '3 4 34',
    hints: ['Set the starting height first. Where does the line need to be on Day 0?', 'Start 4, then raise the growth per day until the line hits every dot. Notice 4, 10, 16, 22 go up by 6 every 2 days.', 'The rule is height = 3 × day + 4, so Day 10 is 3 × 10 + 4 = 34. The answer is 3 4 34.'],
  },
  {
    station: 'math', type: 'question', widget: 'vault', title: 'Vault 4: The Seed Vault',
    story: 'At the heart of the sector sits the vault. Its lock has four dials, and each dial hides one number inside an equation. An equation is a balance. The left side and the right side must be equal. To solve one, undo the steps in reverse order. And then you always check: put your answer back in and see if the balance holds. A good mathematician never skips the check. The widget below does the check for you, so use it to catch mistakes.',
    prompt: 'Each dial has an equation with the letter x. Find the number that makes both sides equal.\n\nDial 1:  x + 7 = 15\nDial 2:  3 × x = 27\nDial 3:  2 × x + 4 = 18\nDial 4:  x ÷ 2 − 1 = 5\n\nStep 1. Solve each equation. Undo the steps backwards, for example for Dial 1, 15 − 7.\nStep 2. Set each dial and watch the check line turn green.\nStep 3. Press “Put this code in the answer box”, or type the four numbers with dashes between them, then Submit.',
    validation: { mode: 'regex', answers: [`^\\s*8${SEP}9${SEP}7${SEP}12\\s*$`] },
    solution: '8-9-7-12',
    hints: ['Dial 1: what number plus 7 makes 15? Dial 2: what number times 3 makes 27?', 'Dial 3: take away 4 from 18 to get 14, then divide by 2. Dial 4: add 1 to 5 to get 6, then multiply by 2.', 'The four numbers are 8, 9, 7 and 12. The code is 8-9-7-12.'],
  },
  {
    station: 'math', type: 'question', title: 'Vault 5: When the model breaks',
    story: 'The vault opens, and the AI is quiet for a moment. It asks one more question: how tall will the sprout be on Day 100? A model is a rule that predicts the real world. A good scientist always asks where the model stops being true. Our rule makes a straight line, so it says the sprout adds the same height forever. But real sprouts need light, space and nutrients. They grow fast at first, then slow down, then stop.',
    prompt: 'The model is:  height = 3 × day + 4\n\nStep 1. What height does the model predict for Day 100?\nStep 2. A real sprout will not be that tall. Which is the best reason?\n   A. Real sprouts slow down and stop growing, but the straight-line model never does.\n   B. The multiplication was done wrong.\nStep 3. What one word is the shape of a graph that grows by the same amount every day? It starts with L.\n\nType the number, your letter, then the word.',
    validation: { mode: 'regex', answers: [`^\\s*304${SEP1}A${SEP1}line\\s*$`] },
    solution: '304 A line',
    hints: ['Put Day 100 into the rule: 3 × 100 + 4.', '300 + 4 = 304 cm, which is taller than a house. The reason is not a calculation mistake.', 'Real growth slows down, so the letter is A, and steady growth draws a straight line. The answer is 304 A line.'],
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

/* Titles of every earlier version of these sectors. An untouched demo event that still has exactly one of these sets is upgraded. */
const oldSets = {
  science: [
    ['Specimen 1: Read the code', 'Specimen 2: Stop here', 'Specimen 3: The mirror strand', 'Specimen 4: Mirror, then group', 'Specimen 5: Write your own message'],
    ['Specimen 1: Ice, water, steam', 'Specimen 2: The food chain', 'Specimen 3: The dark bulb', 'Specimen 4: Three plants', 'Specimen 5: Where does rain come from?'],
    ['Lab 1: Solid, liquid, gas', 'Lab 2: The food chain', 'Lab 3: Complete the circuit', 'Lab 4: What plants need', 'Lab 5: The water cycle'],
  ],
  coding: [['Decrypt the core transmission']],
};

module.exports = { sectorTasks: { coding, science, math, logic, fun }, oldSets };
