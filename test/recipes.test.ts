import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Succession, linear, keyed, StringSink, renderFrame, toSvgString } from 'rayner';
import { traceScene, TraceSink, sampleAnimation, pictureWordsAt } from 'rayner/testing';
import { requestScene, route } from '../recipes/document.ts';
import ExtensionScene, { Diamond, StatusBadge } from '../recipes/extensions.ts';
import ContinuousScene, { orbit, makeOrbit, FollowAngle } from '../recipes/continuous.ts';
import { outputs, recipes } from '../recipes/render.ts';
import { SampledOrbit, MorphedOrbit, invariantFailures } from '../recipes/invariants.ts';
import SharedOrbit from '../recipes/shared-orbit.ts';
import HowRaynerWorks from '../recipes/how-rayner-works/scene.ts';

test('document recipe accepts data, computes both routes, and exposes the model result in picture text and trace', async () => {
  for (const cached of [false, true]) {
    const expected = cached ? 'cache' : 'database';
    assert.equal(route({ cached }), expected);
    const input = { cached }, SceneClass = requestScene(input);
    input.cached = !cached;
    const result = await outputs(SceneClass, 1e6);
    assert.deepEqual(result.state, { cached, destination: expected });
    assert.equal(result.trace.steps.length, 3);
    assert.deepEqual(result.trace.steps[1]!.after, { cached, destination: expected });
    // The route the model chose, and the readout's sync recording what its morph paired as it began
    const evidence = result.trace.steps[1]!.evidence!;
    assert.deepEqual(evidence.filter((e) => e.kind === 'route'), [{ kind: 'route', cached, destination: expected }]);
    assert.ok(evidence.some((e) => e.kind === 'match'));
  }
});

test('document recipe refuses an input whose value the state could not hold', () => {
  assert.throws(() => requestScene({ cached: 'yes' } as unknown as { cached: boolean }), /cached must be a boolean/);
});

test('custom geometry owns its copy and a copied composite exposes its own children', () => {
  const diamond = new Diamond(), copy = diamond.copy();
  assert.deepEqual(diamond.box(), [-1, -1, 1, 1]);
  copy.shift([4, 0]);
  assert.deepEqual(diamond.box(), [-1, -1, 1, 1]);
  assert.deepEqual(copy.box(), [3, -1, 5, 1]);
  assert.notEqual(copy.subpaths[0], diamond.subpaths[0]);
  const badge = new StatusBadge('queued'), clone = badge.copy();
  clone.label.setText('done');
  assert.equal(badge.label.text, 'queued');
  assert.equal(clone.label.text, 'done');
  assert.equal(clone.shape.parent, clone);
});

test('the extensions recipe describes the row of status badges before and after a rename', async () => {
  const trace = await traceScene(ExtensionScene);
  assert.equal(pictureWordsAt(trace, 'badges').full, 'Status badge: queued. Status badge: running. Status badge: done.');
  assert.equal(pictureWordsAt(trace, 'rename').full, 'Status badge: queued. Status badge: working. Status badge: done.');
});

test('one parameter keeps the point on the circle at intermediate values, preserves identity, and resamples without history', () => {
  const rig = makeOrbit(), parts = [rig.dot, rig.radius, rig.readout];
  const animation = new FollowAngle(rig, Math.PI);
  for (const alpha of [0.5, 0.9, 0.1, 0.5, 1, 0]) {
    sampleAnimation(animation, alpha);
    const [x, y] = rig.dot.center();
    assert.ok(Math.abs(x - 3 * Math.cos(Math.PI * alpha)) < 1e-5);
    assert.ok(Math.abs(y - 3 * Math.sin(Math.PI * alpha)) < 1e-5);
    assert.ok(Math.abs(Math.hypot(x, y) - 3) < 1e-5);
    assert.equal(rig.readout.text, (Math.PI * alpha).toFixed(2));
    const end = rig.radius.end();
    assert.ok(Math.abs(end[0] - x) < 1e-5 && Math.abs(end[1] - y) < 1e-5);
    [rig.dot, rig.radius, rig.readout].forEach((part, i) => assert.equal(part, parts[i]));
  }
  for (const bad of [NaN, Infinity, -1, Math.PI + 1]) assert.throws(() => orbit(bad), /finite and in/);
});

