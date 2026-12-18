// Stage and diagram actions (explain/action.ts): each is awaitable and composable. Awaited, it
// plays its beats as separate plays, as it always has; composed, it plays in a play, a Succession
// or a group, with the same side effects between its animations. It plays once, and an action
// never played by the end of its step fails the scene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Succession, FadeIn, FadeOut, Circle, Rectangle, AnimationGroup } from '../src/index.ts';
import { NullSink } from '../src/timeline.ts';
import { stage, loadFonts } from '../explain/testing.ts';
import { Diagram } from '../explain/drawing.ts';
import { having } from '../explain/model.ts';
import type { DiagramSnapshot } from '../explain/drawing.ts';
import { diagramKey, snapshotResolver, useDiagrams } from '../explain/diagram-snapshot.ts';
import { fixedSnapshot, square } from './lib/random-snapshot.ts';
import { settle, whenReady, beginAnimation } from '../src/animation.ts';

await loadFonts();

const spec = { source: 'graph LR\nA --> B', style: 'nord' };
function fixture(): DiagramSnapshot {
  const shape = (x: number) => square(x, { fill: '#fff', stroke: '#000' });
  return fixedSnapshot(
    spec,
    [
      { id: 'A', role: 'node', kind: 'shape', shapes: [shape(0)] },
      { id: 'B', role: 'node', kind: 'shape', shapes: [shape(3)] },
      { id: 'edge:A->B#0', role: 'edge', kind: 'connector', shapes: [shape(1)], from: 'A', to: 'B', route: [[0.25, 0], [2.75, 0]] },
    ],
    { palette: { paper: '#123456', ink: '#fff', accent: '#ff0', muted: '#aaa' } },
  );
}
/** A scene with a stage and the fixture's snapshot bound, at 30 fps, and its frames counted. */
function setUp() {
  const scene = new Scene(new NullSink());
  useDiagrams(scene, snapshotResolver({ [diagramKey(spec)]: fixture() }));
  return { scene, s: stage(scene, { heading: false }) };
}

test('an awaited action plays each beat in a play of its own; composed in a Succession, its beats run one after another in one play', async () => {
  // Awaited: a walk of one hop is three plays (token in, move, token out), each rounded to whole frames.
  const a = setUp();
  const d = await a.s.show(spec, { build: 'frame' });
  await d.reveal('rest');
  const before = a.scene.frameCount;
  await d.walk([['A', 'B']]);
  const fps = a.scene.fps;
  assert.equal(a.scene.frameCount - before, 2 * Math.round(0.18 * fps) + Math.round(0.8 * fps));
  assert.deepEqual(a.scene.evidence.filter(e => e.kind === 'diagram-walk').map(({ kind, ...walk }) => walk), [{ from: 'A', to: 'B', edge: 'edge:A->B#0' }]);

  // Composed: a Succession of an entry, a reveal and the walk is one play of their summed run time,
  // and the walk is recorded at the same moment, after its move.
  const b = setUp();
  const e = await b.s.show(spec, { build: 'frame' });
  const dot = new Circle({ radius: 0.2 });
  const start = b.scene.frameCount;
  await b.scene.play(new Succession([b.s.present({ add: dot, runTime: 0.5 }), e.reveal('rest'), e.walk([['A', 'B']])]));
  const reveal = 0.65 + 2 * 0.12 * 0.65;
  assert.equal(b.scene.frameCount - start, Math.round((0.5 + reveal + 0.18 + 0.8 + 0.18) * fps));
  assert.deepEqual(b.scene.evidence.filter(e => e.kind === 'diagram-walk').map(({ kind, ...walk }) => walk), [{ from: 'A', to: 'B', edge: 'edge:A->B#0' }]);
  assert.ok(e.visible.has('B') && b.scene.familyMembers().includes(dot));
  // The token faded out and left the diagram, as an awaited walk's does.
  assert.equal(e.root.family().filter((m) => m.constructor.name === 'Dot').length, 0);
});

test('actions play together in one play: a camera move beside a walk, and a value read before the play', async () => {
  const { scene, s } = setUp();
  const d = await s.show(spec);
  const card = s.card([['field', '1']], { at: [-5, -2] });
  // A card's value is there as soon as the action is made, so it can be placed or read before the play.
  assert.equal(card.value.values.get('field')?.text, '1');
  const before = scene.frameCount;
  await scene.play(s.focus(d.get('A')), d.walk([['A', 'B']]), card);
  // One play lasts as long as its longest member: the walk (0.18 + 0.8 + 0.18 s).
  assert.equal(scene.frameCount - before, Math.round((0.18 + 0.8 + 0.18) * scene.fps));
  assert.ok(scene.familyMembers().includes(card.value), 'the card was faded in and kept');
  assert.notDeepEqual(scene.frame.box(), [-8, -4.5, 8, 4.5], 'the camera moved');
  assert.equal((scene.evidence.filter(e => e.kind === 'diagram-walk')).length, 1);
});

