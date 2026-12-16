// The stage's heading line and number, its camera focus (the heading stays put on screen),
// carry, the annotations and the drawing tool: what each leaves on screen, and that each
// plays without a motion failure and seeks exactly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Code, TransformDiff, Rectangle, Group, VMobject, Text, keyed } from '../src/index.ts';
import { NullSink, renderFrame } from '../src/timeline.ts';
import { StringSink, toSvgString } from '../src/svg.ts';
import { MotionSink, analyzeMotion } from '../src/internal.ts';
import type { Box, Mobject, Vec } from '../src/index.ts';
import { stage } from '../explain/index.ts';
import { loadFonts } from '../explain/testing.ts';
import { dimension, pin, callout } from '../explain/drawing.ts';
import { oneStrokeEach } from '../explain/annotate.ts';
import { restingTextProblems } from '../tools/lib/explain-check.ts';
import { openingOf } from '../explain/look.ts';

/** Run a scene, collecting its motion failures and a probe's readings after each frame. */
async function run<T>(S: import('../src/index.ts').SceneClass, probe: (scene: Scene) => T) {
  const motion = new MotionSink(),
    seen: T[] = [];
  const scene = new S({
    async frame(sc: Scene) {
      await motion.frame(sc);
      seen.push(probe(sc));
    },
  });
  await scene.run();
  return { scene, events: analyzeMotion(motion), seen };
}
/** A box as the camera shows it: in the units of the 16 × 9 home frame. */
function onScreen(scene: Scene, b: Box): Box {
  const [x0, y0, x1, y1] = scene.frame.box()!,
    k = 16 / (x1 - x0),
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  return [(b[0] - cx) * k, (b[1] - cy) * k, (b[2] - cx) * k, (b[3] - cy) * k];
}
const near = (a: Box, b: Box, eps = 1e-3) => a.every((v, i) => Math.abs(v - b[i]!) < eps);

test('a step line sits under a numbered title; a line too wide for one line fails', async () => {
  class Lined extends Scene {
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'A title', line: 'A short line under it.' });
      await this.wait(0.2);
      const keyed = this.mobjects.filter((m) => m.role === 'chrome');
      const line = keyed.find((m) => m instanceof Text && m.text === 'A short line under it.')!;
      const badge = keyed.find((m) => m instanceof Group)!;
      assert.ok(line, 'the line is drawn');
      assert.equal((badge.children[1] as Text).text, '1');
      // Under the title, and above the content area (y < 3.25).
      assert.ok(line.box()![3] <= s.heading.box()![1] + 1e-9);
      assert.ok(line.box()![1] >= 3.25);
      // The heading and its parts draw over anything added later.
      this.add(new Rectangle({ width: 2, height: 2 }));
      assert.ok(this.mobjects.indexOf(s.heading) > this.mobjects.findIndex((m) => m instanceof Rectangle && m.key == null && m.role !== 'backdrop'));
    }
  }
  await new Lined(new NullSink()).run();
  class TooLong extends Scene {
    override async construct() {
      stage(this);
      await this.step('bad', { title: 'T', line: 'word '.repeat(40) });
    }
  }
  await assert.rejects(new TooLong(new NullSink()).run(), /this\.step\(\): the line of step "bad" is .* longer than one line under the heading/);
});

