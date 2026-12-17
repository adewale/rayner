// view(): the picture as a function of the program's state. A sync rebuilds
// at its play's begin(), morphs by matching, keeps the View's identity and
// anchor, registers no updater (so seeks skip its frames), and the picture at
// every step is what the state renders (the fidelity helper).
import { test } from 'node:test';
import type { Stage } from '../explain/testing.ts';
import type { SyncOptions } from '../explain/view.ts';
import { ViewSync } from '../explain/view.ts';
import { having } from '../explain/index.ts';
import { view } from '../explain/view.ts';
import type { View } from '../explain/testing.ts';
import { card, described, emphasised } from '../explain/drawing.ts';
import { emphasisOf, partsSeen } from '../explain/look.ts';
import type { Card } from '../explain/drawing.ts';
import assert from 'node:assert/strict';
import { Scene, Group, Text, DecimalNumber, Rectangle, Circle, Animation, FadeIn, Succession, keyed } from '../src/index.ts';
import { StringSink } from '../src/svg.ts';
import { renderFrame } from '../src/timeline.ts';
import { SnapshotSink } from '../src/svg.ts';
import { stage, loadFonts, assertViewFollowsState } from '../explain/testing.ts';
import { viewMismatch } from '../explain/internal.ts';
import { MotionSink, analyzeMotion } from '../src/internal.ts';
import { perf } from '../src/perf.ts';
import { hasUpdaters } from '../src/mobject.ts';
import type { Mobject, Sink, SceneState } from '../src/index.ts';
import type { Vec } from '../src/index.ts';
import { beginAnimation, interpolateAnimation, finishAnimation, matchRows } from '../src/animation.ts';
import { Transform } from '../src/index.ts';
import { advanceBox } from '../src/text.ts';
// Manim's values, which the package no longer exports.
const RIGHT: Vec = [1, 0];

/** A scene holding `st` as its state, for views tested without running a scene. */
const held = (state: SceneState = {}) => Object.assign(new Scene(new StringSink()), { state });

/** The animation a view's sync action plays, for tests that read what it decided. */
const syncOf = <M extends Mobject>(v: View<M>, opts?: SyncOptions) => new ViewSync<M>(v, opts);

await loadFonts();
Scene.captionWpm = Infinity;

/** A program step that happens at its turn in a Succession: runs `fn` when it begins, animates nothing. */
class Mutate extends Animation {
  fn: () => void;
  constructor(fn: () => void) { super(new Group(), { runTime: 0.5 }); this.fn = fn; }
  protected override doBegin(): void { this.fn(); super.doBegin(); }
}

const readoutOf = (s: SceneState) => new Text(`len ${s.len}  head ${s.head}`, { font: 'mono', fontSize: 0.4 });

/** A ring buffer's counters as a View of this.state, inside a panel Group. */
class Ring extends Scene {
  override state = { len: 0, head: 0 };
  static skipSync = false;
  readout?: View<Text>;
  panel!: Group;
  syncs: Record<string, ViewSync<Text>> = {};
  anchors: Array<[number, number]> = [];

  override async construct(): Promise<void> {
    const skip = (this.constructor as typeof Ring).skipSync;
    const readout = view(this, readoutOf, { place: 'left' });
    readout.moveTo([-1, 1]);
    this.readout = readout;
    this.panel = new Group(new Rectangle({ width: 6, height: 1.2 }).moveTo([0, 1]), readout);
    const change = async (name: string, mutate: () => void): Promise<void> => {
      await this.step(name);
      mutate();
      if (skip) { await this.wait(1); return; }
      const s = syncOf(readout, { match: 'text', staged: false });
      this.syncs[name] = s;
      await this.play(s);
      const f = readout.current[advanceBox];
      this.anchors.push([f[0]!, (f[1]! + f[3]!) / 2]);
    };
    await this.step('show');
    await this.play(new FadeIn(this.panel));
    await change('push-a', () => { this.state.len = 1; });
    await change('push-b', () => { this.state.len = 2; });
    await change('pop', () => { this.state.len = 1; this.state.head = 1; });
    await change('grow', () => { this.state.len = 10; });          // a digit more: the text grows to the right
    await change('same', () => {});                                 // nothing changed: nothing moves
    await this.step('turns');
    // Built at its turn: the state the Mutate before it leaves, not the state now
    const box = new Rectangle({ width: 0.5, height: 0.5 }).moveTo([4, -2]);
    await this.play(new FadeIn(box), { runTime: 0.5 });
    const seq = new Succession([box.animate.shift(RIGHT), readout.sync({ match: 'text', staged: false }), new Mutate(() => { this.state.head = 2; this.state.len = 9; }), readout.sync({ match: 'text', staged: false })]);
    this.state.len = 11;
    await this.play(seq);
    await this.wait(0.5);
  }
}

