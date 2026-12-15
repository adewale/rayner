import { Scene } from '../../../src/index.ts';
import { answerOf, stage } from '../../../explain/index.ts';
import { circle, date, earth, noon, observations, sundial, TILT, YEAR } from './model.ts';
import type { State } from './model.ts';
import { sample } from '../lib/sample.ts';
import { sky, dial } from './picture.ts';

const expose = (day: number): State => ({ ...earth, day, through: day });
const scan = (from: number, to: number) => (t: number) => expose(from + t * (to - from));

export default class Analemma extends Scene {
  override state = expose(0);
  static meta = { sources: [
    'https://aa.usno.navy.mil/faq/eqtime',
    'https://gml.noaa.gov/grad/solcalc/solareqns.PDF',
    'https://en.wikipedia.org/wiki/Analemma',
  ] };
  override async construct() {
    const s = stage(this, { style: 'github-light', headingSize: 0.6 });
    // The clock can move over a finished exposure without retaking it.
    const roll = sample((through: number, tilt: number, eccentricity: number) => observations({ through, tilt, eccentricity }));
    const position = sample((day: number, tilt: number, eccentricity: number) => noon(day, { tilt, eccentricity }));
    const exposure = (st: State) => roll(st.through, st.tilt, st.eccentricity);
    const sun = (st: State) => st.day === st.through ? exposure(st).at(-1)! : position(st.day, st.tilt, st.eccentricity);
    await s.steps([
      { id: 'camera', title: 'One photo every day at noon',
        line: 'Face south. Keep the camera still and the clock on GMT.',
        caption: 'Start on 1 January in Greenwich, England. The large dot marks the Sun at 12:00. It’s just left of due south. The chart on the right spreads out the sideways motion so you can see it. Its middle line is south, where the Sun crosses at sundial noon.',
        state: expose(0) },
      { id: 'late', title: 'Two clocks disagree',
        line: 'The pale dots mark noons five days apart.',
        caption: 'By 11 February the clock says twelve but a sundial reads 11:46. The Sun still has about 14 minutes to travel before it reaches due south. Look for the short horizontal line from the middle to the dot. Each thin vertical guide is ten minutes from the centre.',
        stateAt: scan(0, 41), runTime: 2 },
      { id: 'high', title: 'The Sun climbs through spring',
        line: 'The camera stays put. The noon Sun is now high above the roof.',
        caption: 'Earth’s axis leans about 23½° and keeps pointing almost the same way as Earth orbits the Sun. In June the northern half leans towards the Sun. That raises the noon Sun in Greenwich. Watch it come back down. Will it retrace the same path?',
        stateAt: scan(41, 171), runTime: 4 },
      { id: 'early', title: 'It comes down the other side',
        line: 'Follow the level guide. Which side of south is the Sun on in November?',
        caption: 'On 3 November the Sun has already passed south when the clock strikes twelve. The sundial reads 12:16. Look back at the February part of the curve, at nearly the same height. One dot falls east of south and the other west. That separation makes a loop.',
        stateAt: scan(171, 306), runTime: 4 },
      { id: 'year', title: 'A year makes an analemma',
        line: 'Each point is a different day at the same clock time.',
        caption: 'An analemma is the pattern of the Sun’s positions seen from one place at the same clock time throughout a year. Follow the Sun from morning to evening and you’d see an arc. Here every dot is a noon. Why are the two loops different sizes?',
        stateAt: scan(306, YEAR), runTime: 2.2 },
      { id: 'round', title: 'Give Earth a circular orbit',
        line: 'Keep the tilt. Watch the small loop grow and the large one shrink.',
        caption: 'As Earth orbits, it has to turn a little extra each day to face the Sun again. It travels faster in January than in July, so the extra turn varies. A circle removes that change of speed. The loops become equal, yet the eight survives. How can the sundial still get ahead and fall behind?',
        stateAt: t => ({ ...expose(YEAR), eccentricity: earth.eccentricity * (1 - t) }), runTime: 2.6 },
      { id: 'august', title: 'Why the sundial drifts',
        line: 'Find 6 August on the completed curve. Read the sundial beside the clock.',
        caption: 'Picture the Sun moving against the stars each day. In this circular year it travels equal distances along a tilted path. Near the equinoxes more of each stride goes north or south. Near June and December almost all of it goes east. Only the eastward part makes Earth turn farther to face the Sun again.',
        stateAt: t => ({ ...circle, through: YEAR, day: YEAR - t * (YEAR - 217) }), runTime: 3.5 },
      { id: 'may', title: 'Same height, different sides',
        line: 'Follow the level guide from 7 May across the loop to the August side.',
        caption: 'The extra turn makes some solar days longer than 24 hours and others shorter. Small differences add up. In May the sundial is ten minutes ahead. In August it was ten minutes behind at nearly the same height. With tilt alone, the timing swing repeats twice while the Sun rises and falls once. Each half of the year draws a loop.',
        stateAt: t => ({ ...circle, through: YEAR, day: 217 - 91 * t }), runTime: 3 },
      { id: 'still', title: 'Take away the tilt too',
        line: 'A circular orbit and an upright axis. A whole year in one spot.',
        caption: 'Now the Sun stays over the equator and its eastward pace is steady. Both clocks agree every day. All the photographs land on top of one another. Step back to restore just the tilt, or go on to restore the real orbit as well.',
        stateAt: t => ({ ...circle, through: YEAR, day: 126, tilt: TILT * (1 - t) }), runTime: 2.5 },
      { id: 'return', title: 'Our uneven eight',
        line: 'Watch the tilt return first, then the change in orbital speed.',
        caption: answerOf(this) + '. Tilt changes the Sun’s height and the rhythm of solar noon. The changing speed along our slightly oval orbit adds a second timing shift. Sometimes the two shifts reinforce each other and sometimes they cancel. That’s why one loop opens wider.',
        stateAt: t => ({ day: 126, through: YEAR, tilt: TILT * Math.min(1, 2*t), eccentricity: earth.eccentricity * Math.max(0, 2*t-1) }), runTime: 5 },
    ], { draw: [
      (st, c) => sky(st, c, exposure(st), sun(st)),
      (st, c) => dial(c, exposure(st), sun(st)),
    ], describe: st => {
      const p = sun(st);
      const side = Math.abs(p.minutes) < 0.01 ? 'due south' : p.minutes < 0 ? 'east of south' : 'west of south';
      return `${date(st.day)}, 12:00 GMT. The Sun is ${side}. Sundial time ${sundial(p.minutes)}. Axis tilt ${st.tilt.toFixed(1)}°. ${st.eccentricity ? 'Elliptical' : 'Circular'} orbit. ${st.through === YEAR ? 'A full year of noons.' : 'Exposures through ' + date(st.through) + '.'}`;
    } });
  }
}
