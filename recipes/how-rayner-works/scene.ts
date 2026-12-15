import { Scene } from 'rayner';
import { stage } from 'rayner/explain';
import { events, next, start } from './model.ts';
import { seats, sign } from './picture.ts';

export default class HowRaynerWorks extends Scene {
  override state = start;

  override async construct() {
    await stage(this, { style: 'github-light' }).steps([
      {
        id: 'row', title: 'Could you rebuild this row from the sign?',
        line: 'Ada wants to move from A to B. Bo will stay in C.',
        caption: 'A cinema has three seats. Someone outside can see only the sign. If Ada slides one seat to the right, what will the sign say?',
        predict: { options: ['No seats free', '1 seat free', '2 seats free'], answer: 1 },
      },
      {
        id: 'move', title: 'Same sign, different empty seat', send: ['Move Ada'], live: true,
        line: 'Compare two moves from this row. Watch the sign.',
        caption: 'B filled as A emptied. The sign tells you how many seats are free, but which one? Try Move Ada, then Undo. Now try Bo leaves. Why does only one action change the count?',
      },
      {
        id: 'leave', title: 'One departure changes both pictures', send: ['Bo leaves'], live: true,
        line: 'Bring Bo back. Can you restore the sign without restoring the row?',
        caption: 'The row needs two facts. Where is Ada? Is Bo here? Ada stays in the cinema, so the sign needs only the second fact. Rayner draws both pictures from the same state and animates the differences. If Ada could leave too, what would the sign need to know?',
      },
    ], {
      events, next, draw: [seats, sign],
      describe: ({ ada, bo }) => `Ada in ${ada}. ${bo ? 'Bo in C. One seat free.' : 'Bo is away. Two seats free.'}`,
    });
  }
}