test('focus zooms onto a target below the heading, which stays put on screen at its size', async () => {
  let home: Box | null = null;
  class Focused extends Scene {
    target = new Rectangle({ width: 1, height: 0.5 }).moveTo([3, -2]);
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'Close up', line: 'The heading holds still.' });
      home = s.heading.box()!;
      await s.present({ add: this.target, describe: 'a box' });
      await s.focus(this.target, { margin: 0.2 });
      await this.wait(0.2);
      await s.focus('all');
    }
  }
  const { scene, events, seen } = await run(Focused, (sc) => {
    const heading = sc.mobjects.find((m) => m.role === 'heading' && (m as Text).text === 'Close up');
    return heading ? { heading: onScreen(sc, heading.box()!), frame: sc.frame.box()!, fading: (heading.style.opacity ?? 1) < 1 } : null;
  });
  assert.deepEqual(events, []);
  // Every frame of both camera moves shows the heading where it sits at home.
  const shown = seen.filter((x): x is NonNullable<typeof x> => !!x);
  assert.ok(shown.some((x) => x.frame[2] - x.frame[0] < 15), 'the camera moved');
  for (const x of shown) assert.ok(near(x.heading, home!), JSON.stringify(x));
  // At the closest, the target fills the content area's width or height, inside it.
  const closest = shown.reduce((a, b) => (b.frame[2] - b.frame[0] < a.frame[2] - a.frame[0] ? b : a));
  assert.ok(closest.frame[2] - closest.frame[0] < 16 / 3);
  const t = onScreen({ frame: { box: () => closest.frame } } as unknown as Scene, (scene as Focused).target.box()!);
  assert.ok(t[3] <= 3.25 && t[1] >= -4.25 && t[0] >= -7.55 && t[2] <= 7.55, JSON.stringify(t));
  // Home again exactly.
  assert.deepEqual(scene.frame.box(), [-8, -4.5, 8, 4.5]);
});

test('carry shrinks an object into a box, never enlarges it, and glides there', async () => {
  class Carried extends Scene {
    big = new Rectangle({ width: 6, height: 2 });
    small = new Rectangle({ width: 0.5, height: 0.5 });
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'Carry' });
      await s.present({ add: [this.big, this.small], describe: 'two boxes' });
      await s.carry(this.big, [-7, 1, -4, 3]);
      await s.carry(this.small, [3, -3, 7, 1]);
    }
  }
  const { scene, events } = await run(Carried, () => null);
  assert.deepEqual(events, []);
  const c = scene as Carried;
  const b = c.big.box()!;
  assert.ok(b[0] >= -7 - 1e-6 && b[2] <= -4 + 1e-6 && b[1] >= 1 - 1e-6 && b[3] <= 3 + 1e-6);
  assert.ok(Math.abs(c.small.width() - 0.5) < 1e-6, 'never enlarged');
  assert.ok(near(c.small.box()!, [4.75, -1.25, 5.25, -0.75]));
});

test('annotations keep their words and rest without text problems', async () => {
  class Noted extends Scene {
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'Annotate' });
      const box = new Rectangle({ width: 2, height: 1 }).moveTo([0, -1]);
      await s.present({ add: box, describe: 'a box' });
      const d = dimension(s.drawing, [-1, -1.5], [1, -1.5], '2 units', { offset: -0.3 });
      const p = pin(s.drawing, [1, -0.5], { label: 'corner' });
      const c = callout(s.drawing, box, 'a box', { side: 'left' });
      await s.present({ add: [d, p, c] });
      assert.ok(d.family().some((m) => m instanceof Text && m.text === '2 units'));
      assert.ok(c.family().some((m) => m instanceof Text && m.text === 'a box'));
    }
  }
  const { scene, events } = await run(Noted, () => null);
  assert.deepEqual(events, []);
  assert.deepEqual(restingTextProblems(scene), []);
});

test('draw: the tool rides the tip without jumps, leaves no trace, and the drawing seeks exactly', async () => {
  class Drawn extends Scene {
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'Draw' });
      const many = new VMobject({ stroke: '#000000', strokeWidth: 0.03, fill: 'none' });
      // Strokes far apart, and tiny ones: the hops and the clusters.
      for (let i = 0; i < 12; i++) {
        const x = -6 + i, y = i % 2 ? 1 : -1;
        many.startNewPath([x, y]);
        many.addLineTo([x + (i % 3 ? 0.6 : 0.03), y + 0.02]);
      }
      const drawn = await s.sketch(many, { tool: 'pen', runTime: 2, describe: 'twelve strokes' });
      assert.ok(drawn instanceof Group && drawn.children.length === 12, 'one path per stroke');
      await this.step('two', { title: 'Done' });
      await this.wait(0.2);
    }
  }
  const { scene, events } = await run(Drawn, () => null);
  assert.deepEqual(events, [], JSON.stringify(events.slice(0, 3)));
  // The tool is gone when the play ends: nothing but the strokes, paper and heading parts remain.
  const stageFurniture = (m: Mobject) => {
    for (let a: Mobject | null = m; a; a = a.parent) if (a.role === 'backdrop' || a.role === 'heading' || a.role === 'chrome') return true;
    return false;
  };
  const filled = scene
    .familyMembers()
    .filter((m) => m instanceof VMobject && m.hasPoints() && m.style.fill !== 'none' && (m.style.fillOpacity ?? 1) > 0 && !stageFurniture(m));
  assert.deepEqual(filled, [], 'the tool is left behind');
  for (const t of [0.6, 1.1, 1.7]) {
    const played = new StringSink();
    const full = new Drawn({
      async frame(sc: Scene) {
        if (Math.abs(sc.time - t) < 1e-9) played.frames.push(toSvgString(sc));
      },
    } as never);
    await full.run();
    const seeked = new StringSink();
    await renderFrame(Drawn, Math.round(t * 30), seeked);
    assert.equal(seeked.last(), played.frames.at(-1), `seek at ${t}`);
  }
});

