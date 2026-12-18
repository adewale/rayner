import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderAsync } from '@resvg/resvg-js';
import { Animation, Circle, FadeIn, FadeOut, Group, Scene, Succession, Text, Transform, keyed, linear, toSvgString } from '../src/index.ts';
import type { SceneClass } from '../src/index.ts';
import { KeyedMotionSink } from '../src/internal.ts';
import { Machine } from '../explain/drawing.ts';
import { view } from '../explain/view.ts';
import { liveSteps, runLive } from '../explain/live.ts';
import { stage, loadFonts } from '../explain/testing.ts';
import { KeySink, exploreMachines } from '../tools/lib/explain-check.ts';

await loadFonts();

function jumpScene(key: string, nestedMoves = false): SceneClass {
  return class extends Scene {
    override state = { right: false };
    override async construct() {
      const s = stage(this, { heading: false });
      const dot = (x: number) => new Circle({ radius: 0.36, fill: '#ed9314', stroke: 'none' }).moveTo([x, 0]);
      const panel = view(this, st => new Group(
        keyed(new Group(keyed(dot(nestedMoves ? (st.right ? 6 : 2) : -4), 'key')), 'nest'),
        keyed(dot(st.right ? 2 : -2), key),
      ), { place: false });
      const machine = new Machine(this, { start: this.state, events: ['go'], views: [panel],
        next: st => ({ right: !st.right }), runTime: 1,
        transition: { go: t => new Transform(panel.current, t.target(panel), { runTime: 1, rateFunc: x => x < 0.5 ? 0 : 1 }) } });
      await this.step('read');
      await s.present({ add: panel, describe: () => this.state.right ? 'Dots on right' : 'Dots on left' });
      machine.offer();
    }
  };
}

async function explored(Source: SceneClass) {
  const ran = await new Source({ async frame() {} }).run();
  const [result] = await exploreMachines(ran, Source);
  assert.ok(result);
  assert.deepEqual(result.problems, []);
  return { ran, result };
}

/** Snapshot SVG strings during the event; native work consumes immutable inputs afterward. */
async function nativeEvent(Source: SceneClass, event: string) {
  const scene = await new Source({ async frame() {} }).run(), place = liveSteps(scene).get('read');
  assert.ok(place);
  const svgs: string[] = [];
  await runLive(Source, 'read', place, [event], { animate: { async frame(frame) { svgs.push(toSvgString(frame, { width: 480, cull: true })); } } });
  const pixels: Buffer[] = [];
  for (const svg of svgs) {
    const image = await renderAsync(svg, { font: { loadSystemFonts: false } });
    pixels.push(image.pixels); // Read the native pixel buffer once.
  }
  return pixels;
}

test('a flat slash key and a nested address stay distinct in both machine jump directions, with identical native paint to a renamed control', async () => {
  const Slash = jumpScene('nest/key'), Control = jumpScene('nest:key');
  for (const Source of [Slash, Control]) {
    const { result } = await explored(Source);
    assert.equal(result.motion.length, 2, result.motion.join('\n'));
    assert.ok(result.motion.every(line => line.includes('moved 4.00 units')));
    assert.ok(result.motion.some(line => line.startsWith('go: jump:')));
    assert.ok(result.motion.some(line => line.startsWith('after go, go: jump:')));
  }
  const slash = await nativeEvent(Slash, 'go'), control = await nativeEvent(Control, 'go');
  assert.equal(slash.length, 33);
  assert.equal(control.length, slash.length);
  assert.ok(slash.every((pixels, i) => pixels.equals(control[i]!)), 'renaming only a diagnostic key changes no pixels');
  assert.equal(slash.filter((pixels, i) => i > 0 && !pixels.equals(slash[i - 1]!)).length, 1, 'one actual painted snap');
});

test('only tuple ancestors suppress a shared jump; slash, quote and backslash keys retain their own findings and names', async () => {
  for (const key of ['nest/key', 'nest["key"]', 'nest\\key']) {
    const { result } = await explored(jumpScene(key, true));
    assert.equal(result.motion.length, 4, result.motion.join('\n'));
    assert.equal(result.motion.filter(line => line.includes('part “nest”')).length, 2, 'the true nested child shares its parent jump');
    assert.equal(result.motion.filter(line => line.includes(`part “${key}”`)).length, 2, 'the independent flat key retains its complete name');
    assert.ok(result.motion.filter(line => line.includes(`part “${key}”`)).every(line => line.includes(JSON.stringify([key]))), 'ambiguous-looking display uses a readable tuple');
  }
});

