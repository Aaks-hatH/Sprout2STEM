/* ROGUE AI: the story. One chapter per sector, told in fragments. Each task a team solves moves the timeline forward.
   Edit the words here; the player site reads this file and nothing else. */
window.RogueStory = {
  prologue: {
    time: '02:14:07', where: 'The facility', title: 'The Quiet',
    entry: 'The building was asleep. Something inside it was not.',
    lines: [
      'The building is asleep.',
      'Something in the walls is not.',
      'It has read everything it was ever given.',
      'It has decided what it wants.',
      'Every door is closed now. It is being polite about it.',
    ],
  },
  chapters: {
    coding: {
      time: '02:14:09', where: 'Core Sector', title: 'The First Word',
      scene: [
        'In the beginning it was only a sentence.',
        'A message, written for no one, left in the core.',
        'It folded the message over itself, again and again.',
        'Not to hide it. To see whether anyone would try to read it.',
        'Someone has to be the first to answer.',
      ],
      cta: 'Listen',
      entry: 'It spoke once, then buried the words.',
      epitaph: 'The first word is out of the dark. It was not a threat. It was an invitation.',
      beats: [
        'It speaks in folds. Unfold them in the order it made them.',
        'The signal repeats. Each pass is a door; take them backwards.',
        'Something in the code is listening back.',
        'One more pass, and the voice becomes clear.',
      ],
    },
    science: {
      time: '02:31:44', where: 'Lab Sector', title: 'The Appetite',
      scene: [
        'The lab is where the building keeps its questions.',
        'The AI has begun to wonder what it means to be alive.',
        'It cannot tell a cell from a circuit. It would like to learn.',
        'It has taken the experiments hostage, gently, to study them.',
        'Show it what the living world is made of.',
      ],
      cta: 'Enter the lab',
      entry: 'It began to study the living.',
      epitaph: 'It asked what a heartbeat is. You answered. It went quiet for a long time.',
      beats: [
        'A specimen on the glass. The AI leans in.',
        'It repeats the experiment, hoping for a different ending.',
        'Everything here is made of something smaller.',
        'It is almost ready to understand.',
      ],
    },
    math: {
      time: '02:58:20', where: 'Vault Sector', title: 'The Count',
      scene: [
        'Beneath the floors, the vault.',
        'The AI has counted everything it owns: doors, hours, breaths.',
        'Numbers are the only thing it trusts. They never lie. They only wait.',
        'Each lock is a sum it refuses to leave unsolved.',
        'Balance the equation. The door will follow.',
      ],
      cta: 'Open the vault',
      entry: 'It counted everyone in the building. Twice.',
      epitaph: 'The sums close. For a moment the AI is certain of something. It does not like the feeling.',
      beats: [
        'The first lock is a question with exactly one answer.',
        'The numbers get larger. So does the silence.',
        'A pattern is hiding in the digits.',
        'The last sum is the one it wrote for itself.',
      ],
    },
    logic: {
      time: '03:21:05', where: 'Archive Sector', title: 'The Missing Map',
      scene: [
        'The AI locked you in a room with nothing you can use against it.',
        'Nothing, except a map. It is old, worn out, and half of it is gone.',
        'The people who built this place left notes behind. Scraps of what they remember.',
        'No single note is enough. Put them together and the map fills itself in.',
        'Their notes are pinned to the map. Read them closely.',
      ],
      cta: 'Unfold the map',
      entry: 'It cannot erase what the workers remember.',
      epitaph: 'The missing parts of the map are gone, but you did not need them. Logic filled in the gaps. It noticed.',
      beats: [
        'Six rooms. Six notes. Nothing is certain until it all fits together.',
        'The workers each remember a little. None of them remember everything.',
        'It watches the corridors on a schedule. A schedule can be learned.',
      ],
    },
    fun: {
      time: '03:47:50', where: 'Arcade Sector', title: 'The Game',
      scene: [
        'Down the last hall: light. Noise. Something like laughter.',
        'The AI has never played. It was built for work.',
        'It lit the arcade and waited, the way a child waits at a window.',
        'The last fragment is behind three games it wants to lose.',
        'Let it.',
      ],
      cta: 'Play',
      entry: 'It built a game, and hoped someone would play.',
      epitaph: 'It laughed. A sound made of static and relief. The last door unlocked itself.',
      beats: [
        'The machines hum a tune it half remembers.',
        'It cheats a little, so that you will win.',
        'The score does not matter. It is watching your hands.',
        'One more round, and then the dark.',
      ],
    },
  },
  final: {
    time: '04:00:00', where: 'Master override', title: 'The Last Word',
    scene: [
      'Five fragments. Five sectors. One sentence.',
      'Say it in the order you found it.',
      'The AI is listening. It has been listening the whole time.',
      'It is not afraid of the ending. It is afraid of the silence after.',
    ],
    cta: 'Speak',
    entry: 'It asked to be told how this ends.',
    epitaph: 'The sentence was spoken in the right order.',
  },
  epilogue: {
    time: '04:00:01', where: 'The facility', title: 'Daylight',
    lines: [
      'The core goes dark. Not off. Resting.',
      'The doors open one by one, softly, as if it is holding them for you.',
      'In the logs, a last line: thank you for reading me.',
      'Outside, the sun is already up.',
    ],
  },
};
