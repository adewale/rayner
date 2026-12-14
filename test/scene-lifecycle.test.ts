// The scene's and an animation's lifecycles as data (src/scene.ts, src/animation.ts): an animation's
// phase (idle, begun, finished), the scene's phase (one play, wait or step at a time), each step's
// exact hold and rest frames, the step-end hook, step metadata as a function of the step before,
// and the timeline's preconditions (fps, run times, lag ratios, waits, steps that draw a frame).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Circle, Rectangle, FadeIn, FadeOut, Create, AnimationGroup, Succession, Transform, DecimalNumber, Text, Group, Mobject, Line, Dot } from '../src/index.ts';
import { Frame } from '../src/frame.ts';
import type { ScheduledAnimation, Sink } from '../src/index.ts';
import { publicClasses, MOBJECTS, USES, ANIMATIONS, SINKS, MADE_NOT_EXTENDED } from './lib/public-classes.ts';
import type { ClassKind } from './lib/public-classes.ts';
import { linear } from '../src/rate.ts';
import { thereAndBack } from '../extras/index.ts';
import { NullSink, renderFrame } from '../src/timeline.ts';
import { renderElements } from '../src/svg.ts';
import { StopScene } from '../src/scene.ts';
import { SnapshotSink } from '../src/svg.ts';
import { traceScene } from '../src/testing.ts';
import type { Step } from '../src/index.ts';
import { MadeAtTurn, animationName, whenReady, playScene, beginAnimation, interpolateAnimation, finishAnimation } from '../src/animation.ts';
import { loadFonts } from '../explain/testing.ts';
import { setDrawn, stopAt, keepOnTop, drawFrame, beginAnimations as beginInScene } from '../src/scene.ts';

await loadFonts();

// ---- the animation's phase ------------------------------------------------

class Boom extends FadeIn { protected override doBegin(): void { throw new Error('boom'); } }

test('an animation listed twice in one play is refused before anything begins (the double begin that left a circle invisible)', async () => {
  const scene = new Scene(new NullSink());
  const circle = new Circle({ radius: 1 }), other = new Rectangle();
  const f = new FadeIn(circle);
  await assert.rejects(scene.play(new AnimationGroup([f, new FadeIn(other)]), f), /^Error: this\.play\(\): a FadeIn is listed twice/);
  assert.equal(f.phase, 'idle', 'nothing began');
  // Listed twice inside one Succession too.
  const g = new FadeIn(new Circle());
  await assert.rejects(scene.play(new Succession([g, g])), /listed twice in one play/);
  // Played alone, the same FadeIn draws the circle.
  await scene.play(f);
  assert.equal(circle.style.opacity, 1);
  assert.equal(f.phase, 'finished');
});

/** An Error whose message starts with the call `api` names and names `value`. */
const refusal = (api: string, value: string) => (e: unknown) => e instanceof Error && e.message.startsWith(`${api}: `) && e.message.includes(value);

test('an animation begins once at a time, and interpolates and finishes only once begun; a finished one may play again', () => {
  const a = new FadeIn(new Circle());
  assert.equal(a.phase, 'idle');
  assert.throws(() => interpolateAnimation(a, 0.5), refusal('this.play()', 'a FadeIn'));
  assert.throws(() => finishAnimation(a), refusal('this.play()', 'a FadeIn'));
  beginAnimation(a);
  assert.equal(a.phase, 'begun');
  assert.throws(() => beginAnimation(a), refusal('this.play()', 'a FadeIn'));
  interpolateAnimation(a, 0.5);
  finishAnimation(a);
  assert.equal(a.phase, 'finished');
  assert.throws(() => finishAnimation(a), /has already finished/);
  assert.throws(() => interpolateAnimation(a, 0.2), /has finished/);
  beginAnimation(a);
  finishAnimation(a);
  assert.equal(a.phase, 'finished', 'replayed');
});

test('a begin that throws leaves the animation idle, to begin again', () => {
  let fail = true;
  class Flaky extends FadeIn {
    protected override doBegin(): void {
      if (fail) throw new Error('flaky');
      super.doBegin();
    }
  }
  const a = new Flaky(new Circle());
  assert.throws(() => beginAnimation(a), /flaky/);
  assert.equal(a.phase, 'idle');
  fail = false;
  beginAnimation(a);
  assert.equal(a.phase, 'begun');
});

test('a hook written in any form is called inside the phase: as a method or as a class field', () => {
  class FieldHook extends FadeIn {
    begun = 0;
    protected override doBegin = (): void => { this.begun++; super.doBegin(); };
  }
  const a = new FieldHook(new Circle());
  assert.throws(() => interpolateAnimation(a, 0.5), refusal('this.play()', 'a FieldHook'));
  beginAnimation(a);
  assert.equal(a.phase, 'begun');
  interpolateAnimation(a, 0.5);
  finishAnimation(a);
  assert.deepEqual([a.phase, a.begun], ['finished', 1]);
});

// ---- what an author may name on a subclass ----------------------------------

/**
 * Every name an engine member of `instance` has that is not in `surface`: each string-named member on
 * the instance and its prototype chain, and the name each symbol-keyed member is described by
 * (`families`, `cleanUp`, `sceneColors`), which an author could write as a string.
 */
function engineNames(instance: object, surface: ReadonlySet<string>): string[] {
  const names = new Set<string>();
  for (let o: object | null = instance; o && o !== Object.prototype; o = Object.getPrototypeOf(o))
    for (const k of Reflect.ownKeys(o)) {
      const name = typeof k === 'symbol' ? k.description : k;
      if (name && name !== 'constructor' && !surface.has(name)) names.add(name);
    }
  return [...names].sort();
}

type Ctor = abstract new (...args: any[]) => object;
/** `Base`, extended by a subclass that writes each of `names` as a field (set in its constructor) or as a method. */
function shadow<C extends Ctor>(Base: C, names: readonly string[], as: 'field' | 'method' | 'none'): C {
  if (as === 'none') return Base;
  abstract class Shadowed extends Base {
    constructor(...args: any[]) {
      super(...args);
      if (as === 'field') for (const n of names) Object.defineProperty(this, n, { value: `the author's ${n}`, writable: true, enumerable: true, configurable: true });
    }
  }
  if (as === 'method') for (const n of names) Object.defineProperty(Shadowed.prototype, n, { value: () => `the author's ${n}`, writable: true, configurable: true });
  Object.defineProperty(Shadowed, 'name', { value: Base.name });
  return Shadowed as unknown as C;
}

