// stage.present: each step's picture is a view of the state it records, so rayner check holds it to
// its draw as it holds every view: redrawn from the step's state at its end (ViewSink), and drawn
// from other states to show it reads its own (viewIgnoresState). The deliberate defects here are
// a draw that reads a counter each step advances and one that draws a captured constant.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Group, Rectangle, Line, Text, FadeIn, keyed, renderFrame, toSvgString } from '../src/index.ts';
import { stage, measure, TraceSink, assertStepState } from '../explain/testing.ts';
import { machinesOf } from '../explain/machine.ts';
import { openingOf, emphasisOf } from '../explain/look.ts';
import { production } from '../scenes/explainers/lib/production.ts';
import { explain } from '../explain/index.ts';
import { Machine, type AnimationPolicy, type Representation } from '../explain/drawing.ts';
import { refuse } from '../explain/model.ts';
import { afterMoves, prepareInterval } from '../explain/internal.ts';
import { liveSteps, runLive } from '../explain/live.ts';
import type { StagedStep } from '../explain/index.ts';
import type { DrawContext } from '../explain/drawing.ts';
import { exploreMachines, FanSink, ViewSink, KeySink, restingTextProblems } from '../tools/lib/explain-check.ts';

const words = (s: DrawContext, n: number) => new Group(new Text(`count ${n}`, { fontSize: 0.5, color: s.look.ink, shaping: s.shaping }));

// Each test's steps have their own state type; `any` lets one runner take them all.
async function run(steps: (bump: () => number) => StagedStep<any>[], kind: 'short' | 'main' = 'main') {
  let counter = 0;
  const bump = () => ++counter;
  class Steps extends Scene {
    override async construct() {
      await stage(this).present(steps(bump), { kind });
    }
  }
  const sink = new TraceSink(), views = new ViewSink();
  const scene = new Steps(new FanSink([sink, views]));
  await scene.run();
  const trace = { steps: sink.steps() };
  // What check reports for the run's views: each redraw, and each view's dependence on its state.
  return { scene, trace, checked: views.checked, problems: [...views.problems, ...views.ignoringProblems()], ignoring: views.ignoring };
}

const staged = <S extends object>(id: string, state: S, draw: StagedStep<S>['draw']): StagedStep<S> =>
  ({ id, title: `Step ${id}`, line: 'A line.', caption: 'A caption long enough to read.', example: state, draw });
const step = (id: string, n: number, draw: StagedStep<{ n: number }>['draw']) => staged(id, { n }, draw);

test('stage.present records each state, draws it as a view of that state, and every view redraws the same at its step\'s end', async () => {
  const { scene, trace, checked, problems } = await run(() => [1, 2, 3].map((n) => step(`s${n}`, n, (st, s) => words(s, st.n))));
  assert.deepEqual(trace.steps.map((s) => s.state), [{ n: 1 }, { n: 2 }, { n: 3 }]);
  assert.deepEqual(trace.steps.map((s) => s.after), [{}, {}, {}], 'local specimens leave the scene model intact');
  assert.ok(trace.steps.every((s) => s.derived?.picture), 'what the stage shows is traced apart, as shown');
  assert.deepEqual({ checked, problems }, { checked: 3, problems: [] });
  // The shown picture is the step's drawing, described by its words.
  const shown = scene.mobjects.flatMap((m) => m.family()).filter((m): m is Text => m instanceof Text).map((t) => t.text);
  assert.ok(shown.includes('count 3'), JSON.stringify(shown));
});

test('a short path records each model as the state, marks its steps short, and redraws from it', async () => {
  const { trace, checked, problems } = await run(() => [4, 5].map((n) => step(`r${n}`, n, (st, s) => words(s, st.n))), 'short');
  assert.deepEqual(trace.steps.map((s) => s.state), [{ n: 4 }, { n: 5 }]);
  assert.deepEqual(trace.steps.map((s) => s.meta.kind), ['short', 'short']);
  assert.deepEqual({ checked, problems }, { checked: 2, problems: [] });
});

test('deliberate defect: a draw that reads a counter instead of its state fails the redraw, named by its step', async () => {
  // Each draw reads how many times any draw ran: right while the run is drawing, wrong when redrawn.
  const { problems } = await run((bump) => [1, 2].map((n) => step(`s${n}`, n, (_, s) => words(s, bump()))));
  assert.match(problems[0]!, /^step "s1": a view: /);
  assert.ok(problems.some((p) => p.startsWith('step "s2": a view: ')), problems.join('\n'));
});

test('deliberate defect: a draw that ignores its state and draws a captured constant fails, named by its step', async () => {
  // Each picture is right for its step, so the redraw from the recorded state matches; but the draw
  // reads the value it captured, not its state, so the picture cannot follow the state it records.
  const { problems, ignoring } = await run(() => [1, 2].map((n) => step(`s${n}`, n, (_, s) => words(s, n))));
  assert.deepEqual(ignoring, ['step "s1": a view', 'step "s2": a view']);
  assert.equal(problems.length, 2);
  assert.match(problems[0]!, /^step "s1": a view: sampled alternative inputs produced the same picture \(\d+ local step inputs\); state dependence is unproven/);
  // The same pictures drawn from the state pass.
  const fixed = await run(() => [1, 2].map((n) => step(`s${n}`, n, (st, s) => words(s, st.n))));
  assert.deepEqual({ problems: fixed.problems, ignoring: fixed.ignoring }, { problems: [], ignoring: [] });
});

test('a lone step reading its state passes; one with an empty state is exempt; a style or a throw counts as reading it', async () => {
  // No other step to compare with: the state with its values changed is the different state.
  const lone = await run(() => [step('only', 7, (st, s) => words(s, st.n))]);
  assert.deepEqual(lone.problems, []);
  // A static picture with nothing in its state has nothing to read.
  const still = await run(() => [staged('still', {}, (_, s) => words(s, 0))]);
  assert.deepEqual({ checked: still.checked, problems: still.problems, ignoring: still.ignoring }, { checked: 1, problems: [], ignoring: [] });
  // A flag that only colours the picture moves no box, yet the picture depends on it.
  const lit = await run(() => [staged('lit', { lit: true },
    (st, s) => new Group(new Text('lamp', { fontSize: 0.5, color: st.lit ? s.look.emphasis : s.look.ink, shaping: s.shaping })))]);
  assert.deepEqual(lit.problems, []);
  // A draw that cannot draw a different state has read it.
  const picky = await run(() => [staged('picky', { level: 'AA' },
    (st, s) => { if (st.level !== 'AA') throw new Error('unknown level'); return words(s, 1); })]);
  assert.deepEqual(picky.problems, []);
});

test('a step whose state is not JSON is refused before anything is drawn', async () => {
  await assert.rejects(
    run(() => [step('bad', Number.NaN, (st, s) => words(s, st.n))]),
    /s\.present\(\): state[.\w\[\]]* must .* \(step "bad"\)/,
  );
});

test('stage.present types each step by its own state, so one list holds steps whose states differ', async () => {
  class Mixed extends Scene {
    override async construct() {
      const s = stage(this);
      await s.present([
        { id: 'count', title: 'A count', line: 'A line.', caption: 'A caption long enough to read.', example: { n: 3 }, draw: (st, s) => words(s, st.n) },
        {
          id: 'name', title: 'A name', line: 'A line.', caption: 'A caption long enough to read.', example: { name: 'three' },
          draw: (st, s) => new Group(new Text(st.name, { fontSize: 0.5, color: s.look.ink, shaping: s.shaping })),
          describe: (st) => `The word ${st.name}`,
        },
      ]);
      // @ts-expect-error a step's draw reads its own state, not another step's
      await s.present([{ id: 'wrong', title: 'Wrong', line: 'A line.', caption: 'A caption.', example: { n: 1 }, draw: (st, s) => words(s, st.name) }]);
    }
  }
  void Mixed;
});

test('heterogeneous staged inputs preserve the typed model during frames, callbacks and the following ordinary step', async () => {
  const observed: number[] = [], trace = new TraceSink(), checks = new ViewSink();
  class Persistent extends Scene {
    override state = { count: 7 };
    override async construct() {
      const model = this.state;
      this.onStepEnd(() => { observed.push(this.state.count); assert.equal(this.state, model); });
      const s = stage(this);
      await s.present([
        { id: 'local-count', title: 'Count', line: 'Count.', caption: 'The local count.', example: { n: 3 }, draw: (st, api) => words(api, st.n) },
        { id: 'local-name', title: 'Name', line: 'Name.', caption: 'The local name.', example: { label: 'seven' }, draw: (st) => new Text(st.label) },
      ]);
      assert.equal(this.state.count, 7);
      await this.step('model');
      await s.clear({ runTime: 0 });
      this.state.count++;
      await this.wait(0.1);
    }
  }
  const frameCounts: number[] = [];
  const scene = new Persistent(new FanSink([trace, checks, { async frame(sc) { frameCounts.push((sc as Persistent).state.count); } }]));
  await scene.run();
  assert.deepEqual(observed, [7, 7, 8]);
  assert.ok(frameCounts.length > 5);
  assert.ok(frameCounts.every((count) => count === 7 || count === 8), 'every frame can read the typed model');
  assert.deepEqual(trace.steps().map((s) => s.before), [{ count: 7 }, { count: 7 }, { count: 7 }]);
  assert.deepEqual(trace.steps().map((s) => s.after), [{ count: 7 }, { count: 7 }, { count: 8 }]);
  assert.deepEqual(trace.steps().map((s) => s.state), [{ n: 3 }, { label: 'seven' }, undefined]);
  assertStepState({ steps: trace.steps() }, 'local-name', { label: 'seven' });
  assertStepState({ steps: trace.steps() }, 'model', { count: 8 });
  assert.equal(checks.checked, 2);
  assert.deepEqual([...checks.problems, ...checks.ignoringProblems()], []);
});

test('a staged step’s prediction reaches its step’s metadata, where the player and check read it', async () => {
  const predict = { options: ['1', '2'], answer: '2' };
  const { trace } = await run(() => [{ ...step('ask', 1, (st, s) => words(s, st.n)), predict }, step('answer', 2, (st, s) => words(s, st.n))]);
  assert.deepEqual(trace.steps.map((s) => s.meta.predict), [predict, undefined]);
});