test('a sync rebuilds from the state, morphs by glyph, and keeps the View, its parent and its anchor', async () => {
  const s = new Ring(new StringSink());
  await s.run();
  const v = s.readout!;
  assert.equal(v.current.text, 'len 9  head 2');
  assert.ok(v.parent === s.panel && s.panel.children.includes(v), 'the View stays in its group');
  assert.ok(!s.mobjects.includes(v), 'and the scene draws it through the group, not twice');
  assert.equal(v.children.length, 1, 'one child: the current picture');

  // Matched by 'text': 'len 0  head 0' -> 'len 1  head 0' keeps eight glyphs, each paired with itself
  const push = s.syncs['push-a']!;
  assert.deepEqual(push.summary(), { matched: 8, morphed: 0, removed: 1, added: 1 });
  const charOf = (g: Mobject) => [...(g.parent as Text).text][(g as Mobject & { cluster: number }).cluster];
  for (const [a, b] of (push.inner as unknown as { pairs: Array<[Mobject, Mobject]> }).pairs) assert.equal(charOf(a), charOf(b));
  assert.deepEqual(s.syncs['grow']!.summary(), { matched: 9, morphed: 0, removed: 0, added: 1 }, '1 -> 10: the 1 stays, a 0 grows in');

  // Left-placed: every rebuilt line starts where the first did, at the same height
  for (const [x, y] of s.anchors) {
    assert.ok(Math.abs(x - s.anchors[0]![0]) < 1e-5 && Math.abs(y - s.anchors[0]![1]) < 1e-5, `anchor ${x},${y}`);
  }

  // Nothing changed: no inner transform, the same picture object, and still the full run time
  const same = s.syncs['same']!;
  assert.equal(same.inner, null);
  assert.equal(same.summary(), null);
  const step = s.steps.find((x) => x.name === 'same')!;
  assert.equal(step.frame1! - step.frame0, 30, 'a no-op sync still takes its run time');
});

test('sync() inside a Succession builds from the state at its turn, not at construction', async () => {
  const seen: number[] = [];
  class Lazy extends Scene {
    override state = { n: 0 };
    override async construct() {
        const v = view(this, (state) => {
        seen.push(state.n as number);
        return new Text(String(state.n));
      });
      this.add(v);
      const seq = new Succession([v.sync({ match: 'text' }), new Mutate(() => { this.state.n = 2; }), v.sync({ match: 'text' })]);
      assert.deepEqual(seen, [0], 'creating syncs does not build their targets');
      this.state.n = 1;
      await this.play(seq);
      assert.equal(v.current.text, '2');
    }
  }
  await new Lazy(new StringSink()).run();
  assert.deepEqual(seen, [0, 1, 2]);
});

test('tween() writes into the picture on screen when it begins: after a sync in the same Succession, the synced one', async () => {
  let before: Mobject | null = null;
  class Tweened extends Scene {
    override state = { n: 0 };

    override async construct() {
      const v = view(this, (st) => new Rectangle({ width: 1 + st.n, height: 1 }), { place: false });
      this.add(v);
      before = v.current;
      this.state.n = 1;
      // Both are made before either plays: the tween's target is the picture the sync swaps in.
      await this.play(new Succession([v.sync({ match: 'index', runTime: 0.2 }), v.tween((t) => ({ n: 1 + t }), { runTime: 0.2 })]));
      assert.notEqual(v.current, before, 'the sync swapped in a new picture');
      assert.ok(Math.abs(v.current.width() - 3) < 1e-6, `the picture on screen is ${v.current.width()} wide, not the tween's 3`);
      assert.ok(Math.abs(before.width() - 2) < 1e-6, 'the picture the sync replaced is left as the sync left it');
      assert.equal(this.state.n, 2);
    }
  }
  await new Tweened(new StringSink()).run();
  assert.ok(before);
});

