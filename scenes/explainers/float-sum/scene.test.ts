import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import { NumberLine, Text, Line, toSvgString } from '../../../src/index.ts';
import FloatSum from './scene.ts';
import { SUMS, cut, sumStory } from './model.ts';
import { PLACES, LENGTH, LINE_X, LINE_Y } from './picture.ts';
import {paintedPixels} from '../lib/native-ink.ts';
import {renderAsync} from '@resvg/resvg-js';

const close = (a: number, b: number) => Math.abs(a - b) < 1e-3;

test('float-sum: the marks stand where the line puts the model’s places, and the printed decimals are the model’s', async () => {
  const sums = { 'two-tenths': sumStory(SUMS['0.1+0.2']), 'three-tenths': sumStory(SUMS['0.1+0.3']) };
  const steps = ['surprise', 'stored', 'line', 'predict', 'round', 'print', 'lower-even', 'passing', 'others'];
  const seen: Record<string, string[]> = {};
  const project = await loadProject(FloatSum, import.meta.dirname, {
    atRest(scene, { name: step }, { sum }) {
      const m = sums[sum as keyof typeof sums];
      const part = (key: string) => {
        const found = scene.familyMembers().find((p) => p.key === key);
        assert.ok(found, `${sum} ${step}: no part keyed ${key}`);
        return found;
      };
      const said = (key: string) => { const t = part(key); assert.ok(t instanceof Text); return t.text; };
      (seen[sum!] ??= []).push(step);
      if (step === 'stored') m.stored.forEach((v, i) => assert.equal(said(`kept:${i}`), cut(v.digits, PLACES)));
      if (['line', 'predict', 'round'].includes(step)) {
        const line = part('line');
        assert.ok(line instanceof NumberLine);
        const x = (key: string) => part(key).center()[0], at = (place: number) => line.n2p(place)[0];
        // The ring is at the typed decimal's place, and the dot on the tick it is kept as.
        assert.ok(close(x('mark:typed'), at(m.expectedAt)), 'the ring');
        assert.ok(close(x('mark:kept'), at(m.expectedTick)), 'the dot');
        m.ticks.forEach((_, i) => assert.ok(close(x(`tick:${i}`), at(i)), `tick ${i}`));
        assert.equal(said('name:0'), m.ticks[0]!.prints);
        assert.equal(said('name:1'), m.ticks[1]!.prints);
        // The square is at the exact sum's place until it is rounded, then on the tick the sum is kept as.
        if (step === 'predict') assert.deepEqual([said('bit:0'), said('bit:1')], ['Last bit 1', 'Last bit 0']);
        if (step === 'predict') assert.ok(close(x('mark:sum'), at(m.sumAt)), 'the square, before rounding');
        if (step === 'round') {
          assert.ok(close(x('mark:sum'), at(m.sumTick)), 'the square, after rounding');
          // Equal doubles are one tick: the square ends on the dot only when == holds.
          assert.equal(close(x('mark:sum'), x('mark:kept')), m.equal);
        }
      }
      if (step === 'lower-even') {
        assert.equal(said('tie:lower:Prints as'), String(1 + 2 ** -53));
        assert.equal(said('tie:upper:Prints as'), String(1 + Number.EPSILON));
        assert.equal(said('tie:lower:Last bit'), '0');
        assert.equal(said('tie:upper:Last bit'), '1');
      }
      if (step === 'others') {
        // Two ties round the same way. Only the target on the upper side agrees.
        const rows = [
          ['0-1-0-2', 'Halfway', '≠ 0.3'],
          ['0-1-0-3', 'Halfway', '= 0.4'],
          ['0-1-0-7', 'Below half', '≠ 0.8'],
          ['0-5-0-25', 'On tick', '= 0.75'],
        ] as const;
        for (const [key, position, comparison] of rows) {
          assert.equal(said(`others:${key}:Position`), position);
          assert.equal(said(`others:${key}:Test`), comparison);
        }
        for (const key of ['head', ...rows.map(([id]) => id)]) {
          const columns = ['Sum', 'Position', 'Prints as', 'Test'].map(c => part(`others:${key}:${c}`).box()!);
          for (let i = 1; i < columns.length; i++) assert.ok(columns[i - 1]![2] < columns[i]![0], `${key}: adjacent columns must fit`);
        }
      }
      if (step === 'print') {
        assert.equal(said('sum:kept'), cut(m.ticks[m.sumTick]!.digits, PLACES));
        assert.equal(said('sum:printed'), m.prints);
        assert.equal(said('expected:kept'), cut(m.stored[2]!.digits, PLACES));
        assert.equal(said('expected:printed'), m.expectedPrints);
      }
    },
  });
  assert.equal(project.scenarios.length, 2);
  assert.deepEqual(seen, { 'two-tenths': steps, 'three-tenths': steps });
});


test('float-sum: only the three authored ticks paint, and restoring the shorter defaults exposes hidden duplicates', async () => {
  const project = await loadProject(FloatSum, 'scenes/explainers/float-sum');
  assert.deepEqual(project.scenarios.map(s => s.values.sum), ['two-tenths', 'three-tenths']);
  let checked = 0;
  for (const scenario of project.scenarios) await new scenario.Scene({skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
    if (step.name !== 'line') return;
    const line = scene.find('line'); assert.ok(line instanceof NumberLine);
    assert.ok(line.children.includes(line.ticks), 'the empty public ticks Group remains owned by the NumberLine');
    assert.equal(line.ticks.children.length, 0, 'no shorter default ticks remain under the authored marks');
    const marks = [0, 1, 2].map(i => {
      const mark = scene.find(`tick:${i}`); assert.ok(mark instanceof Line);
      assert.ok(close(mark.center()[0], line.n2p(i)[0]));
      assert.ok(close(mark.height(), .52)); assert.equal(mark.style.strokeWidth, .07);
      return mark;
    });
    const defaults = new NumberLine({range: [0, 2, 1], length: LENGTH, stroke: marks[0]!.style.stroke, strokeWidth: .05}).shift([LINE_X, LINE_Y]);
    const oldTicks = [...defaults.ticks.children]; assert.equal(oldTicks.length, 3);
    defaults.ticks.remove(...oldTicks);
    for (const width of [358, 848, 1280]) {
      assert.ok(await paintedPixels(scene, line.line, width) > 0, 'the original horizontal line still contributes ink');
      for (const mark of marks) assert.ok(await paintedPixels(scene, mark, width) > 0, `${scenario.values.sum}/${width}/${mark.key}: the real authored tick contributes native pixels`);
      // At native desktop resolution all three defaults are completely hidden.
      if (width === 1280) {
        line.ticks.add(...oldTicks);
        try {
          const pixels = async () => (await renderAsync(toSvgString(scene, {width}), {font: {loadSystemFonts: false}})).pixels;
          const baseline = await pixels();
          for (const tick of oldTicks) {
            const opacity = tick.style.opacity; tick.setOpacity(0);
            try {assert.ok(baseline.equals(await pixels()), 'removing each old default changes exactly zero native pixels');}
            finally {tick.setOpacity(opacity);}
          }
        } finally {line.ticks.remove(...oldTicks);}
      }
      checked++;
    }
  }}).run();
  assert.equal(checked, 6);
});
