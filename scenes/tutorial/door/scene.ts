import { explain } from '../../../explain/index.ts';
import { DOOR_EVENTS, doorNext, doorStart, type DoorState } from './model.ts';
import { drawDoor } from './picture.ts';

const outcomes = { open: 'Opens the door', closed: 'Leaves the door closed' };
const answer = (rule: DoorState | undefined) => {
  if (!rule || rule.door === 'locked') throw new Error('The key must unlock the door');
  return outcomes[rule.door];
};

export default explain({
  model: doorStart,
  events: DOOR_EVENTS, next: doorNext,
  draw: drawDoor,
  describe: ({ door }) => door === 'open' ? 'Open door, panel swung aside.'
    : door === 'locked' ? 'Locked door, panel shut and bolt in place.' : 'Closed door, panel shut and bolt withdrawn.',
  narrative(say) {
    say('door', {
      words: ({ rule }) => ({
        title: 'What will unlock do?',
        line: 'Watch the bolt on the right and the wide panel.',
        caption: 'A bolt holds the panel shut. Turning the key draws the bolt back. Getting through the doorway also takes a second movement, the swing of the panel. The lock mechanism decides whether the key does both jobs.',
        predict: { options: Object.values(outcomes), answer: answer(rule), reveal: 'rule' },
      }),
    });
    say('locked', {
      live: true,
      title: 'Try open twice',
      line: 'Press open, then unlock, then open again.',
      caption: 'After the first push, check the bolt. A refused push leaves it in place. Press unlock and pause before the second push. Which part moved? The two pushes test what that change allows.',
    });
    say('rule', {
      send: ['unlock'],
      words: ({ rule }) => ({
        title: `Unlocking ${answer(rule).toLowerCase()}`,
        line: 'Compare the bolt, the panel and the word below the door.',
        caption: rule?.door === 'open'
          ? 'A locked door must unlock before it opens. Here the key also swings the panel aside. One turn of the key did both jobs.'
          : 'A locked door must unlock before it opens. The word changes from locked to closed. The bolt disappears, but the panel stays put. Pressing open swings it aside. Here the key releases the panel and a separate push moves it.',
      }),
    });
  },
});