test('a sync finishes the morph it begins: it ends finished, as an animation the scene began does', async () => {
  const phases: Record<string, string> = {};
  class Finished extends Scene {
    override state = { n: 0 };

    override async construct() {
      const draw = (st: { n: number }) => new Group(keyed(new Rectangle({ width: 1 + st.n, height: 1 }), 'box'), keyed(new Text(`n ${st.n}`, { fontSize: 0.4 }), 'label'));
      const v = view(this, draw, { place: false });
      this.add(v);
      for (const match of ['key', 'text', 'shapes', 'index'] as const) {
        this.state.n++;
        const sync = syncOf(v, { match, runTime: 0.2 });
        await this.play(sync);
        phases[match] = sync.inner!.phase;
      }
      // A rate function that comes back leaves the old picture, and still finishes the morph.
      this.state.n++;
      const back = syncOf(v, { runTime: 0.2, rateFunc: (t) => 4 * t * (1 - t) });
      const kept = v.current;
      await this.play(back);
      assert.equal(v.current, kept, 'a sync whose rate comes back keeps the old picture');
      phases.back = back.inner!.phase;
    }
  }
  await new Finished(new StringSink()).run();
  assert.deepEqual(phases, { key: 'finished', text: 'finished', shapes: 'finished', index: 'finished', back: 'finished' });
});

test('no updaters: seeking skips the frames of plays with syncs, and renders the frame a full run renders', async () => {
  // No updater at any frame
  let frames = 0;
  const watch: Sink = { async frame(scene) { frames++; assert.ok(![...scene.mobjects, scene.frame].some(hasUpdaters), `updater at t=${scene.time}`); } };
  await new Ring(watch).run();
  assert.ok(frames > 200);

  const full = new StringSink();
  const s = await new Ring(full).run();
  const at = (name: string) => s.steps.find((x) => x.name === name)!.frame0;
  // Before, inside (first, middle, last frame) and after each kind of sync, and through the Succession
  const ks = new Set<number>([0, 20]);
  for (const n of ['push-a', 'pop', 'grow', 'same', 'turns']) for (const d of [0, 1, 12, 15, 29, 30, 31]) ks.add(at(n) + d);
  for (const d of [45, 60, 61, 75, 90, 105, 120]) ks.add(at('turns') + d);
  ks.add(full.frames.length - 1);
  for (const k of [...ks].sort((a, b) => a - b)) {
    const snap = new SnapshotSink();
    perf.enable();
    try { await renderFrame(Ring, k, snap); } finally { perf.disable(); }
    assert.equal(snap.svg, full.frames[k], `frame ${k}`);
    if (k > 30) assert.ok((perf.counters.get('frames skipped') ?? 0) > 0, `frame ${k}: the seek skipped frames`);
  }
});

test('syncs are free of motion discontinuities', async () => {
  const sink = new MotionSink();
  await new Ring(sink).run();
  assert.deepEqual(analyzeMotion(sink).map((e) => `${e.t}s ${e.kind} [${e.step}] ${e.what} ${e.detail}`), []);
});

test('the fidelity helper: the picture at every step is what the traced state renders', async () => {
  const n = await assertViewFollowsState(Ring, (s) => (s as Ring).readout);
  assert.equal(n, 7);
  // A wrong builder fails
  const wrong = (st: SceneState) => readoutOf({ ...st, head: (st.head as number) + 1 });
  await assert.rejects(assertViewFollowsState(Ring, (s) => (s as Ring).readout, wrong), /^Error: assertViewFollowsState\(\): .*step "show".*the view shows \["len 0  head 0"\]/);
  // So does a scene that changes state and forgets to sync
  class Forgetful extends Ring { static override skipSync = true; }
  await assert.rejects(assertViewFollowsState(Forgetful, (s) => (s as Ring).readout), /step "push-a"/);
  // viewMismatch, the pure form, on one state
  const st = { len: 3, head: 1 };
  const v = view(held(st), readoutOf);
  assert.equal(viewMismatch(v, st), null);
  assert.match(viewMismatch(v, { len: 4, head: 1 })!, /the view shows \["len 3  head 1"\]/);
});

test('assertViewFollowsState redraws from authored inputs when helpers record extra model evidence and a picture', async () => {
  const showKeys = (model: SceneState, shown: SceneState) => new Text([model, shown].map(input => Object.keys(input).sort().join(', ')).join(' / '));
  class Authored extends Scene {
    override state = { value: 5 };
    override shown = { mode: 'guided' };
    readout = view(this, showKeys);
    override async construct() {
      stage(this, { heading: false });
      this.addJson(() => ({ traceOnly: 99 }));
      this.add(this.readout);
      await this.step('one');
      assert.ok(Object.hasOwn(this.derivedJson(), 'picture'));
      assert.ok(!Object.hasOwn(this.stateJson(), 'traceOnly'));
      assert.equal(this.derivedJson().traceOnly, 99);
      assert.deepEqual(this.readout.texts, ['value / mode']);
    }
  }
  const pick = (s: Scene) => (s as Authored).readout;
  assert.equal(await assertViewFollowsState(Authored, pick), 1);
  assert.equal(await assertViewFollowsState(Authored, pick, showKeys), 1);
});

