import { Scene, Succession } from '../../../src/index.ts';
import { stage, Machine, view } from '../../../explain/index.ts';
import { DOOR_EVENTS, doorNext, doorStart, type DoorEvent, type DoorState } from './model.ts';
import { drawDoor } from './picture.ts';

// A machine explainer: the model in model.ts drives the door, the picture is a view of the state,
// and the step where the machine last plays is live, so the reader presses the events there.
export default class DoorMachine extends Scene {
  override state: DoorState = doorStart();

  override async construct() {
    const s = stage(this);
    const door = view(this, (st, _shown, drawing) => drawDoor(st, drawing.look), { drawing: s.drawing });
    const machine = new Machine<DoorState, DoorEvent>(this, {
      start: doorStart(), events: DOOR_EVENTS, next: doorNext, views: [door],
      // Close the panel before its new word appears. All other events use keyed sync.
      transition: { close(t) {
        const c = t.choreograph(door);
        return new Succession([c.morph('door:panel', {runTime: 0.3}), c.rest({runTime: 0.25})]);
      } },
    });

    await this.step('door', {
      title: 'Open, closed or locked?',
      line: 'After you unlock the door, is it open?',
      caption: 'The door starts open. Close it, then lock it. What does one turn of the key change?',
      predict: { options: ['Opens the door', 'Leaves the door closed'], answer: 'Leaves the door closed' },
    });
    await s.enter(door, { describe: () => `A door, ${this.state.door}` });

    await this.step('locked', {
      title: 'Unlocking leaves the door closed',
      line: 'Try open. Then try unlock followed by open.',
      caption: 'A locked door must unlock before it opens. Try open while the bolt is out and read the refusal. Unlock retracts the bolt. You still have to press open.',
    });
    await machine.sendSequence(['close', 'lock']);
  }
}
