import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { henge, eveningPair, dayName, clock, REFRACTION, type Place, type Seen } from './model.ts';
import { assertStepState, assertSteps } from '../../../explain/testing.ts';

/** The ephemeris is checked against Skyfield and DE440s, the sky against ERFA; this binds each published scenario to the model. */
export function check(trace: Trace, values: Record<string, string>): void {
  const model = henge(values.place as Place);
  const june = model.seasons[2];
  const disc = (key: string, e: Seen & { date: string }, name = dayName(e.date)) => ({ key, name, azimuth: e.azimuth, altitude: e.altitude + REFRACTION, semidiameter: e.semidiameter });
  const [firstHalf, secondHalf] = model.aligned.half, [firstFull] = model.aligned.full;
  const other = model.place === 'manhattan' ? 'Day -68' : 'Day +68';
  const ev = Object.fromEntries(model.evenings.map((e) => [e.role, e]));
  assertSteps(trace, ['street', 'evenings', 'descent', 'horizon', 'sunset', 'overhead', 'sky', 'sweep', 'crossings', 'disc', 'window']);
  const { centre, half } = eveningPair(model.place, firstFull!.date);
  assertStepState(trace, 'descent', { utc: Math.round(centre.utc) });
  for (const step of ['horizon', 'sunset']) assertStepState(trace, step, { utc: Math.round(half.utc) });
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
  assertStepState(trace, 'sky', {
    bearing: model.bearing, latitude: model.latitude, afternoon: june!.hourAngle,
    days: model.seasons.map(({ latitude, declination, azimuth, hourAngle }) => ({ latitude, declination, hourAngle, azimuth })),
  });
  assert.equal(model.ideal.length, 2);
  assert.match(String(trace.steps.find(s => s.step === 'sweep')!.meta.caption), /moves the sunset direction across it and back/);
  // The year's turn ends a full orbit after the December solstice, having passed both crossings.
  assertStepState(trace, 'sweep', { bearing: model.bearing, latitude: model.latitude, start: -90, longitude: 270, crossings: model.ideal });
  assertStepState(trace, 'crossings', { bearing: model.bearing, year: model.year, crossings: [firstHalf!, secondHalf!].map((e) => ({ date: e.date, name: dayName(e.date) })) });
  assert.match(String(trace.steps.find(s => s.step === 'crossings')!.meta.caption), /miss the sunset all year/);
  assertStepState(trace, 'disc', { half: { ...disc('half', firstHalf!), date: dayName(firstHalf!.date), clock: clock(model.place, firstHalf!.utc) },
    full: { ...disc('full', firstFull!), date: dayName(firstFull!.date), clock: clock(model.place, firstFull!.utc) } });
  const caption = trace.steps.find(step => step.step === 'crossings')!.meta.caption as string;
  // No calendar date is named before the chart that plots them.
  for (const step of trace.steps.slice(0, trace.steps.findIndex(step => step.step === 'crossings'))) {
    const { title, line, caption } = step.meta;
    assert.doesNotMatch([title, line, caption].join(' '), /\d+ (Mar(ch)?|May|Jul(y)?|Sep(tember)?)\b/, step.step);
  }
  const first = caption.indexOf(dayName(firstHalf!.date)), second = caption.indexOf(dayName(secondHalf!.date));
  assert.ok(first >= 0 && second > first, 'the caption names the two half-Sun evenings in order');
}