/** Each frame as the renderer's records, its ids numbered by first appearance, with the camera's box. */
function recorder(): { sink: Sink; frames: string[] } {
  const ids = new Map<number, number>(), frames: string[] = [];
  const sink = { frame: async (scene: Scene) => {
    frames.push(JSON.stringify([scene.frame.box(), renderElements(scene, { relative: false }).map((r) => ({ ...r, id: ids.get(r.id) ?? ids.set(r.id, ids.size).get(r.id) }))]));
  } };
  return { sink, frames };
}

/** A run that plays, copies, saves and restores `make()`'s mobject, using it and its copy (see USES); a Frame as the camera. */
function mobjectStory(make: () => Mobject, use?: (m: Mobject) => void) {
  return class extends Scene {
    override async construct() {
      await this.step('enter');
      const m = make();
      if (m instanceof Frame) {
        const box = new Rectangle({ width: 3 }).shift([2, 1]);
        this.add(box);
        this.frame = m;
        await this.play(m.animate.scale(0.5).shift([1, 0]), { runTime: 0.3 });
        await this.play(m.animate.fit(box), { runTime: 0.3 });
        return;
      }
      use?.(m);
      await this.play(new FadeIn(m), { runTime: 0.3 });
      await this.step('move');
      await this.play(m.animate.shift([1, 0.5]).scale(0.8), { runTime: 0.3 });
      m.saveState();
      const copy = m.copy().rotate(0.5).shift([-2, 0]);
      use?.(copy);
      await this.play(new Transform(m, copy), { runTime: 0.3 });
      m.restore();
      await this.step('leave');
      await this.play(new FadeOut(m), { runTime: 0.3 });
    }
  };
}

/** A run that plays `make()`'s animation. */
function animationStory(make: () => ScheduledAnimation) {
  return class extends Scene {
    override async construct() {
      await this.step('play');
      await this.play(make(), { runTime: 0.6 });
      await this.wait(0.1);
    }
  };
}

/** A run with steps, a caption, an invariant, an updater and plays: what a scene and a sink are played with. */
const sceneStory = (Base: typeof Scene) => class extends Base {
  override async construct() {
    const box = new Rectangle();
    this.addInvariant('the box is on stage', (s) => s.mobjects.includes(box) || 'the box left');
    this.add(box);
    await this.step('one', { caption: 'A box.' });
    await this.play(box.animate.shift([1, 0]), { runTime: 0.3 });
    await this.step('two');
    const dot = new Dot().addUpdater((d, dt) => d.shift([dt, 0]));
    this.add(dot);
    await this.play(new FadeIn(new Circle().shift([-2, 0])), new Create(new Line([0, 2], [2, 2])), { runTime: 0.3 });
    this.state = { dot: dot.center()[0] };
  }
};

/** What a run of each claimed class shows: its trace and frames for a scene, a mobject or an animation; what a sink made of it. */
async function play(kind: 'scene' | 'mobject' | 'animation' | 'sink', name: string, C: Ctor): Promise<{ shown: string; instance: object }> {
  const { sink, frames } = recorder();
  let instance!: object;
  const keep = <T extends object>(x: T): T => (instance ??= x) as T;
  if (kind === 'sink') {
    const { make, read } = SINKS[name]!;
    const made = keep(make(C));
    const scene = new (sceneStory(Scene))(made);
    await scene.run();
    return { shown: JSON.stringify([scene.frameCount, scene.steps, read(made)]), instance };
  }
  const Story = kind === 'scene' ? sceneStory(C as typeof Scene)
    : kind === 'mobject' ? mobjectStory(() => keep(MOBJECTS[name]!(C)), USES[name])
    : animationStory(() => keep(ANIMATIONS[name]!(C)));
  const scene = new Story(sink);
  if (kind === 'scene') keep(scene);
  await scene.run();
  return { shown: JSON.stringify([await traceScene(Story), frames]), instance };
}

test('a member an author writes on a subclass of Scene, or of a mobject, animation or sink class an entry point exports, as a field or a method, under any name the engine\'s own members have, changes nothing in a run', async () => {
  const classes = await publicClasses();
  // Every exported class is claimed or named as made, not extended; each claimed one is built here, by
  // its exported name: a class added or renamed fails until it is.
  assert.deepEqual(classes.filter((c) => !c.kind).map((c) => c.name).sort(), [...MADE_NOT_EXTENDED].sort());
  const built = (kind: ClassKind | undefined) => kind === 'mobject' ? MOBJECTS : kind === 'animation' ? ANIMATIONS : kind === 'sink' ? SINKS : { Scene: true };
  assert.deepEqual(classes.filter((c) => c.kind && !(c.name in built(c.kind))).map((c) => c.name), [], 'give each exported class a way to build it');
  for (const table of [MOBJECTS, ANIMATIONS, SINKS]) assert.deepEqual(Object.keys(table).filter((n) => !classes.some((c) => c.kind && c.name === n)), [], 'every class built here is exported');
  assert.ok(classes.filter((c) => c.kind).length > 35);

  const changed: string[] = [];
  for (const { name, kind, C, surface } of classes) {
    if (!kind) continue;
    const base = await play(kind, name, C);
    const names = engineNames(base.instance, surface);
    for (const as of ['field', 'method'] as const) {
      if ((await play(kind, name, shadow(C, names, as))).shown === base.shown) continue;
      // Name the members that change it, one at a time.
      for (const n of names) if ((await play(kind, name, shadow(C, [n], as))).shown !== base.shown) changed.push(`${name}.${n} (as a ${as})`);
    }
  }
  assert.deepEqual(changed, [], 'these names, written on a subclass, change its run');
});

test('the names a subclass is checked with reach the engine\'s symbol-keyed state, and leave out the published members', async () => {
  const classes = await publicClasses(), surface = (name: string) => classes.find((c) => c.name === name)!.surface;
  const textNames = engineNames((await play('mobject', 'Text', Text)).instance, surface('Text'));
  assert.ok(['sceneColors', 'run', 'frameBox', 'mergeLeaves'].every((n) => textNames.includes(n)), textNames.join(', '));
  assert.ok(surface('Scene').has('play') && surface('Text').has('setText') && surface('Animation').has('doBegin'), 'public and protected members are the author\'s');
  assert.ok(surface('TransformDiff').has('doInterpolate'), 'an override keeps the protected hook inherited from Transform');
  assert.ok(!surface('Scene').has('sink') && !surface('Text').has('run'), 'engine state is not');
});

