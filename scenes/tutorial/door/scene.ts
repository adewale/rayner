import { Scene, Succession } from '../../../src/index.ts';
import { stage, Machine } from '../../../explain/index.ts';
import { DOOR_EVENTS, doorNext, doorStart } from './model.ts';
import { drawDoor } from './picture.ts';

// A machine explainer: the model in model.ts drives the door, the picture is a view of the state,
// and the step where the machine last plays is live, so the reader presses the events there.
export default class DoorMachine extends Scene {
  override state = doorStart();

  override async construct() {
    const s = stage(this);
    const door = s.view(drawDoor, 'center');
    const machine = new Machine(this, {
      events: DOOR_EVENTS, next: doorNext, views: [door],
      // Close the panel before its new word appears. All other events use keyed sync.
      transition: { close(t) {
        const c = t.choreograph(door);
        return new Succession([c.morph('door:panel', {runTime: 0.3}), c.rest({runTime: 0.25})]);
      } },
    });

    const toLock = ['close', 'lock'] as const;
    const unlocked = machine.preview([...toLock, 'unlock']).at(-1)!;
    if (unlocked.door === 'locked') throw new Error('The key must unlock the door');
    const outcomes = { open: 'Opens the door', closed: 'Leaves the door closed' };
    const answer = outcomes[unlocked.door];
    await this.step('door', {
      title: 'Open, closed or locked?',
      line: 'After you unlock the door, is it open?',
      caption: 'The door starts open. Watch it close and lock in the next step. Predict what the unlock button will do on its own.',
      predict: { options: Object.values(outcomes), answer },
    });
    await s.enter(door, { describe: () => `A door, ${this.state.door}` });

    await this.step('locked', {
      title: `Unlocking ${answer.toLowerCase()}`,
      line: 'Which button moves the panel?',
      caption: 'A locked door must unlock before it opens. Press open while the bolt is out and read the refusal. Press unlock and watch the bolt. Try open again and see whether the panel moves or you get another refusal.',
    });
    await machine.sendSequence(toLock);
  }
}
