import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, assertSteps } from '../../../explain/testing.ts';
import { idsOf } from '../../../test/lib/steps.ts';
import { SHADES, cssMap, edge, rows, summarize } from './model.ts';
import type { Shade } from './model.ts';

/** Every scenario's step state equals the gamut model's answers for that shade and screen. */
export function check(trace: Trace, values: Record<string, string>): void {
  const shade = values.shade as Shade,
    screen = values.screen;
  assert.ok(SHADES.includes(shade), `unknown shade ${shade}`);
  assert.ok(screen === 'srgb' || screen === 'p3', `unknown screen ${screen}`);
  const all = rows(shade),
    sum = summarize(shade);

  assert.equal(trace.steps.find(s => s.step === 'two-colours')!.meta.predict?.answer, 'cyan');
  assertStepState(trace, 'two-colours', { pair: all.filter(r => r.family === 'lime' || r.family === 'cyan')
    .map(r => [r.family, r.C.toFixed(3), edge(r.L, r.h, 'srgb').toFixed(6)]) });
  const requested = all.find(row => row.family === sum.mostOfSrgb.family)!;
  const substitute = cssMap(requested.L, requested.C, requested.h, 'srgb');
  const reading = ({ L, C, h }: typeof substitute) => ({
    chroma: C.toFixed(6), lightness: `${(L * 100).toFixed(1)}%`, hue: `${h.toFixed(1)}°`, limit: edge(L, h, 'srgb').toFixed(6),
  });
  assertStepState(trace, 'reader-display', { original: reading(requested), replacement: reading(substitute) });
  assertStepState(trace, 'srgb-edge', { palette: all.map((r) => [r.family, r.L, r.C, r.h]), srgbEdge: all.map((r) => r.srgb) });
  // The rulers settle lime against cyan; the radar steps state who leads without asking again.
  assert.equal(trace.steps.find(s => s.step === 'palette')!.meta.predict, undefined);
  const leaderChanges = String(trace.steps.find(s => s.step === 'share')!.meta.caption).includes(`lower than ${sum.furthest.family}’s`);
  assert.equal(leaderChanges, shade !== '300');
  assertStepState(trace, 'palette', { outsideSrgb: sum.outsideSrgb, furthest: sum.furthest });
  assertStepState(trace, 'share', { ofSrgb: all.map((r) => r.ofSrgb) });
  assertStepState(trace, 'p3-edge', { outsideP3: [], nearestP3: sum.nearestP3, p3OfSrgb: all.map((r) => r.p3OfSrgb) });
  if (screen === 'srgb') assertStepState(trace, 'srgb-screen', { shown: all.map((r) => [r.family, r.shown, r.hueShift, r.shownOfSrgb]) });
  else assertStepState(trace, 'p3-screen', { ofP3: all.map((r) => r.ofP3), srgbOfP3: all.map((r) => r.srgbOfP3) });

  // The P3 outline first appears on sRGB axes. A label using the P3
  // denominator there would describe a different radius on the same spoke.
  const i = all.findIndex(row => row.family === sum.nearestP3.family);
  assert.ok(i >= 0);
  const spoke = (step: string, value: number) => {
    const shown = trace.steps.find(s => s.step === step)!.shown as { notes: { id: string; text: string }[] };
    const labels = shown.notes.filter(note => note.id === `dot:tw:${i}`);
    assert.deepEqual(labels.map(note => note.text), [`${value.toFixed(1)}%`], step);
  };
  spoke('p3-edge', all[i]!.ofSrgb);
  if (screen === 'p3') spoke('p3-screen', all[i]!.ofP3);

  // The headings say the model's counts.
  const title = (step: string) => String(trace.steps.find((s) => s.step === step)!.meta.title);
  assert.ok(title('palette').startsWith(`${sum.outsideSrgb.length} of the ${all.length} ${shade} shades`), title('palette'));
  assert.ok(title('share').startsWith('As a share of its edge, '), title('share'));
  assert.ok(title('share').endsWith(`${sum.mostOfSrgb.value.toFixed(1)}%`), title('share'));
  // The scenario's screen picks its last step.
  assertSteps(trace, ['srgb-edge', 'palette', 'share', 'p3-edge', screen === 'srgb' ? 'srgb-screen' : 'p3-screen']);
  assert.ok(!idsOf(trace).includes(screen === 'srgb' ? 'p3-screen' : 'srgb-screen'), 'only the chosen screen has a step');
}