test('match: index morphs by position (a DecimalNumber counts), shapes and keys pair parts', () => {
  const st = { n: 0 };
  const v = view(held(st), () => new DecimalNumber(st.n, { anchor: 'start' }), { place: 'left' });
  st.n = 10;
  const sync = syncOf(v, { match: 'index' });
  beginAnimation(sync);
  interpolateAnimation(sync, 0.5);
  assert.equal(v.current.text, '5', 'the value blends');
  finishAnimation(sync);
  assert.equal(v.current.text, '10');
  assert.equal(v.current.value, 10);
  assert.equal(sync.summary(), null);

  // Shapes: the circle that stays pairs with itself, the square fades, a new one grows
  let kids = 2;
  const g = view(held(), () => new Group(new Circle({ radius: 0.5 }), ...Array.from({ length: kids - 1 }, (_, i) => new Rectangle({ width: 0.4, height: 0.4 }).shift([i + 1, 0]))));
  const before = g.current;
  kids = 3;
  const sh = syncOf(g, { match: 'shapes' });
  beginAnimation(sh); finishAnimation(sh);
  assert.deepEqual(sh.summary(), { matched: 2, morphed: 0, removed: 0, added: 1 });
  assert.notEqual(g.current, before);
  assert.equal(g.current.children.length, 3);
  // By index
  const ix = syncOf(g, { match: 'index' });
  kids = 2;
  beginAnimation(ix); finishAnimation(ix);
  assert.equal(ix.summary(), null);
  assert.equal(g.current.children.length, 2);

  // Your own key
  const fills = ['#ff0000', '#00ff00'];
  const k = view(held(), () => new Group(...fills.map((f, i) => new Rectangle({ width: 0.4, height: 0.4, fill: f, fillOpacity: 1 }).shift([i, 0]))));
  fills.reverse();
  const ks = syncOf(k, { match: (p) => p.style.fill });
  beginAnimation(ks); finishAnimation(ks);
  assert.deepEqual(ks.summary(), { matched: 2, morphed: 0, removed: 0, added: 0 });
});

test('sync() matches by key, staged, and refuses pictures that carry no keys', () => {
  let n = 1;
  const keyedView = view(held(), () => new Group(...Array.from({ length: n }, (_, i) => { const sq = new Rectangle({ width: 0.4, height: 0.4 }).shift([i, 0]); keyed(sq, `cell-${i}`); return sq; })));
  n = 2;
  const sync = syncOf(keyedView);
  assert.equal(sync.match, 'key');
  assert.equal(sync.staged, true);
  beginAnimation(sync); finishAnimation(sync);
  assert.deepEqual(sync.summary(), { matched: 1, morphed: 0, removed: 0, added: 1 });
  assert.equal(syncOf(keyedView, { match: 'text' }).staged, true, 'staged is the default for every match');

  const plain = view(held(), () => new Group(...Array.from({ length: n }, (_, i) => new Rectangle({ width: 0.4, height: 0.4 }).shift([i, 0]))));
  n = 3;
  assert.throws(() => beginAnimation(syncOf(plain)), /carry no keys below their roots/);
});

test('a sync adopts new addresses, clips and emphasis even when every point and glyph stays put', async () => {
  const sink = new StringSink();
  class Badges extends Scene {
    override async construct() {
      let name = 'old', clipped = false, mark: string | null = null;
      const v = view(this, () => {
        const badge = keyed(emphasised(new Rectangle({ fillOpacity: 1 }), mark), name);
        if (clipped) badge.clipBox = [-1, -1, 0, 1];
        return new Group(badge);
      });
      this.add(v);
      await this.step('change');
      const original = v.current;
      await v.sync();
      assert.equal(v.current, original, 'identical output retains its current child');
      name = 'new';
      await v.sync();
      assert.equal(this.find('old'), undefined);
      assert.equal(this.find('new'), v.current.children[0]);
      clipped = true;
      await v.sync();
      assert.match(sink.frames.at(-1)!, /<clipPath\b/, 'the last emitted frame shows the adopted clip');
      mark = 'ready';
      await v.sync();
      assert.equal(emphasisOf(this).get(this.find('new')!), 'ready');
      mark = null;
      await v.sync();
      assert.equal(emphasisOf(this).size, 0);
      clipped = false;
      const first = sink.frames.length;
      await v.sync({ rateFunc: t => 4 * t * (1 - t), runTime: 1 });
      assert.doesNotMatch(sink.frames[first + 14]!, /<clipPath\b/, 'an easing curve can visit the new clip');
      assert.match(sink.frames.at(-1)!, /<clipPath\b/, 'and restore the original clip before the final frame');
    }
  }
  await new Badges(sink).run();
});