test('oneStrokeEach splits strokes, keeps a lettered fill whole, and splits separate fills', () => {
  const strokes = new VMobject({ stroke: '#000', strokeWidth: 0.02, fill: 'none' });
  for (const x of [0, 1, 2]) {
    strokes.startNewPath([x, 0]);
    strokes.addLineTo([x + 0.5, 0]);
  }
  assert.equal(oneStrokeEach(strokes).children.length, 3);
  // An "o": outer and inner contours overlap, so the counter stays a hole.
  const o = new VMobject({ fill: '#000', fillOpacity: 1, stroke: 'none' });
  const ring = (r: number) => {
    o.startNewPath([r, 0]);
    for (let i = 1; i <= 8; i++) o.addLineTo([r * Math.cos((i / 8) * 2 * Math.PI), r * Math.sin((i / 8) * 2 * Math.PI)] as Vec);
  };
  ring(1);
  ring(0.5);
  assert.equal(oneStrokeEach(o), o);
  // Two dots far apart are two shapes.
  const dots = new VMobject({ fill: '#000', fillOpacity: 1, stroke: 'none' });
  for (const x of [0, 5]) {
    dots.startNewPath([x, 0]);
    dots.addLineTo([x + 0.1, 0]);
    dots.addLineTo([x + 0.1, 0.1]);
  }
  assert.equal(oneStrokeEach(dots).children.length, 2);
  // Inside a group the split replaces the child in place.
  const g = new Group(strokes);
  oneStrokeEach(g);
  assert.ok(g.children[0] instanceof Group && (g.children[0] as Mobject).parent === g);
});