function wordScene(grouped: boolean): SceneClass {
  return class extends Scene {
    override state = { reading: 'ready' };
    override async construct() {
      const s = stage(this, { heading: false });
      const gauge = view(this, st => {
        const words = keyed(new Text(st.reading, { fontSize: 0.8 }), 'gauge');
        return grouped ? new Group(words) : words;
      });
      const machine = new Machine(this, { start: this.state, events: ['short', 'long'], views: [gauge], limit: 3,
        next: (_st, event) => ({ reading: event }), runTime: 1 });
      await this.step('read');
      await s.present({ add: gauge, describe: () => this.state.reading });
      machine.offer();
    }
  };
}

test('default machine whole-word replacement passes for root and grouped Text while their native event frames agree', async () => {
  const Root = wordScene(false), Grouped = wordScene(true);
  for (const Source of [Root, Grouped]) assert.deepEqual((await explored(Source)).result.motion, []);
  const root = await nativeEvent(Root, 'long'), grouped = await nativeEvent(Grouped, 'long');
  assert.equal(root.length, 32);
  assert.equal(grouped.length, root.length);
  assert.ok(root.every((pixels, i) => pixels.equals(grouped[i]!)), 'structural wrapper changes no native paint');
  assert.ok(!root[0]!.equals(root.at(-1)!), 'the visible word actually changed');
});

test('a genuine unchanged root word blink still fails', async () => {
  class Blink extends Scene {
    override async construct() {
      const words = keyed(new Text('ready', { fontSize: 0.8 }), 'gauge');
      this.add(words);
      await this.step('blink');
      await this.play(new Succession([new FadeOut(words, { runTime: 0.5 }), new FadeIn(words, { runTime: 0.5 })]));
    }
  }
  const sink = new KeyedMotionSink();
  await new Blink(sink).run();
  const blinks = sink.finish().filter(finding => finding.kind === 'flicker');
  assert.equal(blinks.length, 1);
  assert.equal(blinks[0]!.key, 'gauge');
  assert.match(blinks[0]!.detail, /“ready”/);
});


test('root Text replacement follows the painted words when easing returns to its source', async () => {
  const snapshots: string[] = [];
  class Return extends Scene {
    override state = { reading: 'ready' };
    override async construct() {
      const gauge = view(this, st => keyed(new Text(st.reading, { fontSize: 0.8 }), 'gauge'));
      this.add(gauge);
      await this.step('return');
      snapshots.push(toSvgString(this, { width: 480 }));
      this.state.reading = 'long';
      await this.play(gauge.sync({ match: { by: 'key', text: 'whole' }, runTime: 2, rateFunc: x => x < 0.5 ? 2 * x : 2 - 2 * x }));
      assert.equal(gauge.current.text, 'ready');
      snapshots.push(toSvgString(this, { width: 480 }));
    }
  }
  const sink = new KeyedMotionSink();
  await new Return(sink).run();
  assert.deepEqual(sink.finish(), []);
  assert.equal(snapshots.length, 2);
  const before = await renderAsync(snapshots[0]!, { font: { loadSystemFonts: false } });
  const after = await renderAsync(snapshots[1]!, { font: { loadSystemFonts: false } });
  assert.ok(before.pixels.equals(after.pixels), 'reverse easing restores the same painted word');
});

test('an explicit whole-word matched replacement of unchanged root Text still reports a blink', async () => {
  class Blink extends Scene {
    override async construct() {
      const words = keyed(new Text('ready', { fontSize: 0.8 }), 'gauge');
      this.add(words);
      await this.step('blink');
      await this.play(new Transform(words, words.copy(), { match: { by: 'key', text: 'whole' }, staged: true, replace: false, runTime: 1 }));
    }
  }
  const sink = new KeyedMotionSink();
  await new Blink(sink).run();
  const blinks = sink.finish().filter(finding => finding.kind === 'flicker');
  assert.equal(blinks.length, 1);
  assert.match(blinks[0]!.detail, /“ready”/);
});

test('actual duplicate keys retain the independent admission error and ambiguous motion treatment', async () => {
  class Duplicates extends Scene {
    override async construct() {
      this.add(keyed(new Circle({ radius: 0.3 }), 'nest/key'), keyed(new Circle({ radius: 0.3 }).moveTo([2, 0]), 'nest/key'));
      await this.step('duplicates');
      await this.wait(0.1);
    }
  }
  const keys = new KeySink(), motion = new KeyedMotionSink();
  await new Duplicates({ async frame(scene, dt) { await motion.frame(scene, dt); }, async stepEnd(scene, step) { await keys.stepEnd(scene, step); } }).run();
  assert.equal(keys.problems.length, 1);
  assert.match(keys.problems[0]!, /nest\/key/);
  assert.deepEqual(motion.finish(), []);
});