test('a no-motion sync can return a described card to its own built-in description', async () => {
  const scene = new Scene(new StringSink()), s = stage(scene);
  let custom = true;
  const v = view(scene, () => {
    const panel = card(s.drawing, [['status', 'ready']]);
    return custom ? described(panel, () => ({ what: 'Server', parts: [] })) : panel;
  });
  scene.add(v);
  assert.deepEqual(partsSeen(v).seen.map(d => d.what), ['Server']);
  custom = false;
  await scene.play(v.sync());
  assert.deepEqual(partsSeen(v).seen, [v.current.describe()]);
});

test('a no-motion sync uses the meter’s copyData hook on its retained child, including on a return', async () => {
  const readings = new WeakMap<Mobject, number>();
  class Meter extends Rectangle {
    constructor(reading: number) { super(); readings.set(this, reading); }
    get reading(): number { return readings.get(this)!; }
    protected override copyData(from: Mobject): void {
      assert.ok(from instanceof Meter, 'copyData receives a meter');
      super.copyData(from);
      readings.set(this, from.reading);
    }
  }
  const frames: number[] = [];
  class MeterScene extends Scene { override state = { reading: 1 }; }
  const scene = new MeterScene({ async frame(s) { frames.push((s.find('meter') as Meter).reading); } }, { fps: 2 });
  const v = view(scene, ({ reading }) => new Group(keyed(described(new Meter(reading),
    m => ({ what: 'Meter', parts: [{ name: String(m.reading) }] })), 'meter')));
  scene.add(v);
  const retained = v.current.find('meter') as Meter;
  assert.equal(retained.copy().reading, 1);
  scene.state.reading = 2;
  await scene.play(v.sync({ runTime: 1 }));
  assert.equal(v.current.find('meter'), retained);
  assert.deepEqual(frames.slice(-2), [1, 2]);
  assert.deepEqual(partsSeen(v).seen, [{ what: 'Meter', parts: [{ name: '2' }] }]);
  assert.equal(retained.copy().reading, 2);
  scene.state.reading = 3;
  await scene.play(v.sync({ rateFunc: t => 4 * t * (1 - t), runTime: 1 }));
  assert.deepEqual(frames.slice(-2), [3, 2]);
  assert.equal(v.current.find('meter'), retained);
  assert.equal(retained.reading, 2);

  // A same-class root can take a differently shaped family. A foreign root supplies
  // its geometry without being passed to a hook that expects this class's data.
  retained.become(new Meter(4).add(new Rectangle()));
  assert.equal(retained.reading, 4);
  retained.become(new Rectangle({ width: 3 }));
  assert.equal(retained.width(), 3);
});

test('placement: a moved and scaled View stays moved and scaled; place: false leaves it to draw()', () => {
  const st = { s: 'ab' };
  const v = view(held(st), () => new Text(st.s, { fontSize: 0.4 }), { place: 'right' });
  v.scale(0.5).moveTo([3, -2]);
  const right = v.current[advanceBox][2]!, h = v.current.height();
  st.s = 'abcdef';
  const s = syncOf(v, { match: 'text' }); beginAnimation(s); finishAnimation(s);
  assert.ok(Math.abs(v.current[advanceBox][2]! - right) < 1e-5, 'right edge held');
  assert.ok(Math.abs(v.current.height() - h) < 1e-5, 'half size held');
  assert.equal(v.current.text, 'abcdef');

  const free = view(held(st), () => new Text(st.s).moveTo([1, 1]), { place: false });
  free.shift([5, 0]);
  st.s = 'x';
  free.rebuild();
  assert.ok(Math.abs(free.current.center()[0] - 1) < 1e-5, 'build() decides');

  // A picture build() hands back twice cannot morph into itself
  const fixed = new Text('same');
  const bad = view(held(), () => fixed);
  assert.throws(() => beginAnimation(syncOf(bad)), /draw a new one each time/);
});

