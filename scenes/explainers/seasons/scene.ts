import { Circle, Group, keyed } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { type DrawContext, described, stat, card, emphasised, dimension, callout } from '../../../explain/drawing.ts';
import { sunlight, daylightYear, noonShare, noonPatch, sunDistance, declinationOn, MID_MONTH } from './model.ts';
import {
  SUN, TILT, CY, dayClock, JUNE_C, DEC_C,
  degrees, pct, metres, hours, latitudeName, exactly, drawSpread,
  drawGuess, drawOrbit, drawNearestNote, sideOf, daylightAnchor, belowHorizonNote, shareNote, formulaOf, drawNoon,
  drawSolsticeMonths, drawLatitudeCircles, tableBox, dayAt, xOn, LEVEL_X, drawDaylightAxes,
  drawYearCurve, drawGuides, drawEventMarks, drawLevels, drawJanuaryMarker, drawMirror, drawBars, drawTags,
  type SeasonState,
} from './picture.ts';
import { checkedBy } from '../lib/claims.ts';

// The same observations supply the selector, the question and both comparison tables.
function observe(value: string, name: string, lat: number) {
  const june = sunlight(lat, TILT), december = sunlight(lat, -TILT);
  return { value, name, lat, june, december, swing: Math.abs(june.daylight - december.daylight) };
}
const tromso = observe('tromso', 'Tromsø', 69.65);
const london = observe('london', 'London', 51.5);
const quito = observe('quito', 'Quito', 0);
const sydney = observe('sydney', 'Sydney', -33.87);
const places = [tromso, london, quito, sydney];
/** Hours as the year's dimension prints them, rounded to a tenth. */
const tenths = (h: number) => Math.round(h * 10) / 10;
const daylightOn = (lat: number, day: number) => sunlight(lat, declinationOn(day)).daylight;
const daylightAt = (lat: number) => (x: number) => daylightOn(lat, dayAt(x));
/** The model on each day of one year. */
const daysOf = (lat: number) => Array.from({ length: 365 }, (_, d) => daylightOn(lat, d));
/** Solstices and equinoxes: the days on which the model's declination is 0 or ±23.44°. */
const EVENTS = [
  { day: 365 / 4 - 10, name: 'Mar equinox' },
  { day: 365 / 2 - 10, name: 'Jun solstice' },
  { day: (3 * 365) / 4 - 10, name: 'Sep equinox' },
  { day: 365 - 10, name: 'Dec solstice' },
] as const;

type State = SeasonState & { through?: number };
const sun = () => new Circle({ radius: 0.5, fill: SUN, stroke: 'none' }).moveTo([0, CY]);

// Anchor the hours to the actual lit span, even at the polar limit.
function solstice(st: State, ctx: DrawContext, month: 'June' | 'December') {
  const side = sideOf(st, month, ctx.look);
  const key = month === 'June' ? 'june' : 'december';
  const { daylight, altitude } = st[key]!;
  const { mid, gap } = daylightAnchor(side);
  const note = callout(ctx, mid, `${hours(daylight)} of daylight`, {
    side: 'below', gap, color: SUN, size: 0.28, key: `${key}-daylight-callout`,
  });
  if (altitude <= 0) note.add(belowHorizonNote(note, altitude, ctx.look.soft));
  else if (st.noonShare) note.add(shareNote(note, st.noonShare[key]!, ctx.look.soft));
  return new Group(side.drawing, side.ray, note);
}

function globes(st: State, ctx: DrawContext) {
  const june = sideOf(st, 'June', ctx.look), december = sideOf(st, 'December', ctx.look);
  return new Group(sun(), june.drawing, june.ray, december.drawing, december.ray, drawSolsticeMonths(ctx.look));
}

