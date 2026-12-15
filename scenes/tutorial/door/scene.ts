import { Scene, Succession } from '../../../src/index.ts';
import { stage } from '../../../explain/index.ts';
import { DOOR_EVENTS, doorNext, doorStart } from './model.ts';
import { drawDoor } from './picture.ts';

export default class DoorMachine extends Scene {
  override state = doorStart();

  override async construct() {
    const outcomes = { open: 'Opens the door', closed: 'Leaves the door closed' };
    const answer = (door: typeof this.state.door) => {
      if (door === 'locked') throw new Error('The key must unlock the door');
      return outcomes[door];
    };
    await stage(this).steps([
      {
        id: 'door',
        words: ({ rule }) => ({
          title: 'What will unlock do?',
          line: 'Watch the bolt on the right and the wide panel.',
          caption: 'You have the key. If you turn it once, can you walk through without touching the panel?',
          predict: { options: Object.values(outcomes), answer: answer(rule.door), reveal: 'rule' },
        }),
      },
      {
        id: 'locked', live: true,
        title: 'Try open twice',
        line: 'Press open, then unlock, then open again.',
        caption: 'Compare the two attempts to open the door. What does the first refusal tell you about the bolt? Which part must change before open can move the panel?',
      },
      {
        id: 'rule', send: ['unlock'],
        words: ({ rule }) => ({
          title: `Unlocking ${answer(rule.door).toLowerCase()}`,
          line: 'Compare the bolt, the panel and the word below the door.',
          caption: rule.door === 'open'
            ? 'A locked door must unlock before it opens. Here the key also swings the panel aside. How could you put the bolt back?'
            : 'A locked door must unlock before it opens. The word changes from locked to closed. The bolt disappears, but the panel stays put. Pressing open swings it aside. How could you put the bolt back without moving the panel?',
        }),
      },
    ], {
      events: DOOR_EVENTS, next: doorNext,
      draw: drawDoor,
      describe: ({ door }) => door === 'open' ? 'Open door, panel swung aside.'
        : door === 'locked' ? 'Locked door, panel shut and bolt in place.' : 'Closed door, panel shut and bolt withdrawn.',
      // Close the panel before its new word appears.
      transition: (c, { event }) => event === 'close'
        ? new Succession([c.morph('door:panel', { runTime: 0.3 }), c.rest({ runTime: 0.25 })])
        : c.rest({ runTime: 0.55 }),
    });
  }
}
