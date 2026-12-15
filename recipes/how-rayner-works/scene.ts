import { Scene } from 'rayner';
import { Machine, stage } from 'rayner/explain';
import { events, next, start } from './model.ts';
import { seats, sign } from './picture.ts';

export default class HowRaynerWorks extends Scene {
  override state = start;

  override async construct() {
    const s = stage(this, { style: 'github-light' });
    await this.step('row', {
      title: 'Could you rebuild this row from the sign?',
      line: 'Ada wants to move from A to B. Bo will stay in C.',
      caption: 'Imagine a cinema with just three seats. The sign above the row tells someone outside how many seats are free. If Ada slides one seat to the right, what will the sign say?',
      predict: { options: ['No seats free', '1 seat free', '2 seats free'], answer: 1 },
    });
    await s.enter(seats, sign, {
      describe: () => `Ada in ${this.state.ada}. ${this.state.bo ? 'Bo in C. One seat free.' : 'Bo is away. Two seats free.'}`,
    });

    await this.step('move', {
      title: 'Same sign, different empty seat',
      line: 'Watch Ada. The seat letters and Bo stay put.',
      caption: 'B fills as A empties. The sign cannot tell you where to sit. Rayner keeps two facts as the state of this row. Where is Ada sitting? Is Bo here? The plan uses both. Ada always stays, so the sign needs only the second. What will change if Bo leaves?',
    });
    const cinema = new Machine(this, { events, next });
    await cinema.send('Move Ada');

    await this.step('leave', {
      title: 'One departure changes both pictures',
      line: 'Compare the sign with the empty seats after each move.',
      caption: 'When Bo left C, only one fact changed. Ada was still in B. Rayner draws both pictures from the same state and animates the differences. Bring Bo back and move Ada. Use Undo to compare two rows with the same sign. If you saved only the sign, what could you recover?',
    });
    await cinema.send('Bo leaves');
  }
}
