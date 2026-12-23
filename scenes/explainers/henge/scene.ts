import type { Scene } from '../../../src/index.ts';
import { depthOrder } from '../../../explain/geo.ts';
import { checkStraight } from '../lib/straight.ts';
import { setting, explain } from '../../../explain/index.ts';
import { having, refuse } from '../../../explain/model.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { idealCrossings, henge, moment, atDusk, sunsetStops, eveningPair, shifted, declination, sunset, sky, clock, dayName, REFRACTION, PLACES, OTHER, DATES } from './model.ts';
import { streetAt, planAt, plotAt } from './dusk.ts';
import type { Seen } from './model.ts';
import { dome, year, crossedBy } from './sky.ts';
import { annual, overhead, offWest } from './picture.ts';
import { streetView, slotWidth, closeViews, heightAbove, halfAndFull } from './place.ts';
import type { Disc, StreetState } from './place.ts';
import type { SkyState, YearState, DayAt } from './sky.ts';

type Evening = { pass: 0 | 1; offset: number; skyline: number };
type HengeState = SkyState | YearState | Evening | { utc: number };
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
      'https://aa.usno.navy.mil/faq/alt_az',
      'https://aa.usno.navy.mil/faq/RST_defs',
      'https://github.com/liberfa/erfa/blob/v2.0.1/src/hd2ae.c',
      'https://www.nesdis.noaa.gov/about/k-12-education/understanding-our-planet/why-does-earth-have-seasons',
    ],
    claims: [
      { says: 'faces the sunrise only on winter mornings', test: 'model.test.ts: Henge overhead view' },
      { says: 'goes round a circle about the celestial pole', test: 'model.test.ts: Henge dome: each day’s path' },
      { says: 'moves the sunset direction across it and back', test: 'scene.test.ts: Henge dome and year are drawn in depth order' },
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
    const month = (date: string) => dayName(date).split(' ')[1]!;
    const disc = (key: string, e: Seen & { date: string; kind?: string }, name = dayName(e.date)): Disc =>
      ({ key, name, azimuth: e.azimuth, altitude: e.altitude + REFRACTION, semidiameter: e.semidiameter });
    const ev = Object.fromEntries(m.evenings.map((e) => [e.role, e])) as Record<'before' | 'aligned' | 'next' | 'after' | 'other', (typeof m.evenings)[number]>;
    const off = (e: Seen) => e.azimuth - m.bearing;
    const aside = (e: Seen) => `${Math.abs(off(e)).toFixed(1)}° ${off(e) < 0 ? 'left' : 'right'}`;
    const [firstHalf, secondHalf] = m.aligned.half, [firstFull, secondFull] = m.aligned.full;
    const light = { city: where.city, latitude: m.latitude, declination: firstHalf!.declination, hourAngle: firstHalf!.hourAngle };
    const shift = ev.next.azimuth - ev.aligned.azimuth;
    const radii = Math.abs(shift) / ev.aligned.semidiameter;
    const street = { bearing: m.bearing, metres: where.metres };
    const relativeDay = (date: string) => {
      const n = DATES.indexOf(date) - DATES.indexOf(firstHalf!.date);
      return `Day ${n > 0 ? '+' : ''}${n}`;
    };
    const otherDay = relativeDay(ev.other.date);
    // Held on every frame by rayner check, the year's turn included: nothing the dome hides is
    // drawn in front of it, and from the sphere's centre each street view's horizon is drawn straight.
    this.addInvariant('nothing behind the dome is drawn in front', depthOrder);
    this.addInvariant('from the centre, the horizon is straight', straight);


    say('street', { title: 'Why does the Sun line up on so few evenings?', line: 'The photograph: half the Sun showing in the middle of the gap.',
      caption: `You have one photograph in mind, looking west down ${where.street} from ${where.name}. You want half the Sun resting on the horizon, exactly halfway between the buildings. People call this ${manhattan ? 'Manhattanhenge' : 'Chicagohenge'}.\n\nCall the closest evening on the first pass Day 0. Even then the centre is ${Math.abs(off(firstHalf!)).toFixed(2)}° ${off(firstHalf!) < 0 ? 'left' : 'right'} of the street’s middle. Why the Sun sets here at all comes later. First, will a friend who comes tomorrow get it too?`,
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
      caption: `Let’s try that on ${relativeDay(firstFull!.date)}. Imagine a cross on the camera screen. Its upright line runs down the middle of the street. Its horizontal line marks the horizon. Over two and a half minutes the Sun moves down and right. Press the shutter just as the centre reaches the upright line. Perfectly centred! But the Sun’s centre is still ${heightAbove(centre.height)} the flat horizon.`,
      stateAt: between(startTime, centre.utc), runTime: 4.5, draw: views, describe });
    say('horizon', { title: 'The Sun keeps going',
      line: `${relativeDay(firstFull!.date)} · Same street, ${Math.round((half.utc - centre.utc) / 1000)} seconds later.`,
      caption: `Wait ${Math.round((half.utc - centre.utc) / 1000)} seconds. Now the horizon cuts the disc in half. The Sun has moved ${half.horizontal.toFixed(2)}° right of the middle. Part of it is behind a wall.\n\nOn ${relativeDay(firstFull!.date)} the Sun reaches the middle first. On Day 0, ${off(firstHalf!) < 0 ? 'the order reverses. At half Sun the centre is still a little to the left' : 'the order is the same, but at half Sun the centre is much closer to the middle'}. To be centred and half set at once, the Sun’s sloping path must pass through the middle of the cross.`,
      stateAt: between(centre.utc, half.utc), runTime: 4 });

    say('sunset', { kind: 'detail', title: 'When is sunset?',
      line: 'Same evening, same street. Only the moment the clock stops changes.',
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

    say('overhead', {
        title: `From above: sunset lines up with ${where.street}${manhattan ? ', sunrise does not' : ', and so does sunrise'}`,
        line: 'North is up; the grid is schematic. Gold arrows: the Sun at sunset and sunrise on an alignment day.',
        caption: manhattan
          ? `Trace ${where.street} west. It points ${offWest(m.bearing)}. If sunset stayed due west you’d never see it here. Follow the other end east. It points south of east and faces the sunrise only on winter mornings around the December solstice. On a perfectly aligned day the Sun rises ${(90 - m.alignment.sunrise).toFixed(1)}° north of east.`
          : `${where.street} runs almost due west (${offWest(m.bearing)}). Near an equinox the Sun rises almost due east and sets almost due west. Look the other way on a perfectly aligned day. Sunrise misses the street’s eastern end by just ${Math.abs(m.alignment.back - m.alignment.sunrise).toFixed(1)}°.`,
        example: { alignment: m.alignment, backCrossings: m.backCrossings, bearing: m.bearing }, draw: overhead });
    const comparison = { bearing: m.bearing, latitude: m.latitude, city: where.city,
      days: m.seasons.map(({ latitude, declination, azimuth, hourAngle }) => ({ latitude, declination, hourAngle, azimuth })) };
    say('sky', { title: `June’s Sun sets ${offWest(june!.azimuth)}, December’s ${offWest(december!.azimuth).replace(' of west', '')}`,
        line: `Red: the street’s arc, rising from the horizon where the street points, ${offWest(m.bearing)}.`,
        caption: `Follow a June afternoon. Earth carries ${where.city}, the red dot, toward night. On the sky dome the Sun descends the gold arc and reaches the horizon as the dot reaches the dark.\n\nEarth spins, so the Sun’s centre goes round a circle about the celestial pole, where Earth’s axis points.\n\nEarth’s tilt shifts that circle with the seasons. June’s longer arc ends ${manhattan ? `${(june!.azimuth - m.bearing).toFixed(1)}° beyond the street` : 'far north of the street'}, December’s shorter one far south.`,
        stateAt: (t: number) => ({ ...comparison, afternoon: t * june!.hourAngle }), runTime: 3.5, draw: dome,
        describe: st => {
          const angle = sky(st.latitude, june!.declination, st.afternoon!);
          return `June afternoon. The red dot marks ${st.city} as Earth carries it toward night. The gold Sun is ${angle.altitude.toFixed(1)}° above the horizon. On the dome the red street arc ends ${offWest(st.bearing)}. June’s sunset is ${offWest(june!.azimuth)}, December’s ${offWest(december!.azimuth)}.`;
        } });
    say('sweep', { opening: ['henge-year'], runTime: 4.5, stateAt: (t: number) => ({ ...start, longitude: start.longitude + 360 * t }),
        title: 'Follow the sunset through a year', line: 'Follow the gold sunset point along the horizon. The little Sun shows where sunlight comes from.',
        caption: `As Earth orbits, sunlight comes from farther north until June, then farther south. The boundary between day and night turns, and the sunset point on the dome moves with it. ${manhattan ? 'It passes the street, turns back in June and passes it again.' : 'It reaches the street near the March equinox, turns back in June and reaches it again near the September equinox.'} ${answer}. That gives your friend a second chance.`,
        draw: (st, ctx) => year(st, dayAt, ctx),
        describe: st => yearWords(st, dayAt) });
    say('crossings', {
        title: `Across the street in ${month(firstHalf!.date)}, back across it in ${month(secondHalf!.date)}`, line: 'Find the two places where the gold curve cuts the street line.',
        caption: `Every evening of 2026 as a chart gives two crossings. The dome used a geometric horizon. Air bends sunlight, so we see half the Sun a little later. ${manhattan ? `June’s peak clears the street by ${(Math.max(...m.year.map(d => d.azimuth)) - m.bearing).toFixed(1)}°, not the dome’s ${(june!.azimuth - m.bearing).toFixed(1)}°. ` : ''}On a flat horizon the closest half-Sun evenings are ${dayName(firstHalf!.date)} (Day 0) and ${dayName(secondHalf!.date)}. ${manhattan ? 'Hayden Planetarium lists 28 May and 12 July. ' : ''}A street beyond the peak would miss the sunset all year.`,
        example: { bearing: m.bearing, street: where.street, year: m.year, crossings: [firstHalf!, secondHalf!].map((e) => ({ date: e.date, name: dayName(e.date) })) }, draw: annual });
    say('disc', { title: 'Why does the whole Sun get a different date?', line: 'Two evenings through the same gap. Look where the horizon cuts the disc.',
        caption: `Suppose you want the whole Sun balanced on the horizon. The centre has to cross the street a little higher. As the Sun continues down and right, the horizon will cut it in half a little farther right. ${manhattan ? 'In May the sunset shifts right from night to night, so full Sun follows half Sun. In July it shifts left, so full comes first. Hayden’s 2026 dates, 28–29 May and 11–12 July, are nearer the solstice.' : `In March the sunset shifts right each night. In September it shifts left. ${secondFull!.date === secondHalf!.date ? 'The closest evening can be the same for both photographs.' : 'The order of the two photographs reverses.'}`}`,
        example: { bearing: m.bearing, metres: where.metres, zone: where.zone,
          half: { ...disc('half', firstHalf!), date: dayName(firstHalf!.date), clock: clock(m.place, firstHalf!.utc) },
          full: { ...disc('full', firstFull!), date: dayName(firstFull!.date), clock: clock(m.place, firstFull!.utc) } },
        draw: halfAndFull, opening: ['henge-close-window:0', 'henge-close-window:1', 'henge-close-words:0', 'henge-close-words:1'],
        describe: st =>
          `Two close views down the street at true size. Left: half Sun on ${st.half.date} at ${st.half.clock}, its centre on the horizon in the slot between the buildings. Right: full Sun on ${st.full.date} at ${st.full.clock}, its lower edge on the horizon.` });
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
      caption: `Tell your friend to check two moments from one spot. At half Sun, how far is it from the middle of the street? When it’s centred, how high is its centre above the skyline? Both answers should be close to zero.\n\nWith a higher skyline, half Sun comes earlier and farther left. The street crossing time stays fixed. The calendar gets you to the right week. Your corner decides the shot.`,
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
/**
 * From the sphere's centre a great circle lies in a plane through the eye, so each street view's
 * horizon must be drawn as a straight line, frame by frame.
 */
function straight(scene: Scene): true | string | undefined {
  return checkStraight(scene, (key, view) => {
    if (view.kind !== 'gnomonic' || !/^henge-(view:horizon|pair:\d:horizon|close:\d:horizon)$/.test(key)) return;
    return `is seen from the sphere's centre (pitch ${view.pitch.toFixed(1)}°)`;
  });
}
