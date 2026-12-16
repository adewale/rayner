import { Succession } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { DOOR_EVENTS, doorNext, doorStart, type Door } from './model.ts';
import { drawDoor } from './picture.ts';

const outcomes = { open: 'Opens the door', closed: 'Leaves the door closed' };
const answer = (door: Door) => {
  if (door === 'locked') throw new Error('The key must unlock the door');
  return outcomes[door];
};

export default explain({
  model: doorStart,
  events: DOOR_EVENTS, next: doorNext,
  draw: drawDoor,
  describe: ({ door }) => door === 'open' ? 'Open door, panel swung aside.'
    : door === 'locked' ? 'Locked door, panel shut and bolt in place.' : 'Closed door, panel shut and bolt withdrawn.',
  // Close the panel before its new word appears.
  transition: (c, { event }) => event === 'close'
    ? new Succession([c.morph('door:panel', { runTime: 0.3 }), c.rest({ runTime: 0.25 })])
    : c.rest({ runTime: 0.55 }),
  narrative: [
    {
      id: 'door',
      words: ({ rule }) => ({
        title: 'What will unlock do?',
        line: 'Watch the bolt on the right and the wide panel.',
        caption: 'A bolt holds the panel shut. Turning the key draws the bolt back. Getting through the doorway also takes a second movement, the swing of the panel. The lock mechanism decides whether the key does both jobs.',
        predict: { options: Object.values(outcomes), answer: answer(rule.door), reveal: 'rule' },
      }),
    },
    {
      id: 'locked', live: true,
      title: 'Try open twice',
      line: 'Press open, then unlock, then open again.',
      caption: 'The first push meets the bolt, so the panel cannot move. Unlocking withdraws the bolt. From that moment the door is free to swing, even if it still looks shut.',
    },
    {
      id: 'rule', send: ['unlock'],
      words: ({ rule }) => ({
        title: `Unlocking ${answer(rule.door).toLowerCase()}`,
        line: 'Compare the bolt, the panel and the word below the door.',
        caption: rule.door === 'open'
          ? 'A locked door must unlock before it opens. Here the key also swings the panel aside. One turn of the key did both jobs.'
          : 'A locked door must unlock before it opens. The word changes from locked to closed. The bolt disappears, but the panel stays put. Pressing open swings it aside. Here the key releases the panel and a separate push moves it.',
      }),
    },
  ],
});
