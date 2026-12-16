import type { Scene } from '../../../src/index.ts';
import { smooth } from '../../../src/index.ts';
import { depthOrder } from '../../../explain/geo.ts';
import { checkStraight } from '../lib/straight.ts';
import { setting, explain, answerOf, having, refuse } from '../../../explain/index.ts';
import type { DrawContext } from '../../../explain/index.ts';
import { idealCrossings, henge, atDusk, sunsetStops, eveningPair, shifted, declination, sunset, clock, dayName, REFRACTION, PLACES, OTHER, DATES } from './model.ts';
import { streetAt, planAt, plotAt } from './dusk.ts';
import type { Seen } from './model.ts';
import { dome, year, look, globes, crossedBy } from './sky.ts';
import { annual, overhead, offWest } from './picture.ts';
import { streetView, slotWidth, closeViews, heightAbove, skylinePair, halfAndFull, globe } from './place.ts';
import type { Disc, StreetState } from './place.ts';
import type { YearState, LookState, DayAt } from './sky.ts';

type Evening = { pass: 0 | 1; offset: number; skyline: number };
type HengeState = YearState | LookState | Evening | { utc: number };
const winter = ({ latitude, bearing }: { latitude: number; bearing: number }): YearState => ({
  bearing, latitude, start: -90, longitude: -90,
  crossings: idealCrossings(latitude, bearing),
});

