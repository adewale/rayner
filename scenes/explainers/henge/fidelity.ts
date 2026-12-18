import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { henge, eveningPair, dayName, clock, sunset, declination, REFRACTION, type Place, type Seen } from './model.ts';
import { assertStepState, assertSteps } from '../../../explain/testing.ts';

/** The ephemeris is checked against Skyfield and DE440s, the sky against ERFA; this binds each published scenario to the model. */
export function check(trace: Trace, values: Record<string, string>): void {
  const model = henge(values.place as Place);
  const [december, , june] = model.seasons;
  const day = (d: { latitude: number; declination: number; hourAngle: number }) => ({ latitude: d.latitude, declination: d.declination, hourAngle: d.hourAngle });
  const disc = (key: string, e: Seen & { date: string }, name = dayName(e.date)) => ({ key, name, azimuth: e.azimuth, altitude: e.altitude + REFRACTION, semidiameter: e.semidiameter });
  const [firstHalf, secondHalf] = model.aligned.half, [firstFull] = model.aligned.full;
  const other = model.place === 'manhattan' ? 'Day -68' : 'Day +68';
  const ev = Object.fromEntries(model.evenings.map((e) => [e.role, e]));
  assertSteps(trace, ['street', 'evenings', 'descent', 'horizon', 'sunset', 'overhead', 'globe', 'sky', 'sweep', 'crossings', 'beyond', 'tilt', 'look', 'disc', 'skyline', 'window']);
  const { centre, half } = eveningPair(model.place, firstFull!.date);
  assertStepState(trace, 'descent', { utc: Math.round(centre.utc) });
  for (const step of ['horizon', 'sunset']) assertStepState(trace, step, { utc: Math.round(half.utc) });
  assertStepState(trace, 'skyline', { rise: 0.5, bearing: model.bearing });
  assertStepState(trace, 'window', { pass: 0, offset: 0, skyline: 0 });
  // The two cities give different answers when the displacement is measured in apparent Sun widths.
  const widths = Math.abs(ev.next!.azimuth - ev.aligned!.azimuth) / (2 * ev.aligned!.semidiameter);
  assert.equal(widths > 0.5, model.place === 'chicago');
  assert.deepEqual(trace.steps.filter(step => step.meta.predict), [], 'the reader can explore without a quiz');
  assert.ok(String(trace.steps[1]!.meta.caption).includes(`${widths.toFixed(2)} of its width`));
  // The street views draw the Sun where the ephemeris puts it at half Sun, lifted by the standard refraction.
  for (const step of ['street', 'evenings']) assertStepState(trace, step, {
    light: { latitude: model.latitude, hourAngle: firstHalf!.hourAngle, declination: firstHalf!.declination, city: model.where.city },
  });
  assertStepState(trace, 'street', { bearing: model.bearing, metres: model.where.metres, suns: [disc('aligned', firstHalf!, 'Day 0')] });
  assertStepState(trace, 'evenings', { suns: (['before', 'aligned', 'next', 'after'] as const).map((r, i) => disc(r, ev[r]!, ['Day -7', 'Day 0', 'Day +1', 'Day +7'][i])), aside: { name: other, azimuth: ev.other!.azimuth } });
  assertStepState(trace, 'overhead', { alignment: model.alignment, backCrossings: model.backCrossings });
  // The globe meets the ring where the model's street, carried on, does, with the Sun overhead where the ephemeris puts it.
  assertStepState(trace, 'globe', { latitude: model.latitude, longitude: model.where.longitude, bearing: model.bearing, meets: model.meets,
    suns: [{ key: 'aligned', name: 'Day 0', ...firstHalf!.overhead }, { key: 'other', name: other, ...ev.other!.overhead }] });
  // The globes cut the place's daily circle at the model's own sunset hour angles for the solstices.
  assertStepState(trace, 'tilt', { latitude: model.latitude, tilt: model.tilt, june: day(june!), december: day(december!) });
  assertStepState(trace, 'sky', {
    bearing: model.bearing, latitude: model.latitude, afternoon: june!.hourAngle,
    days: model.seasons.map(({ latitude, declination, azimuth, hourAngle }) => ({ latitude, declination, hourAngle, azimuth })),
  });
  assert.equal(model.ideal.length, 2);
  assert.match(String(trace.steps.find(s => s.step === 'sweep')!.meta.caption), /on the way out and on the way back/);
  // The year's turn ends a full orbit after the December solstice, having passed both crossings.
  assertStepState(trace, 'sweep', { bearing: model.bearing, latitude: model.latitude, start: -90, longitude: 270, crossings: model.ideal });
  assertStepState(trace, 'crossings', { bearing: model.bearing, year: model.year, crossings: [firstHalf!, secondHalf!].map((e) => ({ date: e.date, name: dayName(e.date) })) });
  const beyond = Math.max(...model.year.map(day => day.azimuth)) + 4;
  assertStepState(trace, 'beyond', { bearing: beyond, year: model.year, crossings: [] });
  assert.ok(model.year.every(day => day.azimuth < beyond));
  assert.match(String(trace.steps.find(s => s.step === 'crossings')!.meta.caption), /miss the sunset all year/);
  // The camera ends at street level, on the idealised evening the street is first crossed.
  assertStepState(trace, 'look', { bearing: model.bearing, pitch: 3, day: day(sunset(model.latitude, declination(model.ideal[0]!))) });
  assertStepState(trace, 'disc', { half: { ...disc('half', firstHalf!), date: dayName(firstHalf!.date), clock: clock(model.place, firstHalf!.utc) },
    full: { ...disc('full', firstFull!), date: dayName(firstFull!.date), clock: clock(model.place, firstFull!.utc) } });
  const caption = trace.steps.find(step => step.step === 'crossings')!.meta.caption as string;
  for (const step of trace.steps.slice(0, 9)) {
    const { title, line, caption } = step.meta;
    assert.doesNotMatch([title, line, caption].join(' '), /\d+ (Mar(ch)?|May|Jul(y)?|Sep(tember)?)\b/, step.step);
  }
  const first = caption.indexOf(dayName(firstHalf!.date)), second = caption.indexOf(dayName(secondHalf!.date));
  assert.ok(first >= 0 && second > first, 'the caption names the two half-Sun evenings in order');
}
