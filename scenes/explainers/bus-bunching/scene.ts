import { explain, setting } from '../../../explain/index.ts';
import { route, type Stop } from './model.ts';
import { duration, waits } from './picture.ts';

const read = (s: Stop) => `Stop ${s.stop}. Wait ${s.ahead} seconds for A and another ${s.behind} seconds for B. The ticks mark five minutes.`;

export default explain({
  meta: {
    sources: ['https://en.wikipedia.org/wiki/Bus_bunching', 'https://doi.org/10.1016/j.trb.2009.04.001'],
    claims: [{ says: 'Eight extra riders', test: 'model.test.ts: eight extra riders cost 24 seconds' }],
  },
  style: 'github-light', headingSize: 0.62,
  settings: [setting('seconds', 'Seconds per rider', ['1', '2', '3'], '3')],
  narrative(say, options) {
    const seconds = Number(options.seconds);
    const stops = route(seconds), start = stops[0]!, next = stops[1]!, last = stops[5]!;
    const saved = start.dwellA - start.dwellB;
    const board = `${start.dwellA} − ${start.dwellB} = ${saved} seconds`;
    say('wait', {
      title: 'You just missed a bus at stop six',
      caption: `The timetable promises five minutes between buses. You start your stopwatch as one arrives. The next bus, A, takes ${duration(last.ahead)} to arrive. Reset your watch. B turns up ${duration(last.behind)} later. Both drivers took the same time on the road. Where did the gap go?`,
      example: last, draw: (s, d) => waits(s, d, 'Minutes and seconds between arrivals'), describe: read,
    });
    say('delay', {
      title: 'Rewind to one red light',
      caption: 'At stop one the bus ahead arrived on time. The light held A up for a minute. B got through on schedule. Now the gap in front of A is six minutes and the gap behind it is four. From here on, the road is clear.',
      predict: { prompt: 'What will boarding do to the four-minute gap?', options: ['Widen it', 'Keep it', 'Shrink it'], answer: next.behind < start.behind ? 'Shrink it' : 'Keep it' },
      example: start, draw: (s, d) => waits(s, d, 'One minute moved from B’s gap to A’s'), describe: read,
    });
    say('queues', {
      title: 'Count the people in those minutes',
      caption: 'At each stop imagine a rider joining the queue at 15-second intervals after the bus ahead arrives. The queue closes when a bus arrives. Anyone joining later waits for the next one. Six minutes give A 24 riders. Four minutes give B 16.',
      example: start, draw: (s, d) => waits(s, d, 'Four riders per minute', 'people'),
      describe: s => read(s) + ` Two rows of dots show ${s.first} riders for A and ${s.second} for B.`,
    });
    say('boarding', {
      title: `B gains ${saved} seconds at the kerb`,
      caption: `Allow ${seconds} ${seconds === 1 ? 'second' : 'seconds'} to board one rider. Eight extra riders keep A at the stop for ${saved} seconds longer than B. Subtract that difference from the four minutes between arrivals. The buses leave ${duration(next.behind)} apart.`,
      example: start, draw: (s, d) => waits(s, d, board, 'boarding'),
      describe: s => read(s) + ' Boarding takes ' + s.dwellA + ' seconds on A and ' + s.dwellB + ' on B.',
    });
    say('repeat', {
      title: 'That departure gap becomes the next arrival gap',
      caption: `With equal driving times, B reaches stop two ${duration(next.behind)} after A. The bus ahead of A had its usual 20 riders, so A lost another ${start.dwellA - 20 * seconds} seconds to it. Now ${next.first} riders catch A and ${next.second} catch B. The difference has grown to ${next.first - next.second} riders.`,
      example: next, draw: (s, d) => waits(s, d, `B gains another ${s.dwellA - s.dwellB} seconds`, 'boarding'),
      describe: s => read(s) + ` A boards ${s.first} riders and B boards ${s.second}.`,
    });
    say('return', {
      title: 'Back at your stop',
      caption: `${this.answer}. Read B’s arrival gaps from stop one to six. The same rule runs five times. By the time you see A, the wait behind it has fallen from four minutes to ${duration(last.behind)}. Change Seconds per rider and watch the last gap change.`,
      example: { ...last, gaps: stops.map(s => s.behind) },
      draw: (s, d) => waits(s, d, s.gaps.map(duration).join('   '), 'time', 'B’s wait behind A at stops 1 to 6'),
      describe: s => read(s) + ' B follows A by ' + s.gaps.join(', ') + ' seconds at successive stops.',
    });
  },
});