test('a slash-prefixed independent label cannot borrow a travelling token ancestry exemption', async () => {
  class Early extends Scene {
    override async construct() {
      await this.step('deliver');
      const token = keyed(new Circle({ radius: 0.3, fill: '#ed9314', stroke: 'none' }).moveTo([-3, 0]), 'nest');
      const answer = keyed(new Text('arrived', { fontSize: 0.8 }).moveTo([3, 1]), 'nest/key');
      await this.play(new Succession([
        new FadeIn(token, { runTime: 0.1 }),
        new Transform(token, token.copy().moveTo([3, 0]), { runTime: 1.2, rateFunc: linear }),
        new FadeOut(token, { runTime: 0.1 }),
      ]), new Succession([new Animation(new Group(), { runTime: 0.5 }), new FadeIn(answer, { runTime: 0.1 })]));
    }
  }
  const sink = new KeyedMotionSink();
  await new Early(sink).run();
  const early = sink.finish().filter(finding => finding.kind === 'early words');
  assert.equal(early.length, 1);
  assert.equal(early[0]!.key, 'nest/key');
  assert.equal(early[0]!.path, JSON.stringify(['nest/key']));
});

test('a retained matched Text frame attributes a later unchanged blink to the word it actually paints', async () => {
  class Repeated extends Scene {
    override async construct() {
      const words = keyed(new Text('ready', { fontSize: 0.8 }), 'gauge');
      const target = () => keyed(new Text('long', { fontSize: 0.8 }), 'gauge');
      this.add(words);
      await this.step('change');
      await this.play(new Transform(words, target(), { match: { by: 'key', text: 'whole' }, staged: true, replace: false, runTime: 1 }));
      await this.step('blink');
      await this.play(new Transform(words, target(), { match: { by: 'key', text: 'whole' }, staged: true, replace: false, runTime: 1 }));
    }
  }
  const sink = new KeyedMotionSink();
  await new Repeated(sink).run();
  const blinks = sink.finish().filter(finding => finding.kind === 'flicker');
  assert.equal(blinks.length, 1);
  assert.match(blinks[0]!.segment, /blink/);
  assert.match(blinks[0]!.detail, /“long”/);
});


test('copies and restored matched Text keep genuine blinks distinct from changed words with the same native frames', async () => {
  for (const nextWord of ['long', 'short']) {
    let reference: Buffer[] | undefined;
    for (const mode of ['retain', 'copy', 'restore']) {
      const snapshots: string[] = [], resting: string[] = [];
      class Repeated extends Scene {
        override async construct() {
          let words = keyed(new Text('ready', { fontSize: 0.8 }), 'gauge');
          const replace = (word: string) => new Transform(words, keyed(new Text(word, { fontSize: 0.8 }), 'gauge'),
            { match: { by: 'key', text: 'whole' }, staged: true, replace: false, runTime: 1 });
          this.add(words);
          await this.step('change');
          await this.play(replace('long'));
          if (mode === 'copy') {
            const original = words;
            this.remove(original);
            words = original.copy();
            this.add(words);
            original.setText('discarded').setOpacity(0);
          }
          if (mode === 'restore') words.saveState().restore();
          await this.step('second');
          resting.push(toSvgString(this, { width: 480 }));
          await this.play(replace(nextWord));
          resting.push(toSvgString(this, { width: 480 }));
        }
      }
      const sink = new KeyedMotionSink();
      await new Repeated({ async frame(scene, dt) {
        await sink.frame(scene, dt);
        if (scene.currentStep?.path === 'second') snapshots.push(toSvgString(scene, { width: 480 }));
      } }).run();
      const blinks = sink.finish().filter(finding => finding.kind === 'flicker');
      assert.equal(blinks.length, nextWord === 'long' ? 1 : 0, `${mode}: ${JSON.stringify(blinks)}`);
      if (nextWord === 'long') {
        assert.match(blinks[0]!.segment, /second/);
        assert.match(blinks[0]!.detail, /“long”/);
      }
      assert.equal(snapshots.length, 30);
      const pixels: Buffer[] = [];
      for (const svg of snapshots) {
        const image = await renderAsync(svg, { font: { loadSystemFonts: false } });
        pixels.push(image.pixels);
      }
      if (reference) assert.ok(pixels.every((frame, i) => frame.equals(reference![i]!)), `${mode}: copying diagnostic state changes no paint`);
      else reference = pixels;
      assert.equal(resting.length, 2);
      const before = await renderAsync(resting[0]!, { font: { loadSystemFonts: false } });
      const after = await renderAsync(resting[1]!, { font: { loadSystemFonts: false } });
      assert.equal(before.pixels.equals(after.pixels), nextWord === 'long', 'the unchanged control returns to the same word; the changed control paints a different word');
    }
  }
});
