import { Scene, Succession } from '../../../src/index.ts';
import { stage, isRefusal } from '../../../explain/index.ts';
import { DOOR_EVENTS, doorNext, doorStart } from './model.ts';
import { drawDoor } from './picture.ts';

export default class DoorMachine extends Scene {
  override state = doorStart();

  override async construct() {
    const unlocked = doorNext(this.state, 'unlock');
    if (isRefusal(unlocked) || unlocked.door === 'locked') throw new Error('The key must unlock the door');
    const outcomes = { open: 'Opens the door', closed: 'Leaves the door closed' };
    const answer = outcomes[unlocked.door];
    await stage(this).steps([
      {
        id: 'door',
        title: 'What will unlock do?',
        line: 'Watch the bolt on the right and the wide panel.',
        caption: 'You have the key. If you turn it once, can you walk through without touching the panel?',
        predict: { options: Object.values(outcomes), answer, reveal: 'rule' },
      },
      {
        id: 'locked', live: true,
        title: 'Try open twice',
        line: 'Press open, then unlock, then open again.',
        caption: 'Read the first refusal. Pause after unlock. Which part moved? Compare the two attempts to open the door. Advance to see just the effect of the key.',
      },
      {
        id: 'rule', send: ['unlock'],
        title: `Unlocking ${answer.toLowerCase()}`,
        line: 'Here is the locked door after unlock alone.',
        caption: 'A locked door must unlock before it opens. The bolt disappears. The panel stays in place until you press open. How could you put the bolt back without moving the panel?',
      },
    ], {
      events: DOOR_EVENTS, next: doorNext,
      draw: drawDoor,
      describe: state => `A door, ${state.door}`,
      // Close the panel before its new word appears.
      transition: (c, { event }) => event === 'close'
        ? new Succession([c.morph('door:panel', { runTime: 0.3 }), c.rest({ runTime: 0.25 })])
        : c.rest({ runTime: 0.55 }),
    });
  }
}