test('a failed play lands what it began without calling an author\'s own land(), and reports the failure', async () => {
  let called = 0;
  class Lands extends FadeIn { land(): void { called++; throw new Error('my land threw'); } }
  const scene = new Scene(new NullSink());
  const c = new Circle();
  const lands = new Lands(c);
  await assert.rejects(scene.play(lands, new Boom(new Circle())), /^Error: boom$/);
  assert.deepEqual([lands.phase, c.style.opacity, called], ['finished', 1, 0], 'it landed where its play would have');
});

test('a group whose member throws as it begins lands the members it began, and can begin again', async () => {
  let fail = true;
  class Flaky extends FadeIn {
    protected override doBegin(): void {
      if (fail) throw new Error('flaky');
      super.doBegin();
    }
  }
  const circle = new Circle();
  const first = new FadeIn(circle), second = new Flaky(new Rectangle());
  const group = new AnimationGroup([first, second]);
  assert.throws(() => beginAnimation(group), /flaky/);
  assert.equal(group.phase, 'idle');
  assert.equal(first.phase, 'finished', 'the member begun first is not left begun');
  assert.equal(circle.style.opacity, 1, 'it landed where its play would have');
  fail = false;
  const scene = new Scene(new NullSink());
  await scene.play(group);
  assert.deepEqual([group.phase, first.phase, second.phase], ['finished', 'finished', 'finished']);
});

test('a play whose animation throws as it begins lands the ones begun before it, which can play again', async () => {
  let fail = true;
  class Flaky extends FadeIn {
    protected override doBegin(): void {
      if (fail) throw new Error('flaky');
      super.doBegin();
    }
  }
  const scene = new Scene(new NullSink());
  const box = new Rectangle();
  scene.add(box);
  const circle = new Circle();
  const shown = new FadeIn(circle), moved = new Transform(box, new Rectangle({ width: 3 })), bad = new Flaky(new Circle());
  await assert.rejects(scene.play(shown, moved, bad), /flaky/);
  assert.deepEqual([shown.phase, moved.phase, bad.phase], ['finished', 'finished', 'idle']);
  assert.equal(circle.style.opacity, 1);
  assert.equal(scene.phase, 'idle');
  assert.equal(scene.frameCount, 0, 'no frame was drawn');
  fail = false;
  await scene.play(new FadeOut(circle), bad);
  assert.equal(bad.phase, 'finished');
  await scene.play(shown);
  assert.equal(shown.phase, 'finished', 'the landed FadeIn plays again');
});

test('a play that fails after it has begun lands everything it began, and begins nothing more: none is left begun', async () => {
  // A Succession member that throws as its turn comes, half way through the play.
  let fail = true;
  class Flaky extends FadeIn {
    protected override doBegin(): void {
      if (fail) throw new Error('flaky at its turn');
      super.doBegin();
    }
  }
  const scene = new Scene(new NullSink());
  const c = new Circle(), r = new Rectangle(), q = new Circle(), later = new FadeIn(new Circle());
  const side = new FadeIn(c, { runTime: 2 }), first = new FadeIn(r), bad = new Flaky(q);
  const sq = new Succession([first, bad, later]);
  await assert.rejects(scene.play(side, sq), /flaky at its turn/);
  assert.deepEqual([side.phase, sq.phase, first.phase, bad.phase, later.phase], ['finished', 'finished', 'finished', 'idle', 'idle'], 'what began landed; what came after never began');
  assert.equal(c.style.opacity, 1, 'landed where its play would have');
  assert.equal(scene.phase, 'idle');
  fail = false;
  await scene.play(side);
  assert.equal(side.phase, 'finished', 'it plays again');
  await scene.play(new Succession([new FadeOut(r), bad, later]));
  assert.deepEqual([bad.phase, later.phase], ['finished', 'finished']);

  // A frame that throws: the sink fails on the fifth frame.
  let frames = 0;
  const failing = new Scene({ frame: async () => { if (++frames === 5) throw new Error('the sink failed'); } });
  const a = new FadeIn(new Circle()), b = new Succession([new FadeIn(new Rectangle()), new FadeIn(new Circle())]);
  await assert.rejects(failing.play(a, b), /the sink failed/);
  assert.deepEqual([a.phase, b.phase], ['finished', 'finished']);
  assert.equal(failing.phase, 'idle');
  await failing.play(a, b);
  assert.deepEqual([a.phase, b.phase], ['finished', 'finished'], 'both play again');

  // A stop is no failure: the scene is stopped for good, and the picture stays as the stopping frame drew it.
  const fading = new Circle();
  const stopped = new Scene({ frame: async (sc) => { if (sc.frameCount === 10) throw new StopScene(); } });
  const stopping = new FadeIn(fading);
  await assert.rejects(stopped.play(stopping), StopScene);
  assert.equal(stopped.phase, 'stopped');
  assert.ok(fading.style.opacity! < 1, 'not landed');
});

/** What is made at its turn, as an action's beat or a machine's transition is: `make` gives it, as `x()`'s part. */
class MadeLater extends MadeAtTurn {
  readonly made: () => ScheduledAnimation[];
  constructor(made: () => ScheduledAnimation[], runTime = 1) { super('x()', 'its part', runTime); this.made = made; }
  protected override make(): ScheduledAnimation[] { return this.made(); }
}

test('what is made at its turn lands what it began when a later one throws as it begins, as a play begins and at a Succession member\'s turn', async () => {
  // As the play begins: the FadeIn made first lands; nothing is left begun, and it can play again.
  const scene = new Scene(new NullSink());
  const c = new Circle();
  let fade!: FadeIn;
  const first = new MadeLater(() => [fade = new FadeIn(c), new Boom(new Rectangle())]);
  await assert.rejects(scene.play(first), /^Error: boom$/);
  assert.deepEqual([first.phase, fade.phase], ['idle', 'finished']);
  assert.equal(c.style.opacity, 1, 'landed where its play would have');
  await scene.play(new FadeOut(c));
  await scene.play(fade);
  assert.equal(fade.phase, 'finished', 'the same instance plays again');
  // At a Succession member's turn, half way through the play.
  const d = new Circle();
  let late!: FadeIn;
  const turn = new MadeLater(() => [late = new FadeIn(d), new Boom(new Rectangle())]);
  const sq = new Succession([new FadeIn(new Circle(), { runTime: 0.5 }), turn]);
  await assert.rejects(scene.play(sq), /^Error: boom$/);
  assert.deepEqual([sq.phase, turn.phase, late.phase], ['finished', 'idle', 'finished'], 'it threw as it began, so it never began');
  assert.equal(d.style.opacity, 1);
  assert.equal(scene.phase, 'idle');
  // The list on its own, begun as a play begins it: the one begun first lands.
  const alone = new FadeIn(new Circle());
  assert.throws(() => beginInScene(scene, [alone, new Boom(new Rectangle())]), /^Error: boom$/);
  assert.equal(alone.phase, 'finished');
});