export default explain({
  meta: {
    sources: [
      'https://spaceplace.nasa.gov/seasons/en/',
      'https://gml.noaa.gov/grad/solcalc/calcdetails.html',
      'https://en.wikipedia.org/wiki/Position_of_the_Sun#Declination_of_the_Sun_as_seen_from_Earth',
    ],
    // Sentences that reach past the two solstices on screen, and the tests that hold them.
    claims: [
      {
        says: 'Tromsø never enters the night half',
        test: 'model.test.ts: sunlight follows the sunrise equation',
      },
      ...checkedBy(
        'model.test.ts: on the equator the day–night line cuts the circle in half',
        'the equator’s is always cut in half',
        'the day–night line always cuts the circle in half',
      ),
    ],
  },
  settings: [{
    id: 'place', label: 'Observe from', default: london.value,
    options: places.map(({ value, name }) => ({ value, label: name })),
  }] as const,
  headingSize: 0.6, style: 'tokyo-night',
  model: ({ place }): State => {
    const { name, lat, june } = places.find(p => p.value === place)!;
    return { place: name, latitude: lat, june: { ...june } };
  },
  shown: { revealMonths: false },
  narrative(say) {
    const place = places.find(p => p.name === this.state.place)!, june = this.state.june, december = { ...place.december };
    const flat = place.swing <= 0.05;

    // Compare mirror latitudes before separating the effects of day length and noon angle.
    const latitude = Math.abs(place.lat) || london.lat;
    const year = daylightYear(place.lat);
    const january = (lat: number) => tenths(daylightOn(lat, MID_MONTH[0]!));
    const mirror = place.lat === 0 ? year : daylightYear(-place.lat);
    const [north, south] = place.lat === 0 ? [january(latitude), january(-latitude)]
      : place.lat > 0 ? [year[0]!, mirror[0]!] : [mirror[0]!, year[0]!];
    const januaryPair = { ...this.state, opposites: { latitude, north, south } };
    say('opposites', {
      title: 'One Earth on 15 January. Two very different days.',
      line: 'The two places are equally far from the equator, on opposite sides.',
      caption: `Two friends keep daylight diaries at equal distances from the equator. On 15 January the one at ${latitudeName(latitude)} records ${hours(north)} of daylight. The one at ${latitudeName(-latitude)} records ${hours(south)}. Each hour the north falls short of twelve is an extra hour in the south.\n\nIt’s winter in the north and summer in the south. If summer comes when Earth moves closer to the Sun, how can the two friends be having opposite seasons?`,
      predict: { prompt: 'Could changing Earth’s distance alone reverse the two day lengths?', options: ['Yes', 'No'], answer: 'No' },
      state: januaryPair,
      draw: (st, ctx) => {
        const { latitude, north, south } = st.opposites!;
        return new Group(
          stat(ctx, latitudeName(latitude), hours(north), { at: [-3.2, 0], key: 'north-hours' }),
          stat(ctx, latitudeName(-latitude), hours(south), { at: [3.2, 0], key: 'south-hours' }),
        );
      },
      describe: () => `Daylight on 15 January at ${latitudeName(latitude)} is ${hours(north)} and at ${latitudeName(-latitude)} is ${hours(south)}.`,
    });

    // ------------------------------------------------------------- nearest
    // The common guess, as a prediction: if nearness made summer, the north would be nearest in July.
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const distances = MID_MONTH.map(sunDistance);
    say('nearest', {
      title: 'Earth’s distance from the Sun changes through the year',
      line: 'Predict: in which month is Earth nearest the Sun?',
      // The month whose 15th is nearest, from the model's distance.
      predict: {
        options: monthNames.filter((_, i) => i % 3 === 0),
        answer: monthNames[distances.indexOf(Math.min(...distances))]!,
      },
      caption: `Earth really does travel in a slightly oval orbit. Bring it closer to the Sun and you bring both friends closer. Sunlight falls more intensely on both if it strikes at the same angle. That still leaves the missing hours unexplained. And there’s a surprise in the calendar.`,
      draw: (_, ctx, shown) => {
        if (!shown.revealMonths) return drawGuess(ctx.look);
        const { orbit, sun, june, december, september, march } = drawOrbit(ctx.look);
        return new Group(orbit, sun, june, december, september, march, drawNearestNote(ctx.look.soft));
      },
      describe: () => 'An exaggerated oval orbit with the Sun off centre: Earth nearest the Sun at one end and farthest at the other, each asking which month',
    });

    say('tilt', {
      title: 'Nearest the Sun in early January, while the north tilts away',
      line: `Predict: in June, does ${place.name} get more or less than 12 hours of daylight?`,
      predict: { options: ['More', 'Less', 'About 12 hours'], answer: june.daylight > 12.05 ? 'More' : june.daylight < 11.95 ? 'Less' : 'About 12 hours' },
      caption: `Earth comes closest to the Sun during northern winter. By early July, in northern summer, it’s farthest away.\n\nImagine a skewer through Earth’s poles. It tilts about 23½° from upright and points nearly the same way as Earth travels around the Sun. That puts the north end toward the Sun in June and away in December. Now spin Earth on the skewer.`,
      shown: { revealMonths: true },
      describe: () => 'Earth in June (right), September (top), December (left) and March (bottom), its axis tilted the same way each time. Beside December, nearest the Sun in early January.',
    });

    say('june', {
      title: `${place.name} in June: ${hours(june.daylight)} of daylight, noon Sun at ${degrees(june.altitude)}`,
      line: `Count the yellow hours around the circle, then along the strip.`,
      caption: `In one turn ${place.name} traces a circle around the axis. Look straight down that axis and divide the circle into 24 equal hours. Count only the part in sunlight. ` +
        (place.lat < 0
          ? `Most of the circle lies in shadow. South of the equator it’s winter, with just ${hours(june.daylight)} of daylight here.`
          : june.daylight === 24
            ? 'Tromsø never enters the night half. The Sun stays up for all 24 hours.'
            : place.lat === 0
              ? 'The day–night boundary cuts the equator exactly in half. Quito gets 12 hours of daylight.'
              : `Most of the circle is lit. ${place.name} gets ${hours(june.daylight)} of daylight.`) +
        ' Cut the circle at midnight and lay it flat. You have a day’s entry in the diary.',
      draw: (st, ctx) => new Group(new Group(sun(), solstice(st, ctx, 'June')).shift([-6.2, -1.25]), dayClock(st.june.daylight, ctx.look.ink)),
      describe: st => `Sun and side view on the left. A face-on circle and matching strip show ${hours(st.june.daylight)} lit out of 24. ${st.place}’s latitude circle is yellow where lit. Its noon Sun is ${degrees(st.june.altitude)} above the horizon.`,
    });

    const juneShare = noonShare(place.lat, TILT),
      decShare = noonShare(place.lat, -TILT);
    // The noon altitude as the reader can check it, exact to the hundredth, which the heading rounds to a tenth.
    const formula = formulaOf({ place: place.name, latitude: place.lat, june });
    say('noon', {
      title: `June noon: the Sun stands ${degrees(june.altitude)} up, giving ${pct(juneShare)} of overhead sunlight per m²`,
      line: 'Yellow: one beam, spread across the ground; white: the horizon.',
      caption: `Compare just one minute at noon. Tilt a torch toward the floor at a shallow angle. The patch stretches and each square metre gets less light.\n\nAt the June solstice the Sun is overhead at ${exactly(TILT)} N. Subtract the gap in latitude from 90° to find its noon height at ${place.name}. We get ${formula}. Level ground receives ${pct(juneShare)} of the overhead intensity before losses in the air.`,
      state: { ...januaryPair, noonShare: { june: juneShare } },
      draw: (st, ctx) => {
        const side = sideOf(st, 'June', ctx.look);
        const { notes, view: [left, bottom, right, top] } = drawNoon(st, ctx.look);
        // Enlarge Earth and its annotations together, keeping the heading fixed.
        return new Group(side.drawing, side.ray, notes)
          .shift([-(left + right) / 2, -(bottom + top) / 2])
          .scale(16 / (right - left), { aboutPoint: [0, 0] });
      },
      describe: st => {
        const share = st.noonShare!.june;
        return `Close-up on ${st.place} at noon in June: its horizon, the noon sunlight, and the ${degrees(st.june.altitude)} angle between them, ${formulaOf(st)}. A yellow beam lands on a patch of horizon ${(1 / share).toFixed(2)} times its width: per m² of ground, sin ${degrees(st.june.altitude)} = ${share.toFixed(2)} of overhead sunlight`;
      },
    });

    const pair = { ...januaryPair, december, noonShare: { june: juneShare, december: decShare } };
    say('december', {
      title:
        !flat
          ? `December: the same axis, and ${place.name}’s daylight goes ${hours(june.daylight)} to ${hours(december.daylight)}`
          : `December: the same axis, and ${place.name}’s daylight stays ${hours(december.daylight)}`,
      line: 'Predict: whose daylight changes most between June and December?',
      predict: {
        options: places.map(p => p.name),
        answer: places.reduce((a, b) => b.swing > a.swing ? b : a).name,
        reveal: 'latitude',
      },
      caption:
        `${this.answer}. Half an orbit later the south end leans sunward. ` +
        (!flat
          ? `${place.name}’s daylight ${december.daylight > june.daylight ? 'rises' : 'falls'} to ${hours(december.daylight)}. ` +
            (december.altitude > 0
              ? `Its noon Sun is ${december.altitude > june.altitude ? 'higher' : 'lower'}, ${degrees(december.altitude)} up, ${december.altitude > june.altitude ? 'concentrating' : 'spreading'} the beam over ${december.altitude > june.altitude ? 'less' : 'more'} ground: ${pct(decShare)} of overhead sunlight per m², against ${pct(juneShare)} in June. `
              : `Its noon Sun stays below the horizon, so it gets no direct sunlight. `) +
            `Both the longer days and the stronger sunlight fall in ${december.daylight > june.daylight ? 'December' : 'June'}, so ${place.name} receives the most sunlight around then.`
          : `${place.name}’s noon Sun stands at the same ${degrees(december.altitude)}, now to the south, so its noon sunlight stays at ${pct(decShare)} of overhead; its daylight stays at ${hours(december.daylight)}.`),
      state: pair,
      draw: (st, ctx) => {
        const right = solstice(st, ctx, 'June');
        emphasised(right.find('june-daylight-latitude')!, 'June daylight');
        return new Group(sun(), right, solstice(st, ctx, 'December'), drawSolsticeMonths(ctx.look));
      },
      describe: st => `June on the right, December on the left. At ${st.place} the noon Sun moves from ${degrees(st.june.altitude)} to ${degrees(st.december!.altitude)}. Yellow marks the lit part of each circle.`,
    });

    // -------------------------------------------------------------- spread
    // The two noon beams from the globes, set down on one stretch of level ground under them, to scale:
    // each 1 m across at right angles to its rays, landing on the length noonPatch gives.
    const junePatch = noonPatch(place.lat, TILT),
      decPatch = noonPatch(place.lat, -TILT);
    const longer = junePatch !== null && decPatch !== null && Math.abs(junePatch - decPatch) > 0.005
      ? decPatch > junePatch
        ? { month: 'December', other: 'June', ratio: decPatch / junePatch, from: juneShare, to: decShare }
        : { month: 'June', other: 'December', ratio: junePatch / decPatch, from: decShare, to: juneShare }
      : null;
    const beamSaid = (month: string, alt: number, patch: number, share: number) =>
      `${month}’s Sun, ${degrees(alt)} up, lays it on ${metres(patch)}: 1 ÷ ${patch.toFixed(2)} = ${pct(share)} of overhead per m²`;
    const beams = { ...pair, patch: { june: junePatch, december: decPatch } };
    say('spread', {
      title:
        decPatch === null
          ? `The same 1 m beam lands on ${metres(junePatch!)} of ground in June; in December the noon Sun is down`
          : longer
            ? `The same 1 m beam lands on ${metres(junePatch!)} of ground in June, ${metres(decPatch)} in December`
            : `The same 1 m beam lands on ${metres(decPatch)} of ground in June and in December`,
      line: `Both noon beams on level ground at ${place.name}, drawn to one scale.`,
      caption:
        `Hold Earth at its average distance. Follow a beam one metre wide onto level ground. ` +
        `${beamSaid('June', june.altitude, junePatch!, juneShare)}. ` +
        (decPatch === null
          ? `In December the noon Sun stays ${degrees(-december.altitude)} below the horizon, so no beam reaches the ground.`
          : longer
            ? `${beamSaid('December', december.altitude, decPatch, decShare)}. The same light covers ${longer.ratio.toFixed(1)} times as much ground in ${longer.month}. That takes the share per square metre from ${pct(longer.from)} down to ${pct(longer.to)}.`
            : `December’s Sun stands at the same ${degrees(december.altitude)}, so the beam lands on the same ${metres(decPatch)} and the share stays ${pct(decShare)}.`),
      state: beams,
      opening: ['spread'],
      draw: [globes, (st, ctx) => drawSpread(st, ctx.look)],
      describe: st => {
        const { june: jp, december: dp } = st.patch!,
          shares = st.noonShare!;
        return (
          `Level ground at ${st.place}, with both noon beams drawn to one scale, each 1 m across: June’s, at ${degrees(st.june.altitude)}, lands on ${metres(jp!)}, ${pct(shares.june)} per m²; ` +
          (dp === null ? `December’s noon Sun is below the horizon, so no beam lands` : `December’s, at ${degrees(st.december!.altitude)}, lands on ${metres(dp)}, ${pct(shares.december!)} per m²`)
        );
      },
    });

    const comparison = { ...beams, daylightTable: {
      june: Object.fromEntries(places.map(p => [p.name, hours(p.june.daylight)])),
      december: Object.fromEntries(places.map(p => [p.name, hours(p.december.daylight)])),
    } };
    say('latitude', {
      title: `${tromso.name} swings from ${hours(tromso.june.daylight)} to ${hours(tromso.december.daylight)}; ${quito.name} stays at ${hours(quito.june.daylight)}`,
      line: 'Yellow: the lit part of each circle, which latitude sets.',
      caption: `Move the diaries farther from the equator and the difference grows. Tromsø’s daily circle is all day in June and all night in December, while the equator’s is always cut in half. London and Sydney sit between those extremes.\n\nWe count the Sun’s centre above a flat horizon. Air bends sunlight and the Sun has a visible width. A real sunrise can come earlier and a sunset later.`,
      state: comparison,
      draw: [globes, (st, ctx) => {
        const circles = drawLatitudeCircles(places.map(p => ({ ...p, here: p.name === st.place })), ctx.look.soft);
        const table = (month: 'june' | 'december') => card(ctx, Object.entries(st.daylightTable![month]), {
          key: `${month}-daylight-table`, title: month === 'june' ? 'June' : 'December',
          at: tableBox(month === 'june' ? JUNE_C : DEC_C), size: 0.27, align: 'top', direction: 'ltr', lit: { row: st.place },
        });
        return new Group(circles, table('june'), table('december'));
      }],
      describe: st => `Latitude circles on both globes, yellow where lit. The heavier line follows ${st.place}.`,
    });

    // ---------------------------------------------------------------- year
    // A native chart of the model itself: `plot` samples daylightAt for this
    // latitude, and its monotone cubics hold a clamped 24 h or 0 h flat.
    const days = daysOf(place.lat),
      polarDay = days.filter((d) => d >= 24).length,
      polarNight = days.filter((d) => d <= 0).length,
      longest = Math.max(...days),
      shortest = Math.min(...days);
    const noTilt = sunlight(place.lat, 0).daylight;
    const lengths = ['Under 12 hours', '12 hours', 'Over 12 hours'];
    const events = EVENTS.map(e => ({ name: e.name, hours: daylightOn(place.lat, e.day) }));
    const annual = { ...comparison, daylight: year, polarDay, polarNight, events };
    // The axes and the observer’s curve persist when we add the opposite latitude.
    function chart(st: State, ctx: DrawContext) {
      const { axes, months } = drawDaylightAxes(ctx.look);
      const curve = keyed(drawYearCurve(axes, daylightAt(st.latitude)), 'daylight-curve');
      if (st.through !== undefined) curve.setStyle({ drawFraction: st.through });
      const frame = described(new Group(axes, months), () => ({
        what: 'A chart of daylight in hours, 0 to 24, through the months January to December', parts: [],
      }));
      described(curve, () => ({
        what: `${st.place}’s daylight through the year, ` +
          (flat ? 'flat at 12 h' : `from ${hours(shortest)} to ${hours(longest)}`) +
          (st.polarDay ? `, flat at 24 h for ${st.polarDay} days and at 0 h for ${st.polarNight}` : ''),
        parts: [],
      }));
      return { axes, picture: new Group(frame, curve) };
    }
    say('year', {
      title: `${place.name}’s daylight through the year`,
      predict: {
        prompt: `Without axial tilt, how much daylight would ${place.name} get in June?`,
        options: lengths,
        answer: lengths[1 + Math.sign(noTilt - 12)]!,
      },
      line: polarDay
        ? `By the model, 24 h for ${polarDay} days and 0 h for ${polarNight}; an almanac’s polar night is shorter.`
        : flat
          ? 'Flat at 12 hours all year, solstices and equinoxes alike.'
          : june.daylight < december.daylight
            ? `Shortest ${hours(shortest)} in June, longest ${hours(longest)} in December.`
            : `From ${hours(shortest)} in December to ${hours(longest)} in June.`,
      caption:
        'Keep recording sunrise and sunset through a whole year. ' +
        (polarDay
          ? `For ${polarDay} days around the June solstice the Sun stays above the horizon for 24 hours. For ${polarNight} days around December it never rises. Earth keeps turning even when the diary entry stays the same.`
          : flat
            ? `On the equator the day–night line always cuts the circle in half, so the curve stays flat at 12 hours all year.`
            : (june.daylight < december.daylight
                ? `${place.name}’s curve is upside down from a northern one: its shortest day, ${hours(shortest)}, falls at the June solstice and its longest, ${hours(longest)}, in December.`
                : `${place.name}’s day grows from ${hours(shortest)} at the December solstice to ${hours(longest)} at the June solstice.`) +
                ` The difference is ${hours(tenths(longest) - tenths(shortest))}.`) +
        ' Now try keeping the orbit exactly as it is and standing the axis upright.',
      stateAt: through => ({ ...annual, through }), runTime: 3,
      draw: (st, ctx) => {
        const { axes, picture } = chart(st, ctx);
        const { soft } = ctx.look;
        const measurements = new Group(drawGuides(axes, EVENTS, ctx.look), drawEventMarks(axes, st.events!, EVENTS, ctx.look));
        if (st.polarDay) {
          const lit = days.flatMap((d, i) => d >= 24 ? [i] : []);
          measurements.add(dimension(ctx, axes.c2p(xOn(lit[0]!), 24), axes.c2p(xOn(lit.at(-1)!), 24), `${st.polarDay} days`, {
            offset: -0.6, size: 0.22,
          }));
          if (st.polarNight) measurements.add(callout(ctx, axes.c2p(xOn(EVENTS[3].day), 0), `${st.polarNight} days at 0 h`, {
            side: 'above', gap: 1.1, size: 0.22,
          }));
        } else if (!flat) {
          // Subtract the hours as printed, so a reader can check the dimension.
          const spread = hours(tenths(longest) - tenths(shortest));
          measurements.add(drawLevels(axes, days, shortest, longest, soft),
            dimension(ctx, axes.c2p(LEVEL_X, shortest), axes.c2p(LEVEL_X, longest), `longest − shortest: ${spread}`, { offset: -0.05, size: 0.22 }));
        }
        return picture.add(measurements.setOpacity(Math.max(0, 5 * st.through! - 4)));
      },
      describe: st => `Dashed guides mark ${st.events!.map(e => `${e.name} ${hours(e.hours)}`).join(', ')}.`,
    });

    // ------------------------------------------------------------ distance
    // The orbit's distance through the year, in average distances: nearest in early January.
    const orbit = Array.from({ length: 365 }, (_, d) => sunDistance(d)),
      nearest = Math.min(...orbit),
      farthest = Math.max(...orbit),
      farther = Math.round((farthest / nearest - 1) * 1000) / 10,
      stronger = Math.round(((farthest / nearest) ** 2 - 1) * 100);
    const shares = [juneShare, decShare].sort((a, b) => a - b);
    const distanceSaid = `Without tilt, half of ${place.name}’s circle stays lit, giving it ${hours(noTilt)} year-round. Earth still travels farther from the Sun in July. At equal angles January sunlight is about ${stronger}% stronger than July sunlight in both hemispheres.`;
    say('distance', {
      title:
        place.lat !== 0
          ? `15 January: ${hours(year[0]!)} of daylight in ${place.name}, ${hours(mirror[0]!)} at ${latitudeName(-place.lat)}`
          : `Nearest or farthest from the Sun, Quito gets ${hours(year[0]!)}`,
      line:
        place.lat !== 0
          ? `Purple: the same model at ${latitudeName(-place.lat)}. The bars set the two causes side by side.`
          : `Earth is ${farther}% farther from the Sun in July; ${place.name} still gets ${hours(year[6]!)}.`,
      caption:
        place.lat !== 0
          ? `${distanceSaid}\n\nRestore the tilt. The January diaries read ${hours(year[0]!)} and ${hours(mirror[0]!)} again. One friend gains exactly the hours the other loses. Distance can brighten the sunlight for both. Tilt gives them opposite seasons.`
          : `${distanceSaid} Even with tilt, the equator has ${hours(year[0]!)} of daylight and the same noon Sun height at both solstices. The opening diaries were at ${latitudeName(latitude)} and ${latitudeName(-latitude)}. Their January days last ${hours(north)} and ${hours(south)}. Move both observers to the equator and each gets half a turn in sunlight.`,
      state: { ...annual, mirror, distance: { nearest, farthest },
        bars: { tilt: shares as [number, number], distance: [1 / farthest ** 2, 1 / nearest ** 2] } },
      draw: (st, ctx) => {
        const { axes, picture } = chart(st, ctx);
        const { own, other, point, opposite } = drawMirror(axes, st.place, st.latitude, st.mirror![0]!, daylightAt, ctx.look.soft);
        if (other) picture.add(described(new Group(other, point, opposite), () => ({
          what: `The same model at ${latitudeName(-st.latitude)}, ${st.place}’s curve turned upside down: ${hours(st.mirror![0]!)} on 15 January`,
          parts: [],
        })));
        const marker = described(drawJanuaryMarker(axes, st.daylight![0]!), () => ({
          what: `15 January marked on the chart at ${hours(st.daylight![0]!)}`, parts: [],
        }));
        const tags = described(new Group(own, drawTags(st, axes, ctx.look.paper)), () => ({
          what: st.latitude !== 0
            ? `Beside the 15 January dots: ${st.place} ${hours(st.daylight![0]!)}, ${latitudeName(-st.latitude)} ${hours(st.mirror![0]!)}`
            : `${st.place} on 15 January, ${hours(st.daylight![0]!)}, and on 15 July, ${hours(st.daylight![6]!)}`,
          parts: [],
        }));
        const [low, high] = st.bars!.tilt, [july, january] = st.bars!.distance;
        const [lowMonth, highMonth] = st.noonShare!.june <= st.noonShare!.december! ? ['June', 'December'] : ['December', 'June'];
        const bars = described(drawBars(st, ctx.look).bars, () => ({
          what: `Two bars on one scale of sunlight per square metre, in percent of an overhead Sun: the tilt moves ${st.place}’s noon sunlight from ${pct(low)} in ${lowMonth} to ${pct(high)} in ${highMonth}; the distance moves an overhead Sun’s from ${pct(july)} in July to ${pct(january)} in January, ${stronger}% more`,
          parts: [],
        }));
        return picture.add(marker, tags, bars);
      },
    });
  },
});