test('a card view of the scene\'s state keeps its labels put as values change', async () => {
  class Counter extends Scene {
    override state = { tokens: 10, responses: [] as number[] };
    rv?: View<Card>;
    s?: Stage;
    override async construct(): Promise<void> {
        const text = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
      const s = (this.s = stage(this, { style: 'github-dark', heading: false }));
      const rv = (this.rv = view(this, (st) => card(s.drawing, (['tokens', 'responses'] as const).map((k) => [k, text(st[k])] as const), { at: [-3, 1], width: 4, panel: false, key: 'readout' }), { place: false }));
      await this.step('show');
      await this.play(new FadeIn(rv));
      for (const [i, code] of [200, 200, 429].entries()) {
        await this.step(`req-${i}`);
        (this.state.responses as number[]).push(code);
        this.state.tokens = Math.max(0, 1 - i);
        await this.play(rv.sync(), { runTime: 0.5 });
      }
    }
  }
  const s = await new Counter(new StringSink()).run();
  assert.deepEqual(s.rv!.texts, ['tokens', '0', 'responses', '[200,200,429]']);
  const first = card(s.s!.drawing, [['tokens', '10'], ['responses', '[]']], { at: [-3, 1], width: 4, panel: false });
  for (const key of ['tokens', 'responses'])
    assert.ok(Math.abs(s.rv!.current.labels.get(key)![advanceBox][0]! - first.labels.get(key)![advanceBox][0]!) < 1e-5, 'label left edge held');
  assert.equal(await assertViewFollowsState(Counter, (sc) => (sc as Counter).rv), 4);
  const sink = new MotionSink();
  await new Counter(sink).run();
  assert.deepEqual(analyzeMotion(sink).map((e) => `${e.t}s ${e.kind} [${e.step}] ${e.what}`), []);
});

test('a returning sync preserves inherited scale for the next rebuild or sync', () => {
  for (const next of ['rebuild', 'sync'] as const) {
    let side = 1;
    const v = view(held(), () => new Rectangle({ width: side, height: side }));
    v.scale(2);
    const original = v.current;
    side = 3;
    const back = syncOf(v, { match: 'index', rateFunc: () => 0 });
    beginAnimation(back); interpolateAnimation(back, 0); finishAnimation(back);
    assert.equal(v.current, original, 'a returning rate keeps the original picture');
    assert.equal(v.current.width(), 2);
    assert.equal(v.current.height(), 2);
    side = 4;
    if (next === 'rebuild') v.rebuild();
    else {
      const sync = syncOf(v, { match: 'index' });
      beginAnimation(sync); interpolateAnimation(sync, 1); finishAnimation(sync);
    }
    assert.equal(v.current.width(), 8, `${next} inherits the original scale`);
    assert.equal(v.current.height(), 8, `${next} inherits the original scale`);
  }
});

test('rayner check names a view whose picture lags the state at the end of a step', async () => {
  const { ViewSink, FanSink } = await import('../tools/lib/explain-check.ts');
  const { NullSink } = await import('../src/timeline.ts');
  const lagging = (sync: boolean) => class extends Scene {
    override state = { n: 1 };
    override async construct() {
      const readout = view(this, (st) => new Text(`n ${st.n}`), { place: false });
      this.add(readout);
      await this.step('one');
      this.state = { n: 2 };
      if (sync) await this.play(readout.sync({ match: 'text', runTime: 0.2 }));
      await this.step('two');
    }
  };
  for (const sync of [false, true]) {
    const views = new ViewSink();
    await new (lagging(sync))(new FanSink([new NullSink(), views])).run();
    if (sync) assert.deepEqual(views.problems, []);
    else assert.match(views.problems[0]!, /^step "one": a view: the view shows \["n 1"\], the state \{"n":2\} draws \["n 2"\]/);
    assert.ok(views.checked >= 2);
  }
});

