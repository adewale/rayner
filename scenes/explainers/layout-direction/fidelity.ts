import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { watchedReadings } from '../../../explain/trace.ts';
import LayoutDirectionExplainer, { INITIAL, UPDATED } from './scene.ts';
import { Code, Text } from '../../../src/index.ts';
import { Card } from '../../../explain/panels.ts';
import { assertStepState } from '../../../explain/testing.ts';
import type { FidelityRun } from '../../../test/lib/fidelity.ts';

/** Each authored scenario's steps against the program the explainer explains. */
export async function check(trace: Trace, values: Record<string, string>, { scenario }: FidelityRun): Promise<void> {
  // Measured from the cards themselves: logical start/end take the stage's halves, physical
  // left/right keep theirs, and a card's field columns follow the stage unless it overrides them,
  // before and after an update, without reversing the digits.
  const rtl = values.direction === 'rtl';
  assert.notEqual(INITIAL, UPDATED, 'the update needs a different number');
  const seen: string[] = [];
  await new scenario.Scene({
    skipUntil: Infinity,
    async frame() {},
    async stepEnd(scene, step) {
      seen.push(step.name);
      if (step.name === 'code') {
        const code = scene.find('layout:code');
        assert.ok(code instanceof Code);
        assert.deepEqual(code.lines.map(line => line.text.trim()), [
          `stage(this, { direction: '${values.direction}' })`,
          "s.card(rows, { at: 'start' })", "s.card(rows, { at: 'end',", "direction: 'ltr' })",
        ]);
        return;
      }
      const cards = scene.familyMembers().filter((m): m is Card => m instanceof Card);
      assert.equal(cards.length, 2);
      const [left, right] = cards.sort((a, b) => a.center()[0] - b.center()[0]);
      assert.ok(left!.center()[0] < 0 && right!.center()[0] > 0, 'one card on each half');
      const expected = step.name === 'updates' ? UPDATED : INITIAL;
      const titled = (key: string, title: string) => {
        const card = cards.find(c => c.key === key);
        assert.ok(card, key);
        const texts = card.family().filter(m => m instanceof Text);
        assert.deepEqual(texts.filter(m => m.key === key + ':title').map(m => m.text), [title], key);
        assert.deepEqual(texts.map(m => m.text).sort(), [title, 'Field', String(expected)].sort(), key);
        assert.equal(card.values.get('Field')!.text, String(expected));
        assert.ok(card.describe().what.includes(title), 'description agrees with the visible title');
        return card;
      };
      const nameFirst = (card: Card) => card.labels.get('Field')!.box()![2] < card.values.get('Field')!.box()![0];
      const valueFirst = (card: Card) => card.values.get('Field')!.box()![2] < card.labels.get('Field')!.box()![0];
      if (step.name === 'physical') {
        assert.ok(titled('left-card', `Left, ${values.direction}`) === left && titled('right-card', `Right, ${values.direction}`) === right, 'left and right keep their halves');
        for (const card of cards) {
          assert.equal(card.direction, values.direction);
          assert.ok(rtl ? valueFirst(card) : nameFirst(card), 'physical cards take the stage columns');
        }
      } else {
        const start = titled('start-card', `Start, ${values.direction}`),
          end = titled('end-card', 'End, own ltr');
        assert.equal(start, rtl ? right : left, 'start follows the stage');
        assert.equal(end, rtl ? left : right, 'end follows the stage');
        assert.equal(start.direction, values.direction);
        assert.equal(end.direction, 'ltr');
        assert.ok(rtl ? valueFirst(start) : nameFirst(start), 'the Start card inherits the stage columns');
        assert.ok(nameFirst(end), 'the End card’s ltr override puts the name before the value');
      }
    },
  }).run();
  assert.deepEqual(seen, ['code', 'columns', 'updates', 'physical']);
  // The reader's derived value belongs only to steps where the Start card is visible.
  for (const step of trace.steps) {
    assert.equal(step.shown?.lit ?? null, step.step === 'updates' ? 'Field' : null, step.step);
    const visible = step.step === 'columns' || step.step === 'updates';
    const side = rtl ? 'right of value' : 'left of value';
    assert.equal(step.derived?.startLabelSide, visible ? side : undefined, step.step);
    assert.deepEqual(watchedReadings(step, LayoutDirectionExplainer.meta.watch), visible
      ? [{ kind: 'value', label: 'Field name on Start', value: side }]
      : [], step.step);
  }
  // The reader should hear the same sequence as the cards show.
  const [, columns, updates, physical] = trace.steps;
  assert.ok(columns!.meta.caption?.includes(String(INITIAL)), 'caption names the initial value');
  assert.ok(updates!.meta.line?.includes(`${INITIAL} to ${UPDATED}`), 'update line gives both values in order');
  assert.ok(physical!.meta.line?.includes(String(INITIAL)), 'the physical cards reset the number');
  // The state the scene records says the same.
  for (const [step, field] of [['columns', INITIAL], ['updates', UPDATED]] as const) assertStepState(trace, step, {
    field,
    cards: {
      start: { side: rtl ? 'right' : 'left', name: rtl ? 'right of value' : 'left of value', value: String(field) },
      end: { side: rtl ? 'left' : 'right', name: 'left of value', value: String(field) },
    },
  });
  assertStepState(trace, 'physical', {
    field: INITIAL,
    cards: {
      left: { side: 'left', name: rtl ? 'right of value' : 'left of value', value: String(INITIAL) },
      right: { side: 'right', name: rtl ? 'right of value' : 'left of value', value: String(INITIAL) },
    },
  });
}