test("a step's line is in the page transcript, without an empty paragraph when absent", async () => {
  const { mkdtemp, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { collectProject } = await import('../tools/lib/explain-project.ts');
  const { buildExplainer } = await import('../tools/lib/explain-build.ts');
  const folder = await mkdtemp(join(tmpdir(), 'explain-line-'));
  await writeFile(
    join(folder, 'lined.ts'),
    `import{Scene,Rectangle}from'rayner';import{stage}from'rayner/explain';export default class L extends Scene{static meta={id:'lined',title:'Lined'};async construct(){const s=stage(this);
await this.step('one',{title:'First',line:'A line & a <tag>.',caption:'The first caption.'});await s.present({ add: new Rectangle(), describe:'a box' });
await this.step('two',{title:'Second',caption:'No line here.'});await s.present({ add: new Rectangle().shift([3,0]), describe:'another box' });}}`,
  );
  const project = await collectProject(join(folder, 'lined.ts'));
  const { html } = await buildExplainer(project, join(folder, 'lined.html'));
  const transcript = html.slice(html.indexOf('<details class="transcript"'), html.indexOf('</details>', html.indexOf('<details class="transcript"')));
  assert.ok(transcript.includes('<p><strong>A line &amp; a &lt;tag&gt;.</strong></p><p>The first caption.</p>'), transcript);
  assert.ok(transcript.includes('>Second</a><p>No line here.</p>'), 'a step without a line has no empty paragraph');
});

test("engine defaults take the stage's palette: an axis, outlines and text drawn without a colour read on its paper", async () => {
  const { Axes, Circumscribe, SurroundingRectangle } = await import('../src/index.ts');
  const { palette } = await import('../explain/palettes.ts');
  const { sceneColors } = await import('../explain/stage.ts');
  const p = palette('pen-and-ink'), emphasis = sceneColors(p).emphasis;
  assert.notEqual(emphasis, p.ink, 'the roles differ on this palette, so the test can tell them apart');
  let seen: Record<string, string | undefined> = {};
  class S extends Scene {
    override async construct() {
      const s = stage(this, { palette: p });
      assert.deepEqual(this.colors, sceneColors(p));
      await this.step('one', { title: 'Defaults' });
      const axes = new Axes({ xRange: [0, 4, 1], yRange: [0, 2, 1], width: 4, height: 2, xLabel: 't' });
      const text = new Text('plain'), given = new Text('given', { color: '#123456' }).shift([3, 0]);
      const outline = new SurroundingRectangle(given), ring = new Circumscribe(text, { keep: true });
      await s.present({ add: [axes, text, given, outline], describe: 'an axis and two words' });
      await this.play(ring);
      seen = {
        axis: axes.xAxis.line.style.stroke, label: axes.xLabel!.children[0]!.style.fill, outline: outline.style.stroke,
        ring: ring.outline.style.stroke, text: text.children[0]!.style.fill, given: given.children[0]!.style.fill,
      };
    }
  }
  await new S(new NullSink()).run();
  assert.deepEqual(seen, { axis: p.ink, label: p.ink, outline: emphasis, ring: emphasis, text: p.ink, given: '#123456' });
});

test('a kept opening holds its subjects through later steps; a step\'s own opening wins for that step; an empty kept call clears them', async () => {
  const seen: string[][] = [];
  class Kept extends Scene {
    override async construct() {
      const s = stage(this);
      const tower = keyed(new Rectangle({ width: 2, height: 1 }), 'tower');
      const note = keyed(new Text('note', { fontSize: 0.4 }).moveTo([3, 0]), 'note');
      const at = () => seen.push(openingOf(this).map((m) => m.key ?? ''));
      await this.step('a'); this.add(tower, note); s.opening(tower, { keep: true }); at();
      await this.step('b'); at();
      await this.step('c'); s.opening(note); at();
      await this.step('d'); at();
      await this.step('e'); s.opening({ keep: true }); at();
      await this.step('f'); at();
    }
  }
  await new Kept(new NullSink()).run();
  assert.deepEqual(seen, [['tower'], ['tower'], ['note'], ['tower'], [], []]);
});

test('a plain code block stays described through successive diff replacements and leaves on clear', async () => {
  await loadFonts();
  const scene = new Scene(new NullSink()), s = stage(scene, { heading: false });
  const a = new Code(['x = 1']), b = new Code(['x = 2']), c = new Code(['x = 3', 'print(x)']);
  const unrelated = new Code(['outside']);
  const picture = () => scene.derivedJson().picture;
  scene.add(unrelated);
  await s.present({ add: a });
  await scene.play(new TransformDiff(a, b));
  assert.deepEqual(picture(), { entries: [{ what: '1 label', items: ['x = 2'] }] });
  await scene.play(new TransformDiff(b, c));
  assert.deepEqual(picture(), { entries: [{ what: '2 labels', items: ['x = 3', 'print(x)'] }] });
  const roots = scene.mobjects.filter(m => m instanceof Code);
  assert.equal(roots.length, 2);
  assert.equal(roots[0], unrelated);
  assert.equal(roots[1], c);
  await s.clearOverlays();
  assert.deepEqual(scene.mobjects.filter(m => m instanceof Code), [unrelated]);
  scene.add(c);
  assert.deepEqual(picture(), { entries: [] }, 'clear releases the automatic registration');
});

test('diff registration leaves custom descriptions, parent groups and untracked code alone', async () => {
  await loadFonts();
  for (const mode of ['explicit', 'source', 'parent', 'child', 'untracked', 'copy', 'in-place'] as const) {
    const scene = new Scene(new NullSink()), s = stage(scene, { heading: false });
    const a = new Code(['before']), b = new Code(['after']);
    if (mode === 'untracked') scene.add(a);
    else if (mode === 'child') scene.add(new Group(s.keep(a)));
    else if (mode === 'parent') await s.present({ add: new Group(a) });
    else if (mode === 'source') await s.present({ add: a, describe: 'Only the original' });
    else await s.present({ add: a });
    if (mode === 'explicit') s.keep(b, { describe: 'Author’s description' });
    const options = { replace: mode !== 'in-place', fromCopy: mode === 'copy' };
    await scene.play(new TransformDiff(a, b, options));
    if (mode === 'copy') {
      assert.ok(scene.mobjects.includes(a) && scene.mobjects.includes(b));
      scene.remove(a);
    }
    if (mode === 'in-place') {
      assert.ok(scene.mobjects.includes(a) && !scene.mobjects.includes(b));
      scene.remove(a).add(b);
    }
    const entries = mode === 'explicit' ? [{ what: 'Author’s description', items: [] }]
      : mode === 'parent' ? [{ what: '1 label', items: ['after'] }] : [];
    assert.deepEqual(scene.derivedJson().picture, { entries }, mode);
    await s.clearOverlays();
    assert.equal(scene.familyMembers().includes(b), mode !== 'explicit' && mode !== 'parent', mode);
  }
});

test('the last diff frame names exactly the landed lines even when there is no caption hold', async () => {
  class Edit extends Scene {
    override async construct() {
      const s = stage(this, { heading: false });
      const a = new Code(['const n = 5', 'n < 5  // false']);
      const b = new Code(['const n = 5', 'n < 6  // true']);
      await this.step('before');
      await s.present({ add: a, runTime: 0.2 });
      await this.step('edit');
      await this.play(new TransformDiff(a, b, { runTime: 0.5 }));
    }
  }
  const frames = new StringSink(), scene = new Edit(frames);
  await scene.run();
  const end = scene.frameCount;
  assert.equal(end, 21);
  assert.equal(frames.frames.length, end + 1);
  const final = await renderFrame(Edit, end);
  assert.equal(toSvgString(final), frames.frames[end]);
  const expected = { entries: [{ what: '2 labels', items: ['const n = 5', 'n < 6  // true'] }], changed: ['n < 6  // true'] };
  assert.deepEqual(scene.derivedJson().picture, expected);
  assert.deepEqual(final.derivedJson().picture, expected);
});

test('simultaneous code descriptions follow eased progress independently, including motion back from the target', async () => {
  await loadFonts();
  const frames: unknown[] = [];
  const scene = new Scene({ async frame(s) { frames.push(s.derivedJson().picture); } });
  const s = stage(scene, { heading: false });
  const left = s.keep(new Code(['left v1'])), right = s.keep(new Code(['right v1']));
  scene.add(left, right);
  await scene.play(
    new TransformDiff(left, new Code(['left v2']), { runTime: 0.2, rateFunc: t => 2 * Math.min(t, 1 - t) }),
    new TransformDiff(right, new Code(['right v2']), { runTime: 0.2, rateFunc: t => Math.min(1, 2 * t) }),
  );
  assert.equal(frames.length, 6);
  assert.deepEqual(frames[2], { entries: [{ what: '2 labels', items: ['left v2', 'right v2'] }] });
  assert.match(JSON.stringify(frames[5]), /left v1/);
  assert.doesNotMatch(JSON.stringify(frames[5]), /right v1/);
});

test('a diff endpoint reads kept labels in the same order as playback after cleanup', async () => {
  for (const preKept of [false, true]) {
    class Edit extends Scene {
      override async construct() {
        const s = stage(this, { heading: false });
        const a = new Code(['A']), b = new Code(['B']), c = new Code(['C']);
        this.add(s.keep(a), s.keep(c));
        if (preKept) s.keep(b);
        await this.wait(0.2);
        await this.step('edit');
        await this.play(new TransformDiff(a, b, { runTime: 0.5 }));
      }
    }
    const scene = new Edit(new NullSink());
    await scene.run();
    const final = await renderFrame(Edit, scene.frameCount);
    const items = preKept ? ['C', 'B'] : ['B', 'C'];
    const expected = { entries: [{ what: '2 labels', items }], changed: ['B'] };
    assert.deepEqual(scene.derivedJson().picture, expected);
    assert.deepEqual(final.derivedJson().picture, expected);
  }
});