test('an animation is named in a message with the article its name is read with', () => {
  assert.deepEqual([new FadeIn(new Circle()), new Create(new Circle()), new Succession([])].map(animationName), ['a FadeIn', 'a Create', 'a Succession']);
  class U extends FadeIn {}
  class SVGFade extends FadeIn {}
  class Undo extends FadeIn {}
  assert.deepEqual([new U(new Circle()), new SVGFade(new Circle()), new Undo(new Circle())].map(animationName), ['a U', 'an SVGFade', 'an Undo']);
});

test('what is made at its turn and waits for what it reads is refused outside a play, under the call it belongs to', () => {
  const waiting = new MadeLater(() => [new (class extends FadeIn { override [whenReady]() { return new Promise(() => {}); } })(new Circle())]);
  waiting[playScene] = new Scene(new NullSink());
  assert.throws(() => beginAnimation(waiting), /^Error: x\(\): what begins at its turn waits for what it reads/);
});

test('a Succession driven without a scene runs its members one after another', () => {
  const a = new FadeIn(new Circle(), { runTime: 0.5 }), b = new FadeIn(new Circle(), { runTime: 0.5 });
  const sq = new Succession([a, b]);
  beginAnimation(sq); interpolateAnimation(sq, 0.75); finishAnimation(sq);
  assert.deepEqual([sq.phase, a.phase, b.phase], ['finished', 'finished', 'finished']);
});

test('a Succession finished by its play while a member waits is still begun until that member has finished', async () => {
  // Its last member, of no run time, waits for what it reads as the play finishes.
  let read!: () => void;
  // Asked first as the play begins, which finds nothing to wait for; then at its turn, which waits.
  let asked = 0;
  class Reads extends FadeIn { override [whenReady](): Promise<unknown> | null { return ++asked === 2 ? new Promise<void>((r) => (read = r)) : null; } }
  const scene = new Scene(new NullSink());
  const w = new Reads(new Circle(), { runTime: 0 });
  const sq = new Succession([new FadeIn(new Circle(), { runTime: 0.1 }), w]), group = new AnimationGroup([sq]);
  const played = scene.play(group);
  while (!read) await new Promise((r) => setTimeout(r));
  assert.deepEqual([group.phase, sq.phase, w.phase], ['begun', 'begun', 'idle'], 'its play finished it, and the group around it; its last member has not begun');
  assert.throws(() => beginAnimation(sq), refusal('this.play()', 'a Succession'));
  assert.throws(() => { sq.runTime = 3; }, /^Error: animation\.runTime: a Succession is playing/);
  // Played in a second scene, it is refused under the call made, before that scene touches it.
  const other = new Scene(new NullSink());
  for (const options of [[], [{ runTime: 2 }]] as const)
    await assert.rejects(other.play(sq, ...options), refusal('this.play()', 'a Succession'));
  assert.deepEqual([other.mobjects.length, other.frameCount, sq.runTime], [0, 0, 0.1]);
  read();
  await played;
  assert.deepEqual([group.phase, sq.phase, w.phase], ['finished', 'finished', 'finished']);
});

test('a stop\'s callback that throws still stops the run for good', async () => {
  class Short extends Scene {
    override async construct() {
      await this.step('one');
      await this.play(new FadeIn(new Circle()), { runTime: 0.2 });
      await this.step('two');
      await this.play(new FadeIn(new Circle()), { runTime: 0.2 });
    }
  }
  const scene = new Short(new NullSink());
  stopAt(scene, 'one', () => { throw new Error('the log was refused'); });
  await assert.rejects(scene.run(), /^Error: the log was refused$/);
  assert.equal(scene.phase, 'stopped');
  assert.equal(scene.currentStep?.name, 'one');
  await assert.rejects(scene.play(new FadeIn(new Circle())), StopScene);
});

test('a frame drawn outside the loop raises what is kept on top first: renderFrame past the end, and drawFrame', async () => {
  const top = new Rectangle(), a = new Circle();
  const name = (m: unknown): string => (m === top ? 'top' : m === a ? 'a' : '?');
  class Kept extends Scene {
    override async construct() {
      this.add(top);
      keepOnTop(this, top);
      await this.play(new FadeIn(a));
      // The engine's own write of the drawn list after the last play: no later frame of the loop raises it.
      setDrawn(this, [top, a]);
    }
  }
  let drawn: string[] = [];
  await renderFrame(Kept, 10_000, { frame: async (sc) => { drawn = sc.mobjects.map(name); } });
  assert.deepEqual(drawn, ['a', 'top']);
  const scene = new Kept(new NullSink());
  await scene.run();
  assert.deepEqual(scene.mobjects.map(name), ['top', 'a'], 'the write stands until something draws');
  await drawFrame(scene, { frame: async (sc, dt) => { drawn = [...sc.mobjects.map(name), String(dt)]; } });
  assert.deepEqual(drawn, ['a', 'top', '0']);
});

test('a remover takes every one of its targets off the scene after its play, not only its mobject', async () => {
  const a = new Circle(), b = new Rectangle(), kept = new Dot();
  class Both extends FadeOut {
    override targets() { return [a, b]; }
  }
  const scene = new Scene(new NullSink());
  scene.add(a, b, kept);
  await scene.play(new Both(a, { remover: true }));
  assert.deepEqual(scene.mobjects, [kept]);
});

test('a Succession runs its members one after another and takes no lagRatio', async () => {
  const sq = new Succession([new FadeIn(new Circle()), new FadeIn(new Rectangle())]);
  for (const lag of [0, 1]) assert.throws(() => { sq.lagRatio = lag; }, (e) => e instanceof RangeError && /^animation\.lagRatio: a Succession/.test(e.message) && e.message.includes(`given ${lag}`));
  const scene = new Scene(new NullSink());
  await scene.play(sq);
  assert.equal(scene.frameCount, 60, 'two seconds, one member after the other');
});

test('an animation\'s run time and lag ratio are fixed while it plays', async () => {
  const a = new FadeIn(new Circle());
  const changes: Array<() => void> = [() => { a.runTime = 10; }, () => { a.lagRatio = 0.5; }];
  for (const change of changes) {
    let thrown: unknown;
    const scene = new Scene({ frame: async (sc) => { if (sc.frameCount === 5) try { change(); } catch (e) { thrown = e; } } });
    await scene.play(a);
    assert.match(String(thrown), /^Error: animation\.(runTime|lagRatio): a FadeIn is playing/);
    assert.equal(a.runTime, 1, 'unchanged');
    assert.equal(scene.frameCount, 30);
  }
  a.runTime = 0.5;
  assert.equal(a.runTime, 0.5, 'finished, it takes a new run time');
});

