import type { DrawContext } from '../../../explain/drawing.ts';
import { explain } from '../../../explain/index.ts';
import { circle, date, earth, noon, observations, sundial, TILT, YEAR } from './model.ts';
import type { State } from './model.ts';
import { sky, dial, strides } from './picture.ts';

const expose = (day: number) => ({ day, through: day });

export default explain({
  meta: { sources: [
    'https://aa.usno.navy.mil/faq/eqtime',
    'https://gml.noaa.gov/grad/solcalc/solareqns.PDF',
    'https://en.wikipedia.org/wiki/Analemma',
  ] },
  style: 'github-light', headingSize: 0.6,
  model: (): State => ({ ...earth, ...expose(0) }),
  shown: { level: false, reference: null as number | null },
  narrative(say) {
    // The clock can move over a finished exposure without retaking it.
    const exposure = this.observe(observations);
    const sun = this.observe((st: State) => st.day === st.through ? exposure(st).at(-1)! : noon(st.day, st));
    const views = {
      draw: [
        (st: State, c: DrawContext, shown: typeof this.shown) => sky(st, c, exposure(st), sun(st), shown.level),
        (st: State, c: DrawContext, shown: typeof this.shown) => dial(c, exposure(st), sun(st), shown.reference === null ? undefined : noon(shown.reference, st)),
      ] as const,
      describe: (st: State, shown: typeof this.shown) => {
        const p = sun(st);
        const prior = shown.reference === null ? undefined : noon(shown.reference, st);
        const side = Math.abs(p.minutes) < 0.01 ? 'due south' : p.minutes < 0 ? 'east of south' : 'west of south';
        return `${date(st.day)}, 12:00 GMT. The Sun is ${side}. Sundial time ${sundial(p.minutes)}. Axis tilt ${st.tilt.toFixed(1)}°. ${st.eccentricity ? 'Elliptical' : 'Circular'} orbit. ${st.through === YEAR ? 'A full year of noons.' : 'Exposures through ' + date(st.through) + '.'}` +
          (prior ? ` A ring marks ${date(prior.day)}, sundial time ${sundial(prior.minutes)}, east of south.` : '');
      },
    };
    say('camera', {
      title: 'A year of noons over one roof',
      line: 'Face south. Keep the camera still and the clock on GMT.',
      caption: `Aim a camera due south from Greenwich. Let it take a photograph at twelve sharp every day, on Greenwich Mean Time even in summer. Lay the pictures on top of one another. You might expect a vertical row of Suns, high in June and low in December. The very first picture, on 1 January, already misses the line.`,
      ...views,
    });
    say('late', {
      opening: ['sun:', 'date', 'reading'], title: 'Two clocks disagree',
      line: 'The pale dots mark noons five days apart.',
      caption: `On 11 February the Sun is still to the left of south when the shutter clicks. A sundial reads 11:46. It will say noon when the Sun crosses due south, about fourteen minutes from now. Our clock keeps time by an average day. The sundial keeps time by today’s Sun.`,
      change: expose(41), runTime: 2,
    });
    say('high', {
      title: 'The Sun climbs through spring',
      line: 'The camera stays put. The noon Sun is now high above the roof.',
      caption: `Earth’s axis tilts about 23½° and points nearly the same way throughout the year. By June the northern half leans toward the Sun, lifting it high above the Greenwich roof. Now let the camera run into autumn. When the Sun comes back down, will it pass through the February photograph?`,
      change: expose(171), runTime: 4,
    });
    say('early', {
      shown: { level: true, reference: 41 }, title: 'It comes down the other side',
      line: 'Follow both level lines. Which side of south is the Sun on in November?',
      caption: `On 3 November the Sun is low over the roof again. This time it has already crossed south. The sundial reads 12:16. Compare that with February’s 11:46. The camera has kept perfect time, yet the two Suns are half an hour apart along their daily paths.`,
      change: expose(306), runTime: 4,
    });
    say('year', {
      shown: { level: false, reference: null }, title: 'A year makes an analemma',
      line: 'Each point is a different day at the same clock time.',
      caption: `A year of pictures traces a figure eight with one loop wider than the other. This pattern, made by observing the Sun at the same clock time from one spot, is an analemma. We can study its width by plotting how far the sundial runs ahead or behind, with that difference enlarged. What makes the time drift?`,
      change: expose(YEAR), runTime: 2.2,
    });
    say('round', {
      title: 'Give Earth a circular orbit',
      line: 'Keep the tilt. Watch the small loop grow and the large one shrink.',
      caption: `After Earth spins once relative to the stars, it has also moved along its orbit. It must turn a little farther to face the Sun again. Our clocks allow about four extra minutes for this. Earth travels faster in January than in July, so the allowance can be too small or too large.\n\nGive Earth a circular orbit and a steady speed. The loops become equal. Both survive.`,
      change: { eccentricity: 0 }, runTime: 2.6,
    });
    say('august', {
      shown: { level: true, reference: null }, title: 'Even now, noon comes late in August',
      line: 'Find 6 August on the completed curve. Read the sundial beside the clock.',
      caption: `On 6 August in this circular year the sundial reads 11:50 at clock noon. Where have ten minutes gone?\n\nAgainst the stars the Sun advances the same distance each day along a tilted path. In March some of that motion carries it north. In June it runs almost due east along a smaller circle of the sky. What matters for the clock is how far Earth has to turn east to catch up.`,
      change: { day: 217 }, runTime: 3.5,
    });
    say('stride', {
      title: 'How the sundial loses ten minutes',
      line: 'In each row, gold dots show successive days. Vertical ticks show the clock’s allowance.',
      caption: `The clock allows an extra 0.986° of turn per day. On 22 March the Sun advances just 0.905° east. On 21 June it advances 1.075°. That June excess of 0.089° costs about 21 seconds, at four minutes per degree.\n\nFollow the red arc from the ring on 21 June to the gold dot on 6 August. The daily losses shrink. On the last day the sundial even gains half a second. Add all 46 changes and it goes from 0.11 minutes ahead to 9.86 minutes behind.`,
      stateAt: t => ({ ...circle, through: YEAR, day: 171 + 46 * t }), runTime: 4.6,
      draw: (st, c) => strides(c, st),
      describe: st => {
        const p = noon(st.day, st);
        return `The ring marks 21 June at the top of the figure eight. The red arc covers ${Number((st.day - 171).toFixed(2))} days through ${date(st.day)}. The gold dot shows the sundial ${Math.abs(p.minutes).toFixed(2)} minutes ${p.minutes < 0 ? 'behind' : 'ahead'} at clock noon.`;
      },
    });
    say('may', {
      ...views,

      shown: { level: true, reference: 217 }, title: 'Nearly the same height, different sides',
      line: 'The ring on the chart keeps 6 August in view. Compare the dot for 7 May.',
      caption: `Now compare 6 August with 7 May. The Sun is almost equally high on both dates. The sundial reads 11:50 in August and 12:10 in May. Those twenty minutes give the loop its width.\n\nThe Sun climbs and descends once a year. The timing swings twice, gaining around each equinox and losing around each solstice. One loop opens in each half of the year.`,
      change: { day: 126 }, runTime: 3,
    });
    say('still', {
      shown: { level: false, reference: null }, title: 'Take away the tilt too',
      line: 'A circular orbit and an upright axis. A whole year in one spot.',
      caption: `Stand Earth upright on that circular orbit. The Sun stays over the equator and advances evenly eastward. A year of exposures now puts every Sun in the same spot.`,
      change: { tilt: 0 }, runTime: 2.5,
    });
    say('oval', {
      title: 'An oval orbit alone draws a line',
      line: 'Keep Earth upright. Restore only the variation in orbital speed.',
      caption: `Keep the axis upright and restore Earth’s slightly oval orbit. The Sun still stays over the equator, but the sundial gains and loses as Earth slows and speeds up. A chart of time against the Sun’s angle north of the equator now gives a horizontal line.`,
      change: { eccentricity: earth.eccentricity }, runTime: 2.5,
    });
    say('return', {
      title: 'Our uneven eight',
      line: 'Keep that oval orbit. Watch the line open as the tilt returns.',
      caption: `${this.answer}. The yearly change of speed adds to the tilt’s timing swing in one season and partly cancels it in another. That’s why February and November sit so far apart. Every exposure above that roof records two things at once, the season and the sum of all the little gains and losses on the sundial.`,
      change: { tilt: TILT }, runTime: 5,
    });
  },
});