export default explain({
  meta: {
    sources: [
      'https://www.amnh.org/research/hayden-planetarium/manhattanhenge',
      'https://www.nyctourism.com/articles/where-to-see-manhattanhenge-in-nyc/',
      'https://www.6sqft.com/manhattanhenge-sunset-nyc-2025/',
      'https://www.nbcchicago.com/news/local/here-are-the-best-times-and-places-to-see-chicagohenge/2946913/',
      'https://en.wikipedia.org/wiki/Manhattanhenge',
      'https://zeke.sikelianos.com/anyhenge/',
      'https://anyhenge.ziki.boo/',
      'https://cdnjs.cloudflare.com/ajax/libs/suncalc/1.9.0/suncalc.min.js',
      'https://en.wikipedia.org/wiki/Commissioners%27_Plan_of_1811',
      'https://www.openstreetmap.org/node/6997311896',
      'https://www.openstreetmap.org/node/42430673',
      'https://www.openstreetmap.org/node/10838732050',
      'https://www.openstreetmap.org/node/258955481',
      'https://rhodesmill.org/skyfield/',
      'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp',
      'https://geographiclib.sourceforge.io/',
      'https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2',
      'https://aa.usno.navy.mil/faq/alt_az',
      'https://aa.usno.navy.mil/faq/RST_defs',
      'https://github.com/liberfa/erfa/blob/v2.0.1/src/hd2ae.c',
      'https://www.nesdis.noaa.gov/about/k-12-education/understanding-our-planet/why-does-earth-have-seasons',
    ],
    claims: [
      { says: 'A street the sunset never reaches', shown: true as const },
      { says: 'Only the street turned', shown: true as const },
      { says: 'faces the sunrise only on winter mornings', test: 'model.test.ts: Henge overhead view' },
      { says: 'of the circle is in sunlight', test: 'scene.test.ts: Henge globes' },
      { says: 'goes round a circle about the celestial pole', test: 'model.test.ts: Henge dome: each day’s path' },
      { says: 'crossed on the way out and on the way back', test: 'scene.test.ts: Henge dome and year are drawn in depth order' },
      { says: 'the street’s circle, the horizon', test: 'scene.test.ts: Henge street view from the centre' },
      { says: 'it sets toward that point', test: 'model.test.ts: Henge globe: the Sun sets toward the place it stands overhead' },
      { says: 'nearer the solstice', test: 'model.test.ts: Henge Hayden Planetarium cross-check' },
      { says: 'Every evening of 2026 as a chart', test: 'model.test.ts: Henge half Sun and full Sun on every evening of 2026' },
    ],
  },
  settings: [
    setting('place', 'Place', [
      ['manhattan', `Manhattan: ${PLACES.manhattan.street}, ${offWest(PLACES.manhattan.bearing)}`],
      ['chicago', `Chicago: ${PLACES.chicago.street}, ${offWest(PLACES.chicago.bearing)}`],
    ]),
  ],
  style: 'github-light', headingSize: 0.6,
  model: ({ place }): HengeState => winter(PLACES[place]),
  async narrative(s, { place }) {
    const start = this.state as YearState;
    const answer = answerOf(this);
    const m = henge(place), where = m.where, manhattan = m.place === 'manhattan';
    const other = PLACES[OTHER[m.place]];
    const [december, , june] = m.seasons;
    const day = ({ latitude, declination, hourAngle }: { latitude: number; declination: number; hourAngle: number }) => ({ latitude, declination, hourAngle });
    const percent = (d: { hourAngle: number }) => `${Math.round((d.hourAngle / 180) * 100)}%`;
    const month = (date: string) => dayName(date).split(' ')[1]!;
    const disc = (key: string, e: Seen & { date: string; kind?: string }, name = dayName(e.date)): Disc =>
      ({ key, name, azimuth: e.azimuth, altitude: e.altitude + REFRACTION, semidiameter: e.semidiameter });
    const ev = Object.fromEntries(m.evenings.map((e) => [e.role, e])) as Record<'before' | 'aligned' | 'next' | 'after' | 'other', (typeof m.evenings)[number]>;
    const off = (e: Seen) => e.azimuth - m.bearing;
    const aside = (e: Seen) => `${Math.abs(off(e)).toFixed(1)}° ${off(e) < 0 ? 'left' : 'right'}`;
    const [firstHalf, secondHalf] = m.aligned.half, [firstFull, secondFull] = m.aligned.full;
    const yesterday = eveningPair(m.place, shifted(firstHalf!.date, -1)).half;
    const previousShift = Math.abs(yesterday.azimuth - firstHalf!.azimuth) / (2 * firstHalf!.semidiameter);
    const shift = ev.next.azimuth - ev.aligned.azimuth;
    const radii = Math.abs(shift) / ev.aligned.semidiameter;
    const street = { bearing: m.bearing, metres: where.metres };
    const relativeDay = (date: string) => {
      const n = DATES.indexOf(date) - DATES.indexOf(firstHalf!.date);
      return `Day ${n > 0 ? '+' : ''}${n}`;
    };
    const otherDay = relativeDay(ev.other.date);
    // Held on every frame by rayner check, the year's turn and the camera's descent included:
    // nothing the dome hides is drawn in front of it, and from the sphere's centre the street's
    // circle and the horizon are drawn straight.
    this.addInvariant('nothing behind the dome is drawn in front', depthOrder);
    this.addInvariant('from the centre, the street and the horizon are straight', straight);


    await s.present([
      { id: 'street', title: 'Why does the Sun line up on so few evenings?', line: 'Choose one edge of the gap. Follow the Sun against it from night to night.',
        caption: `Look west down ${where.street} from ${where.name}. For a few minutes the buildings frame the setting Sun. Half its disc rests above the horizon. ${manhattan ? 'This is Manhattanhenge' : 'This is Chicagohenge'}. We’ll call this Day 0. Since yesterday the sunset has shifted ${previousShift.toFixed(2)} of a Sun’s width. The street gives us a fixed ruler for that shift.`,
        example: { ...street, suns: [disc('aligned', firstHalf!, 'Day 0')], legend: 'Half Sun, true size' }, draw: streetView,
        opening: ['henge-view-window:0', 'henge-view-name:aligned', 'henge-view-legend'], describe: seenDown },
      { id: 'evenings', title: 'A week either side, the Sun sets behind the buildings', line: 'Half Sun on four evenings of 2026, true size, seen from one spot.',
        caption: `By the next evening the Sun had moved ${Math.abs(shift).toFixed(2)}° to the ${shift > 0 ? 'right' : 'left'}, about ${(radii / 2).toFixed(2)} of its width. Part of it lies outside the ${slotWidth(where.metres).toFixed(2)}° gap. The street hasn’t turned. The point where the Sun meets the horizon has moved. A week before, it set ${aside(ev.before)}. A week after, it set ${aside(ev.after)}. The dashed outlines show what the walls hide. On ${otherDay}, when ${other.street} in ${other.city} lines up, the Sun here sets ${aside(ev.other)}.`,
        example: { ...street, suns: (['before', 'aligned', 'next', 'after'] as const).map((r) => disc(r, ev[r], relativeDay(ev[r].date))),
          aside: { name: otherDay, azimuth: ev.other.azimuth }, legend: 'Half Sun, true size. Dashed: behind the buildings' }, draw: streetView,
        opening: ['henge-view-window:0', 'henge-view-name:before', 'henge-view-name:aligned', 'henge-view-name:next', 'henge-view-name:after', 'henge-view-aside', 'henge-view-legend'], describe: seenDown },
    ]);

    // Two successive intervals on one trajectory. Both stops also work as stills.
    const stops = sunsetStops(m.place, firstFull!.date);
    const { centre, half } = stops;
    const startTime = centre.utc - 150000;
    // The clock is the only state. Keep coordinates out of machine identity:
    // the last bits of trig can differ between the build and a browser.
    const instant = (utc: number) => ({ utc: Math.round(utc) });
    const between = (from: number, to: number) => (t: number) => instant(from + t * (to - from));
    const sample = s.observe((st: HengeState) => atDusk(m.place, having(st, 'utc').utc));
    const evening = between(startTime, stops.last.utc);
    const path = Array.from({ length: 13 }, (_, i) => sample(evening(i / 12)));
    const views = [
      (st: HengeState, ctx: DrawContext) => streetAt(sample(st), where.metres, where.street, centre.utc, ctx),
      (st: HengeState, ctx: DrawContext) => planAt(sample(st), ctx),
      (st: HengeState, ctx: DrawContext) => plotAt(sample(st), path, ctx),
    ] as const;
    const describe = (st: HengeState) => {
      const d = sample(st), seconds = Math.round((d.utc - centre.utc) / 1000);
      const when = `${relativeDay(firstFull!.date)}, ${clock(m.place, d.utc)}.`;
      if (!seconds) return `${when} The ray points down the street. The centre of the Sun is directly in the gap, ${heightAbove(d.height)} the flat horizon.`;
      const height = Math.abs(d.height) < 0.001 ? 'on the horizon' : heightAbove(d.height) + ' the horizon';
      const interval = `${Math.abs(seconds)} seconds ${seconds < 0 ? 'before' : 'after'} alignment`;
      const offset = `${Math.abs(d.horizontal).toFixed(2)}° to the ${d.horizontal < 0 ? 'left' : 'right'}`;
      return `${when} ${interval}. The Sun’s centre is ${height}, ${offset}.`;
    };
    await s.present([
      { id: 'descent', opening: ['sun:', 'dusk-elapsed', 'dusk-scale'], title: 'Watch the Sun enter the gap',
        line: `${relativeDay(firstFull!.date)} · The dot at the foot of the map is you. Follow the Sun in all three views.`,
        caption: `Two and a half minutes pass. The Sun moves down and right. When the ray from your position points straight along the street, the dot on the graph crosses the centre line. The Sun is still ${heightAbove(centre.height)} the flat horizon. The map points along the street and exaggerates the sideways movement.`,
        stateAt: between(startTime, centre.utc), runTime: 4.5 },
      { id: 'horizon', title: 'The Sun keeps going',
        line: `${relativeDay(firstFull!.date)} · Same street, ${Math.round((half.utc - centre.utc) / 1000)} seconds later.`,
        caption: `The Sun’s centre now touches the horizon, the horizontal line on the graph. Follow the ray above it. The Sun is already ${half.horizontal.toFixed(2)}° right of the street’s centre. The wall hides part of the disc. That’s how a Sun that filled the gap can miss the middle at sunset on the very same evening.`,
        stateAt: between(centre.utc, half.utc), runTime: 4 },
    ], { draw: views, describe });

    await s.present([{
      id: 'sunset', kind: 'detail', title: 'When is sunset?',
      line: 'Same evening, same street. Change only when you stop the clock.',
      caption: 'Watch the ray as you change the stopping rule. Anyhenge uses SunCalc’s start of sunset, close to when the bottom of the Sun meets a flat horizon. Half Sun puts the centre there. Wikipedia describes the last edge disappearing. All three happen after the Sun lines up here. We use the same local model for each rule, ignoring distant terrain.',
    }], {
      draw: views, describe,
      events: ['centre', 'start', 'half', 'last'],
      labels: { centre: 'Street centre', start: 'Sunset start', half: 'Half Sun', last: 'Last edge' },
      next: (st, event) => {
        const target = instant(stops[event].utc);
        return having(st, 'utc').utc === target.utc ? refuse('Already at this moment.') : target;
      },
    });

    // The same clock now covers a year, from one December solstice to the next.
    const dayAt: DayAt = s.observe((longitude: number) => {
      const { declination: dec, hourAngle, azimuth } = sunset(m.latitude, declination(longitude));
      return { latitude: m.latitude, declination: dec, hourAngle, azimuth };
    });

    // One camera move from sky to street: the eye at the sphere's centre, in the middle of the
    // street, looks up and lowers its gaze along the street's circle to the horizon, while the
    // lens narrows. Both changes follow the same clock.
    const alignment = dayAt(m.ideal[0]!);
    const UP = { pitch: 78, scale: 2.4 }, DOWN = { pitch: 3, scale: 6.5 };
    const eye = (t: number): LookState => ({ bearing: m.bearing, pitch: UP.pitch + (DOWN.pitch - UP.pitch) * t, scale: UP.scale * (DOWN.scale / UP.scale) ** t, day: day(alignment) });
    const names = { day: month(firstHalf!.date) };

    const raisedDate = manhattan ? '2026-05-28' : '2026-03-19';
    const raised = eveningPair(m.place, raisedDate).centre;
    await s.present([
      { id: 'overhead',
        title: `From above: sunset lines up with ${where.street}${manhattan ? ', sunrise does not' : ', and so does sunrise'}`,
        line: 'North is up; the grid is schematic. Gold arrows: the Sun at sunset and sunrise on an alignment day.',
        caption: manhattan
          ? `Trace ${where.street} west. It points ${offWest(m.bearing)}. If sunset stayed due west you’d never see it here. Follow the other end east. It points south of east and faces the sunrise only on winter mornings around the December solstice. On Day 0 the Sun rose ${(90 - m.alignment.sunrise).toFixed(1)}° north of east.`
          : `${where.street} runs almost due west (${offWest(m.bearing)}). Near an equinox the Sun rises almost due east and sets almost due west. Look the other way on Day 0. Sunrise misses the street’s eastern end by just ${Math.abs(m.alignment.back - m.alignment.sunrise).toFixed(1)}°.`,
        example: { alignment: m.alignment, backCrossings: m.backCrossings, bearing: m.bearing }, draw: overhead },
      { id: 'globe', kind: 'detail', title: 'The Sun sets toward the place where it stands overhead', line: 'Earth from space: the place, its street carried on, and where the Sun is overhead.',
        caption: `Find the point directly under the Sun. A quarter of a globe away, sunlight skims the ground. The ring marks where the Sun touches the horizon. From ${where.city} it sets toward that point. On Day 0 it was overhead at ${Math.abs(firstHalf!.overhead.lat).toFixed(1)}° ${firstHalf!.overhead.lat >= 0 ? 'N' : 'S'}, over the Pacific, where ${where.street}, carried on along the ground, meets that ring. Compare that point with its position here on ${other.city}’s alignment day.`,
        example: { name: where.city, latitude: m.latitude, longitude: where.longitude, bearing: m.bearing, meets: m.meets,
          suns: [{ key: 'aligned', name: 'Day 0', ...firstHalf!.overhead }, { key: 'other', name: otherDay, ...ev.other.overhead }] }, draw: globe,
        opening: ['henge-globe:seen', 'henge-globe-here', 'henge-globe-sun:aligned', 'henge-globe-sun:other', 'henge-globe-key'],
        describe: st =>
          `Earth from space, with ${st.name} on it. A red line carries the street on along the ground to a gold ring a quarter of the way round the globe, meeting it at ${Math.abs(st.meets.lat).toFixed(1)}° ${st.meets.lat >= 0 ? 'north' : 'south'}. The Sun stands overhead on that ring at half Sun on Day 0 and on the other city’s alignment day: ${st.suns.map((d) => `${d.name} at ${Math.abs(d.lat).toFixed(1)}° ${d.lat >= 0 ? 'north' : 'south'}`).join(', ')}.` },
      { id: 'sky', title: `June’s Sun sets ${offWest(june!.azimuth)}, December’s ${offWest(december!.azimuth).replace(' of west', '')}`,
        line: `Red: the street’s arc, rising from the horizon where the street points, ${offWest(m.bearing)}.`,
        caption: `${where.city}’s sky as a dome, seen from outside, west of it. Each day the Sun’s centre goes round a circle about the celestial pole; the bold arc is its day, ending at a flat horizon. June’s circle lies more above the horizon and ends ${offWest(june!.azimuth)}, ${manhattan ? `${(june!.azimuth - m.bearing).toFixed(1)}° beyond the street` : 'far north of the street'}. December’s shorter path ends ${offWest(december!.azimuth)}${manhattan ? ', far short of it' : ', and the equinox path ends on the street'}. The circle shifts because Earth’s axis is tilted.`,
        example: { bearing: m.bearing, latitude: m.latitude, city: where.city, days: m.seasons.map(({ latitude, declination, azimuth, hourAngle }) => ({ latitude, declination, hourAngle, azimuth })) }, draw: dome },
      { id: 'sweep', runTime: 4.5, stateAt: (t: number) => ({ ...start, longitude: start.longitude + 360 * t }),
        title: 'Follow the sunset through a year', line: 'Follow the gold sunset point along the horizon.',
        caption: `${answer}. From December the Sun’s daily circle slides north, and its sunset travels north with it. ${manhattan ? 'It passes the street, turns back in June, and passes it again.' : 'It reaches the street near the March equinox, turns back in June, and reaches it again near the September equinox.'} One fixed direction, crossed on the way out and on the way back. These circles come from an idealised circular orbit.`,
        draw: (st, ctx) => year(st, dayAt, ctx),
        describe: st => yearWords(st, dayAt) },
      { id: 'crossings',
        title: `Across the street in ${month(firstHalf!.date)}, back across it in ${month(secondHalf!.date)}`, line: 'Find the two places where the gold curve cuts the street line.',
        caption: `Every evening of 2026 as a chart. The dome used a geometric horizon. Air bends sunlight, so we see half the Sun a little later, farther north. ${manhattan ? `On this 2026 chart the June peak clears the street by ${(Math.max(...m.year.map(d => d.azimuth)) - m.bearing).toFixed(1)}° instead of the dome’s ${(june!.azimuth - m.bearing).toFixed(1)}°. Both curves cross twice.` : 'The 2026 curve still crosses the street twice, near the equinoxes.'} The closest half Suns are ${dayName(firstHalf!.date)} (Day 0) and ${dayName(secondHalf!.date)}. A street pointing above the peak would miss the sunset all year.`,
        example: { bearing: m.bearing, street: where.street, year: m.year, crossings: [firstHalf!, secondHalf!].map((e) => ({ date: e.date, name: dayName(e.date) })) }, draw: annual },
      { id: 'beyond', kind: 'detail', title: 'A street the sunset never reaches',
        line: 'Follow the street line back toward the peak. Where would the two dates meet?',
        caption: `The gold curve still records exactly the same evenings in ${where.city}. Only the street turned. Even at its northern limit the Sun falls short. Imagine sliding the line back through the peak and the crossings separate again, one on either side of June’s turning point. Try ${other.city} and compare how far apart the real dates are there.`,
        example: { bearing: Math.max(...m.year.map(day => day.azimuth)) + 4, street: 'New street', year: m.year, crossings: [] },
        draw: annual },
      { id: 'tilt', kind: 'detail', title: 'One axis direction, opposite sides of the Sun', line: 'Why the Sun’s daily circle shifts: Earth’s tilt, seen from beside its orbit.',
        caption: `Earth’s axis keeps nearly the same direction through the year. In June the north leans sunward; in December it leans away. The red dot is ${where.city} at noon, on the circle Earth’s daily turn carries it round: gold where that circle is in sunlight, dark where it is in night. In June ${percent(june!)} of the circle is in sunlight, in December ${percent(december!)}. Sizes and distances here are schematic.`,
        example: { latitude: m.latitude, tilt: m.tilt, city: where.city, june: day(june!), december: day(december!) }, draw: globes },
      { id: 'look', stateAt: (t: number) => eye(smooth(t)), runTime: 5,
        opening: ['henge-look-window', 'henge-look-legend', 'henge-look-sides', 'henge-look-sun'],
        kind: 'detail',
        title: 'From the sky to the street: bearing and height in one view', line: 'Stand at the dome’s centre and lower your eyes along the street.',
        caption: `Stand in the street, at the dome’s centre, and lower your eyes along the street’s circle to the horizon: the street views earlier are this view, narrowed. From the centre, the street’s circle, the horizon and the buildings’ edges stay straight, as a camera sees them. Left and right say whether the Sun is centred between the buildings; up and down say how much of its disc is above the horizon. The buildings and disc here are schematic.`,
        draw: (st, ctx) => look(st, ctx.look.paper, names, ctx),
        describe: st => lookWords(st, names) },
      { id: 'disc', title: 'Why does the whole Sun get a different date?', line: 'Two evenings through the same gap. Look where the horizon cuts the disc.',
        caption: `Half Sun straddles the horizon. Full Sun just grazes it. Each evening the Sun moves down and right. For full Sun it crosses the gap higher and sets farther right. ${manhattan ? 'In May the sunset is shifting right each night. In July it shifts left, so full comes first. Hayden’s 2026 dates (28–29 May and 11–12 July) are nearer the solstice. A raised skyline can shift both pairs inward.' : `In March the sunset shifts right each night. In September it shifts left. ${secondFull!.date === secondHalf!.date ? 'Here the nearest evening can be the same for both.' : 'The order reverses.'}`}`,
        example: { bearing: m.bearing, metres: where.metres, zone: where.zone,
          half: { ...disc('half', firstHalf!), date: dayName(firstHalf!.date), clock: clock(m.place, firstHalf!.utc) },
          full: { ...disc('full', firstFull!), date: dayName(firstFull!.date), clock: clock(m.place, firstFull!.utc) } },
        draw: halfAndFull, opening: ['henge-close-window:0', 'henge-close-window:1', 'henge-close-words:0', 'henge-close-words:1'],
        describe: st =>
          `Two close views down the street at true size. Left: half Sun on ${st.half.date} at ${st.half.clock}, its centre on the horizon in the slot between the buildings. Right: full Sun on ${st.full.date} at ${st.full.clock}, its lower edge on the horizon.` },
      { id: 'skyline', kind: 'detail', title: 'What counts as the horizon?', line: `${dayName(raisedDate)} at ${clock(m.place, raised.utc)}. Keep the Sun fixed. Compare the height of its centre above each horizon.`,
        caption: `Cover half a degree of sky at the far end of the street. The Sun still crosses the middle at the same time, but less of it shows. ${manhattan ? 'With that extra height the model picks 28 and 29 May, like Hayden, but 13 and 14 July, two days later than Hayden. The half degree is an experiment. Your skyline depends on where you stand.' : 'The model now picks 19 March for half Sun. Stand somewhere with a lower skyline and the best evening can change again.'}`,
        example: { ...street, sun: disc('centre', raised), rise: 0.5 }, draw: skylinePair,
        opening: ['henge-skyline-window:0', 'henge-skyline-window:1', 'henge-skyline-words:0', 'henge-skyline-words:1'],
        describe: st => `On ${st.sun.name} the centre is ${st.sun.altitude.toFixed(2)}° above a flat horizon. Raise the skyline by ${st.rise}° and the same centre sits ${heightAbove(st.sun.altitude - st.rise)} it.` },
    ]);

    // Keep the evening fixed across both views. Only the stopping rule differs.
    const moments = s.observe((date: string) => eveningPair(m.place, date));
    const pair = (state: HengeState) => {
      const { pass, offset, skyline } = having(state, 'offset');
      const date = shifted(m.aligned.half[pass]!.date, offset);
      const { half, centre } = moments(date);
      const x = off(half);
      return { date: dayName(date), skyline, views: [
        { st: { ...street, skyline, suns: [disc('half', half)] }, title: 'Flat horizon', words: `${Math.abs(x).toFixed(2)}° ${x < 0 ? 'left' : 'right'}` },
        { st: { ...street, skyline, suns: [disc('centre', centre)] }, title: 'Street centre', words: heightAbove(centre.altitude + REFRACTION - skyline) },
      ] };
    };
    await s.present([{
      id: 'window', title: 'One evening, two moments', line: 'Left, stop at half Sun. Right, stop when the Sun lines up with the street.',
      caption: 'From one evening to the next the setting Sun drifts along the horizon. In the other season the drift runs the other way. The skyline changes how much of that passage we can see. On the left the centre stays at the flat horizon. On the right we measure height from the visible edge. The dashed outlines complete the hidden part of each disc.',
      opening: ['henge-pair-window:0', 'henge-pair-window:1', 'henge-pair-words:0', 'henge-pair-words:1', 'henge-pair-date'],
    }], {
      start: { pass: 0, offset: 0, skyline: 0 },
      events: ['earlier', 'later', 'season', 'skyline'],
      labels: { earlier: 'Previous day', later: 'Next day', season: 'Other season', skyline: 'Toggle skyline' },
      next: (state, event) => {
        const night = having(state, 'offset');
        if (event === 'skyline') return { ...night, skyline: night.skyline ? 0 : 0.5 };
        if (event === 'season') return { ...night, pass: night.pass === 0 ? 1 : 0 };
        const day = night.offset + (event === 'earlier' ? -1 : 1);
        return Math.abs(day) > 2 ? refuse('These five evenings bracket the closest half Sun.') : { ...night, offset: day };
      },
      draw: (state, ctx) => {
        const { date, views, skyline } = pair(state);
        return closeViews(views, ctx, 'henge-pair', `${date} · ${skyline ? '+0.5° skyline' : 'flat'}`);
      },
      describe: state => {
        const { date, views, skyline } = pair(state);
        return `${date}. ${skyline ? 'Skyline raised half a degree.' : 'Flat horizon.'} At the flat horizon the centre is ${views[0]!.words} of the street’s centre line. When it crosses that line it is ${views[1]!.words} the visible edge.`;
      },
    });
  },
});