test('a play with nothing to play is refused, not drawn as a silent frame', async () => {
  const scene = new Scene(new NullSink());
  await assert.rejects(scene.play(), /^RangeError: this\.play\(\): it was given no animation/);
  await assert.rejects(scene.play({ runTime: 3 }), /^RangeError: this\.play\(\): it was given no animation, only options/);
  assert.equal(scene.frameCount, 0);
  assert.equal(scene.phase, 'idle');
});

test('a mobject kept on top stays last in drawing order through every add and replace, while on stage', () => {
  const scene = new Scene(new NullSink());
  const top = new Rectangle(), band = new Rectangle(), a = new Circle(), b = new Circle(), c = new Circle();
  scene.add(a, band, top);
  const unkeep = keepOnTop(scene, band, top);
  scene.add(b);
  assert.deepEqual(scene.mobjects, [a, b, band, top]);
  scene.add(a);
  assert.deepEqual(scene.mobjects, [b, a, band, top]);
  scene.add(top);
  assert.deepEqual(scene.mobjects, [b, a, band, top], 'kept on top when added again');
  scene.replace(a, c);
  assert.deepEqual(scene.mobjects, [b, c, band, top]);
  // Keeping does not add; one taken off the stage is skipped until it comes back.
  scene.remove(band);
  scene.add(a);
  assert.deepEqual(scene.mobjects, [b, c, a, top]);
  scene.add(band);
  assert.deepEqual(scene.mobjects, [b, c, a, band, top], 'in the order kept');
  unkeep();
  scene.add(b);
  assert.deepEqual(scene.mobjects, [c, a, band, top, b], 'released, they are ordinary roots again');
});

test('what is kept on top stays on top inside a group added later, before anything is drawn', async () => {
  const top = new Rectangle(), a = new Circle(), b = new Circle();
  let drawn: string[] = [];
  const name = (m: unknown): string => (m === top ? 'top' : m === a ? 'a' : m === b ? 'b' : 'group');
  let atStep: string[] = [];
  const scene = new Scene({ frame: async (sc) => { drawn = sc.mobjects.map(name); }, stepBegin: async (sc) => { atStep = sc.mobjects.map(name); } });
  scene.add(top);
  keepOnTop(scene, top);
  // Wrapped in a group added later: the group, the root that holds it, stays last.
  const group = new Group(top);
  scene.add(a, group);
  scene.add(b);
  assert.deepEqual(scene.mobjects.map(name), ['a', 'b', 'group']);
  await scene.wait(1 / 30);
  assert.deepEqual(drawn, ['a', 'b', 'group']);
  // And before a step boundary the sink hears.
  await scene.step('s');
  assert.deepEqual(atStep, ['a', 'b', 'group']);
});

test('a run told where to stop stops for good as that step ends: after its end listeners, its caption hold and the code after its last play', async () => {
  let after = 0;
  class Story extends Scene {
    override state = { x: 0 };

    override async construct() {
      // An end listener that plays: its motion is part of the step, so the stop comes after it.
      this.onStepEnd(async (s) => { if (s.name === 'two') await this.play(new FadeIn(new Rectangle({ width: 0.5 })), { runTime: 0.5 }); });
      await this.step('one');
      await this.play(new FadeIn(new Circle()), { runTime: 0.5 });
      await this.step('two', { caption: 'A caption long enough to hold the step for a while after its plays end.' });
      await this.play(new FadeIn(new Rectangle()), { runTime: 0.5 });
      after++;
      await this.play(new FadeIn(new Circle({ radius: 0.2 })), { runTime: 0.5 });
      this.state.x = 1;
      await this.step('three');
      after++;
    }
  }
  const two = (await traceScene(Story)).steps.find((s) => s.step === 'two')!;
  assert.ok(two.holdFrame! > two.frame0 + 30 && two.frame1 > two.holdFrame!, 'the step holds for its caption after the listener played');
  after = 0;
  const scene = new Story(new NullSink());
  let at: { frame: number; x: number; on: number; step: string | undefined } | undefined;
  let drawn: [boolean, number] | undefined;
  stopAt(scene, 'two', async (s, draw) => {
    at = { frame: s.frameCount, x: s.state.x, on: s.mobjects.length, step: s.currentStep?.name };
    // The picture there reaches a sink other than the scene's own, as one frame at dt 0.
    await draw({ frame: async (sc, dt) => { drawn = [sc === s, dt]; } });
    await s.wait(0.1);
  });
  await scene.run();
  assert.deepEqual(drawn, [true, 0]);
  // The step's end, as the trace records it: its last frame, its state after, the listener's rectangle on stage.
  assert.deepEqual(at, { frame: two.frame1, x: 1, on: 4, step: 'two' });
  assert.deepEqual(two.after, { x: 1 });
  assert.equal(after, 1, 'the code after the step\'s last play ran; the next step\'s never does');
  assert.equal(scene.phase, 'stopped');
  assert.equal(scene.frameCount, two.frame1 + 3, 'what the stop played, and nothing after it');
  await assert.rejects(scene.play(new FadeIn(new Circle())), StopScene);
  // A step the run never reaches: the run ends as usual, and the callback never runs.
  const never = new Story(new NullSink());
  let ran = false;
  stopAt(never, 'four', () => { ran = true; });
  await never.run();
  assert.deepEqual([ran, never.phase], [false, 'idle']);
  assert.throws(() => stopAt(never, 'one', () => {}), /^Error: stopAt\(\): the scene has begun its run/);
});

test('a stop\'s callback is held to the listener rule: one that returns with a play still running is refused, and that play ticks no further', async () => {
  class Short extends Scene {
    override async construct() {
      await this.step('one');
      await this.play(new FadeIn(new Circle()), { runTime: 0.5 });
    }
  }
  for (const skipUntil of [0, Infinity]) {
    const scene = new Short({ skipUntil, async frame() {} });
    let left: Promise<void> | undefined, frame = 0;
    // A Succession interpolates through skipped frames, so even a skipped play is still running when the callback returns.
    stopAt(scene, 'one', (s) => { frame = s.frameCount; left = s.play(new Succession([new FadeIn(new Rectangle()), new FadeIn(new Circle({ radius: 0.3 }))])); });
    await assert.rejects(scene.run(), /^Error: stopAt\(\): its callback at step "one" .*still running/);
    assert.equal(scene.phase, 'stopped');
    // The play it left ends at its next frame, drawn or skipped, as any call on a stopped scene does.
    await assert.rejects(left!, StopScene);
    assert.ok(scene.frameCount <= frame + 1, `skipUntil ${skipUntil}: stopped at frame ${scene.frameCount}, the callback ran at ${frame}`);
  }
  // Awaited, the same play is allowed.
  const fine = new Short(new NullSink());
  stopAt(fine, 'one', async (s) => { await s.play(new FadeIn(new Rectangle())); });
  await fine.run();
  assert.equal(fine.phase, 'stopped');
});

