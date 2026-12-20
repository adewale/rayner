import { explain, setting } from '../../../explain/index.ts';
import { day, period, reading, type Reading } from './model.ts';
import { floor, place, turn } from './picture.ts';

const describe = (s: Reading) => `At ${place(s.latitude)} the solid swing line lies ${turn(s.bearing)} from the vertical chalk mark as seen from above.`;

export default explain({
  style: 'tokyo-night', headingSize: 0.61,
  meta: {
    sources: ['https://www.britannica.com/science/Foucault-pendulum', 'https://en.wikipedia.org/wiki/Foucault_pendulum'],
    claims: [{ says: 'the full 90° clockwise', test: 'model.test.ts: a quarter turn gives 90 degrees at the pole' }],
  },
  settings: [setting('latitude', 'Museum latitude', [['30', '30° N'], ['0', 'Equator'], ['-30', '30° S']], '30')],
  model: ({ latitude }) => reading(Number(latitude), 0),
  narrative(say, options) {
    const lat = Number(options.latitude), end = day / 4;
    const here = reading(lat, end), pole = reading(90, end);
    const site = place(lat), result = turn(here.bearing);
    const location = lat === 0 ? 'the equator' : site;
    say('chalk', {
      title: 'Draw a line under the pendulum',
      caption: `Look down from the museum ceiling at ${location}. Draw a chalk line through the centre of the floor and pull the bob to one end. Let go without a sideways push. The marks on the rim belong to the floor. Which marks will the bob reach when you come back in six hours?`,
      draw: (s, d) => floor(s, d, 'release'),
      describe: () => 'The bob rests at the upper end of a dashed chalk line across a circular floor.',
    });
    say('swing', {
      title: 'Ten seconds for one round trip',
      caption: 'The bob crosses the centre, slows, stops and comes back. It seems to follow the chalk exactly. Even at 30° north the change in direction over one round trip is about two hundredths of a degree. Let’s watch the line joining the two ends of the swing instead.',
      stateAt: t => reading(lat, t * period), runTime: 3.4,
      draw: (s, d) => floor(s, d, 'swing'),
      describe: s => `At ${s.seconds.toFixed(1)} seconds the bob is ${Math.round(100 * Math.abs(s.distance))}% of the way from the centre to the ${s.distance < 0 ? 'lower' : 'upper'} endpoint.`,
    });
    say('drift', {
      title: 'Come back almost six hours later',
      caption: `Earth has turned a quarter of a revolution relative to the stars. The two dots now mark the ends of the swing. At ${location}, ${lat ? 'the solid line has turned ' + result + ' from the chalk' : 'the solid line still runs along the chalk'}. This slow turning of the swing line relative to the floor is called precession. What sets its rate?`,
      stateAt: t => reading(lat, period + t * (end - period)), runTime: 3.6,
      draw: (s, d) => floor(s, d, 'drift'), describe,
    });
    say('pole', {
      title: 'Put the same experiment at the North Pole',
      caption: 'Here the pivot sits on Earth’s spin axis. From space the floor turns anticlockwise beneath the pendulum. Gravity pulls down and the freely pivoting wire pulls toward the support. Neither steers the swing around the axis. From the floor, the swing line appears to turn the full 90° clockwise.',
      state: pole, draw: (s, d) => floor(s, d, 'globe'),
      describe: s => describe(s) + ' The radius to the museum on the globe points straight up the spin axis.',
    });
    say('latitude', {
      title: 'How much spin is about your local vertical?',
      caption: `Follow the bright radius to the museum at ${location}. Its direction is straight up for someone standing there. The part of Earth’s spin about this local vertical turns the floor under the swing. ${lat === 0 ? 'The radius lies at right angles to the spin axis. That part is zero.' : 'The radius reaches halfway ' + (lat > 0 ? 'up' : 'down') + ' from the equator toward the pole in vertical height. That gives half the polar rate' + (lat < 0 ? ', in reverse' : '') + '.'} The signed fraction is the sine of latitude.`,
      state: here, draw: (s, d) => floor(s, d, 'globe'),
      describe: s => describe(s) + ' The museum sits at ' + Math.round(s.fraction * 100) + '% of the polar height relative to the equator.',
    });
    say('return', {
      title: 'Back at the chalk line',
      caption: `${this.answer}. In the time Earth turns 90°, multiply 90° by ${Number(here.fraction.toFixed(1))}. ${lat ? 'That explains the ' + result + ' you see at ' + site + '.' : 'The bob still swings, but the line stays on the chalk.'} Try the opposite sides of the equator. The bob keeps its ten-second rhythm as the direction of precession reverses.`,
      state: here, draw: (s, d) => floor(s, d, 'recap'), describe,
    });
  },
});