test('parameter recipe seeks to played SVGs and traces agree with full playback', async () => {
  const full = new StringSink(); await new ContinuousScene(full).run();
  for (const frame of [0, 3, 15, 27, 30]) {
    const scene = await renderFrame(ContinuousScene, frame);
    assert.equal(toSvgString(scene), full.frames[frame]);
    assert.ok(Math.abs(scene.state.angle - (frame / 30) * Math.PI) < 1e-12);
  }
  const fullTrace = new TraceSink({ skipUntil: 0 }); await new ContinuousScene(fullTrace).run();
  assert.deepEqual((await traceScene(ContinuousScene)).steps, fullTrace.steps());
});

test('parameter animations capture starts in succession and reject another writer to a dependent object', async () => {
  class RoundTrip extends Scene {
    override state = { angle: 0 };
    override async construct() {
      const rig = makeOrbit();
      const publish = (sample: ReturnType<typeof orbit>) => { this.state = { angle: sample.angle }; };
      await this.play(new Succession([
        new FollowAngle(rig, Math.PI, publish, { runTime: 0.5 }),
        new FollowAngle(rig, 0, publish, { runTime: 0.5 }),
      ]), { rateFunc: linear });
    }
  }
  const scene = await renderFrame(RoundTrip, 45, { skipUntil: Infinity, async frame() {} }, { fps: 60 });
  assert.ok(Math.abs(scene.state.angle - Math.PI / 2) < 1e-12);
  class Conflicting extends Scene {
    override async construct() {
      const rig = makeOrbit();
      await this.play(new FollowAngle(rig, Math.PI), rig.dot.animate.shift([1, 0]));
    }
  }
  await assert.rejects(new Conflicting({ skipUntil: Infinity, async frame() {} }).run(), /only once/);
});

test('every supported recipe produces nonempty SVG, its state and a named-step trace through public APIs', async () => {
  assert.deepEqual(Object.keys(recipes), ['document', 'extensions', 'continuous', 'choreography', 'invariants', 'shared-orbit']);
  for (const SceneClass of Object.values(recipes)) {
    const result = await outputs(SceneClass);
    assert.match(result.svg, /^<svg/);
    assert.ok(result.state && typeof result.state === 'object');
    assert.ok(result.trace.steps.length >= 2);
  }
});

test('one shared orbit sample keeps both mounted views consistent on every frame and after seeking', async () => {
  const full = new StringSink();
  let checked = 0;
  await new SharedOrbit({ async frame(scene) {
    await full.frame(scene);
    if (!scene.find('orbit:point') || !scene.find('orbit:radius')) return;
    const angle = scene.stateJson().angle as number;
    const point = scene.find('orbit:point')!.children[0] as { center(): number[] };
    const radius = scene.find('orbit:radius')!.children[0] as unknown as { end(): number[] };
    const expected = [3 * Math.cos(angle), 3 * Math.sin(angle)];
    for (const got of [point.center(), radius.end()]) for (let i = 0; i < 2; i++) assert.ok(Math.abs(got[i]! - expected[i]!) < 1e-5);
    checked++;
  } }).run();
  assert.ok(checked >= 30, 'intermediate frames were actually checked');
  for (const frame of [0, 7, 15, 30]) assert.equal(toSvgString(await renderFrame(SharedOrbit, frame)), full.frames[frame]);
});