test('threshold pictures need a valid contrasting example; equal probes do not prove constant drawing', async () => {
  const draw = (st: { n: number }, s: DrawContext) => new Group(new Text(st.n >= 3 ? 'open' : 'waiting', { color: s.look.ink }));
  const threshold = await run(() => [step('waiting', 0, draw)]);
  assert.equal(threshold.problems.length, 1);
  assert.match(threshold.problems[0]!, /state dependence is unproven/);
  assert.ok(!threshold.problems[0]!.includes('ignores its state'));
  const contrasted = await run(() => [step('open', 3, draw), step('waiting', 0, draw)]);
  assert.deepEqual(contrasted.problems, []);
});

test('a model view is probed with model states alone: a local specimen it refuses is no proof that it reads the model', async () => {
  const { view, keyed } = { ...(await import('../explain/view.ts')), ...(await import('../src/index.ts')) };
  const { View } = await import('../explain/view.ts');
  class Mixed extends Scene {
    override state = { count: 1 };
    override async construct() {
      // Reads nothing of the model, but refuses a specimen's shape: still a view that ignores its state.
      this.add(keyed(view(this, (st: object) => { if ('cells' in st) throw new TypeError('not the model'); return new Text('Total'); }), 'total'));
      await this.step('one');
      this.add(keyed(new View(this, (st: { cells: number[] }) => new Text(`cells ${st.cells.join(' ')}`), { place: false }, { cells: [1, 2] }), 'local'));
      this.state = { count: 2 };
      await this.step('two');
    }
  }
  const views = new ViewSink();
  await new Mixed(views).run();
  assert.deepEqual(views.ignoring, ['step "one": total']);
  assert.match(views.ignoringProblems()[0]!, /\(\d+ model states\)/);
});

test('a step can show its own fields, then hand over to a custom drawing without changing the model', async () => {
  class Auto extends Scene {
    override state = { stock: 2 };
    override async construct() {
      const base = { title: 'Stock', line: 'Read the stock.', caption: 'Compare the balance.' };
      await stage(this).present([
        { ...base, id: 'ready', example: { Name: 'Pear', Left: this.state.stock, Empty: false } },
        { ...base, id: 'gone', example: { Left: 0, Empty: true } },
        { ...base, id: 'custom', example: { row: [3] }, draw: (st, ctx) => words(ctx, st.row[0]!) },
      ]);
    }
  }
  const trace = new TraceSink(), views = new ViewSink();
  const scene = new Auto(new FanSink([trace, views]));
  await scene.run();
  const steps = trace.steps();
  assert.equal(steps.length, 3);
  assert.deepEqual(steps.map(s => s.after), [{ stock: 2 }, { stock: 2 }, { stock: 2 }]);
  assert.deepEqual(steps[0]!.state, { Name: 'Pear', Left: 2, Empty: false });
  const cards = steps.slice(0, 2).map(s => (s.derived!.picture as { entries: { items: string[] }[] }).entries.map(e => e.items));
  assert.deepEqual(cards, [[['Name: Pear', 'Left: 2', 'Empty: false']], [['Left: 0', 'Empty: true']]]);
  assert.equal(views.checked, 3);
  assert.deepEqual([...views.problems, ...views.ignoringProblems()], []);
  assert.ok(scene.mobjects.flatMap(m => m.family()).some(m => m instanceof Text && m.text === 'count 3'));
});

test('implicit cards refuse an empty picture, empty words and structured data instead of silently stringifying', async () => {
  for (const state of [{}, { ' ': 1 }, { Value: '' }, { Value: null }, { Value: { n: 2 } }, { Value: [1] }, [1]]) {
    class Bad extends Scene {
      override async construct() {
        await stage(this).present([{ id: 'sample', title: 'Test', line: 'Look.', caption: 'Test.', example: state } as any]);
      }
    }
    await assert.rejects(new Bad(new TraceSink()).run(), Array.isArray(state) ? /state must be a JSON object/ : /s\.present\(\): give the card/);
  }
});

test('default cards keep the same input visible while the answer appears and changes', async () => {
  class Example extends Scene {
    override async construct() {
      const words = { title: 'The order', line: 'Watch the balance.', caption: 'The original order stays in view.' };
      await stage(this).present([
        { ...words, id: 'ask', example: { Order: 'Pears' } },
        { ...words, id: 'count', example: { Order: 'Pears', Remaining: 400 } },
        { ...words, id: 'sold', example: { Order: 'Pears', Remaining: 0 } },
      ]);
    }
  }
  const anchors: number[][] = [], ends: string[][] = [];
  const texts = (scene: Scene) => scene.familyMembers().filter((m): m is Text => m instanceof Text);
  await new Example({
    async stepEnd(scene) {
      ends.push(texts(scene).map(t => t.text));
    },
    async frame(scene) {
      if (!ends.length) return;
      const stable = texts(scene).filter(t => t.text === 'Pears');
      assert.equal(stable.length, 1);
      assert.equal(stable[0]!.style.opacity, 1);
      anchors.push([...stable[0]!.anchorPoint()]);
    },
  }).run();
  assert.ok(anchors.length > 4);
  assert.ok(anchors.every(a => a.every((x, i) => Math.abs(x - anchors[0]![i]!) < 1e-5)));
  assert.equal(ends.length, 3);
  assert.ok(!ends[0]!.includes('Remaining'));
  assert.ok(ends[1]!.includes('400'));
  assert.ok(ends[2]!.includes('0') && !ends[2]!.includes('400'));
});

test('steps without a heading line keep the title, caption, local state and checked picture', async () => {
  class Minimal extends Scene {
    override async construct() {
      await stage(this).present([
        { id: 'input', title: 'Before', caption: 'Start with two items.', example: { Count: 2 } },
        { id: 'output', title: 'After', caption: 'One item remains.', example: { left: 1 }, draw: (st, ctx) => words(ctx, st.left) },
      ]);
    }
  }
  const trace = new TraceSink(), views = new ViewSink();
  await new Minimal(new FanSink([trace, views])).run();
  assert.deepEqual(trace.steps().map(({ meta, state }) => [meta, state]), [
    [{ title: 'Before', caption: 'Start with two items.' }, { Count: 2 }],
    [{ title: 'After', caption: 'One item remains.' }, { left: 1 }],
  ]);
  assert.equal(views.checked, 2);
  assert.deepEqual([...views.problems, ...views.ignoringProblems()], []);
});

test('a wide implicit card keeps each value under one key, with the same state and description across line breaks', async () => {
  const Input = '999999999, 888888888, 777777777', Keys = '"999999999", "888888888", "777777777"';
  const Result = '777777777, 888888888, 999999999';
  class Example extends Scene {
    override async construct() {
      await stage(this).present([
        { id: 'ask', title: 'Predict', caption: 'Consider the list.', example: { Input } },
        { id: 'order', title: 'Order', caption: 'Compare the keys.', example: { Input, Keys, Result } },
      ]);
    }
  }
  const views = new ViewSink(), trace = new TraceSink(), keys = new KeySink();
  const anchors: number[][] = [], frames: string[] = [];
  const scene = new Example(new FanSink([trace, views, keys, {
    async frame(s) { frames[s.frameCount] = toSvgString(s); },
    async stepEnd(s) {
      assert.deepEqual(restingTextProblems(s), []);
      anchors.push(s.find('value:Input')!.box()!);
      assert.ok(s.find('state:panel')!.width() < 15.11);
    },
  }]));
  await scene.run();
  assert.equal(views.checked, 2);
  assert.deepEqual([...keys.problems, ...views.problems, ...views.ignoringProblems()], []);
  assert.equal(anchors.length, 2);
  assert.ok(anchors[1]!.every((x, i) => Math.abs(x - anchors[0]![i]!) < 1e-5));
  const lines = scene.find('value:Keys')!.family().filter(t => t instanceof Text);
  assert.deepEqual(lines.map(t => t.text), ['"999999999", "888888888",', '"777777777"']);
  assert.ok(lines[0]!.box()![1] > lines[1]!.box()![3]);
  const answer = trace.steps()[1]!;
  assert.deepEqual(answer.state, { Input, Keys, Result });
  assert.deepEqual((answer.derived!.picture as { entries: unknown[] }).entries, [
    { what: '3 labelled values', items: ['Input: ' + Input, 'Keys: ' + Keys, 'Result: ' + Result] },
  ]);
  for (const f of [answer.frame1 - 4, answer.frame1])
    assert.equal(toSvgString(await renderFrame(Example, f)), frames[f]);
});

test('wrapped values preserve punctuation and spaces in both directions and a stale continuation fails redraw', async () => {
  const text = '  "a, b",  ordinary  words, café, party, walking  ';
  for (const direction of ['ltr', 'rtl'] as const) for (const change of [false, true]) {
    class Example extends Scene {
      override async construct() {
        await stage(this, { direction }).present([
          { id: 'list', title: 'Text', caption: 'What changed?', example: { List: text, Count: 2, Active: true } },
        ]);
        const lines = this.find('value:List')!.family().filter(m => m instanceof Text);
        assert.ok(lines.length > 1);
        assert.equal(lines.map(t => t.text).join(' '), text);
        assert.equal(this.find('label:List')!.center()[0] < lines[0]!.center()[0], direction === 'ltr');
        if (change) lines[1]!.setText('wrong');
      }
    }
    const views = new ViewSink();
    await new Example(views).run();
    if (change) assert.match(views.problems[0]!, /step "list".*wrong/);
    else assert.deepEqual(views.problems, []);
  }
});