test('s.show composes in play(), which waits for the layout it reads, and gives its diagram once it begins', async () => {
  const { scene, s } = setUp();
  const shown = s.show(spec);
  assert.throws(() => shown.value, /once the play that holds it begins/);
  const box = new Rectangle({ width: 1, height: 1 });
  await scene.play(shown, s.present({ add: box }));
  assert.ok(shown.value instanceof Diagram);
  assert.ok(scene.mobjects.includes(shown.value.root) && shown.value.visible.has('B'));
});

test('s.show composes inside a Succession or group: the play waits for its layout, then lays out its turn', async () => {
  // In a Succession built before its layout is read: the box enters, then the diagram builds, one play of their summed time.
  const a = setUp();
  const box = new Rectangle({ width: 1, height: 1 });
  const shown = a.s.show(spec);
  const inTurn = new Succession([a.s.present({ add: box, runTime: 0.5 }), shown]);
  const start = a.scene.frameCount;
  await a.scene.play(inTurn);
  assert.ok(shown.runTime > 0, 'its run time is known once the play began');
  assert.equal(a.scene.frameCount - start, Math.round((0.5 + shown.runTime) * a.scene.fps), 'the entry, then the build, in one play');
  assert.ok(shown.value instanceof Diagram && a.scene.mobjects.includes(shown.value.root));
  // Nested in a group inside a Succession: the group's members' layout is waited for too.
  const b = setUp();
  const nested = b.s.show(spec);
  await b.scene.play(new Succession([new AnimationGroup([nested, b.s.present({ add: new Circle({ radius: 0.2 }) })])]));
  assert.ok(nested.value instanceof Diagram && b.scene.mobjects.includes(nested.value.root));
});

test('an action plays once: a second play, or awaiting one that played in a play, is refused', async () => {
  const { scene, s } = setUp();
  const entry = s.present({ add: new Circle({ radius: 0.3 }) });
  await scene.play(entry);
  await assert.rejects(scene.play(entry), /^Error: s\.present\(\): it has already played in a play/);
  await assert.rejects(async () => entry, /^Error: s\.present\(\): it has already played in a play/);
  const card = s.card([['k', 'v']]);
  const value = await card;
  assert.equal(await card, value, 'awaiting it again gives the same card, without a second play');
  await assert.rejects(scene.play(card), /^Error: s\.card\(\): it has already played/);
  // A Succession that holds it twice is refused before either plays.
  const note = s.note('once');
  await assert.rejects(scene.play(new Succession([note, note])), /this\.play\(\): s\.note\(\) is listed twice in one play/);
  await scene.play(note);
});

