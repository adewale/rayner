import type { Scene } from '../../../src/index.ts';
import { smooth } from '../../../src/index.ts';
import { depthOrder } from '../../../explain/geo.ts';
import { checkStraight } from '../lib/straight.ts';
import { setting, explain } from '../../../explain/index.ts';
import { having, refuse } from '../../../explain/model.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { idealCrossings, henge, moment, atDusk, sunsetStops, eveningPair, shifted, declination, sunset, sky, clock, dayName, REFRACTION, PLACES, OTHER, DATES } from './model.ts';
import { streetAt, planAt, plotAt } from './dusk.ts';
import type { Seen } from './model.ts';
import { dome, year, look, globes, crossedBy } from './sky.ts';
import { annual, overhead, offWest } from './picture.ts';
import { streetView, slotWidth, closeViews, heightAbove, skylinePair, halfAndFull, globe } from './place.ts';
import type { Disc, StreetState } from './place.ts';
import type { SkyState, YearState, LookState, DayAt } from './sky.ts';

type Evening = { pass: 0 | 1; offset: number; skyline: number };
type HengeState = SkyState | YearState | LookState | Evening | { utc: number };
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
  narrative(say, { place }) {
    const start = this.state as YearState;
    const answer = this.answer;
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
    const light = { city: where.city, latitude: m.latitude, declination: firstHalf!.declination, hourAngle: firstHalf!.hourAngle };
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


    say('street', { title: 'Why does the Sun line up on so few evenings?', line: 'Frame a photograph with half the Sun showing in the middle of the gap.',
      caption: `You have one photograph in mind. Stand at ${where.name} and look west down ${where.street}. You want half the Sun resting on the horizon, exactly halfway between the buildings. People call this ${manhattan ? 'Manhattanhenge' : 'Chicagohenge'}.\n\nCall the closest evening on the first pass Day 0. Even then the centre is ${Math.abs(off(firstHalf!)).toFixed(2)}° ${off(firstHalf!) < 0 ? 'left' : 'right'} of the street’s middle. The red dot on Earth marks ${where.city} at dusk. Since yesterday, sunset has already moved ${previousShift.toFixed(2)} of a Sun’s width. Will a friend who comes tomorrow get it too?`,
      example: { ...street, light, suns: [disc('aligned', firstHalf!, 'Day 0')], legend: 'Half Sun, true size' }, draw: streetView,
      opening: ['henge-light', 'henge-view-window:0', 'henge-view-name:aligned', 'henge-view-legend'], describe: seenDown });
    say('evenings', { title: 'A week either side, the Sun sets behind the buildings', line: 'Half Sun on four evenings of 2026, true size, seen from one spot.',
      caption: `By tomorrow the setting Sun will have moved ${Math.abs(shift).toFixed(2)}° to the ${shift > 0 ? 'right' : 'left'}, about ${(radii / 2).toFixed(2)} of its width. That’s enough to put part of the disc outside a gap just ${slotWidth(where.metres).toFixed(2)}° wide. A week before Day 0 it set ${aside(ev.before)}. A week after, it sets ${aside(ev.after)}. On ${otherDay}, when ${other.street} in ${other.city} lines up, the Sun here sets ${aside(ev.other)}.\n\nYour friend suggests arriving a few minutes earlier.`,
      example: { ...street, light, suns: (['before', 'aligned', 'next', 'after'] as const).map((r) => disc(r, ev[r], relativeDay(ev[r].date))),
        aside: { name: otherDay, azimuth: ev.other.azimuth }, legend: 'Half Sun, true size. Dashed: behind the buildings' }, draw: streetView,
      opening: ['henge-light', 'henge-view-window:0', 'henge-view-name:before', 'henge-view-name:aligned', 'henge-view-name:next', 'henge-view-name:after', 'henge-view-aside', 'henge-view-legend'], describe: seenDown });

    // Two successive intervals on one trajectory. Both stops also work as stills.
    const stops = sunsetStops(m.place, firstFull!.date);
    const { centre, half } = stops;
    const startTime = centre.utc - 150000;
    // The clock is the only state. Keep coordinates out of machine identity:
    // the last bits of trig can differ between the build and a browser.
    const instant = (utc: number) => ({ utc: Math.round(utc) });
    const between = (from: number, to: number) => (t: number) => instant(from + t * (to - from));
    const sample = this.observe((st: HengeState) => atDusk(m.place, having(st, 'utc').utc));
    const evening = between(startTime, stops.last.utc);
    const path = Array.from({ length: 13 }, (_, i) => sample(evening(i / 12)));
    const views = [
      (st: HengeState, ctx: DrawContext) => streetAt(sample(st), where.metres, where.street, centre.utc, ctx),
      (st: HengeState, ctx: DrawContext) => planAt(sample(st), ctx),
      (st: HengeState, ctx: DrawContext) => plotAt(sample(st), path, ctx, centre, half),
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
    say('descent', { opening: ['sun:', 'dusk-elapsed', 'dusk-scale'], title: 'Watch the Sun enter the gap',
      line: `${relativeDay(firstFull!.date)} · The dot at the foot of the map is you. Follow the Sun in all three views.`,
      caption: `Let’s try that on ${relativeDay(firstFull!.date)}. Imagine a cross on the camera screen. Its upright line runs down the middle of the street. Its horizontal line marks the horizon. Over two and a half minutes the Sun moves down and right. Click just as the centre reaches the upright line. Perfectly centred! But the Sun’s centre is still ${heightAbove(centre.height)} the flat horizon.`,
      stateAt: between(startTime, centre.utc), runTime: 4.5, draw: views, describe });
    say('horizon', { title: 'The Sun keeps going',
      line: `${relativeDay(firstFull!.date)} · Same street, ${Math.round((half.utc - centre.utc) / 1000)} seconds later.`,
      caption: `Wait ${Math.round((half.utc - centre.utc) / 1000)} seconds. Now the horizon cuts the disc in half. In that short time the Sun has moved ${half.horizontal.toFixed(2)}° right of the middle. Part of it is behind a wall.\n\nOn ${relativeDay(firstFull!.date)} the Sun reaches the middle first. On Day 0, ${off(firstHalf!) < 0 ? 'the order reverses. At half Sun the centre is still a little to the left' : 'the order is the same, but at half Sun the centre is much closer to the middle'}. To get both conditions in a single exposure you need an evening when the Sun’s sloping path passes through the middle of the cross.`,
      stateAt: between(centre.utc, half.utc), runTime: 4 });

    say('sunset', { kind: 'detail', title: 'When is sunset?',
      line: 'Same evening, same street. Change only when you stop the clock.',
      caption: `People use different stopping points. Anyhenge uses SunCalc’s start of sunset, close to when the lower edge touches a flat horizon. Half Sun puts the centre there. The usual sunset time marks the disappearance of the upper edge. In our example all three come after the centre crosses the street. Even with a clear horizon, a change of definition changes the photograph.`,
      events: ['centre', 'start', 'half', 'last'] as const,
      labels: { centre: 'Street centre', start: 'Sunset start', half: 'Half Sun', last: 'Last edge' },
      next: (st: HengeState, event: keyof typeof stops) => {
        const target = instant(stops[event].utc);
        return having(st, 'utc').utc === target.utc ? refuse('Already at this moment.') : target;
      }
    });

    // The same clock now covers a year, from one December solstice to the next.
    const dayAt: DayAt = this.observe((longitude: number) => {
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
    say('overhead', {
        title: `From above: sunset lines up with ${where.street}${manhattan ? ', sunrise does not' : ', and so does sunrise'}`,
        line: 'North is up; the grid is schematic. Gold arrows: the Sun at sunset and sunrise on an alignment day.',
        caption: manhattan
          ? `Trace ${where.street} west. It points ${offWest(m.bearing)}. If sunset stayed due west you’d never see it here. Follow the other end east. It points south of east and faces the sunrise only on winter mornings around the December solstice. On a perfectly aligned day the Sun rises ${(90 - m.alignment.sunrise).toFixed(1)}° north of east.`
          : `${where.street} runs almost due west (${offWest(m.bearing)}). Near an equinox the Sun rises almost due east and sets almost due west. Look the other way on a perfectly aligned day. Sunrise misses the street’s eastern end by just ${Math.abs(m.alignment.back - m.alignment.sunrise).toFixed(1)}°.`,
        example: { alignment: m.alignment, backCrossings: m.backCrossings, bearing: m.bearing }, draw: overhead });
    say('globe', { kind: 'detail', title: 'The Sun sets toward the place where it stands overhead', line: 'Earth from space: the place, its street carried on, and where the Sun is overhead.',
        caption: `Put a pin in the globe directly beneath the Sun. A quarter of the way around from that pin, sunlight grazes the ground. At sunset you’re on this boundary between day and night.\n\nOn Day 0 the Sun was overhead at ${Math.abs(firstHalf!.overhead.lat).toFixed(1)}° ${firstHalf!.overhead.lat >= 0 ? 'N' : 'S'}, over the Pacific. From ${where.city} it sets toward that point. As the pin moves north or south the direction of sunset changes too.`,
        example: { name: where.city, latitude: m.latitude, longitude: where.longitude, bearing: m.bearing, meets: m.meets,
          suns: [{ key: 'aligned', name: 'Day 0', ...firstHalf!.overhead }, { key: 'other', name: otherDay, ...ev.other.overhead }] }, draw: globe,
        opening: ['henge-globe:seen', 'henge-globe-here', 'henge-globe-sun:aligned', 'henge-globe-sun:other', 'henge-globe-key'],
        describe: st =>
          `Earth from space, with ${st.name} on it. A red line carries the street on along the ground to a gold ring a quarter of the way round the globe, meeting it at ${Math.abs(st.meets.lat).toFixed(1)}° ${st.meets.lat >= 0 ? 'north' : 'south'}. The Sun stands overhead on that ring at half Sun on Day 0 and on the other city’s alignment day: ${st.suns.map((d) => `${d.name} at ${Math.abs(d.lat).toFixed(1)}° ${d.lat >= 0 ? 'north' : 'south'}`).join(', ')}.` });
    const comparison = { bearing: m.bearing, latitude: m.latitude, city: where.city,
      days: m.seasons.map(({ latitude, declination, azimuth, hourAngle }) => ({ latitude, declination, hourAngle, azimuth })) };
    say('sky', { title: `June’s Sun sets ${offWest(june!.azimuth)}, December’s ${offWest(december!.azimuth).replace(' of west', '')}`,
        line: `Red: the street’s arc, rising from the horizon where the street points, ${offWest(m.bearing)}.`,
        caption: `Follow one June afternoon from noon. On the globe, Earth carries ${where.city} toward night. On the sky dome the Sun descends along the gold arc. The red dot reaches the edge of daylight just as the Sun reaches the horizon.\n\nEarth spins, so the Sun’s centre goes round a circle about the celestial pole, where the spin axis points.\n\nEarth’s tilted axis makes that circle shift with the seasons. In June the longer arc ends ${offWest(june!.azimuth)}, ${manhattan ? `${(june!.azimuth - m.bearing).toFixed(1)}° beyond the street` : 'far north of the street'}. December’s shorter arc ends ${offWest(december!.azimuth)}.`,
        stateAt: (t: number) => ({ ...comparison, afternoon: t * june!.hourAngle }), runTime: 3.5, draw: dome,
        describe: st => {
          const angle = sky(st.latitude, june!.declination, st.afternoon!);
          return `June afternoon. The red dot marks ${st.city} as Earth carries it toward night. The gold Sun is ${angle.altitude.toFixed(1)}° above the horizon. On the dome the red street arc ends ${offWest(st.bearing)}. June’s sunset is ${offWest(june!.azimuth)}, December’s ${offWest(december!.azimuth)}.`;
        } });
    say('sweep', { opening: ['henge-year'], runTime: 4.5, stateAt: (t: number) => ({ ...start, longitude: start.longitude + 360 * t }),
        title: 'Follow the sunset through a year', line: 'Follow the gold sunset point along the horizon.',
        caption: `${answer}. Now compare sunsets across a year. We look across the equator with north up. The little Sun shows the direction of sunlight. As Earth orbits, sunlight comes from farther north until June, then farther south. The boundary between day and night turns, and the sunset point on the dome changes with it. ${manhattan ? 'It passes the street, turns back in June and passes it again.' : 'It reaches the street near the March equinox, turns back in June and reaches it again near the September equinox.'} One fixed direction, crossed on the way out and on the way back. That gives your friend a second chance.`,
        draw: (st, ctx) => year(st, dayAt, ctx),
        describe: st => yearWords(st, dayAt) });
    say('crossings', {
        title: `Across the street in ${month(firstHalf!.date)}, back across it in ${month(secondHalf!.date)}`, line: 'Find the two places where the gold curve cuts the street line.',
        caption: `Plotting every evening of 2026 as a chart gives two crossings. The dome used a geometric horizon. Air bends sunlight, so we see half the Sun a little later. ${manhattan ? `June’s peak clears the street by ${(Math.max(...m.year.map(d => d.azimuth)) - m.bearing).toFixed(1)}° instead of the dome’s ${(june!.azimuth - m.bearing).toFixed(1)}°. ` : ''}The closest evenings for a half Sun on a flat horizon are ${dayName(firstHalf!.date)} (Day 0) and ${dayName(secondHalf!.date)}. ${manhattan ? 'Hayden Planetarium lists 28 May and 12 July. ' : ''}A street pointing beyond the peak would miss the sunset all year.`,
        example: { bearing: m.bearing, street: where.street, year: m.year, crossings: [firstHalf!, secondHalf!].map((e) => ({ date: e.date, name: dayName(e.date) })) }, draw: annual });
    say('beyond', { kind: 'detail', title: 'A street the sunset never reaches',
        line: 'Follow the street line back toward the peak. Where would the two dates meet?',
        caption: `Imagine turning the street farther toward the north. Sunset still follows the same yearly path. Only the street turned. Beyond the June limit, even the northernmost sunset falls short.\n\nAt the limit a smooth curve touches the street’s direction once. Just below it there are two crossings. But there’s only one half Sun each evening. A crossing can fall between sunsets, so a photographer has to choose the closest evening.`,
        example: { bearing: Math.max(...m.year.map(day => day.azimuth)) + 4, street: 'New street', year: m.year, crossings: [] },
        draw: annual });
    say('tilt', { kind: 'detail', title: 'One axis direction, opposite sides of the Sun', line: 'Why the Sun’s daily circle shifts: Earth’s tilt, seen from beside its orbit.',
        caption: `Earth’s axis points nearly the same way throughout its orbit. In June the north leans toward the Sun. In December it leans away. Follow ${where.city} around the circle it traces during one turn of Earth. In June ${percent(june!)} of the circle is in sunlight. In December the share is ${percent(december!)}. The same tilt changes both how long the Sun stays up and where it goes down.`,
        example: { latitude: m.latitude, tilt: m.tilt, city: where.city, june: day(june!), december: day(december!) }, draw: globes });
    say('look', { stateAt: (t: number) => eye(smooth(t)), runTime: 5,
        opening: ['henge-look-window', 'henge-look-legend', 'henge-look-sides', 'henge-look-sun'],
        kind: 'detail',
        title: 'From the sky to the street: bearing and height in one view', line: 'Stand at the dome’s centre and lower your eyes along the street.',
        caption: `Go back to your camera at the centre of the dome. From the centre, the street’s circle, the horizon and the buildings’ edges appear straight. Left and right tell you how far the Sun is from the centre of the street. Up and down tell you how much of the disc you can see. Now imagine changing the picture you want.`,
        draw: (st, ctx) => look(st, ctx.look.paper, names, ctx),
        describe: st => lookWords(st, names) });
    say('disc', { title: 'Why does the whole Sun get a different date?', line: 'Two evenings through the same gap. Look where the horizon cuts the disc.',
        caption: `Suppose you want the whole Sun balanced on the horizon. The centre has to cross the street a little higher. As the Sun continues down and right, the horizon will cut it in half a little farther right. ${manhattan ? 'In May the sunset shifts right from night to night, so full Sun follows half Sun. In July it shifts left, so full comes first. Hayden’s 2026 dates, 28–29 May and 11–12 July, are nearer the solstice.' : `In March the sunset shifts right each night. In September it shifts left. ${secondFull!.date === secondHalf!.date ? 'The closest evening can be the same for both photographs.' : 'The order of the two photographs reverses.'}`}`,
        example: { bearing: m.bearing, metres: where.metres, zone: where.zone,
          half: { ...disc('half', firstHalf!), date: dayName(firstHalf!.date), clock: clock(m.place, firstHalf!.utc) },
          full: { ...disc('full', firstFull!), date: dayName(firstFull!.date), clock: clock(m.place, firstFull!.utc) } },
        draw: halfAndFull, opening: ['henge-close-window:0', 'henge-close-window:1', 'henge-close-words:0', 'henge-close-words:1'],
        describe: st =>
          `Two close views down the street at true size. Left: half Sun on ${st.half.date} at ${st.half.clock}, its centre on the horizon in the slot between the buildings. Right: full Sun on ${st.full.date} at ${st.full.clock}, its lower edge on the horizon.` });
    say('skyline', { kind: 'detail', title: 'What counts as the horizon?', line: `${dayName(raisedDate)} at ${clock(m.place, raised.utc)}. Keep the Sun fixed. Compare the height of its centre above each horizon.`,
        caption: `Cover half a degree of sky at the far end of the street. The Sun still crosses the middle at the same time, but less of it shows. ${manhattan ? 'With that extra height the model picks 28 and 29 May, like Hayden, but 13 and 14 July, two days later than Hayden. The half degree is an experiment. Your skyline depends on where you stand.' : 'The model now picks 19 March for half Sun. Stand somewhere with a lower skyline and the best evening can change again.'}`,
        example: { ...street, sun: disc('centre', raised), rise: 0.5 }, draw: skylinePair,
        opening: ['henge-skyline-window:0', 'henge-skyline-window:1', 'henge-skyline-words:0', 'henge-skyline-words:1'],
        describe: st => `On ${st.sun.name} the centre is ${st.sun.altitude.toFixed(2)}° above a flat horizon. Raise the skyline by ${st.rise}° and the same centre sits ${heightAbove(st.sun.altitude - st.rise)} it.` });

    // Keep the evening fixed across both views. Only the stopping rule differs.
    const moments = this.observe((date: string) => eveningPair(m.place, date));
    const pair = (state: HengeState) => {
      const { pass, offset, skyline } = having(state, 'offset');
      const date = shifted(m.aligned.half[pass]!.date, offset);
      const { half: flat, centre } = moments(date);
      const half = skyline ? moment(m.place, date, 'half', skyline) : flat;
      const x = off(half);
      return { date: dayName(date), skyline, views: [
        { st: { ...street, skyline, suns: [disc('half', half)] }, title: `Half · ${clock(m.place, half.utc)}`, words: `${Math.abs(x).toFixed(2)}° ${x < 0 ? 'left' : 'right'}` },
        { st: { ...street, skyline, suns: [disc('centre', centre)] }, title: `Centre · ${clock(m.place, centre.utc)}`, words: heightAbove(centre.altitude + REFRACTION - skyline) },
      ] };
    };
    say('window', { title: 'One evening, two moments', line: 'Left, stop at half Sun. Right, stop when the Sun lines up with the street.',
      caption: `Tell your friend to check two moments from one spot. At half Sun, how far is it from the middle of the street? When it’s centred, how high is its centre above the skyline? Both answers should be close to zero.\n\nRaise the skyline and half Sun comes earlier, farther left. The street crossing time stays fixed. The calendar gets you to the right week. Your corner decides the shot.`,
      opening: ['henge-pair-window:0', 'henge-pair-window:1', 'henge-pair-words:0', 'henge-pair-words:1', 'henge-pair-date'], start: { pass: 0, offset: 0, skyline: 0 } satisfies Evening,
      events: ['earlier', 'later', 'season', 'skyline'],
      labels: { earlier: 'Previous day', later: 'Next day', season: 'Other season', skyline: 'Toggle skyline' },
      next: (state: HengeState, event: 'earlier' | 'later' | 'season' | 'skyline') => {
        const night = having(state, 'offset');
        if (event === 'skyline') return { ...night, skyline: night.skyline ? 0 : 0.5 };
        if (event === 'season') return { ...night, pass: night.pass === 0 ? 1 : 0 } satisfies Evening;
        const day = night.offset + (event === 'earlier' ? -1 : 1);
        return Math.abs(day) > 2 ? refuse('These five evenings bracket the closest half Sun.') : { ...night, offset: day };
      },
      draw: (state, ctx) => {
        const { date, views, skyline } = pair(state);
        return closeViews(views, ctx, 'henge-pair', `${date} · ${skyline ? '+0.5° skyline' : 'flat'}`);
      },
      describe: state => {
        const { date, views, skyline } = pair(state);
        return `${date}. ${skyline ? 'Skyline raised half a degree.' : 'Flat horizon.'} At half Sun the centre is ${views[0]!.words} of the street’s centre line. When it crosses that line it is ${views[1]!.words} the visible edge.`;
      }
    });
  },
});

/** A street view in words: where each Sun sets against the street's line. */
function seenDown(st: StreetState & { light: { city: string } }): string {
  const side = (az: number, digits = 2) => { const off = az - st.bearing; return `${Math.abs(off).toFixed(digits)}° ${off < 0 ? 'left' : 'right'} of the street’s line`; };
  return `The red dot marks ${st.light.city} at the edge of night on Day 0. Looking down the street, five degrees either side, between two walls of buildings: ${st.suns.map((d) => `the half Sun on ${d.name}, ${side(d.azimuth)}`).join('; ')}.${st.aside ? ` On ${st.aside.name}, ${side(st.aside.azimuth, 1)}.` : ''}`;
}
/** The year's turn in words, from the state the step holds. */
function yearWords(st: YearState, dayAt: DayAt): string {
  const d = dayAt(st.longitude), off = d.azimuth - 270;
  const crossed = crossedBy(st);
  return `The Sun is overhead at ${Math.abs(d.declination).toFixed(1)}° ${d.declination < 0 ? 'south' : 'north'}. The city sits at the boundary of day and night. On the dome the Sun sets ${Math.abs(off) < 0.05 ? 'due west' : `${Math.abs(off).toFixed(1)}° ${off > 0 ? 'north' : 'south'} of west`}. Since the December solstice it has ${crossed === 0 ? 'yet to cross the street' : 'crossed the street ' + (crossed === 1 ? 'once' : 'twice')}.`;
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
