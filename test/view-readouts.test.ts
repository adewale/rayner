// The explainers' state readouts against the traced state, with the expected
// text written here from the state's fields: not from the View's own render,
// which assertViewFollowsState (rayner/testing) compares the picture with (a render that
// pairs a label with the wrong field agrees with itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Box, type Scene, Text } from '../src/index.ts';
import { TraceSink, loadFonts } from '../explain/testing.ts';
import type { EndedStep, SceneClass, SceneState } from '../src/index.ts';
import { withIntent, withSettings } from '../explain/testing.ts';
import RingBufferScene from '../scenes/explainers/ring-buffer-code/scene.ts';
import TokenBucketExplainer from '../scenes/explainers/token-bucket/scene.ts';
import { readFileSync } from 'node:fs';

const RingBufferExplainer = withIntent(RingBufferScene, readFileSync('scenes/explainers/ring-buffer-code/script.md', 'utf8'), 'scenes/explainers/ring-buffer-code/script.md');

await loadFonts();

// The balance card and the retry ledger can flank the chart. Keep the full
// rectangle of each panel clear, including the space between its rows.
function checkReadout(panels: Box[], labels: { text: string; box: Box }[]) {
  const separate = (a: Box, b: Box) =>
    Math.min(a[2], b[2]) - Math.max(a[0], b[0]) < 0.001 || Math.min(a[3], b[3]) - Math.max(a[1], b[1]) < 0.001;
  assert.ok(panels.length);
  for (const [i, panel] of panels.entries()) {
    for (const other of panels.slice(i + 1)) assert.ok(separate(panel, other), 'readout panels overlap');
    for (const { text, box } of labels) assert.ok(separate(panel, box), `readout overlaps ${text}`);
  }
}

test('the space between readouts can hold a chart, but neither panel may cover its labels or its neighbour', () => {
  const panels: Box[] = [[0, 4, 3, 6], [4, 0, 7, 2]];
  checkReadout(panels, [{ text: 'tokens', box: [0, 0, 2, 1] }]);
  for (const box of panels) assert.throws(() => checkReadout(panels, [{ text: 'tokens', box }]), /readout overlaps tokens/);
  assert.throws(() => checkReadout([...panels, [3, 1, 5, 3]], []), /readout panels overlap/);
});

/** At the end of every step: the step, its traced state, and the text the readout shows (null before it exists). */
async function readoutAtSteps(S: SceneClass): Promise<Array<{ step: string; state: SceneState; shown: string[] | null; marks: string[] }>> {
  const out: Array<{ step: string; state: SceneState; shown: string[] | null; marks: string[] }> = [];
  class Sink extends TraceSink {
    override async stepEnd(scene: Scene, s: EndedStep): Promise<void> {
      await super.stepEnd(scene, s);
      const v = scene instanceof RingBufferScene
        ? scene.find('ring:readout')
        : scene.find('bucket:readout');
      if (scene instanceof TokenBucketExplainer) {
        assert.ok(!scene.familyMembers().some((m) => 'text' in m && m.text === 'scene.state'), 'author debug title must not reach the reader');
        if (v) {
          const own = new Set(v.family());
          const split = s.path === 'refill' || s.path === 'later';
          const panels = (split ? v.children : [v]).map(child => {
            const box = child.box();
            assert.ok(box);
            return box;
          });
          assert.equal(panels.length, split ? 2 : 1);
          const labels = scene.familyMembers().flatMap(m => {
            if (own.has(m) || !('text' in m)) return [];
            const box = m.box();
            return box ? [{ text: String(m.text), box }] : [];
          });
          checkReadout(panels, labels);
        }
      }
      out.push({ step: s.path, state: this.steps().at(-1)!.after, shown: v ? v.family().filter(m => m instanceof Text).map(m => m.text) : null,
        marks: v ? v.family().map(m => m.key).filter((key): key is string => !!key?.startsWith('result:')) : [] });
    }
  }
  await new S(new Sink()).run();
  return out;
}

test('ring-buffer: the readout pairs head, tail and length with their traced values at every step', async () => {
  const moved = new Set<string>();
  for (const operations of ['wrap', 'full']) {
    const rows = (await readoutAtSteps(withSettings(RingBufferExplainer, { operations }))).filter((r) => r.shown);
    assert.ok(rows.length >= 4, `${operations}: the readout is on screen for ${rows.length} steps`);
    for (const { step, state, shown } of rows) {
      const { head, tail, length } = state as { head: number; tail: number; length: number };
      assert.deepEqual(shown, ['head', String(head), 'tail', String(tail), 'length', String(length)], `${operations}, step "${step}"`);
      moved.add(`${head},${tail}`);
    }
  }
  // head and tail differ at some step, so a readout that swapped them would show
  assert.ok([...moved].some((p) => p.split(',')[0] !== p.split(',')[1]), 'head and tail differ at some step');
});

/** A number as the token-bucket readout writes it: whole numbers plain, anything else to one decimal. */
const tenths = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(1));

test('token-bucket: reader labels and comparison marks pair balances, refill times and outcomes with the full traced values', async () => {
  const expected429 = new Map([[1, [6, 7, 9]], [2, [6, 9]], [4, [6]]]);
  for (const rate of ['1', '2', '4']) {
    const all = await readoutAtSteps(withSettings(TokenBucketExplainer, { rate }));
    const rows = all.filter((r) => r.shown), steps = all.map((r) => r.step);
    assert.deepEqual(rows.map((r) => r.step), steps.slice(steps.indexOf('balance')), `rate ${rate}: the readout is on screen at every step from balance on`);
    for (const { step, state, shown, marks } of rows) {
      if (step === 'trace') {
        assert.deepEqual(shown, [...Array.from({length: 10}, (_, i) => String(i + 1)), '1 / s', '2 / s', '4 / s', 'Request', 'Circle: 200     Cross: 429']);
        const responses = Array.from({length: 10}, (_, i) => expected429.get(Number(rate))!.includes(i + 1) ? 429 : 200);
        assert.deepEqual(state.responses, responses, 'selected scenario has the independently fixed outcomes');
        const expected = [...expected429].flatMap(([r, rejected]) => Array.from({length: 10}, (_, i) => `result:${r}:R${i + 1}:${rejected.includes(i + 1) ? 429 : 200}`));
        assert.deepEqual(marks.sort(), expected.sort(), 'all thirty pictured outcomes agree with the independently fixed schedule');
        continue;
      }
      // R7 arrives at 0.5 s, R8 and R9 at 1 s. Compute from the empty bucket after R6.
      const ledger: string[] = [];
      const calls = state.calls as unknown[];
      if (calls.length >= 7) {
        ledger.push('Found', 'Spent', 'Left');
        let left = 0;
        for (let i = 7; i <= Math.min(calls.length, 9); i++) {
          const found = left + (i === 9 ? 0 : Number(rate) / 2);
          const spent = Number(found >= 1);
          left = found - spent;
          ledger.push('R' + i, tenths(found), String(spent), tenths(left));
        }
      }
      const { tokens, lastRefill, allowed, rejected } = state as { tokens: number; lastRefill: number; allowed: number; rejected: string[] };
      assert.deepEqual(
        shown,
        ['Bucket balance', 'Tokens left', tenths(tokens), 'Last refill (s)', tenths(lastRefill), 'Accepted', String(allowed), 'Rejected', rejected.length ? rejected.join(', ') : 'none', ...ledger],
        `rate ${rate}, step "${step}"`,
      );
    }
  }
});
