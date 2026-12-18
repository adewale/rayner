import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import { BR_PHASES, EMISSION, FIXED_INTERVAL, LE_DATES, LIFETIMES, LIMIT, ariSummary, dueOffset, simulate, summarize, windowFor } from './model.ts';
import type { LifetimeKey, Rule } from './model.ts';

/** Every scenario's step state equals the renewal model's answers for that lifetime and rule. */
export function check(trace: Trace, values: Record<string, string>): void {
  const key = values.lifetime as LifetimeKey,
    rule = values.rule as Rule,
    other: Rule = rule === 'fraction' ? 'fixed30' : 'fraction';
  assert.ok(key in LIFETIMES, `unknown lifetime ${key}`);
  const window = windowFor(key),
    run = (r: Rule) => simulate(r, LIFETIMES[key].hours, window);
  const mine = summarize(rule, key),
    theirs = summarize(other, key);

  assertStepState(trace, 'limit', { limits: BR_PHASES.map((p) => p.days) });
  assertStepState(trace, 'letsencrypt', { letsEncrypt: LE_DATES.map((d) => [d.date, d.profile, d.days]) });
  const old = summarize('fixed30', '90d'),
    fixed = summarize('fixed30', key),
    share = summarize('fraction', key);
  assertStepState(trace, 'old-rule', { oldRule: { due: old.due, renewsAt: old.renewsAt } });
  if (key === '160h') {
    const prediction = trace.steps.find(s => s.step === 'old-rule')!.meta.predict!;
    assert.equal(prediction.options[Number(prediction.answer)], 'At issue');
    assert.equal(fixed.renewsAt, 12);
  }
  // The margin step draws a 90-day certificate and this scenario's, lined up at expiry, each with the 30-day rule's due
  // point measured back from its expiry: negative is before notBefore, so the certificate is due from issue.
  const rows = [...new Set<LifetimeKey>(['90d', key])].map((k) => ({
    lifetime: k,
    hours: LIFETIMES[k].hours,
    due: dueOffset('fixed30', LIFETIMES[k].hours),
    share: FIXED_INTERVAL / LIFETIMES[k].hours,
  }));
  assertStepState(trace, 'margin', { margin: { rows, renewsAt: fixed.renewsAt } });
  if (key === '160h') assert.ok(rows[1]!.due < 0 && Math.round(-rows[1]!.due) === 560, `${rows[1]!.due}`);
  // The new-rule step draws this scenario's lifetime with the replacement each rule makes.
  assertStepState(trace, 'new-rule', {
    newRule: {
      lifetime: key,
      fixed30: { due: fixed.due, renewsAt: fixed.renewsAt },
      fraction: { due: share.due, renewsAt: share.renewsAt },
    },
  });
  const threshold = String(trace.steps.find(s => s.step === 'new-rule')!.meta.caption);
  assert.match(threshold, /239h → 119h30m, 240h → 160h and 241h → 160h40m/);
  assert.match(threshold, /guide.*120h at 240h/);
  // The year's strips are views of these runs, so the state also holds the lifetime and window the axis is drawn to.
  assertStepState(trace, 'year', {
    year: { rule, issued: run(rule).issued, refused: run(rule).refused, renewalsPerYear: mine.renewalsPerYear, lifetime: key, window },
  });
  assertStepState(trace, 'other-rule', {
    otherRule: { rule: other, issued: run(other).issued, refused: run(other).refused, renewalsPerYear: theirs.renewalsPerYear },
  });
  const byRule = { [rule]: mine, [other]: theirs } as Record<Rule, typeof mine>;
  assertStepState(trace, 'slack', {
    slack: {
      fraction: byRule.fraction.slack,
      fixed30: byRule.fixed30.slack,
      retries: mine.retries,
      firstRefused: mine.firstRefused,
      refused: mine.refusedPerYear,
    },
  });
  const ari = ariSummary(rule, key);
  // The ARI card is a view of this state: the lifetime sets its units, and it gives the renewals with no ARI answer beside the window's.
  assertStepState(trace, 'ari', {
    ari: { start: ari.start, end: ari.end, runs: ari.runs, perYear: ari.perYear, lifetime: key, withoutAnswer: mine.renewalsPerYear },
  });
  assertStepState(trace, 'replaces', { replaces: { replacesSent: false, burst: LIMIT.burst, emissionHours: EMISSION } });

  // Compare the two visible strips, independently simulated for their displayed horizon.
  const delta = run(other).issued.length - run(rule).issued.length;
  assert.equal(trace.steps.find(s => s.step === 'year')!.meta.predict?.answer, delta === 0 ? 'The same' : delta > 0 ? 'More' : 'Fewer');
  const ariWords = pictureWordsAt(trace, 'ari').full;
  assert.ok(ariWords.includes(`(${mine.renewalsPerYear} with no answer)`), ariWords);
  assert.ok(ariWords.includes('Window after issue'), ariWords);
  if (key === '160h') {
    // Boulder gives 284029 and 295478 seconds from notBefore. The issuing run is 3510 seconds later.
    const window = 'hour 77.9 to hour 81.1';
    assert.ok(ariWords.includes(window), ariWords);
    const advice = trace.steps.find(s => s.step === 'ari')!.meta;
    assert.ok(String(advice.title).includes(`${window} after issue`));
    assert.match(String(advice.caption), /159\.025 hours remain/);
  }
  // The headings say the model's counts.
  const title = (step: string) => String(trace.steps.find((s) => s.step === step)!.meta.title);
  assert.ok(title('year').includes(`${run(rule).issued.length - 1} renewals`), title('year'));
  assert.ok(title('other-rule').includes(`${run(other).issued.length - 1} renewals`), title('other-rule'));
}