test('long scalar values keep whole words, with an explicit drawing available when the card cannot fit', async () => {
  const large = [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
  const Input = large.join(', '), Keys = large.map(x => JSON.stringify(String(x))).join(', ');
  const show = (state: Record<string, string>) => {
    class Example extends Scene {
      override async construct() {
        await stage(this).present([{ id: 'value', title: 'Value', caption: 'Read it.', example: state }]);
      }
    }
    return new Example(new TraceSink()).run();
  };
  for (const [name, n] of [['Name', 30], ['ID', 33]] as const) {
    const scene = await show({ [name]: 'W'.repeat(n) });
    assert.deepEqual(restingTextProblems(scene), []);
  }
  await assert.rejects(show({ Input, Keys, Result: Input }), /s\.present\(\).*more lines.*draw/);
  await assert.rejects(show({ Token: 'W'.repeat(80) }), /s\.present\(\).*Token.*wrap/);
  class Custom extends Scene {
    override async construct() {
      await stage(this).present([{ id: 'custom', title: 'Value', caption: 'Read it.', example: { Input, Keys, Result: Input },
        draw: state => new Text(state.Input.slice(0, 4)) }]);
    }
  }
  await new Custom(new TraceSink()).run();
});

test('a reveal holds identical unkeyed geometry but does not infer motion or match changed paint', async () => {
  class Diagram extends Scene {
    override shown = { open: false };
    override async construct() {
      await stage(this, { heading: false }).present([
        { id: 'start', title: 'Corner', caption: 'Find the right angle.' },
        { id: 'open', title: 'Reveal', caption: 'Keep the corner in sight.', shown: { open: true } },
      ], { draw: (_, __, { open }) => new Group(
        new Group(new Line([0, 0], [1, 0])),
        new Line([0, 1], open ? [1, 2] : [1, 1]),
        new Line([0, 3], [1, 3], { stroke: open ? '#ff0000' : '#000000' }),
        keyed(new Line([0, 4], [1, 4]), open ? 'new' : 'old'),
      ) });
    }
  }
  const trace = new TraceSink(), visible: number[][] = [];
  await new Diagram(new FanSink([trace, { async frame(s) {
    visible[s.frameCount] = s.familyMembers().filter(m => m instanceof Line && m.style.opacity > 0)
      .map(m => m.center()[1]);
  } }])).run();
  const { frame0, holdFrame } = trace.steps()[1]!;
  assert.ok(holdFrame! - frame0 > 2);
  assert.deepEqual(visible[Math.floor((frame0 + holdFrame!) / 2)], [0]);
  for (let i = frame0; i <= holdFrame!; i++) assert.equal(visible[i]!.filter(y => y === 0).length, 1);
});

test('a shared drawing follows the model and emphasis, and stays in place through a caption alone', async () => {
  class Count extends Scene {
    override state = { n: 2 };
    override shown = { unit: 'coins' };
    override async construct() {
      await stage(this).present([
        { id: 'start', title: 'Two coins', caption: 'Count the coins.' },
        { id: 'add', title: 'Add one', caption: 'Now count again.', state: { n: 3 } },
        { id: 'label', title: 'Name the currency', caption: 'Each coin is a penny.', shown: { unit: 'pennies' } },
        { id: 'same', title: 'Check', caption: 'Has the amount changed?' },
      ], { draw: (st, ctx, sh) => new Text(`${st.n} ${sh.unit}`, { color: ctx.look.ink }) });
    }
  }
  const trace = new TraceSink(), views = new ViewSink(), labels: Text[] = [];
  const scene = new Count(new FanSink([trace, views, {
    async frame() {},
    async stepEnd(s) {
      const matches = s.mobjects.flatMap(m => m.family()).filter((m): m is Text => m instanceof Text && /^\d+ /.test(m.text));
      assert.equal(matches.length, 1);
      labels.push(matches[0]!);
    },
  }]));
  await scene.run();
  assert.deepEqual(labels.map(l => l.text), ['2 coins', '3 coins', '3 pennies', '3 pennies']);
  assert.equal(labels[2], labels[3]);
  assert.deepEqual(trace.steps().map(t => [t.before.n, t.after.n, t.state]), [
    [2, 2, undefined], [2, 3, undefined], [3, 3, undefined], [3, 3, undefined],
  ]);
  assert.deepEqual(views.problems, []);
});

test('a guided step cannot supply its own result and a recorded step cannot send an event', async () => {
  const step = { id: 'one', title: 'One', caption: 'Add a coin.', send: ['add'], state: { n: 1 } };
  for (const rules of [{}, { events: ['add'], next: () => ({ n: 2 }) }]) {
    let draws = 0;
    class Invalid extends Scene {
      override async construct() {
        await stage(this).present([step] as any, { ...rules, draw: () => { draws++; return new Text('one'); } } as any);
      }
    }
    await assert.rejects(new Invalid({ async frame() {} }).run(), /s\.present\(\): one needs/);
    assert.equal(draws, 0);
  }
});

test('a shared drawing can leave the first move to the reader and replay it from the original state', async () => {
  class Switch extends Scene {
    override state = { on: false };
    override async construct() {
      await stage(this).present([
        { id: 'start', title: 'A switch', caption: 'The lamp is off.' },
        { id: 'press', title: 'Try it', caption: 'Press twice. What changes?' },
      ], {
        events: ['toggle'],
        next: state => ({ on: !state.on }),
        draw: state => new Text(state.on ? 'Lit' : 'Dark'),
      });
    }
  }
  const controls = liveSteps(await new Switch({ async frame() {} }).run());
  assert.deepEqual([...controls.keys()], ['press']);
  for (const count of [1, 2]) {
    const { scene, rest } = await runLive(Switch, 'press', controls.get('press')!, Array(count).fill('toggle'));
    assert.deepEqual(rest, { on: false });
    assert.deepEqual(scene.state, { on: count === 1 });
    const words = scene.mobjects.flatMap(m => m.family()).filter((m): m is Text => m instanceof Text);
    assert.deepEqual(words.map(w => w.text).filter(w => w === 'Lit' || w === 'Dark'), [count === 1 ? 'Lit' : 'Dark']);
  }
});

test('marked steps let a reader diverge from the resting state without changing the worked path', async () => {
  class Counter extends Scene {
    override state = { count: 0 };
    override async construct() {
      await stage(this).present([
        { id: 'one', title: 'One', caption: 'Try another.', send: ['add'], live: true },
        { id: 'two', title: 'Two', caption: 'Try two more.', send: ['add'], live: true },
        { id: 'three', title: 'Three', caption: 'Compare.', send: ['add'] },
      ], {
        events: ['add'], next: ({ count }) => ({ count: count + 1 }),
        draw: ({ count }) => new Text(String(count)),
      });
    }
  }
  const guided = await new Counter({ async frame() {} }).run();
  const controls = liveSteps(guided);
  assert.deepEqual([...controls.keys()], ['one', 'two']);
  for (const [step, n] of [['two', 2], ['one', 1], ['two', 2]] as const) {
    const { scene, rest } = await runLive(Counter, step, controls.get(step)!, ['add', 'add']);
    assert.deepEqual(rest, { count: n });
    assert.deepEqual(scene.state, { count: n + 2 });
    assert.ok(scene.mobjects.some(m => m.family().some(x => x instanceof Text && x.text === String(n + 2))));
  }
  assert.deepEqual(guided.state, { count: 3 });
});

test('recorded pictures and cards cannot offer a model they do not have', async () => {
  for (const options of [{}, { draw: () => new Text('1') }]) {
    class Invalid extends Scene {
      override async construct() {
        await stage(this).present([{ id: 'one', title: 'One', caption: 'Try.', state: { n: 1 }, live: true }] as any, options as any);
      }
    }
    await assert.rejects(new Invalid({ async frame() {} }).run(), /one needs live: true and a model/);
  }
});

test('recorded and reader moves update both drawings from the same facts', async () => {
  const draw = [
    ({ n }: { n: number }) => new Text('count ' + n).moveTo([0, 1]),
    ({ n }: { n: number }) => new Text(n % 2 ? 'odd' : 'even').moveTo([0, -1]),
  ] as const;
  const words = (scene: Scene) => scene.mobjects.flatMap(m => m.family())
    .filter((m): m is Text => m instanceof Text && /^(count \d+|odd|even)$/.test(m.text))
    .map(m => m.text);
  const start = { id: 'one', title: 'One', caption: 'Check both readings.' };
  const finish = { id: 'two', title: 'Two', caption: 'Does parity change?' };
  class Recorded extends Scene {
    override state = { n: 1 };
    override async construct() {
      await stage(this).present([start, { ...finish, state: { n: 2 } }], { draw });
    }
  }
  class Live extends Scene {
    override state = { n: 1 };
    override async construct() {
      await stage(this).present([{ ...start, live: true }, { ...finish, send: ['inc'] }], {
        draw, events: ['inc'], labels: { inc: 'Add one' }, next: ({ n }) => ({ n: n + 1 }),
      });
    }
  }
  for (const Example of [Recorded, Live]) {
    const readings: string[][] = [];
    await new Example({ async frame() {}, async stepEnd(s) { readings.push(words(s)); } }).run();
    assert.deepEqual(readings, [['count 1', 'odd'], ['count 2', 'even']]);
  }
  const place = liveSteps(await new Live({ async frame() {} }).run()).get('one')!;
  const { scene, rest } = await runLive(Live, 'one', place, ['inc', 'inc']);
  assert.deepEqual(rest, { n: 1 });
  assert.deepEqual(words(scene), ['count 3', 'odd']);
});

test('steps refuses missing or ambiguous drawings before entering any of them', async () => {
  let draws = 0;
  const valid = () => { draws++; return new Text('one'); };
  for (const draw of [[], [valid, null], [valid, , valid], [valid, valid]]) {
    class Invalid extends Scene {
      override async construct() {
        await stage(this).present([{ id: 'one', title: 'One', caption: 'Check.' }], {
          draw, events: ['next'], next: () => ({}), transition: () => {},
        } as any);
      }
    }
    await assert.rejects(new Invalid({ async frame() {} }).run(),
      draw.length === 2 && draw[1] === valid ? /a custom transition needs a single drawing/ : /supply a drawing/);
    assert.equal(draws, 0);
  }
});

test('a shared drawing frames the requested subjects after a move, then restores the whole picture', async () => {
  class Pair extends Scene {
    override state = { n: 1 };
    override async construct() {
      await stage(this).present([
        { id: 'both', title: 'Compare', caption: 'Look at both.', opening: ['left', 'right'] },
        { id: 'one', title: 'Change', caption: 'Watch the right.', send: ['add'], opening: ['right'] },
        { id: 'all', title: 'Try', caption: 'Look again.' },
      ], {
        events: ['add'], next: ({ n }) => ({ n: n + 1 }),
        draw: [() => keyed(new Text('Fixed'), 'left'), ({ n }) => keyed(new Text(String(n)), 'right')],
      });
    }
  }
  const seen: string[][] = [];
  await new Pair({ async frame() {}, async stepEnd(scene) {
    seen.push(openingOf(scene).map(m => m instanceof Text ? m.text : 'whole'));
  } }).run();
  assert.deepEqual(seen, [['Fixed', '1'], ['2'], ['whole', 'whole']]);
});

test('stateAt samples a nonlinear model on a linear clock for both drawings and deterministic seeking', async () => {
  class Fall extends Scene {
    override state = { time: 0, y: 0 };
    override async construct() {
      await stage(this).present([
        { id: 'fall', title: 'Fall', caption: 'Follow the two marks.', runTime: 1,
          stateAt: t => ({ time: t, y: 1 - t * t }) },
        { id: 'land', title: 'Landing', caption: 'Hold still.' },
      ], { draw: [
        st => keyed(new Text('A').moveTo([-2, st.y]), 'left'),
        st => keyed(new Text('B').moveTo([2, -st.y]), 'right'),
      ] });
    }
  }
  const trace = new TraceSink();
  const frames = new Map<number, { t: number; image: string }>();
  const scene = new Fall(new FanSink([trace, {
    async frame(s) {
      const { time: t } = s.state as { time: number };
      if (!(t > 0 && t < 1)) return;
      assert.ok(Math.abs(s.find('left')!.center()[1] - (1 - t * t)) < 1e-6);
      assert.ok(Math.abs(s.find('right')!.center()[1] + (1 - t * t)) < 1e-6);
      frames.set(s.frameCount, { t, image: toSvgString(s) });
    },
  }]));
  await scene.run();
  assert.equal(frames.size, scene.fps - 1);
  const first = frames.keys().next().value!;
  for (const [f, sample] of frames) assert.ok(Math.abs(sample.t - (f - first + 1) / scene.fps) < 1e-8);
  const mid = first + Math.floor(scene.fps / 2) - 1;
  assert.equal(toSvgString(await renderFrame(Fall, mid)), frames.get(mid)!.image);
  assert.deepEqual(trace.steps().map(r => [r.meta.timed, r.after]), [
    [true, { time: 1, y: 0 }], [undefined, { time: 1, y: 0 }],
  ]);
});

test('a timed step cannot compete with a state or an event, or use a fictitious interval', async () => {
  const sample = (time: number) => ({ time });
  for (const [changes, rules] of [
    [{ state: {} }, {}], [{ runTime: 0 }, {}], [{ runTime: Infinity }, {}], [{ stateAt: false }, {}],
    [{}, { events: ['drop'], next: () => sample(1) }],
  ] as const) {
    class Invalid extends Scene {
      override async construct() {
        await stage(this).present([{ id: 'bad', title: 'Bad', caption: 'Bad', stateAt: sample, ...changes }] as any,
          { draw: () => new Text('unused'), ...rules } as any);
      }
    }
    await assert.rejects(new Invalid(new TraceSink()).run(), /bad needs stateAt/);
  }
});

test('scrubbing follows the nonlinear model in either direction and starts after cuts', async () => {
  class Curve extends Scene {
    override state = { x: 0, y: 0 };
    override async construct() {
      const s = stage(this);
      const draw = ({ x, y }: { x: number; y: number }) => keyed(new Text('A').moveTo([x, y]), 'point');
      await s.present([
        { id: 'origin', title: 'Origin', caption: 'Begin here.' },
        { id: 'arc', title: 'Arc', caption: 'Trace the curve.', stateAt: t => ({ y: t*t, x: t }) },
        { id: 'cut', title: 'Cut', caption: 'Start again.', stateAt: t => ({ x: 0, y: t }) },
      ], { draw });
      await s.present([
        { id: 'other', title: 'Other', caption: 'Change view.', stateAt: t => ({ x: t, y: 1 }) },
      ], { draw });
    }
  }
  const sample = await prepareInterval(Curve, 'arc');
  const fps = sample(0).fps;
  assert.ok(fps >= 30);
  for (const f of [0, fps - 1, ...Array.from({ length: fps }, (_, i) => fps - i), 0]) {
    const [x,y] = sample(f).find('point')!.center();
    assert.ok(Math.abs(x - f/fps) < 1e-5 && Math.abs(y - x*x) < 1e-5);
  }
  for (const cut of ['cut', 'other']) {
    const seek = await prepareInterval(Curve, cut);
    for (const f of [fps, 1, 0, fps / 2]) {
      const [x,y] = seek(f).find('point')!.center();
      assert.ok(Math.abs(x - (cut === 'cut' ? 0 : f/fps)) < 1e-5);
      assert.ok(Math.abs(y - (cut === 'cut' ? f/fps : 1)) < 1e-5);
    }
  }
  await assert.rejects(prepareInterval(Curve, 'origin'), /No timed step origin/);
});

test('a timed drawing among stills uses the model for scrubbing and leaves the stills local', async () => {
  class Journey extends Scene {
    override state = { height: 2 };
    override async construct() {
      await stage(this).present([
        { id: 'before', title: 'Release', caption: 'Start here.', example: { label: 'A' },
          draw: st => keyed(new Text(st.label).moveTo([0, 2]), 'ball') },
        { id: 'fall', title: 'Falling', caption: 'Watch the gap close.',
          stateAt: (t: number) => ({ height: 2 - 2*t*t }),
          draw: st => keyed(new Text('A').moveTo([0, st.height]), 'ball') },
        { id: 'after', title: 'Landed', caption: 'Read the result.', example: { label: 'B' },
          draw: st => keyed(new Text(st.label), 'ball') },
      ]);
    }
  }
  const trace = new TraceSink();
  await new Journey(trace).run();
  assert.deepEqual(trace.steps().map(step => [step.state, step.after]), [
    [{ label: 'A' }, { height: 2 }], [undefined, { height: 0 }], [{ label: 'B' }, { height: 0 }],
  ]);
  const sample = await prepareInterval(Journey, 'fall');
  const fps = sample(0).fps;
  for (const t of [1, 0.5, 0, 0.5, 1]) {
    const frame = sample(t * fps), height = 2 - 2*t*t;
    assert.deepEqual(frame.state, { height });
    assert.ok(Math.abs(frame.find('ball')!.center()[1] - height) < 1e-6);
  }
});

test('a local picture cannot advertise moves that have no model to replay', async () => {
  class Invalid extends Scene {
    override async construct() {
      await stage(this).present([{ id: 'phantom', state: { n: 0 }, draw: () => new Text('A'), send: ['inc', 'inc'] }] as any);
    }
  }
  await assert.rejects(new Invalid(new TraceSink()).run(), /phantom needs a model with events and next/);
});

test('a prediction, two pictures and a second telling share one run without advancing the reader', async () => {
  const calls: number[] = [], pictures: number[][] = [];
  class Counter extends Scene {
    override state = { n: 0 };
    override async construct() {
      const s = stage(this);
      const rules = {
        start: this.state, events: ['add'] as const,
        next: ({ n }: { n: number }) => { calls.push(n); return { n: n + 1 }; },
      };
      const moves = ['add', 'add'] as const;
      await s.present([{ id: 'ask' }, { id: 'finish', send: moves }], {
        ...rules,
        words: stops => {
          assert.ok(Object.isFrozen(stops) && Object.isFrozen(stops.finish));
          assert.equal(this.state.n, 0);
          return {
            ask: { title: 'How many?', caption: 'Add two.', predict: { options: ['1', '2'], answer: String(stops.finish.n) } },
            finish: { title: 'Count', caption: String(stops.finish.n) },
          };
        },
        draw: [
          (st, ctx, _, stops) => { pictures.push([st.n, stops.finish.n]); return words(ctx, st.n); },
          (st, ctx, _, stops) => words(ctx, stops.finish.n - st.n),
        ],
      });
      await s.present([{ id: 'again' }, { id: 'detail', send: moves }], {
        ...rules, kind: 'detail',
        words: ({ again, detail }) => ({
          again: { title: 'Before', caption: String(again.n) },
          detail: { title: 'After', caption: String(detail.n) },
        }),
        draw: (st, ctx) => words(ctx, st.n),
      });
    }
  }
  const sink = new TraceSink();
  await new Counter(sink).run();
  assert.deepEqual(calls, [0, 1]);
  assert.deepEqual(pictures[0], [0, 2]);
  assert.deepEqual(pictures.at(-1), [2, 2]);
  assert.deepEqual(sink.steps().map(s => [s.step, s.after, s.meta.raynerMoveCount]), [
    ['ask', { n: 0 }, undefined], ['finish', { n: 2 }, 2],
    ['again', { n: 0 }, undefined], ['detail', { n: 2 }, 2],
  ]);
  assert.deepEqual(sink.steps()[0]!.meta.predict, { options: ['1', '2'], answer: '2' });
  calls.length = 0;
  assert.deepEqual((await afterMoves(Counter, 'finish', 1)).state, { n: 1 });
  assert.deepEqual(calls, [0, 1], 'a fresh scene computes its own prediction and plays only the requested prefix');
});

test('results never override a different start, move order, limit, refusal or set of events', async () => {
  const text = { title: 'Count', caption: 'Read the count.' };
  const rules = {
    events: ['add', 'double'] as const, start: { n: 1 },
    next: ({ n }: { n: number }, e: string) => ({ n: e === 'add' ? n + 1 : n * 2 }),
    draw: (st: { n: number }, ctx: DrawContext) => words(ctx, st.n),
  };
  async function run(changes: object, send = ['add', 'double']) {
    class Example extends Scene {
      override state = { n: 1 };
      override async construct() {
        const s = stage(this);
        await s.present([{ id: 'first', send: ['add', 'double'] }], { ...rules, words: () => ({ first: text }) });
        await s.present([{ id: 'second', send }] as any, {
          ...rules, words: () => ({ second: text }), ...changes,
        } as any);
      }
    }
    return (await new Example(new TraceSink()).run()).state;
  }
  assert.deepEqual(await run({ start: { n: 2 } }), { n: 6 });
  assert.deepEqual(await run({}, ['double', 'add']), { n: 3 });
  await assert.rejects(run({ events: ['double'] }), /not add/);
  await assert.rejects(run({ next: () => refuse('locked') }), /refused.*locked/);
  await assert.rejects(run({ bound: () => 'exhausted' }), /beyond.*exhausted/);
  await assert.rejects(run({ end: () => 'closed' }), /beyond.*closed/);
  await assert.rejects(run({ words: () => ({}) }), /missing words for second/);
  await assert.rejects(run({ words: () => ({ second: { ...text, send: [] } }) }), /cannot change the model/);
});

test('a step can ask about a later outcome in place, leaving ordinary steps and the current picture alone', async () => {
  const seen: number[] = [], drawn: [number, number][] = [];
  class Row extends Scene {
    override state = { n: 1 };
    override async construct() {
      await stage(this).present([
        { id: 'ask', words: stops => {
          assert.equal(this.state.n, 1);
          assert.ok(Object.isFrozen(stops) && Object.isFrozen(stops.answer));
          return { title: 'How many?', caption: 'Two leave.', predict: { options: ['1', '3'], answer: String(stops.answer.n) } };
        } },
        { id: 'answer', title: 'Empty seats', caption: 'Three.', send: ['leave', 'leave'] },
      ], {
        events: ['leave'],
        next: st => { seen.push(st.n); return { n: st.n + 1 }; },
        draw: (st, ctx, _, stops) => { drawn.push([st.n, stops.answer.n]); return words(ctx, st.n); },
      });
    }
  }
  const sink = new TraceSink();
  await new Row(sink).run();
  assert.deepEqual(seen, [1, 2]);
  assert.deepEqual(drawn[0], [1, 3]);
  assert.deepEqual(drawn.at(-1), [3, 3]);
  assert.deepEqual(sink.steps().map(s => [s.step, s.after, s.meta.predict?.answer]), [
    ['ask', { n: 1 }, '3'], ['answer', { n: 3 }, undefined],
  ]);
});

test('conflicting wording and attempts to supply a different move fail before drawing', async () => {
  const text = { title: 'Ask', caption: 'Read.' };
  async function run(step: object, options: object = {}) {
    class Invalid extends Scene {
      override async construct() {
        await stage(this).present([{ id: 'one', ...step }] as any, {
          events: ['go'], next: () => ({}), draw: () => assert.fail('must not draw'), ...options,
        } as any);
      }
    }
    return new Invalid(new TraceSink()).run();
  }
  await assert.rejects(run({ words: () => text }, { words: () => ({ one: text }) }), /on steps or on the list/);
  await assert.rejects(run({ words: () => text, ...text }), /only in words/);
  await assert.rejects(run({ words: () => ({ ...text, send: ['go'] }) }), /cannot change the model/);
  await assert.rejects(run({ words: text }), /needs a function/);
});

test('a controlled sweep keeps every other field on reverse seeks and matches one subject in both views', async () => {
  const openings: string[][] = [], focus: string[][] = [];
  class Tilt extends Scene {
    override state = { tilt: 20, day: 3, place: { lat: 50 } };
    override async construct() {
      const s = stage(this);
      const text = { title: 'Observe', caption: 'Keep the date fixed.' };
      const dot = (key: string, tilt: number) => new Group(keyed(new Text('Sun').moveTo([tilt / 10, 0]), key));
      await s.present([
        { id: 'day', ...text, change: { day: 8 } },
        { id: 'level', ...text, change: { tilt: 0 }, runTime: 1, opening: ['sun:'] },
        { id: 'again', ...text, change: { day: 10 } },
      ], { draw: [st => dot('sun:sky', st.tilt), st => dot('sun:dial', st.tilt), st => dot('sundial', st.tilt)] });
    }
  }
  const sample = await prepareInterval(Tilt, 'level');
  const fps = sample(0).fps;
  for (const f of [fps, fps/2, 0, fps/2, fps]) {
    assert.deepEqual(sample(f).state, { tilt: 20 * (1 - f / fps), day: 8, place: { lat: 50 } });
  }
  await new Tilt({ async frame() {}, async stepEnd(scene) {
    openings.push(openingOf(scene).map(x => x.key ?? ''));
    focus.push([...emphasisOf(scene).keys()].map(x => x.key!));
  } }).run();
  assert.deepEqual(openings[1], ['sun:sky', 'sun:dial']);
  assert.deepEqual(focus, [[], ['sun:sky', 'sun:dial'], []]);
});

test('changing an absent, conflicting or nonnumeric timed field fails before the first picture', async () => {
  async function run(options: object) {
    class Wrong extends Scene {
      override state = { x: 0, name: 'here' };
      override async construct() {
        await stage(this).present([{ id: 'one', title: 'One', caption: 'Read.', ...options }] as any,
          { draw: () => assert.fail('must not draw') });
      }
    }
    await new Wrong(new TraceSink()).run();
  }
  await assert.rejects(run({ change: { absent: 1 } }), /absent field/);
  await assert.rejects(run({ change: { x: 1 }, state: {} }), /needs change/);
  await assert.rejects(run({ change: { name: 'there' }, runTime: 1 }), /needs numbers/);
  await assert.rejects(run({ change: { x: undefined } }), /defined values/);
  await assert.rejects(run({ change: { x: 1 }, runTime: 0 }), /positive duration/);
});

test('a narrative cue follows a live step without changing the outcome or leaking to earlier links', async () => {
  class Queue extends Scene {
    override state = { count: 2 };
    override shown = { label: 'People' };
    override async construct() {
      await stage(this).present([
        { id: 'start', live: true, title: 'Two waiting', caption: 'Count the people.' },
        { id: 'add', live: true, send: ['arrive'], shown: { label: 'Tickets' }, words: ({ add }) => ({
          title: 'One ticket each', caption: String(add.count),
        }) },
      ], {
        events: ['arrive'], next: st => ({ count: st.count + 1 }),
        draw: (st, ctx, shown) => new Group(keyed(new Text(shown.label + ' ' + st.count,
          { color: ctx.look.ink }), 'reading')),
      });
    }
  }
  const places = liveSteps(await new Queue({ async frame() {} }).run());
  for (const [step, label, count] of [['add', 'Tickets', 4], ['start', 'People', 3]] as const) {
    const { scene } = await runLive(Queue, step, places.get(step)!, ['arrive']);
    assert.deepEqual(scene.state, { count });
    assert.deepEqual(scene.shown, { label });
    assert.equal((scene.find('reading') as Text).text, label + ' ' + count);
  }
});

test('extracting a drawing cannot change the next model state or turn an example into a move', async () => {
  const initial = { count: 0, unit: 'tokens' };
  const draw = ({ count }: { count: number }, ctx: DrawContext) => words(ctx, count);
  for (const shared of [false, true]) {
    const Example = production({
      model: () => initial,
      async construct(s) {
        const one = { id: 'one', title: 'One', caption: 'One token.', state: { ...initial, count: 1 } };
        const nine = { id: 'nine', title: 'Another bucket', caption: 'Nine in a different bucket.', example: { count: 9 } };
        if (shared) {
          await s.present([one], { draw });
          await s.present([nine], { draw });
        } else {
          await s.present([{ ...one, draw }]);
          await s.present([{ ...nine, draw }]);
        }
        assert.deepEqual(this.state, one.state);
        await s.present({ id: 'two', title: 'Two', caption: 'Add one token.', change: { count: this.state.count + 1 }, draw });
      },
    });
    const sink = new TraceSink();
    const scene = new Example(sink);
    assert.notEqual(scene.state, initial);
    await scene.run();
    const [one, nine, two] = sink.steps();
    assert.deepEqual(one!.after, { count: 1, unit: 'tokens' });
    assert.deepEqual(nine!.state, { count: 9 });
    assert.deepEqual(nine!.before, one!.after);
    assert.deepEqual(nine!.after, one!.after);
    assert.deepEqual(two!.after, { count: 2, unit: 'tokens' });
  }
});

test('an example cannot silently override a move', async () => {
  const Invalid = production({
    async construct(s) {
      const both = { id: 'mixed', title: 'Mixed', caption: 'Which count?', example: { count: 1 }, state: { count: 2 } };
      await s.present([both] as never);
    },
  });
  await assert.rejects(new Invalid(new TraceSink()).run(), /Supply an example by itself/);
});

test('a shared drawing survives a change of neighbours and follows the same move as its new neighbour', async () => {
  const label = (key: string, x: number) => ({ count }: { count: number }, ctx: DrawContext) =>
    keyed(words(ctx, count).shift([x, 0]), key);
  const left = label('left', -4), middle = label('middle', 0), right = label('right', 4);
  const Counter = explain({
    model: () => ({ count: 1 }),
    narrative(say) {
      say('one', { title: 'One', caption: 'Two readings.', draw: [left, middle] });
      say('two', { title: 'Two', caption: 'Keep the middle reading.', draw: [middle, right], change: { count: 2 } });
      say('three', { title: 'Three', caption: 'Both count up.', change: { count: 3 } });
    },
  });
  const scene = new Counter(new TraceSink());
  const root = () => scene.mobjects.find(m => m.family().some(part => part.key === 'middle'));
  let first: ReturnType<typeof root>;
  scene.onStep(() => { first ??= root(); });
  await scene.run();
  assert.ok(first);
  assert.equal(root(), first);
  assert.equal(scene.find('left'), undefined);
  for (const [id, x] of [['middle', 0], ['right', 4]] as const) {
    const part = scene.find(id)!;
    assert.ok(Math.abs(part.center()[0] - x) < 1e-6);
    assert.ok(part.family().some(m => m instanceof Text && m.text === 'count 3'));
  }
});

test('selecting the same drawing twice is ambiguous', async () => {
  const draw = (_: object, ctx: DrawContext) => words(ctx, 1);
  const Repeated = explain({ narrative(say) {say('one', { title: 'One', caption: 'One.', draw: [draw, draw] });} });
  await assert.rejects(new Repeated(new TraceSink()).run(), /Repeated drawing in one/);
});

test('a raw stage also advances a snapshot and keeps a local example separate', async () => {
  class Counter extends Scene {
    override state = { count: 0 };
    override async construct() {
      const s = stage(this);
      await s.present([{ id: 'one', title: 'One', caption: 'One.', state: { count: 1 } }]);
      await s.present([{ id: 'two', title: 'Two', caption: 'Elsewhere.', example: { count: 2 } }]);
    }
  }
  const scene = await new Counter(new TraceSink()).run();
  assert.deepEqual(scene.state, { count: 1 });
});

test('a timed step selects its drawings before sampling, retains the reference and scopes attention to that step', async () => {
  const mark = (key: string) => ({ n }: { n: number }) => new Group(keyed(new Line([0, 0], [n, 0]), key));
  const reference = mark('ref'), detail = mark('detail:line');
  const old = ({ n }: { n: number }) => {
    assert.equal(n, 1, 'the outgoing drawing must never see the new state');
    return mark('old')({ n });
  };
  const Example = explain({
    model: () => ({ n: 1 }), draw: [reference, old],
    narrative(say) {
      say('start', { title: 'Reference', caption: 'Two lines.' });
      say('stretch', { title: 'Stretch', caption: 'Double the length.', draw: [reference, detail], change: { n: 2 }, runTime: 1, opening: ['detail:'] });
      say('hold', { title: 'Both', caption: 'Return to the pair.' });
    },
  });
  const sample = await prepareInterval(Example, 'stretch');
  const fps = sample(0).fps;
  for (const f of [fps, 0, fps / 2]) {
    const at = sample(f);
    assert.equal(at.find('old'), undefined);
    for (const key of ['ref', 'detail:line']) assert.equal(at.find(key)!.width(), 1 + f / fps);
    assert.deepEqual([...emphasisOf(at).keys()], [at.find('detail:line')]);
  }
  const refs: object[] = [];
  const result = await new Example({ async frame() {}, async stepEnd(scene) {
    refs.push(scene.mobjects.find(m => m.family().some(p => p.key === 'ref'))!);
  } }).run();
  assert.equal(refs.length, 3);
  assert.ok(refs[0] && refs.every(r => r === refs[0]));
  assert.equal(emphasisOf(result).size, 0);
  assert.equal(result.find('detail:line')!.width(), 2);
});

test('changing the pictures keeps one forecast and earlier live links replay with their own selection', async () => {
  let calls = 0;
  const count = ({ n }: { n: number }) => keyed(new Text(String(n)), 'reading');
  const Example = explain({
    model: () => ({ n: 1 }), draw: count,
    events: ['up'], next: ({ n }) => { calls++; return { n: n + 1 }; },
    narrative(say) {
      say('first', { title: 'One', caption: 'Add one.', live: true });
      say('pair', { draw: [count, (st, _, _shown, stops) => keyed(new Text(String(st.n - stops.first!.n)), 'difference')],
        words: stops => ({ title: 'Difference', caption: String(stops.pair!.n) }), send: ['up'], live: true });
      say('again', { title: 'Again', caption: 'Add one again.', send: ['up'] });
    },
  });
  const finished = await new Example(new TraceSink()).run();
  assert.equal(calls, 2);
  assert.equal((finished.find('difference') as Text).text, '2');
  const places = liveSteps(finished);
  for (const step of ['pair', 'first']) {
    const { scene } = await runLive(Example, step, places.get(step)!, ['up']);
    assert.equal((scene.find('reading') as Text).text, step === 'pair' ? '3' : '2');
    assert.equal((scene.find('difference') as Text | undefined)?.text, step === 'pair' ? '2' : undefined);
  }
});

test('the narrative resumes after each change, with one stop per idea and a steady reference', async () => {
  const left = (st: { count: number }, ctx: DrawContext) => keyed(words(ctx, st.count).shift([-3, 0]), 'fixed');
  const right = (st: { count: number }, ctx: DrawContext) => keyed(words(ctx, st.count).shift([3, 0]), 'copy');
  const Counter = production({
    model: () => ({ count: 1 }),
    async *construct() {
      yield { id: 'start', title: 'One', caption: 'Watch the left number.', draw: left };
      const fixed = this.find('fixed');
      yield { add: right };
      assert.ok(fixed);
      assert.equal(this.find('fixed'), fixed);
      yield { change: { count: 2 }, runTime: 0.4 };
      assert.equal(this.state.count, 2);
      yield { id: 'both', title: String(this.state.count), caption: 'Both numbers changed.' };
      for (const key of ['fixed', 'copy'])
        assert.ok(this.find(key)?.family().some(m => m instanceof Text && m.text === 'count 2'));
    },
  });
  const sink = new TraceSink();
  await new Counter(sink).run();
  assert.deepEqual(sink.steps().map(step => step.step), ['start', 'both']);
});

test('handing the same drawing to the reader keeps it visible and binds the new forecast', async () => {
  const draw = (st: { x: number }, _ctx: DrawContext, _shown: object, stops?: { inspect?: { x: number } }) =>
    keyed(new Line([0, 0], [st.x, stops?.inspect?.x ?? 0]), 'line');
  const Story = production({
    model: () => ({ x: 1 }),
    async *construct(s) {
      yield s.steps([{ id: 'move', title: 'Move', caption: 'Extend the line.', change: { x: 2 }, runTime: 1 }], { draw });
      yield s.steps([{ id: 'inspect', title: 'Inspect', caption: 'Try another length.' }], {
        draw, events: ['extend'], next: st => ({ x: st.x + 1 }),
      });
      assert.equal(this.find('line')!.center()[1], 1);
      await this.wait(0.2);
    },
  });
  let frames = 0;
  await new Story({ async frame(scene) {
    if (scene.currentStep?.name !== 'inspect') return;
    frames++;
    assert.equal(scene.find('line')?.style.opacity, 1);
  } }).run();
  assert.ok(frames > 0);
});

test('a replacement keeps the selected picture, retires its neighbour and reconnects a returning machine', async () => {
  const line = (st: { n: number }) => keyed(new Line([0, 0], [st.n, 0]), 'length');
  const Story = production({
    model: () => ({ n: 1 }),
    async *construct(s) {
      yield { id: 'one', title: 'A line', caption: 'Start at one.', draw: line };
      const first = this.find('length');
      assert.ok(first);
      const machine = new Machine(this, { events: ['grow'], next: st => ({ n: st.n + 1 }) });
      yield { add: keyed(new Text('obsolete'), 'note') };
      yield { draw: line };
      assert.equal(this.find('length'), first);
      assert.equal(this.find('note'), undefined);
      yield { draw: s.card([['Units', 'one']]) };
      assert.equal(this.find('length'), undefined);
      yield { draw: line };
      s.opening('length');
      await machine.send('grow');
      assert.equal(this.find('length')!.center()[0], 1);
      assert.equal(openingOf(this)[0], this.find('length'));
      assert.throws(() => s.opening('note'), /no visible part named note/);
    },
  });
  const sink = new TraceSink();
  await new Story(sink).run();
  assert.deepEqual(sink.steps().map(row => row.step), ['one']);
});

test('transition keys select one owning picture across both ends, even for enters and exits', async () => {
  const Story = production({
    model: () => ({ open: false }),
    async *construct() {
      yield { id: 'door', title: 'Door', caption: 'The sign changes.', draw: [
        st => keyed(new Text('sign'), st.open ? 'inside' : 'outside'),
        keyed(() => keyed(new Text('wall'), 'wall'), 'house'),
      ] };
      const machine = new Machine(this, { events: ['enter'], next: () => ({ open: true }) });
      const t = machine.transitionFor('enter', this.state, { open: true });
      assert.equal(t.target('outside'), t.target('inside'));
      assert.equal(t.target('outside').key, 'inside');
      assert.equal(t.target('wall').key, 'wall');
      assert.equal(t.target('house'), t.target('wall'));
      assert.throws(() => t.target('absent'), /containing absent, found 0/);
      assert.throws(() => t.choreograph(), /choose a picture/);
      yield { draw: [st => keyed(new Text('A'), st.open ? 'left' : 'same'),
        st => keyed(new Text('B'), st.open ? 'same' : 'right')] };
      const ambiguous = new Machine(this, { events: ['enter'], next: () => ({ open: true }) });
      assert.throws(() => ambiguous.transitionFor('enter', this.state, { open: true }).choreograph('same'),
        /containing same, found 2/);
    },
  });
  await new Story(new TraceSink()).run();
});

test('one drawing flows from a recorded state through two seekable intervals into reader control', async () => {
  const Story = production({
    model: () => ({ n: 0 }),
    async *construct() {
      yield { id: 'start', title: 'One', caption: 'The first unit.', state: { n: 1 },
        draw: st => keyed(new Line([0, 0], [st.n, 0]), 'length') };
      yield { id: 'double', title: 'Two', caption: 'Double the length.', change: { n: 2 }, runTime: 1 };
      yield { id: 'bend', title: 'Three', caption: 'Speed up.', stateAt: t => ({ n: 2 + t * t }), runTime: 1 };
      yield { id: 'try', title: 'Your turn', caption: 'Add another unit.',
        events: ['add'], next: st => ({ n: st.n + 1 }), send: ['add'] };
      assert.equal(this.state.n, 4);
      assert.equal(this.find('length')!.center()[0], 2);
      await this.wait(0.1);
    },
  });
  const seen = new Set();
  await new Story({ async frame(scene) {
    const step = scene.currentStep?.name;
    if (!step || step === 'start') return;
    seen.add(step);
    assert.equal(scene.find('length')?.style.opacity, 1, step);
  } }).run();
  assert.deepEqual([...seen], ['double', 'bend', 'try']);
  const sample = await prepareInterval(Story, 'bend');
  const fps = sample(0).fps;
  for (const frame of [fps, 0, 12, 3]) {
    const length = sample(frame).find('length')!.center()[0] * 2;
    assert.ok(Math.abs(length - (2 + (frame / fps) ** 2)) < 1e-6);
  }
});

test('a reveal joins the clock and a replacement preserves the common reference', async () => {
  const mark = (key: string) => (state: { n: number }) => keyed(new Line([0, 0], [state.n, 0]), key);
  const reference = mark('reference'), first = mark('first'), second = mark('second');
  const Story = production({
    model: () => ({ n: 1 }),
    async *construct() {
      yield { id: 'see', title: 'One', caption: 'Compare both marks.', draw: reference };
      yield { add: first };
      yield { id: 'grow', title: 'Two', caption: 'Both move.', change: { n: 2 }, runTime: 0.2 };
      assert.equal(this.find('first')!.center()[0], 1);
      const held = this.find('reference');
      yield { id: 'replace', title: 'Compare', caption: 'Keep the reference.', draw: [reference, second] };
      assert.equal(this.find('reference'), held);
      assert.equal(this.find('first'), undefined);
      assert.equal(this.find('second')!.center()[0], 1);
      yield { draw: reference };
      assert.equal(this.find('reference'), held);
      assert.equal(this.find('second'), undefined);
    },
  });
  await new Story(new TraceSink()).run();
});

test('narrative calls and the engine fixture carry the same picture through controls and back into motion', async () => {
  const model = () => ({ n: 1 });
  const bar = (st: { n: number }) => keyed(new Line([0, 0], [st.n, 0]), 'length');
  const start = { id: 'start', title: 'A unit', caption: 'Measure one unit.', draw: bar };
  const add = { id: 'try', title: 'Add one', caption: 'Now there are two.',
    events: ['add'], next: (st: { n: number }) => ({ n: st.n + 1 }), send: ['add'] };
  const sweep = { id: 'stretch', title: 'Stretch', caption: 'Double the length.',
    stateAt: (t: number) => ({ n: 2 + 2 * t }), runTime: 1 };
  const aside = { id: 'aside', title: 'Compare', caption: 'Nine units on another ruler.', example: { units: 9 } };
  const back = { id: 'back', title: 'Return', caption: 'Our ruler still shows four.', draw: bar };
  for (const Story of [
    explain({ model, narrative(say) {
      const { id: first, ...a } = start, { id: second, ...b } = add, { id: third, ...c } = sweep;
      const { id: fourth, ...d } = aside, { id: last, ...e } = back;
      say(first, a); say(second, b); say(third, c); say(fourth, d); say(last, e);
    } }),
    production({ model, async *construct() { yield start; yield add; yield sweep; yield aside; yield back; } }),
  ]) {
    const sink = new TraceSink();
    const result = await new Story(sink).run();
    assert.deepEqual(sink.steps().map(row => [row.step, row.after, row.state]), [
      ['start', { n: 1 }, undefined], ['try', { n: 2 }, undefined], ['stretch', { n: 4 }, undefined],
      ['aside', { n: 4 }, { units: 9 }], ['back', { n: 4 }, undefined],
    ]);
    assert.equal(result.find('length')?.width(), 4);
    const sample = await prepareInterval(Story, 'stretch');
    assert.equal(sample(sample(0).fps / 2).find('length')?.width(), 3);
    const { scene } = await runLive(Story, 'try', liveSteps(result).get('try')!, ['add']);
    assert.equal(scene.find('length')?.width(), 3);
  }
});

test('an invalid yielded move cannot smuggle in a model result or leave a partial step', async () => {
  const sink = new TraceSink();
  const Story = production({
    model: () => ({ n: 1 }),
    async *construct() {
      yield { id: 'wrong', title: 'Wrong', caption: 'Two answers.',
        events: ['grow'], next: () => ({ n: 2 }), state: { n: 3 } } as never;
    },
  });
  await assert.rejects(new Story(sink).run(), /^TypeError: narrative: .*wrong.*move gets its state from the model/);
  assert.deepEqual(sink.steps(), []);
});

test('narrative code captures each observation before a loop reuses its input and exposes no playback', async () => {
  let late: (() => void) | undefined;
  const Story = explain({
    narrative(say) {
      assert.equal('play' in this, false);
      assert.equal('present' in say, false);
      const sample = { count: 0 };
      for (const count of [1, 2, 3]) {
        if (count === 2) continue;
        sample.count = count;
        const show = () => say('count-' + count, { title: 'Counter', caption: String(count), example: sample });
        show();
        late = show;
      }
      sample.count = 99;
    },
  });
  for (let run = 0; run < 2; run++) {
    const trace = new TraceSink();
    await new Story(trace).run();
    assert.deepEqual(trace.steps().map(s => [s.step, s.state]), [['count-1', { count: 1 }], ['count-3', { count: 3 }]]);
    assert.throws(() => late!(), /during the narrative/);
  }
});

test('an author directs attention and revisits a model without managing any drawing', async () => {
  const draw = (st: { n: number }, ctx: DrawContext) => words(ctx, st.n);
  const Story = explain({
    model: () => ({ n: 1 }),
    narrative(say) {
      say('one', { title: 'One', caption: 'Start here.', draw });
      say('two', { title: 'Two', caption: 'Double it.', change: { n: 2 } });
      say('again', { title: 'Again', caption: 'The same number.' });
    },
  });
  const trace = new TraceSink(), views = new ViewSink();
  await new Story(new FanSink([trace, views])).run();
  assert.deepEqual(trace.steps().map(s => s.after), [{ n: 1 }, { n: 2 }, { n: 2 }]);
  assert.deepEqual(views.problems, []);
  assert.ok(views.checked >= 3);
});

test('JavaScript cannot return a script, inject a lifecycle action or overwrite a step link', async () => {
  const words = { title: 'Start', caption: 'One.', example: { n: 1 } };
  const run = async (narrative: unknown) => {
    const Story = explain({ narrative: narrative as never });
    await new Story(new TraceSink()).run();
  };
  type Call = (id: string, detail: object) => void;
  await assert.rejects(run([words]), /write narrative/);
  await assert.rejects(run(() => [words]), /synchronously/);
  await assert.rejects(run(function* () { yield words; }), /synchronously/);
  await assert.rejects(run((say: Call) => { say('a', words); say('a', words); }), /unique/);
  await assert.rejects(run((say: Call) => say('a', { ...words, id: 'b' })), /unexpected id/);
  await assert.rejects(run((say: Call) => say('a', { ...words, add: {} })), /unexpected add/);
});

test('measured artwork follows its own observation through insertion, omission and reordering', async () => {
  async function run(order: number[], rewrite?: string) {
    const rendered: number[] = [];
    const Lesson = explain({
      narrative(say) {
        measure(this, async () => order, counts => {
          for (const n of counts) {
            if (!n) { say('pause', { title: 'Pause', caption: 'Look again.' }); continue; }
            say(String(n), {
              title: 'Count', caption: 'Now ' + n,
              example: { n }, draw: (state: { n: number }, context: DrawContext) => words(context, state.n),
              render: async () => {
                rendered.push(n);
                if (rewrite) return { [rewrite]: 'This was never recorded.' } as never;
              },
            });
          }
        });
      },
    });
    const sink = new TraceSink();
    await new Lesson(sink).run();
    assert.deepEqual(rendered, order.filter(Boolean));
    return sink.steps().map(s => [s.step, s.meta.caption, s.state]);
  }
  assert.deepEqual(await run([1, 2]), [['1', 'Now 1', { n: 1 }], ['2', 'Now 2', { n: 2 }]]);
  assert.deepEqual(await run([2, 0, 1, 3]), [
    ['2', 'Now 2', { n: 2 }], ['pause', 'Look again.', undefined], ['1', 'Now 1', { n: 1 }], ['3', 'Now 3', { n: 3 }],
  ]);
  assert.deepEqual(await run([2]), [['2', 'Now 2', { n: 2 }]]);
  for (const key of ['id', 'title', 'line', 'caption', 'kind', 'audio', 'predict'])
    await assert.rejects(run([1], key), /Artwork cannot return narrative details for 1/);
});

test('a representation owns its motion while other pictures follow the same events by default', async () => {
  type State = { n: number };
  const moved: number[] = [];
  class Slide implements AnimationPolicy<State, 'add'> {
    #log = moved;
    transition(parts: Parameters<AnimationPolicy<State, 'add'>['transition']>[0], { after }: { after: State }) {
      this.#log.push(after.n);
      return parts.morph('value', { runTime: 0.3 });
    }
  }
  class Counter implements Representation<State, 'add'> {
    #factor: number;
    constructor(factor: number) { this.#factor = factor; }
    draw({ n }: State, ctx: DrawContext) {
      return new Group(keyed(words(ctx, n * this.#factor).moveTo([n, this.#factor - 1]), 'value'));
    }
    describe({ n }: State) { return 'Value ' + n * this.#factor; }
  }
  class MovingCounter extends Counter { animation = new Slide(); }
  for (const animated of [false, true]) {
    const first = animated ? new MovingCounter(1) : new Counter(1), second = new Counter(2);
    const Lesson = explain({
      model: () => ({ n: 0 }), events: ['add'] as const, next: ({ n }) => ({ n: n + 1 }),
      draw: [first, second], runTime: 0.4,
      narrative(say) {
        say('both', { title: 'Two counts', caption: 'One and twice one.', send: ['add'] });
        say('double', { title: 'Double', caption: 'Just the pairs.', draw: second, send: ['add'] });
        say('again', { title: 'Compare', caption: 'Three and twice three.', draw: [second, first], send: ['add'] });
      },
    });
    const sink = new TraceSink();
    const travelled = new Set<number>();
    await new Lesson(new FanSink([sink, { async frame(scene) {
      if (scene.currentStep?.name !== 'both') return;
      for (const part of scene.familyMembers()) {
        if (part.key !== 'value') continue;
        const [x, y] = part.center();
        if (x > 0.05 && x < 0.95) travelled.add(Math.round(y));
      }
    } }])).run();
    assert.deepEqual([...travelled].sort(), [0, 1], 'both pictures move between the endpoints');
    assert.deepEqual(sink.steps().map(s => s.after), [{ n: 1 }, { n: 2 }, { n: 3 }]);
    assert.deepEqual(sink.steps().map(s => (s.derived!.picture as { entries: { what: string }[] }).entries.map(e => e.what)),
      [['Value 1', 'Value 2'], ['Value 4'], ['Value 6', 'Value 3']]);
    assert.deepEqual(moved, animated ? [1, 3] : []);
  }
});

test('a guided starting picture is checked before the narrative replaces it, even without a first move', async () => {
  const Lesson = explain({
    model: () => ({ n: 0 }),
    narrative(say) {
      say('start', {
        title: 'Empty', caption: 'The counter starts at zero.', live: false,
        events: ['flip'] as const,
        next: (state: { n: number }) => ({ n: 1 - state.n }),
        draw: (state, context) => words(context, state.n).scale(1.3),
      });
      say('other', {
        title: 'Another counter', caption: 'This one starts at ten.',
        example: { value: 10 }, draw: (state, context) => words(context, state.value),
      });
    },
  });
  const scene = await new Lesson(new TraceSink()).run();
  assert.equal(liveSteps(scene).size, 0);
  const [checked] = await exploreMachines(scene, Lesson);
  assert.deepEqual(checked!.problems, []);
  assert.equal(checked!.states, 2);
  assert.equal(checked!.transitions, 2);
});

test('a guided demonstration keeps its testable rules without offering a second set of controls', async () => {
  const Lesson = explain({
    model: () => ({ n: 0 }),
    narrative(say) {
      const rules = {
        events: ['add'] as const, send: ['add'] as const,
        next: (state: { n: number }) => ({ n: state.n + 1 }),
        draw: (state: { n: number }, context: DrawContext) => words(context, state.n),
      };
      say('show', { title: 'One', caption: 'The first unit arrives.', ...rules, live: false });
      say('try', { title: 'Two', caption: 'A second arrives. Add another.', ...rules });
    },
  });
  const scene = await new Lesson(new TraceSink()).run();
  assert.equal(machinesOf(scene).length, 2);
  assert.deepEqual([...liveSteps(scene).keys()], ['try']);
  assert.equal(scene.state.n, 2);
});

test('custom pictures work as local examples, retained model pictures and physical samples', async () => {
  const samples = new Set<number>();
  const square: Representation<{ n: number }> = {
    draw({ n }, ctx) { samples.add(n); return keyed(words(ctx, n), 'square'); },
    describe({ n }) { return 'Side ' + n; },
  };
  const Lesson = explain({
    model: () => ({ n: 1 }),
    narrative(say) {
      say('example', { title: 'A separate square', caption: 'Nine.', example: { n: 9 }, draw: square });
      say('start', { title: 'One', caption: 'Start here.', draw: square });
      say('grow', { title: 'Double', caption: 'Double the side.', stateAt: (t: number) => ({ n: 1 + t }), runTime: 1 });
      say('hold', { title: 'Compare', caption: 'Compare the sides.', draw: square });
    },
  });
  const sink = new TraceSink();
  await new Lesson(new FanSink([sink, { async frame() {} }])).run();
  assert.deepEqual(sink.steps().map(s => s.after.n), [1, 1, 2, 2]);
  assert.ok([...samples].some(n => n > 1 && n < 2));
  assert.deepEqual(sink.steps().map(s => (s.derived!.picture as { entries: { what: string }[] }).entries[0]!.what),
    ['Side 9', 'Side 1', 'Side 2', 'Side 2']);
});

test('reject broken or ambiguous representation policies before drawing', async () => {
  let drawn = false;
  const counter = { draw() { drawn = true; return new Group(); } };
  const transition = () => { throw new Error('must not play'); };
  for (const [spec, error] of [
    [{ draw: [counter, counter] }, /Repeated drawing/],
    [{ draw: { ...counter, animation: {} } }, /animation needs a transition/],
    [{ draw: { ...counter, animation: { transition } }, transition }, /Choose one transition/],
  ] as const) {
    const Lesson = explain({
      model: () => ({}), events: ['go'], next: () => ({}), ...spec,
      narrative(say: (id: string, detail: object) => void) {
        say('go', { title: 'Go', caption: 'Move.', send: ['go'] });
      },
    } as never);
    await assert.rejects(new Lesson(new TraceSink()).run(), error);
    assert.equal(drawn, false);
  }
});

test('a specialist can add an engine animation to one stop without writing another narrative', async () => {
  const Lesson = explain({
    model: () => ({ count: 2 }),
    narrative(say) {
      const count = this.state.count;
      say('show', {
        title: 'Two units', caption: 'Count both.',
        async render({ drawing, play, keep }) {
          const label = keep(words(drawing, count), { describe: 'Two units together' });
          await play(new FadeIn(label, { runTime: 0.4 }));
        },
      });
      say('pause', { title: 'Compare', caption: 'The same two remain.' });
    },
  });
  const sink = new TraceSink();
  await new Lesson(sink).run();
  const steps = sink.steps();
  assert.deepEqual(steps.map(s => s.step), ['show', 'pause']);
  for (const step of steps) {
    assert.deepEqual(step.after, { count: 2 });
    assert.deepEqual((step.derived!.picture as { entries: { what: string }[] }).entries.map(e => e.what),
      ['Two units together']);
  }
});

test('a plain observation follows guided events without replacing the model with its labels', async () => {
  const read = ({ used }: { used: number }) => ({ Free: 3 - used, Full: used === 3 });
  assert.deepEqual(read({ used: 1 }), { Free: 2, Full: false });
  const Lesson = explain({
    model: () => ({ used: 1 }), draw: read,
    events: ['take'] as const, next: ({ used }) => ({ used: used + 1 }),
    narrative(say) {
      say('one', { title: 'One taken', caption: 'Two empty seats.' });
      say('three', { title: 'Full', send: ['take', 'take'], caption: 'Every seat is taken.' });
    },
  });
  const sink = new TraceSink();
  const scene = await new Lesson(sink).run();
  assert.deepEqual(sink.steps().map(s => s.after), [{ used: 1 }, { used: 3 }]);
  const parts = scene.familyMembers().filter(m => m instanceof Text).map(m => [m.key, m.text]);
  assert.ok(parts.some(([key, text]) => key === 'value:Free' && text === '0'));
  assert.ok(parts.some(([key, text]) => key === 'value:Full' && text === 'true'));
});

test('the names of parts survive a change of order and determine which objects move', async () => {
  const Lesson = explain({
    model: () => ({ x: -2 }),
    draw: ({ x }) => {
      const still = new Text('still').moveTo([0, 1]), moving = new Text('moving').moveTo([x, -1]);
      return x < 0 ? { still, moving } : { moving, still };
    },
    narrative(say) {
      say('left', { title: 'Start', caption: 'Start left.' });
      say('right', { title: 'Finish', change: { x: 2 }, caption: 'Move only the lower word.' });
    },
  });
  let crossed = false;
  await new Lesson({ async frame(scene) {
    if (scene.currentStep?.name !== 'right') return;
    for (const m of scene.familyMembers()) {
      if (m.key === 'still') assert.ok(Math.abs(m.center()[0]) < 1e-6);
      if (m.key === 'moving' && Math.abs(m.center()[0]) < 1) crossed = true;
    }
  } }).run();
  assert.ok(crossed);
});

test('a reading cannot give two names to one part, mix parts and values or report nonfinite numbers', async () => {
  const one = new Rectangle(), child = new Rectangle(), nested = new Group(child);
  for (const draw of [() => ({ a: one, b: one }), () => ({ nested, child }), () => ({ a: new Text('x'), b: 2 }),
    () => ({ a: keyed(new Text('test'), 'b') }), () => ({ a: Infinity }), () => new Date(),
    () => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i), i]))]) {
    const Bad = explain({
      model: () => ({ x: 1 }), draw: draw as () => Record<string, number>,
      narrative(say) { say('bad', { title: 'Broken', caption: 'Invalid observation.' }); },
    });
    await assert.rejects(new Bad(new TraceSink()).run(), /draw\(\):/);
    assert.equal(one.key, undefined);
    assert.equal(child.parent, nested);
  }
});

test('facts are read once and two automatically positioned tables cannot obscure each other', async () => {
  let reads = 0;
  const facts = () => {
    let local = 0;
    return { get Seats() { reads++; return ++local === 1 ? 3 : Infinity; } };
  };
  const narrative = (say: (id: string, step: { title: string; caption: string }) => void): undefined => {
    say('capacity', { title: 'Capacity', caption: 'Three seats.' });
  };
  const Single = explain({ model: () => ({}), draw: facts, narrative });
  const scene = await new Single(new TraceSink()).run();
  assert.ok(reads > 0);
  assert.ok(scene.familyMembers().some(m => m instanceof Text && m.text === '3'));
  const Double = explain({ model: () => ({}), draw: [facts, () => ({ Free: 1 })], narrative });
  const Local = explain({ narrative(say) {
    say('two', { title: 'Two', caption: 'Two tables.', draw: [facts, () => ({ Free: 1 })] });
  } });
  const Later = explain({
    model: () => ({ used: 1 }), events: ['take'] as const, next: () => ({ used: 2 }),
    draw: [facts, ({ used }) => used === 1 ? new Rectangle() : { Free: 1 }],
    narrative(say) { say('two', { title: 'Two', caption: 'Two tables.', send: ['take'] }); },
  });
  for (const Lesson of [Double, Local, Later])
    await assert.rejects(new Lesson(new TraceSink()).run(), /combine named facts/);
});

test('an entering reading finds room beside a retained board and keeps its row when a second field appears or the board leaves', async () => {
  for (const direction of ['ltr', 'rtl'] as const) {
    const x = direction === 'ltr' ? -3 : 3;
    const board = () => ({ Board: new Rectangle({ width: 7, height: 5 }).moveTo([x, 0]) });
    const seats = ({ n }: { n: number }): Record<string, number> => n === 9 ? { Seats: n } : { Seats: n, Level: 1 };
    const Lesson = explain({
      direction, model: () => ({ n: 9 }), draw: board,
      narrative(say) {
        say('board', { title: 'Board', caption: 'See the floor plan.' });
        say('count', { title: 'Count', caption: 'Nine seats.', draw: [board, seats] });
        say('extra', { title: 'Extra', caption: 'Ten seats on one level.', change: { n: 10 } });
        say('alone', { title: 'Alone', caption: 'Keep the count.', draw: seats });
        say('remove', { title: 'Remove', caption: 'Only the board remains.', draw: board });
        say('back', { title: 'Back', caption: 'Count again.', draw: [seats, board] });
      },
    });
    const views = new ViewSink(), rows: number[][] = [], values: string[] = [];
    await new Lesson(new FanSink([views, { async frame() {}, async stepEnd(scene, step) {
      const plan = scene.find('Board');
      if (step.name === 'alone') assert.equal(plan, undefined);
      else assert.deepEqual(plan?.center(), [x, 0]);
      const panel = scene.find('state:panel')?.box();
      if (step.name === 'board' || step.name === 'remove') return assert.equal(panel, undefined);
      assert.ok(panel);
      assert.ok(direction === 'ltr' ? panel[0] > 0.5 : panel[2] < -0.5, 'clear of the board');
      assert.ok(panel[0] >= -7.55 && panel[2] <= 7.55);
      const label = scene.find('label:Seats'), count = scene.find('value:Seats');
      assert.ok(label instanceof Text && count instanceof Text);
      rows.push([...label.anchorPoint(), ...count.anchorPoint()]);
      values.push(count.text);
    } }])).run();
    assert.deepEqual(views.problems, []);
    assert.deepEqual(values, ['9', '10', '10', '10']);
    assert.equal(rows.length, 4);
    for (const row of rows) row.forEach((v, i) => assert.ok(Math.abs(v - rows[0]![i]!) < 1e-5));
  }
});

test('compared readings follow row and case names through a reorder and leave on cue', async () => {
  const Story = explain({
    model: () => ({ count: 1 }),
    draw: ({ count }) => ({ Count: count }),
    narrative(say) {
      say('one', { title: 'One', caption: 'One item.' });
      say('two', { title: 'Two', caption: 'Same facts, different order.',
        draw: ({ count }) => {
          const small = { Used: count, Free: 2 - count }, large = { Free: 4 - count, Used: count };
          return count === 1 ? { Small: small, Large: large } : { Large: large, Small: small };
        },
      });
      say('more', { change: { count: 2 }, title: 'More', caption: 'One more item.' });
      say('end', { draw: ({ count }) => ({ Count: count }), title: 'End', caption: 'Keep the count.' });
    },
  });
  const seen: unknown[] = [];
  await new Story({ skipUntil: Infinity, async frame() {}, async stepEnd(scene, step) {
    const names = ['Small','Large'].map(c => scene.find('value:' + JSON.stringify(['Free', c])));
    seen.push([step.name, ...names.map(m => m instanceof Text ? m.text : undefined)]);
    if (names[0] && names[1]) assert.equal(names[0].center()[1], names[1].center()[1]);
  }}).run();
  assert.deepEqual(seen, [['one',undefined,undefined], ['two','1','3'], ['more','0','2'], ['end',undefined,undefined]]);
});

test('a comparison cannot silently omit a field, compare a nonfinite value or hide an oversized case', async () => {
  const invalid: Record<string, Record<string, number | string>>[] = [
    { A: { Wins: 1 }, B: { Losses: 1 } },
    { A: { Wins: 1 }, B: { Wins: Infinity } },
    { A: { Wins: 1 }, B: { Wins: 'X'.repeat(120) } },
    { A: { Wins: 1 }, B: { Wins: 1, More: 0 } },
  ];
  for (const reading of invalid) {
    const Story = explain({
      model: () => ({}), draw: () => reading,
      narrative(say) { say('bad', { title: 'Bad', caption: 'Broken comparison.' }); },
    });
    await assert.rejects(new Story(new TraceSink()).run(), /draw\(\):/);
  }
});