test('rayner check names a view whose words match its state but whose marks do not', async () => {
  const { ViewSink, FanSink } = await import('../tools/lib/explain-check.ts');
  const { Group, Rectangle } = await import('../src/index.ts'); const { NullSink } = await import('../src/timeline.ts');
  // A label and a bar under row `lit`: moving the bar by hand, outside the state, leaves the words alone.
  const marked = (byHand: boolean) => class extends Scene {
    override state = { lit: 0 };
    override async construct() {
      const card = view(this, (st) => new Group(new Text('rows'), new Rectangle({ width: 2, height: 0.4 }).shift([0, -0.5 * st.lit])), { place: false });
      this.add(card);
      await this.step('one');
      if (byHand) card.current.children[1]!.shift([0, -0.5]);
      else { this.state = { lit: 1 }; await this.play(card.sync({ match: 'text', runTime: 0.2 })); }
    }
  };
  for (const byHand of [false, true]) {
    const views = new ViewSink();
    await new (marked(byHand))(new FanSink([new NullSink(), views])).run();
    if (byHand) assert.match(views.problems[0]!, /^step "one": a view: the view's part \d+ is \["Rectangle"/);
    else assert.deepEqual(views.problems, []);
  }
});

test('view checking accepts state-dependent paths and clips, fresh identities and inherited placement without changing ownership', async () => {
  const { ViewSink, FanSink } = await import('../tools/lib/explain-check.ts');
  const { Polygon } = await import('../src/index.ts');
  const { NullSink } = await import('../src/timeline.ts');
  for (const kind of ['path', 'clip'] as const) {
    const checks = new ViewSink();
    let checkedView: View | undefined;
    const example = new (class extends Scene {
      override state = { flag: true };
      override async construct() {
        await this.step('one');
        const v = view(this, (state) => {
          const p = new Polygon(kind === 'path' && state.flag ? [[-1,-1],[1,-1],[-1,1]] : [[-1,-1],[1,-1],[1,1],[-1,1]], { fill: '#123456' });
          if (kind === 'clip') p.clipBox = state.flag ? [-1,-1,0,1] : [-1,-1,1,1];
          return p;
        });
        checkedView = v;
        v.scale(0.7).shift([1.2,0.3]);
        const parent = new Group(v);
        parent.clipBox = [-3,-3,3,3];
        this.add(parent);
      }
    })(new FanSink([new NullSink(), checks]));
    await example.run();
    assert.equal(checks.checked, 1);
    assert.deepEqual([...checks.problems, ...checks.ignoringProblems()], [], kind);
    assert.equal(checkedView!.current.parent, checkedView, 'comparison must not reparent either drawing');
    assert.equal(checkedView!.parent, example.mobjects[0]);
  }
});

test('having narrows a state to the shapes that hold its keys and throws on a state of another shape, so check sees the draw read it', async () => {
  type Chaptered = { chapter: 'year'; longitude: number } | { chapter: 'look'; pitch: number };
  class Chapters extends Scene {
    override state: Chaptered = { chapter: 'year', longitude: 10 };
    override shown: { lit?: string } = {};

    year!: View<Text, Chaptered, { lit?: string }>;
    override async construct() {
      this.year = view(this, (st, sh) => new Text(`${having(st, 'longitude').longitude} ${sh.lit ?? ''}`));
      this.add(this.year);
    }
  }
  const scene = new Chapters(new StringSink());
  await scene.run();
  assert.equal(scene.year.texts[0], '10 ');
  // A state of the other shape, as check draws one from another step: the draw throws, naming the key.
  assert.throws(() => scene.year.draw({ chapter: 'look', pitch: 3 }, {}), /reads a state with longitude; this one has chapter, pitch/);
  // An optional part, made present: several keys at once, and what is shown alike.
  const shown: { flow?: { walked: string[] }; lit?: string } = { flow: { walked: ['a'] } };
  assert.deepEqual(having(shown, 'flow').flow.walked, ['a']);
  assert.throws(() => having(shown, 'flow', 'lit'), /reads a state with lit/);
});

test('having requires defined own fields and never reads inherited values', () => {
  const state = { constructor: 0, toString: false, ['__proto__']: null, missing: undefined };
  assert.equal(having(state, 'constructor', 'toString', '__proto__'), state);
  assert.throws(() => having(state, 'missing', 'absent'), /reads a state with missing, absent;/);
  assert.throws(() => having({}, 'constructor', 'toString', '__proto__'), /reads a state with constructor, toString, __proto__;/);
  const inherited = Object.create({ get pitch() { throw new Error('read the prototype'); } });
  assert.throws(() => having(inherited, 'pitch'), /reads a state with pitch;/);
});

test('a view measures a fresh picture without changing itself, and records its fit only once it takes the picture', async () => {
  const { thereAndBack } = await import('../extras/index.ts');
  const { NullSink } = await import('../src/timeline.ts');
  const scene = Object.assign(new Scene(new NullSink()), { state: { w: 1 } });
  const v = view(scene, (st: { w: number }) => new Rectangle({ width: st.w, height: st.w }));
  scene.add(v);
  v.scale(2);
  // Its fit, seen from outside: the picture on screen, and the size it would place a probe state at.
  const fit = () => [v.current.width(), v.current.height(), v.placed({ w: 5 }).width()].map((x) => x.toFixed(6)).join(' ');
  const before = fit();
  assert.equal(before, [2, 2, 10].map((x) => x.toFixed(6)).join(' '));
  scene.state = { w: 3 };
  // Measured for a transition's target: placed at the view's scale, and the view unchanged.
  const placed = v.placed(scene.state);
  assert.ok(Math.abs(placed.height() - 6) < 1e-6 && Math.abs(placed.width() - 6) < 1e-6);
  assert.equal(fit(), before, 'placed() only measures');
  // A sync whose rate function comes back keeps the picture on screen, and its fit.
  await scene.play(v.sync({ match: 'index', rateFunc: thereAndBack }));
  assert.equal(fit(), before, 'a sync that lands back records nothing');
  // Taken, the picture's fit is recorded: its built size, and the scale it was given.
  await scene.play(v.sync({ match: 'index' }));
  assert.equal(fit(), [6, 6, 10].map((x) => x.toFixed(6)).join(' '), 'the picture taken, at the scale the view was given');
  scene.state = { w: 2 };
  v.rebuild();
  assert.ok(Math.abs(v.current.width() - 4) < 1e-6, 'a rebuild keeps the scale the view was given');
});

test('a play\'s lagRatio has nothing to stagger in a tween, which draws one sampled state at every frame', async () => {
  const frames = async (opts: { lagRatio?: number }) => {
    const sink = new StringSink();
    class Slide extends Scene {
      override state = { x: 0 };

      override async construct() {
        const v = view(this, (s: { x: number }) => new Group(keyed(new Rectangle().moveTo([s.x, 0]), 'a'), keyed(new Rectangle().moveTo([s.x, 2]), 'b')), { place: false });
        this.add(v);
        await this.play(v.tween((t) => ({ x: 4 * t })), opts);
      }
    }
    await new Slide(sink).run();
    return sink.frames;
  };
  const plain = await frames({});
  assert.ok(plain.length > 20);
  assert.deepEqual(await frames({ lagRatio: 1 }), plain);
});

test('fade-only sync preserves geometry and child opacity while replacing an unkeyed picture', () => {
  const scene = new (class extends Scene { override state = {changed: false}; })(new StringSink());
  const v = view(scene, st => new Group(new Rectangle({width: st.changed ? 3 : 2, height: 1, opacity: 0.4})), {place: false});
  scene.add(v);
  const old = v.current, box = old.box();
  scene.state.changed = true;
  const sync = new ViewSync(v, {how: 'fade'});
  beginAnimation(sync);
  interpolateAnimation(sync, 0.25);
  assert.deepEqual(old.box(), box, 'fading does not shrink the picture');
  assert.equal(old.children[0]!.style.opacity, 0.2, 'the half-faded child keeps its relative dimming');
  interpolateAnimation(sync, 0.5);
  assert.ok(v.children.every(m => m.style.opacity === 0), 'the pictures do not overlap at the handoff');
  finishAnimation(sync);
  assert.equal(v.children.length, 1);
  assert.equal(v.current.width(), 3);
  assert.equal(v.current.children[0]!.style.opacity, 0.4);
});

test('a plain view sync replaces changed keyed words as whole words with staged fades', () => {
  const scene = new (class extends Scene { override state = {word: 'before'}; })(new StringSink());
  const picture = view(scene, st => keyed(new Group(keyed(new Text(st.word), 'word')), 'readout'));
  scene.add(picture);
  scene.state.word = 'after';
  const sync = new ViewSync(picture);
  beginAnimation(sync);
  const inner = sync.inner as Transform;
  assert.equal(inner[matchRows].moves.length, 0);
  assert.ok(inner[matchRows].fadesOut.length > 0);
  assert.ok(inner[matchRows].fadesIn.length > 0);
  interpolateAnimation(sync, 0.5);
  assert.ok(inner[matchRows].fadesOut.every(r => r.sub.style.opacity === 0));
  assert.ok(inner[matchRows].fadesIn.every(r => r.sub.style.opacity === 0));
  finishAnimation(sync);
  assert.deepEqual(picture.texts, ['after']);
});

test('stage views draw in stage coordinates unless the author fixes an anchor', async () => {
  const scene = new (class extends Scene {
    override state = { x: 1 };
    override shown = { y: -2 };
    override async construct() {
      const s = stage(this, { style: 'github-light', direction: 'rtl' });
      const free = await s.present({ add: (state, drawing, shown) => {
        assert.equal(drawing.look.ink, s.look.ink);
        assert.equal(drawing.direction, 'rtl');
        return new Text(String(state.x)).moveTo([state.x, shown.y]);
      } });
      const held = view(this, st => new Text(String(st.x)).moveTo([st.x, 0]), { place: 'center' });
      this.state.x = 3;
      this.shown.y = -1;
      free.rebuild();
      held.rebuild();
      assert.equal(free.current.text, '3');
      assert.equal(held.current.text, '3');
      assert.ok(Math.abs(free.current.center()[0] - 3) < 1e-6);
      assert.ok(Math.abs(free.current.center()[1] + 1) < 1e-6);
      assert.ok(Math.abs(held.current.center()[0] - 1) < 1e-6);
    }
  })(new StringSink());
  await scene.run();
});