/** A street view in words: where each Sun sets against the street's line. */
function seenDown(st: StreetState): string {
  const side = (az: number, digits = 2) => { const off = az - st.bearing; return `${Math.abs(off).toFixed(digits)}° ${off < 0 ? 'left' : 'right'} of the street’s line`; };
  return `Looking down the street, five degrees either side, between two walls of buildings: ${st.suns.map((d) => `the half Sun on ${d.name}, ${side(d.azimuth)}`).join('; ')}.${st.aside ? ` On ${st.aside.name}, ${side(st.aside.azimuth, 1)}.` : ''}`;
}
/** The year's turn in words, from the state the step holds. */
function yearWords(st: YearState, dayAt: DayAt): string {
  const d = dayAt(st.longitude), off = d.azimuth - 270;
  const crossed = crossedBy(st);
  return `The dome with one day’s path. Its Sun sets ${Math.abs(off) < 0.05 ? 'due west' : `${Math.abs(off).toFixed(1)}° ${off > 0 ? 'north' : 'south'} of west`}. Since the December solstice the sunset has crossed the street ${crossed === 1 ? 'once' : crossed === 2 ? 'twice' : 'no times'}.`;
}
/** The camera's view in words. */
function lookWords(st: LookState, names: { day: string }): string {
  return `Looking along the street from its middle, ${st.pitch.toFixed(0)}° above the horizon: the street’s circle runs straight up the middle, and the Sun’s path on a ${names.day} evening comes down to the horizon where the street points, with the Sun’s centre on the horizon.`;
}
/**
 * From the sphere's centre a great circle lies in a plane through the eye, so the street's
 * vertical circle and the horizon must be drawn as straight lines, frame by frame.
 */
function straight(scene: Scene): true | string | undefined {
  return checkStraight(scene, (key, view) => {
    if (view.kind !== 'gnomonic' || !/^henge-(look:street|look:horizon|view:horizon|pair:\d:horizon|skyline:\d:horizon|close:\d:horizon)$/.test(key)) return;
    return `is seen from the sphere's centre (pitch ${view.pitch.toFixed(1)}°)`;
  });
}
