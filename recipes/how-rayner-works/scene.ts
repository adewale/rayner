import { Scene } from 'rayner';
import { isRefusal, stage } from 'rayner/explain';
import { events, next, start, vacancies } from './model.ts';
import { seats, sign } from './picture.ts';

export default class HowRaynerWorks extends Scene {
  override state = start;

  override async construct() {
    const moved = next(this.state, 'Move Ada');
    if (isRefusal(moved)) throw new Error(moved.reason);
    await stage(this, { style: 'github-light' }).steps([
      {
        id: 'row', title: 'Could you rebuild this row from the sign?',
        line: 'Ada wants to move from A to B. Bo will stay in C.',
        caption: 'A cinema has three seats. Someone outside can see only the sign. If Ada slides one seat to the right, what will the sign say?',
        predict: { options: ['No seats free', '1 seat free', '2 seats free'], answer: vacancies(moved) },
      },
      {
        id: 'move', title: 'Same sign, different empty seat', send: ['Move Ada'], live: true,
        line: 'Which seat is free when Ada sits in B?',
        caption: 'B fills as A empties. The sign still says one seat free. Could someone outside tell that Ada moved? Try Move Ada, then Undo. Now try Bo leaves. Why does only one action change the count?',
      },
      {
        id: 'leave', title: 'One departure changes both pictures', send: ['Bo leaves'], live: true,
        line: 'Can you restore the opening sign without restoring the opening row?',
        caption: 'Ada stays in B. When Bo leaves C, both A and C are free. Try Bo returns. Which seat is empty compared with the opening? Rayner draws both pictures from the same state and animates the differences. If Ada could leave too, what would the sign need to know?',
      },
    ], {
      events, next, draw: [seats, sign],
      describe: row => `Ada in ${row.ada}. ${row.bo ? 'Bo in C.' : 'Bo is away.'} ${vacancies(row) === 1 ? 'One seat free.' : 'Two seats free.'}`,
    });
  }
}