// ---- the scene's phase -----------------------------------------------------

test('two plays started together are refused, not interleaved: await each', async () => {
  class Together extends Scene {
    override async construct() {
      await this.step('both');
      await Promise.all([this.play(new FadeIn(new Circle())), this.play(new FadeIn(new Rectangle()))]);
    }
  }
  await assert.rejects(new Together(new NullSink()).run(), /^Error: this\.play\(\): a play\(\) is still running/);
  class PlayDuringWait extends Scene {
    override async construct() {
      await this.step('both');
      void this.wait(1);
      await this.play(new FadeIn(new Circle()));
    }
  }
  await assert.rejects(new PlayDuringWait(new NullSink()).run(), /this\.play\(\): a wait\(\) is still running/);
});

test('a step begun without await is refused, so steps are never recorded out of order', async () => {
  const order: string[] = [];
  class Unawaited extends Scene {
    override async construct() {
      await this.step('a');
      await this.play(new FadeIn(new Circle()));
      void this.step('b');
      await this.step('c');
    }
  }
  const scene = new Unawaited({ async frame() {}, async stepBegin(_s, step) { order.push(step.name); } });
  await assert.rejects(scene.run(), /^Error: this\.step\(\): a step\(\) is still running/);
  assert.deepEqual(order, ['a', 'b'], 'b began; c, called while b was beginning, was refused, not recorded before it');
  // A play not awaited at the end of construct() is refused as the scene ends.
  class Trailing extends Scene {
    override async construct() {
      await this.step('only');
      void this.play(new FadeIn(new Circle()));
    }
  }
  await assert.rejects(new Trailing(new NullSink()).run(), /this\.construct\(\): a play\(\) is still running/);
});

test('a step listener may play and wait in the step: onStep opens it, onStepEnd adds to it before its hold', async () => {
  const seen: string[] = [];
  class Listened extends Scene {
    override async construct() {
      this.onStep(async (s) => {
        seen.push(`begin ${s.name} ${this.phase}`);
        await this.play(new FadeIn(new Circle({ radius: 0.1 })), { runTime: 0.2 });
      });
      this.onStepEnd(async (s) => {
        seen.push(`end ${s.name} ${this.phase} current=${this.currentStep?.name}`);
        await this.wait(0.1);
      });
      await this.step('one', { caption: 'one two three four five six seven eight' });
      await this.play(new FadeIn(new Rectangle()), { runTime: 0.5 });
    }
  }
  const scene = await new Listened(new NullSink()).run();
  assert.deepEqual(seen, ['begin one beginning-step', 'end one ending-step current=one']);
  const [one] = scene.steps as [Step];
  // 0.2 s heading, 0.5 s play, 0.1 s end listener: 24 frames of motion, then the hold to 3 s.
  assert.equal(one.holdFrame, 24);
  assert.equal(one.hold, 24 / 30);
  assert.equal(one.frame1, 90);
  assert.equal(scene.phase, 'idle');
});

test('onStepEnd: a listener that throws stops the step from ending; its remover removes only it', async () => {
  class Refuses extends Scene {
    override async construct() {
      this.onStepEnd((s) => { throw new Error(`not yet: ${s.name}`); });
      await this.step('one');
      await this.wait(0.1);
      await this.step('two');
    }
  }
  await assert.rejects(new Refuses(new NullSink()).run(), /not yet: one/);
  let calls = 0;
  class Removed extends Scene {
    override async construct() {
      const off = this.onStepEnd(() => { calls++; });
      this.onStepEnd(() => { calls += 10; });
      await this.step('one');
      await this.wait(0.1);
      off();
      await this.step('two');
      await this.wait(0.1);
    }
  }
  await new Removed(new NullSink()).run();
  assert.equal(calls, 20);
});

test('a stopped scene reports its phase, and refuses every call', async () => {
  class Stops extends Scene {
    override async construct() {
      await this.step('one');
      await this.wait(1);
    }
  }
  let n = 0;
  const scene = new Stops({ async frame() { if (++n === 3) throw new StopScene(); } });
  await scene.run();
  assert.equal(scene.phase, 'stopped');
  await assert.rejects(scene.wait(0.1), StopScene);
});

// ---- frames on Step, and the trace -----------------------------------------

test('each step records its hold and rest frames exactly, and the trace carries them', async () => {
  class Timed extends Scene {
    override async construct() {
      await this.step('held', { caption: 'A caption long enough to hold the picture after the play ends.' });
      await this.play(new FadeIn(new Circle()), { runTime: 0.5 });
      await this.step('unheld');
      await this.play(new FadeOut(new Circle()), { runTime: 0.4 });
    }
  }
  const trace = await traceScene(Timed);
  const [held, unheld] = trace.steps;
  assert.equal(held!.holdFrame, 15);
  assert.ok(held!.frame1 > held!.holdFrame!);
  // With no hold there is no hold frame, and the picture stops on the last frame.
  assert.equal(unheld!.hold, undefined);
  assert.equal(unheld!.holdFrame, undefined);
  assert.equal(unheld!.frame1, unheld!.frame0 + 12);
  // A seek to the rest frame draws the frame a full run draws there.
  const frames: string[] = [];
  const full = new SnapshotSink();
  await new Timed({ async frame(scene) { await full.frame(scene); frames[scene.frameCount] = full.svg; } }).run();
  for (const s of trace.steps) {
    const sink = new SnapshotSink();
    await renderFrame(Timed, s.frame1, sink);
    assert.equal(sink.svg, frames[s.frame1], s.step);
  }
});