test('invariant recipe: the sampled orbit holds its claim on every frame, the morphed one fails exactly where it cuts across', async () => {
  const held = await invariantFailures(SampledOrbit);
  assert.deepEqual(held.failures, []);
  assert.deepEqual(held.vacuous, []);
  assert.equal(held.held['the dot stays on its circle'], held.checked['the dot stays on its circle'], 'it held on every frame it ran');
  assert.ok(held.checked['the dot stays on its circle']! > 30, 'the claim was checked on every frame of the run');
  const broken = await invariantFailures(MorphedOrbit);
  assert.ok(broken.failures.length > 0);
  assert.ok(broken.failures.every((f) => f.invariant === 'the dot stays on its circle' && f.step === 'turn'));
  // Half way, a straight morph passes through the centre: the dot is a whole radius off its circle
  assert.ok(broken.failures.some((f) => f.message === 'the dot is 2.000 off its circle'), JSON.stringify(broken.failures.slice(0, 3)));
  // The same run can feed another sink: invariants ride along with whatever else is watching
  const frames: number[] = [];
  await invariantFailures(SampledOrbit, { async frame(scene) { frames.push(scene.frameCount); } });
  // Every frame but the one run() draws before construct() registers the claim
  assert.equal(frames.length, held.checked['the dot stays on its circle']! + 1);
  assert.ok(Object.hasOwn(recipes, 'invariants'));
});

test('a claim that reads a misspelt key finds nothing on every frame: it is reported as vacuous, not as held', async () => {
  const { Scene, Dot, linear } = await import('rayner');
  const { view } = await import('rayner/explain');
  class Misspelt extends Scene {
    override state = { angle: 0 };
    override async construct() {
      const dot = view(this, (st) => keyed(new Dot().moveTo([2 * Math.cos(st.angle as number), 2 * Math.sin(st.angle as number)]), 'orbit:dot'), { place: false });
      this.add(dot);
      this.addInvariant('the dot stays on its circle', (scene) => {
        const found = scene.find('orbit:dto');
        if (!found) return;
        return Math.abs(Math.hypot(...found.center()) - 2) <= 1e-3 || 'off its circle';
      });
      await this.step('turn');
      await dot.tween((t) => ({ angle: t }), { runTime: 0.3, rateFunc: linear });
    }
  }
  const result = await invariantFailures(Misspelt);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.vacuous, ['the dot stays on its circle']);
  assert.equal(result.held['the dot stays on its circle'], undefined);
});

test('a move preserves the vacancy count and a departure changes it in the accessible picture', async () => {
  const trace = await traceScene(HowRaynerWorks);
  assert.deepEqual(trace.steps.map(stop => stop.after), [
    { ada: 'A', bo: true }, { ada: 'B', bo: true }, { ada: 'B', bo: false },
  ]);
  assert.deepEqual(['row', 'move', 'leave'].map(step => pictureWordsAt(trace, step).full), [
    'Ada in A. Bo in C. One seat free.',
    'Ada in B. Bo in C. One seat free.',
    'Ada in B. Bo is away. Two seats free.',
  ]);
});

test('Ada crosses the gap while the seats, Bo and the vacancy sign stay put', async () => {
  const trace = await traceScene(HowRaynerWorks);
  const move = trace.steps.find(step => step.step === 'move')!;
  const before = await renderFrame(HowRaynerWorks, move.frame0 - 1);
  const center = (scene: Scene, key: string) => {
    const found = scene.familyMembers().filter(m => m.key === key);
    assert.equal(found.length, 1, key);
    return found[0]!.center();
  };
  const [a] = center(before, 'seat:A'), [b] = center(before, 'seat:B');
  assert.ok(Math.abs(center(before, 'Ada')[0] - a) < 1e-6);
  let sawTravel = false, last = a;
  const scene = new HowRaynerWorks({
    async frame(at) {
      assert.ok(at instanceof HowRaynerWorks);
      if (at.state.ada !== 'B' || !at.state.bo) return;
      for (const key of ['seat:A', 'seat:B', 'seat:C', 'Bo', 'vacancies']) {
        assert.deepEqual(center(at, key), center(before, key), key);
      }
      const [x] = center(at, 'Ada');
      assert.ok(last <= x && x <= b);
      if (a + 0.1 < x && x < b - 0.1) sawTravel = true;
      last = x;
    },
  });
  await scene.run();
  assert.ok(sawTravel);
  assert.equal(last, b);
});