test('an action made but never played fails its step, and the scene at its end', async () => {
  class Forgot extends Scene {
    override async construct() {
      const s = stage(this, { heading: false });
      await this.step('one');
      s.present({ add: new Circle({ radius: 0.3 }) });
      await this.step('two');
    }
  }
  await assert.rejects(new Forgot(new NullSink()).run(), /^Error: s\.present\(\): it was made in step "one" but never played/);
  class AtTheEnd extends Scene {
    override async construct() {
      const s = stage(this, { heading: false });
      await this.step('only');
      // Built into a group that never plays: still never played.
      new AnimationGroup([s.clear(), new FadeIn(new Circle())]);
    }
  }
  await assert.rejects(new AtTheEnd(new NullSink()).run(), /s\.clear\(\): it was made in step \"only\" but never played/);
  class Played extends Scene {
    override async construct() {
      const s = stage(this, { heading: false });
      await this.step('only');
      const later = s.note('kept for the next play');
      await this.play(new Succession([later]));
    }
  }
  await new Played(new NullSink()).run();
});

test('an action left by an end listener fails its own step, including the last step', async () => {
  for (const trackedAlready of [false, true]) for (const last of [true, false]) {
    class Late extends Scene {
      override async construct() {
        const s = stage(this, { heading: false });
        await this.step('one');
        if (trackedAlready) await s.clear();
        this.onStepEnd(() => { s.present({ add: new Circle() }); });
        if (!last) await this.step('two');
      }
    }
    await assert.rejects(new Late(new NullSink()).run(), /^Error: s\.present\(\): it was made in step "one" but never played/);
  }
});

test('opening and closing listeners can plan and play actions in their named step', async () => {
  const circle = new Circle();
  class Listeners extends Scene {
    override async construct() {
      const s = stage(this, { heading: false });
      let enter: import('../explain/testing.ts').Action | undefined;
      this.onStep(() => { enter = s.present({ add: circle }); });
      await s.clear(); // Begin tracking before the first named step.
      await this.step('one');
      this.onStepEnd(async () => { await enter; });
    }
  }
  const ran = await new Listeners(new NullSink()).run();
  assert.ok(ran.mobjects.includes(circle));
});

test('an unplayed action made before the first named step fails as that step begins', async () => {
  class Before extends Scene {
    override async construct() {
      stage(this, { heading: false }).present({ add: new Circle() });
      await this.step('one');
    }
  }
  await assert.rejects(new Before(new NullSink()).run(), /^Error: s\.present\(\): it was made before the first step but never played/);
});

test('an action’s errors surface when it plays, awaited or composed, not when it is called', async () => {
  const { scene, s } = setUp();
  const d = await s.show(spec, { build: 'frame' });
  const walk = d.walk([['B', 'A']]);
  await assert.rejects(async () => walk, /d\.walk\(\): B -> A is not a link of this diagram/);
  // Revealed by the reveal before it in the same Succession: a walk checks its links when it plays.
  await scene.play(new Succession([d.reveal(['A', 'B', 'edge:A->B#0']), d.walk([['A', 'B']])]));
  assert.equal((scene.evidence.filter(e => e.kind === 'diagram-walk')).length, 1);
  await assert.rejects(scene.play(s.focus([])), /nothing to look at/);
});

test('an action that waits, made in a machine transition, plays there: the play waits for it as its turn comes, and draws the same frames', async () => {
  const { Machine } = await import('../explain/machine.ts');
  const { view } = await import('../explain/view.ts');
  const { action } = await import('../explain/action.ts');
  const { StringSink } = await import('../src/svg.ts');
  // A late action, waiting on `ready` as s.show does while it reads a diagram's layout, or the same action reading nothing.
  const fade = (scene: InstanceType<typeof Scene>, n: number, waits: boolean) =>
    action(scene, 's.show()', () => ({ value: undefined, beats: [{ runTime: 0.2, play: () => [new FadeIn(new Circle({ radius: 0.2 }).moveTo([n, -2]), { runTime: 0.2 })] }] }),
      waits ? { ready: new Promise((r) => setTimeout(r, 5)), late: true } : {});
  const run = async (waits: boolean) => {
    class InTransition extends Scene {
      override state = { n: 0 };

      override async construct() {
        const v = view(this, (s: { n: number }) => new Circle({ radius: 0.5 + s.n / 10 }));
        // The second event's transition is made only once the first has landed, mid-play: the play waits for it there.
        const m = new Machine(this, { start: { n: 0 }, events: ['UP'], next: (s) => ({ n: s.n + 1 }), views: [v], transition: { UP: (t) => fade(this, t.after.n, waits) } });
        await this.step('a');
        this.add(v);
        await this.play(m.sendSequence(['UP', 'UP']));
      }
    }
    const sink = new StringSink();
    const scene = new InTransition(sink);
    await scene.run();
    return { frames: sink.frames, n: scene.state.n };
  };
  const waiting = await run(true), immediate = await run(false);
  assert.equal(waiting.n, 2);
  assert.ok(waiting.frames.length > 0);
  assert.deepEqual(waiting.frames, immediate.frames, 'waiting changes nothing the frames show');

  // A real s.show, reading its diagram's layout, as a transition.
  const { scene: bare, s } = setUp();
  const scene = Object.assign(bare, { state: { n: 0 } });
  const v = view(scene, (st: { n: number }) => new Circle({ radius: 0.5 + st.n / 10 }));
  let shown: ReturnType<typeof s.show> | null = null;
  const m = new Machine(scene, { start: { n: 0 }, events: ['UP'], next: (st: { n: number }) => ({ n: st.n + 1 }), views: [v], runTime: 3, transition: { UP: () => (shown = s.show(spec)) } });
  scene.add(v);
  await scene.play(m.send('UP'));
  assert.ok(shown!.value instanceof Diagram && scene.mobjects.includes(shown!.value.root));
});

test('what an action or a machine transition makes as its turn comes has one writer per mobject too, checked against what else the play drives then', async () => {
  const { action } = await import('../explain/action.ts');
  const { Machine } = await import('../explain/machine.ts');
  const { view } = await import('../explain/view.ts');
  const { FadeOut, Transform } = await import('../src/index.ts');
  const { scene } = setUp();
  const fadeIn = (c: Circle, runTime = 1) => action(scene, 'x()', () => ({ value: undefined, beats: [{ runTime, play: () => [new FadeIn(c, { runTime })] }] }));
  // The seeded defect: a beat fades in the circle a FadeOut beside it in the same play fades out.
  // Without the check, the play is accepted and whichever writes last wins.
  const c = new Circle();
  const beside = fadeIn(c);
  await assert.rejects(scene.play(beside, new FadeOut(c)), /^Error: x\(\): a FadeIn, begun at its turn, and a FadeOut both animate a Circle/);
  // Begun later, at its turn in a Succession beside the beat: refused as it begins.
  const d = new Circle(), later = fadeIn(d);
  await assert.rejects(scene.play(later, new Succession([new FadeIn(new Circle(), { runTime: 0.5 }), new FadeOut(d, { runTime: 0.5 })])), /a FadeIn and a FadeOut both animate a Circle/);
  // Two animations one beat makes, on one mobject.
  const e = new Circle();
  const twice = action(scene, 'y()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => [new FadeIn(e), new FadeOut(e)] }] }));
  await assert.rejects(scene.play(twice), /^Error: this\.play\(\): a FadeIn and a FadeOut both animate a Circle/);
  // A machine's transition, made at its turn, against an animation beside the machine.
  const counting = Object.assign(scene, { state: { n: 0 } });
  const v = view(counting, (st: { n: number }) => new Circle({ radius: 0.5 + st.n / 10 }));
  scene.add(v);
  const ring = new Circle({ radius: 2 });
  scene.add(ring);
  const m = new Machine(counting, { start: { n: 0 }, events: ['UP'], next: (st: { n: number }) => ({ n: st.n + 1 }), views: [v], runTime: 1, transition: { UP: () => new AnimationGroup([v.sync(), new Transform(ring, new Circle({ radius: 1 }))]) } });
  await assert.rejects(scene.play(m.send('UP'), new FadeOut(ring)), (e) => e instanceof Error && e.message.startsWith('machine.send("UP"): ') && ['a Transform', 'a FadeOut', 'a Circle'].every((v) => e.message.includes(v)));
  // Sequenced, the same writers are fine: the beat, then the FadeOut.
  const f = new Circle();
  await scene.play(new Succession([fadeIn(f), new FadeOut(f)]));
  assert.ok(!scene.familyMembers().includes(f), 'faded in, then out');
});

test('an action’s life: a begin refused while what it reads is not ready, or because deciding it failed, leaves it unplayed', async () => {
  const { action } = await import('../explain/action.ts');
  const { scene } = setUp();
  const circle = new Circle();
  let open!: () => void;
  const ready = new Promise<void>((r) => (open = r));
  const late = action(scene, 'z()', () => ({ value: 7, beats: [{ runTime: 0.2, play: () => [new FadeIn(circle, { runTime: 0.2 })] }] }), { ready, late: true });
  // Reading: its value is not known, and a begin outside a play, which waits for nothing, is refused.
  assert.throws(() => late.value, /^Error: z\(\): what it gives is known once the play that holds it begins/);
  assert.throws(() => beginAnimation(late), /^Error: z\(\): begun before what it reads was ready/);
  assert.throws(() => late[settle](), /^Error: z\(\): played before what it reads was ready/);
  assert.equal(late.phase, 'idle');
  // Ready, it plays in a play: the refused begin did not mark it played.
  open();
  await scene.play(late);
  assert.equal(late.value, 7);
  assert.equal(circle.style.opacity, 1);
  // Ended: a second play is refused, as is awaiting it.
  await assert.rejects(scene.play(late), /z\(\): it has already played in a play/);
  await assert.rejects(async () => late, /^Error: z\(\): it has already played in a play/);

  // Deciding it failed: each play throws that error, and none marks it played.
  let tries = 0;
  const broken = action(scene, 'w()', () => { tries++; throw new RangeError('w(): nothing to do'); });
  assert.equal(tries, 1, 'decided when it is made');
  await assert.rejects(scene.play(broken), /^RangeError: w\(\): nothing to do$/);
  await assert.rejects(scene.play(broken), /^RangeError: w\(\): nothing to do$/);
  assert.throws(() => broken.value, /^RangeError: w\(\): nothing to do$/);
  await assert.rejects(async () => broken, /^RangeError: w\(\): nothing to do$/);
  // Awaited, it was played, so a play now is refused as a second play.
  await assert.rejects(scene.play(broken), /^Error: w\(\): it has already played/);
  assert.equal(tries, 1, 'decided once');

  // What it reads failing is its error, when deciding it did not fail first.
  const unreadable = action(scene, 'u()', () => ({ value: undefined, beats: [] }), { ready: Promise.reject(new Error('u(): the layout could not be read')), late: true });
  await assert.rejects(scene.play(unreadable), /^Error: u\(\): the layout could not be read$/);
  // Awaited: it plays itself beat by beat, then ends; awaiting it again gives the same value.
  const awaited = action(scene, 'v()', () => ({ value: 'done', beats: [{ runTime: 0.1, play: () => [new FadeIn(new Circle(), { runTime: 0.1 })] }] }));
  assert.equal(await awaited, 'done');
  assert.equal(await awaited, 'done');
  await assert.rejects(scene.play(awaited), /^Error: v\(\): it has already played/);
});

/** A FadeIn that reads something first, as `s.show` reads a diagram's layout: what it waits for is the promise given. */
class Reads extends FadeIn {
  readonly reading: Promise<unknown>;
  constructor(m: Circle | Rectangle, reading: Promise<unknown>, opts: { runTime?: number } = {}) { super(m, opts); this.reading = reading; }
  override [whenReady](): Promise<unknown> { return this.reading; }
}

test('a play that fails at a turn made later lands what it began: a read that fails, or a refused writer', async () => {
  const { action } = await import('../explain/action.ts');
  const scene = new Scene(new NullSink());
  // What a beat made waits for a read that fails, after the play has begun.
  const first = new FadeIn(new Circle());
  const failing = action(scene, 'a()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => [new Reads(new Rectangle(), Promise.reject(new Error('a(): the layout failed')))] }] }));
  await assert.rejects(scene.play(first, failing), /^Error: a\(\): the layout failed$/);
  assert.deepEqual([first.phase, failing.phase], ['finished', 'finished']);
  assert.equal(scene.phase, 'idle');
  await scene.play(first);
  assert.equal(first.phase, 'finished', 'it plays again');
  // What a beat made, once ready, writes a mobject a FadeOut beside it drives: refused as it begins.
  const c = new Circle(), kept = new FadeIn(new Rectangle());
  const writer = action(scene, 'b()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => [new Reads(c, Promise.resolve())] }] }));
  await assert.rejects(scene.play(kept, writer, new FadeOut(c)), /^Error: b\(\): a \w+, begun at its turn, and a FadeOut both animate a Circle/);
  assert.deepEqual([kept.phase, writer.phase], ['finished', 'finished']);
  await scene.play(kept);
});

test('a beat that makes two, the second throwing as it begins, lands the first, as a play begins and at its turn; its after does not run', async () => {
  const { action } = await import('../explain/action.ts');
  class Boom extends FadeIn { protected override doBegin(): void { throw new Error('boom'); } }
  const ran: string[] = [];
  const twoMade = (scene: Scene, c: Circle) => {
    let fade!: FadeIn;
    const a = action(scene, 'a()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => [fade = new FadeIn(c), new Boom(new Rectangle())], after: () => ran.push('after') }] }));
    return { a, fade: () => fade };
  };
  const scene = new Scene(new NullSink());
  const c = new Circle(), sync = twoMade(scene, c);
  await assert.rejects(scene.play(sync.a), /^Error: boom$/);
  assert.deepEqual([sync.a.phase, sync.fade().phase], ['idle', 'finished']);
  assert.equal(c.style.opacity, 1);
  const d = new Circle(), turn = twoMade(scene, d);
  const sq = new Succession([new FadeIn(new Circle(), { runTime: 0.5 }), turn.a]);
  await assert.rejects(scene.play(sq), /^Error: boom$/);
  assert.deepEqual([sq.phase, turn.fade().phase], ['finished', 'finished']);
  assert.equal(d.style.opacity, 1);
  assert.deepEqual(ran, [], 'a beat whose animations did not all begin runs no after');
  // The action whose begin failed stays unplayed, and plays again.
  await scene.play(new FadeOut(c));
  await assert.rejects(scene.play(sync.a), /^Error: boom$/);
});

test('a play that fails stops a composed action: the beat that began lands with its after, and no later beat is made, nor its end run', async () => {
  const { action } = await import('../explain/action.ts');
  class Boom extends FadeIn { protected override doBegin(): void { throw new Error('boom'); } }
  const done: string[] = [];
  const twoBeats = (scene: Scene) => action(scene, 'a()', () => ({
    value: undefined,
    start: () => done.push('start'),
    beats: [
      { runTime: 1, play: () => { done.push('make 1'); return [new FadeIn(new Circle())]; }, after: () => done.push('after 1') },
      { runTime: 1, play: () => { done.push('make 2'); return [new FadeIn(new Circle())]; }, after: () => done.push('after 2') },
    ],
    end: () => done.push('end'),
  }));
  // Refused as the play begins: the first beat had begun, so it lands and runs its after.
  const scene = new Scene(new NullSink());
  const a = twoBeats(scene);
  await assert.rejects(scene.play(a, new Boom(new Rectangle())), /boom/);
  assert.deepEqual(done, ['start', 'make 1', 'after 1']);
  assert.equal(scene.mobjects.length, 1, 'only the first beat\'s circle is on stage');
  assert.equal(a.phase, 'finished');
  await assert.rejects(scene.play(a), /a\(\): it has already played in a play/);
  // Failing in the second beat's time: the second beat lands; there is no third, and the end never runs.
  done.length = 0;
  const other = new Scene(new NullSink());
  const b = twoBeats(other);
  await assert.rejects(other.play(b, new Succession([new FadeIn(new Circle(), { runTime: 1.5 }), new Boom(new Rectangle())])), /boom/);
  assert.deepEqual(done, ['start', 'make 1', 'after 1', 'make 2', 'after 2']);
  // Stopped, it has played: awaiting it is refused as a second play, and its value is still there.
  await assert.rejects(Promise.resolve(b), /^Error: a\(\): it has already played in a play/);
  assert.equal(b.value, undefined);
  // Awaited, a beat whose play fails stops it too: awaiting again gives the same failure, and its end never runs.
  done.length = 0;
  let frames = 0;
  const failing = new Scene({ frame: async () => { if (++frames === 40) throw new Error('the sink failed'); } });
  const awaited = twoBeats(failing);
  await assert.rejects(Promise.resolve(awaited), /^Error: the sink failed$/);
  await assert.rejects(Promise.resolve(awaited), /^Error: the sink failed$/);
  await assert.rejects(failing.play(awaited), /^Error: a\(\): it has already played/);
  assert.deepEqual(done, ['start', 'make 1', 'after 1', 'make 2']);
});

test('an action whose begin fails after it was decided stays unplayed: it plays again, and its step names it if it never does', async () => {
  const { action } = await import('../explain/action.ts');
  // Its start throws once.
  const scene = new Scene(new NullSink());
  let starts = 0;
  const flaky = action(scene, 'a()', () => ({ value: 1, start: () => { if (++starts === 1) throw new Error('a(): the start failed'); }, beats: [{ runTime: 0.5, play: () => [new FadeIn(new Circle(), { runTime: 0.5 })] }] }));
  await assert.rejects(scene.play(flaky), /^Error: a\(\): the start failed$/);
  assert.equal(flaky.phase, 'idle');
  await scene.play(flaky);
  assert.equal(flaky.phase, 'finished', 'played on the second try');
  // Its first beat throws as it is made: never played, so the step's end names it.
  class Story extends Scene {
    override async construct() {
      await this.step('a');
      const broken = action(this, 'b()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => { throw new Error('b(): the beat failed'); } }] }));
      await this.play(broken).catch(() => {});
      await this.step('next');
    }
  }
  await assert.rejects(new Story(new NullSink()).run(), /^Error: b\(\): it was made in step "a" but never played/);
});

test('what is made at its turn is drawn, and records its evidence, in turn order, whether or not something waits', async () => {
  const { action } = await import('../explain/action.ts');
  const run = async (waits: 'none' | 'first' | 'second') => {
    const c = new Circle(), d = new Rectangle();
    const scene = new Scene(new NullSink());
    const beat = (m: Circle | Rectangle, wait: boolean, kind: string) => action(scene, `${kind}()`, () => ({
      value: undefined,
      beats: [{ runTime: 1, play: () => { const a = wait ? new Reads(m, Promise.resolve()) : new FadeIn(m); a.evidence = () => ({ kind }); return [a]; } }],
    }));
    // Each in a Succession of its own, its turn half way through, in the same frame as the other's.
    await scene.play(
      new Succession([new FadeIn(new Circle({ radius: 0.1 }), { runTime: 0.5 }), beat(c, waits === 'first', 'c')]),
      new Succession([new FadeIn(new Circle({ radius: 0.2 }), { runTime: 0.5 }), beat(d, waits === 'second', 'd')]),
    );
    return { drawn: scene.mobjects.filter((m) => m === c || m === d).map((m) => (m === c ? 'c' : 'd')).join(''), evidence: scene.evidence.map((e) => e.kind).join('') };
  };
  for (const waits of ['none', 'first', 'second'] as const) assert.deepEqual(await run(waits), { drawn: 'cd', evidence: 'cd' }, waits);
  // At the play's start too: two actions handed to one play.
  const c = new Circle(), d = new Rectangle();
  const scene = new Scene(new NullSink());
  const one = action(scene, 'c()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => [new Reads(c, Promise.resolve())] }] }));
  const two = action(scene, 'd()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => [new FadeIn(d)] }] }));
  await scene.play(one, two);
  assert.deepEqual(scene.mobjects, [c, d]);
  // Beside a plain animation listed after it, in a play, a group, and a group inside a Succession:
  // the plain one is drawn, and records its evidence, after what the waiting beat made (B2).
  const beside = async (waits: boolean, form: 'play' | 'group' | 'succession') => {
    const c = new Circle(), d = new Rectangle();
    const scene = new Scene(new NullSink());
    const a = action(scene, 'a()', () => ({ value: undefined, beats: [{ runTime: 1, play: () => { const m = waits ? new Reads(c, Promise.resolve()) : new FadeIn(c); m.evidence = () => ({ kind: 'c' }); return [m]; } }] }));
    const plain = new FadeIn(d);
    plain.evidence = () => ({ kind: 'd' });
    if (form === 'play') await scene.play(a, plain);
    else if (form === 'group') await scene.play(new AnimationGroup([a, plain]));
    else await scene.play(new Succession([new AnimationGroup([a, plain])]));
    return { drawn: scene.mobjects.map((m) => (m === c ? 'c' : m === d ? 'd' : '?')).join(''), evidence: scene.evidence.map((e) => e.kind).join('') };
  };
  for (const form of ['play', 'group', 'succession'] as const)
    for (const waits of [false, true]) assert.deepEqual(await beside(waits, form), { drawn: 'cd', evidence: 'cd' }, `${form}, ${waits ? 'waiting' : 'not waiting'}`);
});

test('a beat that waits and is shorter than a frame still plays, held and then landed, its side effects in order; so does a last beat of no run time', async () => {
  const { action } = await import('../explain/action.ts');
  const scene = new Scene(new NullSink());
  const order: string[] = [];
  const c = new Circle(), d = new Rectangle(), e = new Circle();
  const beat = (name: string, runTime: number, made: () => FadeIn) => ({ runTime, play: () => { order.push(`make ${name}`); return [made()]; }, after: () => order.push(`after ${name}`) });
  const a = action(scene, 'a()', () => ({
    value: undefined,
    beats: [
      beat('1', 0.5, () => new FadeIn(e, { runTime: 0.5 })),
      beat('2', 0.01, () => new Reads(c, new Promise((r) => setTimeout(r, 10)), { runTime: 0.01 })),
      beat('3', 1, () => new FadeIn(d)),
    ],
  }));
  await scene.play(a);
  assert.deepEqual(order, ['make 1', 'after 1', 'make 2', 'after 2', 'make 3', 'after 3']);
  assert.equal(c.style.opacity, 1, 'the short beat landed');
  assert.equal(scene.frameCount, Math.round(1.51 * 30));
  // A last beat of no run time that waits: it begins as the play finishes, and lands.
  const f = new Circle();
  const last = action(scene, 'b()', () => ({ value: undefined, beats: [{ runTime: 0.5, play: () => [new FadeIn(new Circle(), { runTime: 0.5 })] }, { runTime: 0, play: () => [new Reads(f, Promise.resolve(), { runTime: 0 })] }] }));
  await scene.play(last);
  assert.ok(scene.mobjects.includes(f));
  assert.equal(f.style.opacity, 1);
});

test('the diagrams a scene made are counted on that scene, so another run in the same process never changes what a page needs', async () => {
  const { diagramsOn } = await import('../explain/diagrams.ts');
  const a = setUp(), b = setUp();
  assert.deepEqual([diagramsOn(a.scene), diagramsOn(b.scene)], [0, 0]);
  await a.s.show(spec, { build: 'frame' });
  // Before, one counter for the whole process: b's collection, running meanwhile, would have seen a's diagram.
  assert.deepEqual([diagramsOn(a.scene), diagramsOn(b.scene)], [1, 0]);
  await b.s.show(spec, { build: 'frame' });
  await b.s.show(spec, { build: 'frame', box: 'left' });
  assert.deepEqual([diagramsOn(a.scene), diagramsOn(b.scene)], [1, 2]);
});

test('a projected card follows model and emphasis together and keeps its identity across sync', async () => {
  class Stock extends Scene {
    override state = { count: 3 };
    override shown = { marked: false };
    override async construct() {
      const s = stage(this, { heading: false });
      await this.step('stock');
      const entry = s.card((state, shown) => ({
        title: 'Stock', rows: [['Available', state.count]],
        lit: shown.marked ? { row: 'Available', as: 'changed' } : null,
      }));
      const stock = await entry;
      assert.equal(stock, entry.value);
      assert.equal(stock.current.values.get('Available')!.text, '3');
      assert.equal(stock.current.bar.style.opacity, 0);
      const label = stock.current.labels.get('Available')!;
      const other = await s.card(state => ({ rows: [['Available', state.count]], at: 'right' }));
      assert.notEqual(other.current.key, stock.current.key);
      this.state.count++;
      this.shown.marked = true;
      await stock.sync();
      assert.equal(stock.current.values.get('Available')!.text, '4');
      assert.equal(stock.current.bar.style.opacity, 1);
      assert.equal(stock.current.labels.get('Available')!.key, label.key);
      assert.equal(other.current.values.get('Available')!.text, '3');
      await s.clearOverlays();
      assert.ok(!this.mobjects.includes(stock) && !this.mobjects.includes(other));
      if (false) {
        // @ts-expect-error State is inferred from the scene.
        s.card(state => ({ rows: [['Available', state.amount]] }));
      }
    }
  }
  await new Stock(new NullSink()).run();
});

test('a projected card refuses misplaced options or missing rows before entry', () => {
  const { s } = setUp();
  const draw = () => ({ rows: [['Key', 'Value']] as const });
  // @ts-expect-error A projection owns its options.
  assert.throws(() => s.card(draw, { title: 'Ignored' }).value, /return options with rows/);
  for (const bad of [undefined, [], { rows: 'x' }, Object.create(draw())])
    assert.throws(() => s.card(() => bad).value, /object with a rows array/);
});

test('projected code can change lines and focus together, with a stable name for the retained line', async () => {
  class CodeSample extends Scene {
    override state = { lines: ['read()', 'write()'] };
    override shown = { line: 0 };
    override async construct() {
      const s = stage(this, { heading: false });
      const view = await s.code((state, shown) => ({ lines: state.lines, lit: { lines: shown.line } }));
      const before = view.current.code.lines[1]!.key;
      assert.ok(before);
      this.state = { lines: ['open()', 'read()', 'write()'] };
      this.shown.line = 2;
      await view.sync();
      assert.equal(view.current.code.lines[2]!.key, before);
      assert.equal(view.current.code.lines[2]!.text, 'write()');
      assert.match(view.current.describe().parts[2]!.name, /write\(\)/);
      assert.equal(view.current.describe().parts[2]!.mark, 'focused');
      this.shown.line = 3;
      await assert.rejects(async () => await view.sync(), /lit names lines 3..3/);
    }
  }
  await new CodeSample(new NullSink()).run();
});

test('two projections sync together in the scene language and check required fields again on redraw', async () => {
  class Stock extends Scene {
    static meta = { lang: 'fr' };
    override state: { count?: number } = { count: 2 };
    override async construct() {
      const s = stage(this, { heading: false });
      const left = await s.card(st => ({
        key: 'stock', at: 'left', rows: [['Restant', having(st, 'count').count]],
      }));
      const right = await s.card(st => ({ at: 'right', rows: [['Vendu', 2 - having(st, 'count').count]] }));
      assert.notEqual(left.current.key, right.current.key);
      this.state.count = 1;
      await this.play(left.sync(), right.sync());
      assert.match(left.current.describe().what, /valeur étiquetée/);
      assert.match(left.current.describe().parts[0]!.name, /^Restant\s: 1$/);
      assert.match(right.current.describe().parts[0]!.name, /^Vendu\s: 1$/);
      this.state = {};
      await assert.rejects(async () => await left.sync(), /having\(\).*count/);
    }
  }
  await new Stock(new NullSink()).run();
});

test('a projected panel cannot claim a generated identity before or after automatic entry', async () => {
  const { s } = setUp();
  assert.throws(() => s.card(() => ({ key: 'stage:panel:2', rows: [['Stock', 1]] })).value, /reserved/);
  const stock = await s.card(() => ({ rows: [['Stock', 1]] }));
  assert.ok(stock.current.key);
  assert.throws(() => s.code(() => ({ key: stock.current.key!, lines: ['read()'] })).value, /reserved/);
  const fixed = await s.card([['Stock', 2]], { key: 'stage:panel:fixed' });
  assert.equal(fixed.key, 'stage:panel:fixed');
});

test('fixed panel addresses are respected by projected panels in either entry order and during sync', async () => {
  const { scene, s } = setUp();
  const key = 'stage:panel:1';
  const fixed = s.card([['Stock', 3]], { key, at: 'right' });
  const projected = s.card(() => ({ rows: [['Stock', 3]], at: 'left' }));
  await scene.play(fixed, projected);
  assert.equal(fixed.value.key, key);
  const identity = projected.value.current.key!;
  assert.notEqual(identity, key);
  assert.notEqual(projected.value.current.values.get('Stock')!.key, fixed.value.values.get('Stock')!.key);
  await projected.value.sync();
  assert.equal(projected.value.current.key, identity);
  assert.throws(() => s.code(['read()'], { key: identity }).value, /in use by a projected panel/);
  await s.clearOverlays();
  assert.equal((await s.code(['read()'], { key: identity })).key, identity);
  const other = setUp();
  const pending = other.s.code(() => ({ lines: ['read()'] }));
  assert.throws(() => other.s.card([['Stock', 3]], { key: pending.value.current.key! }).value, /in use by a projected panel/);
  await pending;
  await other.s.clear();
  assert.equal((await other.s.card([['Stock', 3]], { key })).key, key);
});