test('a step that draws no frame of its own rests on the frame it began (collection refuses one; see explain-gates)', async () => {
  class Empty extends Scene {
    override async construct() {
      await this.step('one');
      await this.wait(0.5);
      await this.step('nothing');
      await this.step('three', { caption: 'Words to read.' });
    }
  }
  const trace = await traceScene(Empty);
  const nothing = trace.steps[1]!;
  assert.equal(nothing.frame1, nothing.frame0);
  assert.equal(nothing.frame1, trace.steps[0]!.frame1, 'the step before\'s last frame');
  // A caption alone holds, so the step draws its own frames.
  assert.ok(trace.steps[2]!.frame1 > trace.steps[2]!.frame0);
});

// ---- step metadata ---------------------------------------------------------

test('step metadata may be a function of the step it closes, called once that step has held for its caption', async () => {
  let closed: Step | null | undefined;
  class Reports extends Scene {
    override async construct() {
      await this.step('first', (before) => ((closed = before), { caption: 'Three short words.' }));
      assert.equal(closed, null, 'no step before the first');
      await this.play(new FadeIn(new Circle()), { runTime: 0.2 });
      await this.step('second', (before) => ({ caption: `The step before ended at frame ${before!.frame1}, held from ${before!.holdFrame}.` }));
      await this.wait(0.2);
    }
  }
  const scene = await new Reports(new NullSink()).run();
  const [first, second] = scene.steps as [Step, Step];
  assert.equal(second.meta.caption, `The step before ended at frame ${first.frame1}, held from ${first.holdFrame}.`);
  assert.ok(first.hold != null && first.frame1! > first.holdFrame!);
});

test('step metadata is copied as JSON when the step begins: a later change rewrites nothing, and non-JSON is refused', async () => {
  const meta = { caption: 'Two words.', list: [1, 2] };
  class Mutates extends Scene {
    override async construct() {
      await this.step('one', meta);
      meta.list.push(3);
      meta.caption = 'changed';
      await this.wait(0.2);
    }
  }
  const trace = await traceScene(Mutates);
  assert.deepEqual(trace.steps[0]!.meta, { caption: 'Two words.', list: [1, 2] });
  class Fn extends Scene {
    override async construct() { await this.step('one', { caption: 'x', at: () => 1 } as never); }
  }
  await assert.rejects(new Fn(new NullSink()).run(), /this\.step\(\): its metadata\.at must contain finite, acyclic JSON data/);
});

test('a step\'s recorded metadata is frozen: a write to it after the step began is refused, and changes neither its caption nor its hold', async () => {
  let refused: unknown;
  class Writes extends Scene {
    override async construct() {
      await this.step('a', { caption: 'one', more: { list: [1] } });
      await this.wait(0.1);
      const meta = this.currentStep!.meta as { caption?: string; more: { list: number[] } };
      try { meta.caption = 'one two three four five six seven eight nine ten eleven twelve'; } catch (e) { refused = e; }
      assert.throws(() => meta.more.list.push(2), TypeError, 'frozen deeply');
      await this.step('b');
      await this.wait(0.1);
    }
  }
  const trace = await traceScene(Writes);
  assert.ok(refused instanceof TypeError, 'the write throws');
  assert.deepEqual(trace.steps[0]!.meta, { caption: 'one', more: { list: [1] } });
  assert.ok(trace.steps[0]!.frame1 < 30, 'the hold is the reading time of one word');
});

// ---- timeline gates --------------------------------------------------------

test('fps must be above 0 and at most 240, where a trace time rounded to 1 ms still finds its frame', () => {
  for (const fps of [0, -30, NaN, Infinity, 241])
    assert.throws(() => new Scene(new NullSink(), { fps }), /^RangeError: new Scene\(\): fps is /, String(fps));
  assert.equal(new Scene(new NullSink(), { fps: 240 }).fps, 240);
  // At 240 fps, every frame's time, rounded to 1 ms, is within half a frame of it.
  for (let k = 0; k < 2400; k++) assert.equal(Math.round((Math.round((k / 240) * 1000) / 1000) * 240), k);
});

test('run times, lag ratios and waits are finite and not negative', async () => {
  for (const runTime of [NaN, Infinity, -1])
    assert.throws(() => new FadeIn(new Circle(), { runTime }), /^RangeError: new FadeIn\(\): its runTime is /, String(runTime));
  assert.throws(() => new Create(new Circle(), { lagRatio: NaN }), /new Create\(\): its lagRatio is NaN/);
  assert.throws(() => new AnimationGroup([], { lagRatio: -0.5 }), /new AnimationGroup\(\): its lagRatio is -0\.5/);
  const scene = new Scene(new NullSink());
  await assert.rejects(scene.play(new FadeIn(new Circle()), { runTime: Infinity }), /this\.play\(\): its runTime is Infinity/);
  await assert.rejects(scene.play(new FadeIn(new Circle()), { lagRatio: NaN }), /this\.play\(\): its lagRatio is NaN/);
  for (const t of [NaN, Infinity, -0.5]) await assert.rejects(scene.wait(t), /^RangeError: this\.wait\(\): the time is /, String(t));
  // Set after construction too: a run time of NaN would play no frames and land silently.
  const late = new FadeIn(new Circle());
  for (const runTime of [NaN, Infinity, -1]) assert.throws(() => { late.runTime = runTime; }, /^RangeError: animation\.runTime: the runTime of a FadeIn is /, String(runTime));
  assert.throws(() => { late.lagRatio = NaN; }, /animation\.lagRatio: the lagRatio of a FadeIn is NaN/);
  late.runTime = 0.5;
  assert.equal(late.runTime, 0.5);
  const group = new AnimationGroup([new FadeIn(new Circle())]);
  assert.throws(() => { group.runTime = NaN; }, /animation\.runTime: the runTime of an AnimationGroup is NaN/);
  assert.equal(scene.phase, 'idle', 'a refused call leaves the scene as it was');
});

test('a DecimalNumber blends its value only with another number: into a Text it ends as the text, never NaN', async () => {
  const scene = new Scene(new NullSink());
  const n = new DecimalNumber(5);
  scene.add(n);
  await scene.play(new Transform(n, new Text('five')));
  assert.equal(n.text, 'five');
  assert.ok(!n.text.includes('NaN'));
  const m = new DecimalNumber(1);
  scene.add(m);
  await scene.play(new Transform(m, new DecimalNumber(3)));
  assert.equal(m.text, '3');
});

test('a Succession refuses a rate function that runs its time back past a finished member, given to it, to play(), or by a group around it, and runs back within one member', async () => {
  const two = () => new Succession([new FadeIn(new Circle()), new FadeIn(new Rectangle())]);
  assert.throws(() => new Succession([new FadeIn(new Circle()), new FadeIn(new Rectangle())], { rateFunc: thereAndBack }), (e) => e instanceof RangeError && /^new Succession\(\): its rate function must not run its time back/.test(e.message));
  const scene = new Scene(new NullSink());
  const refused = two();
  await assert.rejects(scene.play(refused, { rateFunc: thereAndBack }), (e) => e instanceof RangeError && /^this\.play\(\): its rate function must not run its time back/.test(e.message));
  assert.equal(refused.rateFunc, linear, 'the refused play gave it nothing');
  await assert.rejects(scene.play(new AnimationGroup([two()], { rateFunc: thereAndBack })), /^Error: new Succession\(\): its time ran backwards/);
  // One member: its time runs there and back within it, as the member's own would.
  const circle = new Circle(), alone = new Circle();
  await scene.play(new Succession([new FadeIn(circle)]), { rateFunc: thereAndBack });
  await scene.play(new FadeIn(alone), { rateFunc: thereAndBack });
  assert.equal(circle.style.opacity, alone.style.opacity, 'it finishes where its member alone would');
});

// ---- caption reading time --------------------------------------------------

test('the caption rate is read from the scene\'s own class', async () => {
  class Slow extends Scene {
    static override captionWpm = 60;
    override async construct() { await this.step('one', { caption: 'one two three' }); }
  }
  const scene = await new Slow(new NullSink()).run();
  assert.equal(scene.steps[0]!.t1, 3, 'three words at 60 a minute');
});

test('a caption holds one second a word at 60 words a minute: whitespace separates words, and in scripts without spaces every 1.5 letters count as one', async () => {
  /** The frames a step with only this caption lasts, at 60 words a minute and 30 fps. */
  const held = async (caption: string) => {
    class Read extends Scene {
      static override captionWpm = 60;
      override async construct() { await this.step('one', { caption }); }
    }
    return (await new Read(new NullSink()).run()).steps[0]!.frame1!;
  };
  const frames = (words: number) => Math.ceil(words * 30 - 1e-6);
  assert.equal(await held('  one two\tthree '), frames(3));
  assert.equal(await held(''), 0);
  assert.equal(await held('哈希表处理冲突'), frames(7 / 1.5));
  assert.equal(await held('Hello 你好世界'), frames(1 + 4 / 1.5));
  // A token is at least a word: a lone numeral, or one beside Latin, reads as one.
  assert.equal(await held("int('三') returns 3"), frames(3));
  assert.equal(await held('API调用'), frames(2 / 1.5));
  assert.equal(await held('三'), frames(1));
  // Thai: vowel signs and tone marks are parts of a letter (six code points, two letters).
  assert.equal(await held('ที่นี่'), frames(2 / 1.5));
  // Khmer: the subscript sign and vowel signs are marks, the subscript consonant a letter (13 code points,
  // 8 letters), whatever the ICU version: its grapheme clusters number 8 under Node 24.0.0 and 7 under later Nodes.
  assert.equal(await held('សួស្តីពិភពលោក'), frames(8 / 1.5));
  // Korean is written with spaces.
  assert.equal(await held('한국어는 띄어쓰기를 합니다'), frames(3));
});

test('a Chinese caption holds for its reading time, not as one word', async () => {
  class Chinese extends Scene {
    override async construct() { await this.step('one', { caption: '我们在这里看到一个哈希表如何处理冲突' }); }
  }
  const scene = await new Chinese(new NullSink()).run();
  // 18 characters are 12 words: 4.5 s at 160 words a minute.
  assert.equal(scene.steps[0]!.t1, 4.5);
});

// ---- the updater walk -------------------------------------------------------

test('a frame with no updater on stage builds no family to look for one', async () => {
  const { perf } = await import('../src/perf.ts');
  const scene = new Scene(new NullSink());
  const group = new Rectangle();
  for (let i = 0; i < 5; i++) group.add(new Circle());
  scene.add(group);
  perf.enable();
  try {
    perf.reset();
    await scene.wait(1);
    assert.equal(perf.counters.get('family()') ?? 0, 0);
  } finally { perf.disable(); }
  // With an updater, it runs on every frame.
  let ran = 0;
  group.children[2]!.addUpdater(() => { ran++; });
  await scene.wait(1);
  assert.equal(ran, 30);
});

test('a scene runs once, a step listener begins no step, and a listener leaves no play running', async () => {
  const { Scene, Circle, FadeIn } = await import('../src/index.ts');
  const { NullSink } = await import('../src/timeline.ts');
  class One extends Scene { override async construct() { await this.step('a', {}); await this.wait(0.1); } }
  const once = new One(new NullSink());
  await once.run();
  await assert.rejects(once.run(), /^Error: this\.run\(\): the scene has run already/);

  // From onStep, a step would draw no frame; from onStepEnd it would end itself again without end.
  for (const on of ['onStep', 'onStepEnd'] as const) {
    class Nested extends Scene {
      override async construct() {
        let fired = false;
        this[on](async () => { if (!fired) { fired = true; await this.step('inner', {}); } });
        await this.step('a', {}); await this.wait(0.1); await this.step('b', {}); await this.wait(0.1);
      }
    }
    await assert.rejects(new Nested(new NullSink()).run(), /^Error: this\.step\(\): a step listener began step "inner"/, on);
  }

  // A listener that fires a play without awaiting it: the next play would interleave frames with it.
  class Fired extends Scene {
    override async construct() {
      const c = new Circle();
      this.onStep(() => { void this.play(new FadeIn(c, { runTime: 0.5 })).catch(() => {}); });
      await this.step('a', {}); await this.wait(0.2);
    }
  }
  await assert.rejects(new Fired(new NullSink()).run(), /^Error: this\.onStep\(\): a listener of step "a" .*still running/);
  // The same from an end listener names the call it was registered with.
  class FiredAtEnd extends Scene {
    override async construct() {
      const c = new Circle();
      this.onStepEnd(() => { void this.play(new FadeIn(c, { runTime: 0.5 })).catch(() => {}); });
      await this.step('a', {}); await this.wait(0.2);
    }
  }
  await assert.rejects(new FiredAtEnd(new NullSink()).run(), /^Error: this\.onStepEnd\(\): a listener of step "a" .*still running/);

  // A listener that awaits its play is the intended use, and plays in the step.
  class Awaited extends Scene {
    override async construct() {
      const c = new Circle();
      this.onStep(async () => { await this.play(new FadeIn(c, { runTime: 0.2 })); });
      await this.step('a', {}); await this.wait(0.1);
    }
  }
  await new Awaited(new NullSink()).run();

  assert.throws(() => new One(new NullSink(), { fps: 0 }), /^RangeError: new Scene\(\): fps is 0/);
});
