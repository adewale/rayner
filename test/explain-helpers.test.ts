// The explain package's own contracts that are not a Diagram's or a panel's:
// the stage's palette and evidence, snapshot validation and resolution
// (explain/diagram-snapshot.ts), the colours and regions in
// explain/look.ts, and the HTML escaping in explain/trace.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Scene, Rectangle, Text } from '../src/index.ts';
import { NullSink } from '../src/timeline.ts';
import { stage, traceScene, loadFonts } from '../explain/testing.ts';
import { regionBox, label } from '../explain/drawing.ts';
import { view, isView } from '../explain/view.ts';
import { paletteOf, paperOf } from '../explain/stage.ts';
import { sceneIdOf } from '../explain/project.ts';
import { REGIONS } from '../explain/look.ts';
import { assertStepState, assertSteps, diagramFindings, diagramOf, loadProject, loadSnapshots, pictureWordsAt, withSettings } from '../explain/testing.ts';
import { bindSnapshots } from '../explain/internal.ts';
import { takeMissingGlyphs } from '../src/fonts.ts';
import FontMetrics from '../scenes/explainers/font-metrics/scene.ts';
import GreekLettering from './fixtures/lettering/scene.ts';
import { edgePartOf, diagramKey, snapshotResolver, useDiagrams, resolverOf, RENDERER } from '../explain/diagram-snapshot.ts';
import type { DiagramSnapshot } from '../explain/drawing.ts';
import type { StageOptions } from '../explain/index.ts';
import { raised, rule, emphasis, soft, good, bad, dimOpacity, seenSource } from '../explain/look.ts';
import type { SeenSource } from '../explain/look.ts';
import { PALETTES, palette } from '../explain/palettes.ts';
import { Diagram } from '../explain/diagrams.ts';
import { htmlEscape } from '../explain/trace.ts';
import { parseColor, lerpColor } from '../src/color.ts';
import { fc, params } from './lib/pbt.ts';
import { snapshot as randomSnapshot, hexColor, fixedSnapshot, square } from './lib/random-snapshot.ts';

// Imported labels are outlined with the embedded fonts.
await loadFonts();

const spec = { source: 'graph LR\nA -->|hello| B', style: 'nord' };
function fixture(): DiagramSnapshot {
  const shape = (x: number) => square(x, { fill: '#fff', stroke: '#000' });
  return fixedSnapshot(
    spec,
    [
      { id: '__frame', role: 'frame', kind: 'shape', shapes: [shape(0)] },
      { id: 'A', role: 'node', kind: 'shape', shapes: [shape(0)] },
      { id: 'B', role: 'node', kind: 'shape', shapes: [shape(3)] },
      {
        id: 'edge:A->B#0',
        role: 'edge',
        kind: 'connector',
        shapes: [shape(1)],
        from: 'A',
        to: 'B',
        route: [
          [0.25, 0],
          [2.75, 0],
        ],
      },
      { id: 'edge-label:A->B#0', owner: 'edge:A->B#0', role: 'edge-label', kind: 'text', shapes: [shape(1.5)] },
    ],
    { palette: { paper: '#123456', ink: '#fff', accent: '#ff0', muted: '#aaa' } },
  );
}

// ---- explain/stage.ts ------------------------------------------------------------

test('diagram traversal evidence survives model replacement without reserving domain keys; hidden parts stay off stage', async () => {
  class Demo extends Scene {
    override state: { answer?: number } = {};
    override async construct() {
      const s = stage(this);
      await this.step('frame');
      const d = await s.show(spec, { build: 'frame' });
      assert.equal(paperOf(this), '#123456');
      // The camera can frame a part that is not drawn yet without drawing it.
      await d.enlarge(['A']);
      assert.ok(!this.familyMembers().some((m) => m.key === 'A'));
      await d.reveal(['A', 'B', 'edge:A->B#0']);
      assert.equal(d.get('edge-label:A->B#0').parent, d.get('edge:A->B#0'), 'a link carries the label it owns');
      await d.walk([['A', 'B']]);
      this.state = { answer: 42 }; // Model replacement must not erase helper evidence.
    }
  }
  const trace = await traceScene(bindSnapshots(Demo, { [diagramKey(spec)]: fixture() }));
  assert.deepEqual(trace.steps[0]!.evidence!.filter(e => e.kind === 'diagram-walk'), [{ kind: 'diagram-walk', step: 'frame', from: 'A', to: 'B', edge: 'edge:A->B#0' }]);
  assert.ok(!Object.hasOwn(trace.steps[0]!.after, 'walks'));
  assert.equal(trace.steps[0]!.after.answer, 42);
  // A domain walks field remains authored data, before or after a traversal.
  class Own extends Scene {
    override state = { walks: 'mine' };
    override async construct() {
      const s = stage(this);
      await this.step('frame');
      const d = await s.show(spec, { build: 'frame' });
      await d.reveal(['A', 'B', 'edge:A->B#0']);
      await d.walk([['A', 'B']]);
    }
  }
  const ownTrace = await traceScene(bindSnapshots(Own, { [diagramKey(spec)]: fixture() }));
  assert.equal(ownTrace.steps[0]!.after.walks, 'mine');
  assert.equal(ownTrace.steps[0]!.evidence!.filter(e => e.kind === 'diagram-walk').length, 1);
  class Later extends Scene {
    override state: { walks?: string } = {};
    override async construct() {
      const s = stage(this);
      await this.step('frame');
      const d = await s.show(spec, { build: 'frame' });
      await d.reveal(['A', 'B', 'edge:A->B#0']);
      await d.walk([['A', 'B']]);
      this.state = { walks: 'mine' };
      await this.step('after');
    }
  }
  const laterTrace = await traceScene(bindSnapshots(Later, { [diagramKey(spec)]: fixture() }));
  assert.equal(laterTrace.steps[1]!.after.walks, 'mine');
  assert.equal(laterTrace.steps[0]!.evidence!.filter(e => e.kind === 'diagram-walk').length, 1);
});

test('a stage with no style adopts only its first diagram’s palette: a second diagram in another style recolours nothing', async () => {
  const other = { source: 'graph LR\nC --> D', style: 'dusk' };
  const second = fixedSnapshot(other, [{ id: 'C', role: 'node', kind: 'shape', shapes: [square(0, { fill: '#fff', stroke: '#000' })] }], {
    palette: { paper: '#fafafa', ink: '#111111', accent: '#0000ff', muted: '#bbbbbb' },
  });
  class Two extends Scene {
    override state = { done: false };
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'Two diagrams' });
      await s.show(spec, { box: 'left' });
      const adopted = { paper: paperOf(this), heading: s.heading.style.fill, colors: { ...this.colors }, palette: paletteOf(this) };
      assert.equal(adopted.paper, '#123456');
      await s.show(other, { box: 'right' });
      assert.equal(paperOf(this), adopted.paper, 'the backdrop keeps the first diagram’s paper');
      assert.equal(s.heading.style.fill, adopted.heading, 'the heading keeps its ink');
      assert.deepEqual(this.colors, adopted.colors, 'engine defaults keep the first palette');
      assert.deepEqual(paletteOf(this), adopted.palette);
      this.state.done = true;
    }
  }
  await new (bindSnapshots(Two, { [diagramKey(spec)]: fixture(), [diagramKey(other)]: second }))(new NullSink()).run();
});

test('persistent views and local specimens replay their captured colours after the stage adopts a diagram palette', async () => {
  class Adopting extends Scene {
    override state = { count: 3 };
    override async construct() {
      const s = stage(this), initial = s.drawing;
      const persistent = view(this, (state, _shown, ctx) =>
        new Group(label(ctx, state.count), new Text('native default')), { drawing: initial });
      await s.present([{ id: 'sample', title: 'Sample', line: 'One sample.', caption: 'The sample holds seven.',
        example: { count: 7 }, draw: (state, ctx) => new Group(label(ctx, state.count), new Text('native default')) }]);
      const local = this.familyMembers().find(isView)!;
      assert.ok(local);
      const first = initial.palette.ink;
      await this.step('diagram');
      await s.show(spec);
      const adopted = s.drawing;
      assert.notEqual(adopted, initial);
      assert.equal(adopted.palette.ink, fixture().palette.ink);
      assert.notEqual(adopted.palette.ink, first);
      for (const [v, count] of [[local, 7], [persistent, 3]] as const) {
        const replayed = v.rebuild().current;
        assert.deepEqual(replayed.children.map(part => part.children[0]!.style.fill), [first, first]);
        const labels = replayed.children.map(part => (part as Text).text);
        assert.deepEqual(labels, [String(count), 'native default']);
      }
      assert.equal(label(adopted, 'new').children[0]!.style.fill, adopted.look.ink);
      const native = view(this, () => new Text('drawn with the current scene colours'));
      assert.equal(native.current.children[0]!.style.fill, adopted.look.ink);
    }
  }
  await new (bindSnapshots(Adopting, { [diagramKey(spec)]: fixture() }))(new NullSink()).run();
});

test('scoped diagram edits restore the same view with its latest draw, even after refusal, without undoing hide', async () => {
  class Scoped extends Scene {
    override shown = { prefix: 'before:' };
    override async construct() {
      const s = stage(this);
      await this.step('one');
      const d = await s.show(spec, { build: 'frame' });
      const v = s.diagramView(d);
      s.diagramView(d, (_st, shown) => ({ prefix: shown.prefix }));
      await s.liveDiagram(d, async () => {
        assert.ok(this.mobjects.includes(d.root) && !this.mobjects.includes(v));
        await assert.rejects(s.liveDiagram(d, () => d.hide()), /an edit needs a view made by this stage/);
        await d.reveal(['A']);
        this.shown.prefix = 'after:';
      });
      assert.deepEqual(d.presentation, { kind: 'viewed', view: v });
      assert.ok(this.mobjects.includes(v) && !this.mobjects.includes(d.root));
      assert.equal(this.familyMembers().filter(m => m.key === 'after:A').length, 1);
      await assert.rejects(s.liveDiagram(d, () => d.enlarge([])), /needs at least one part/);
      assert.deepEqual(d.presentation, { kind: 'viewed', view: v });
      const first = new Error('edit failed'), second = new Error('draw failed');
      s.diagramView(d, () => {
        if (this.shown.prefix === 'invalid') throw second;
        return {};
      });
      await assert.rejects(s.liveDiagram(d, async () => {
        this.shown.prefix = 'invalid';
        throw first;
      }), (error) => error instanceof AggregateError && error.cause === first && error.errors[1] === second);
      assert.deepEqual(d.presentation, { kind: 'live', replaced: v });
      assert.equal(s.diagramView(d), v);
      await s.liveDiagram(d, () => d.hide());
      assert.deepEqual(d.presentation, { kind: 'detached' });
      assert.ok(!this.mobjects.includes(v) && !this.mobjects.includes(d.root));
    }
  }
  await new (bindSnapshots(Scoped, { [diagramKey(spec)]: fixture() }))(new NullSink()).run();
});

test('a diagram’s presentation is one value, the view a live diagram replaced included: diagramView, liveDiagram, hide and clear set it, and a viewed diagram refuses a reveal, enlargement or morph', async () => {
  const next = { source: 'graph LR\nA --> B\nB --> C', style: 'nord' };
  const after = fixedSnapshot(next, fixture().parts.filter((p) => p.id !== '__frame'), { palette: fixture().palette });
  const refused = (api: string) => new RegExp(`^Error: ${api.replace(/[.()]/g, '\\$&')}: the diagram is shown by a view`);
  class Presented extends Scene {
    override state = { done: false };
    override async construct() {
      const s = stage(this);
      await this.step('one');
      const d = await s.show(spec, { build: 'frame' });
      assert.deepEqual(d.presentation, { kind: 'live', replaced: null });
      const v = s.diagramView(d, () => ({ marks: { A: d.emphasis } }));
      assert.deepEqual(d.presentation, { kind: 'viewed', view: v });
      assert.ok(this.mobjects.includes(v) && !this.mobjects.includes(d.root), 'the view takes the live diagram’s place');
      // Showing it by a view again redraws that view with the new draw.
      assert.equal(s.diagramView(d, () => ({})), v);
      await assert.rejects(async () => await d.reveal(['A']), refused('d.reveal()'));
      await assert.rejects(async () => await d.enlarge(['A']), refused('d.enlarge()'));
      await assert.rejects(async () => await d.morph(next), refused('d.morph()'));
      assert.ok(!this.familyMembers().includes(d.get('A')), 'no refused call put a live part beside the view');
      s.liveDiagram(d);
      assert.deepEqual(d.presentation, { kind: 'live', replaced: v });
      assert.ok(!this.mobjects.includes(v) && this.mobjects.includes(d.root));
      assert.throws(() => s.liveDiagram(d), /^Error: s\.liveDiagram\(\): the diagram is not shown by a view/);
      await d.reveal(['A']);
      assert.deepEqual(d.presentation, { kind: 'live', replaced: v }, 'a reveal keeps the view it replaced');
      // Shown by a view again, it is the view it handed back from, drawing the diagram as it is now.
      assert.equal(s.diagramView(d), v);
      assert.deepEqual(d.presentation, { kind: 'viewed', view: v });
      assert.ok(this.mobjects.includes(v) && !this.mobjects.includes(d.root));
      s.liveDiagram(d);
      // A view of the scene's own shows it too; the stage hands back to the live diagram from it as well.
      const own = d.picture();
      this.add(own);
      d.showBy(own);
      await assert.rejects(s.liveDiagram(d, () => d.reveal(['A'])), /an edit needs a view made by this stage/);
      assert.deepEqual(d.presentation, { kind: 'viewed', view: own });
      assert.throws(() => s.diagramView(d), /^Error: s\.diagramView\(\): the diagram is shown by a view of the scene's own/);
      s.liveDiagram(d);
      assert.deepEqual(d.presentation, { kind: 'live', replaced: own });
      assert.ok(!this.mobjects.includes(own));
      // hide fades the view and detaches the diagram; so does clear.
      const w = s.diagramView(d);
      assert.notEqual(w, v, 'a view of its own replaced the stage’s, so the stage makes a new one');
      await d.hide();
      assert.deepEqual(d.presentation, { kind: 'detached' });
      assert.ok(!this.familyMembers().includes(w) && !this.mobjects.includes(d.root));
      await d.reveal(['A']);
      assert.notEqual(s.diagramView(d), w, 'after a hide the diagram starts afresh, with a new view');
      await s.clear();
      assert.deepEqual(d.presentation, { kind: 'detached' });
      await d.morph(next);
      assert.deepEqual(d.presentation, { kind: 'live', replaced: null });
      this.state.done = true;
    }
  }
  await new (bindSnapshots(Presented, { [diagramKey(spec)]: fixture(), [diagramKey(next)]: after }))(new NullSink()).run();
});

test('a diagram\'s presentation changes only through its calls: a root taken off is not described, and one put back beside its view is refused', async () => {
  // Named by the call whose step's description refuses it, not by the property.
  const twice = /^Error: this\.step\(\): the diagram's root is on the stage while a view shows the diagram/;
  const beside = /^Error: this\.step\(\): the diagram's root is on the stage beside the view it replaced/;
  class ByHand extends Scene {
    override async construct() {
      const s = stage(this);
      await this.step('one');
      const d = await s.show(spec, { build: 'all' });
      // Taken off by hand, the live diagram keeps its presentation and is not described until it is back.
      this.remove(d.root);
      assert.deepEqual(d.presentation, { kind: 'live', replaced: null });
      assert.equal(d.described(), false);
      this.add(d.root);
      assert.equal(d.described(), true);
      // Put on by hand while a view shows the diagram: refused when the stage next describes it.
      const v = s.diagramView(d);
      this.add(d.root);
      assert.throws(() => d.described(), twice);
      this.remove(d.root);
      assert.equal(d.described(), true);
      // The view it replaced, put back beside the live diagram: refused too.
      s.liveDiagram(d);
      this.add(v);
      assert.throws(() => d.described(), beside);
      this.remove(v);
      assert.equal(d.described(), true);
      // Left on stage at a step's end, the stage's description refuses it.
      s.diagramView(d);
      this.add(d.root);
      await this.step('two');
    }
  }
  await assert.rejects(new (bindSnapshots(ByHand, { [diagramKey(spec)]: fixture() }))(new NullSink()).run(), twice);
});

test('stage() runs once per scene: a second call is refused', async () => {
  class Twice extends Scene {
    override state = { done: false };
    override async construct() {
      stage(this);
      // A second stage would add a second backdrop, heading and step listeners.
      assert.throws(() => stage(this), /^Error: stage\(\): the scene has a stage already/);
      assert.equal(this.mobjects.filter((m) => m.role === 'backdrop').length, 1);
      this.state.done = true;
    }
  }
  await new Twice(new NullSink()).run();
  // Each scene has its own stage.
  await new Twice(new NullSink()).run();
});

test('a stage() that throws on its options leaves the scene as it was, free to have a stage', async () => {
  const scene = new Scene(new NullSink());
  const nord = { paper: '#2e3440', ink: '#d8dee9', accent: '#88c0d0', muted: '#616e88' };
  // What a type cannot hold to its range is checked: a style that is no style, a palette colour
  // that is no hex colour, and a heading size that is not a finite size above 0.
  const defects: [StageOptions, RegExp][] = [
    [{ style: 'no-such-style' }, /^RangeError: palette\(\): "no-such-style"/],
    [{ palette: { ...nord, paper: 'notacolour' } }, /^RangeError: stage\(\): the palette's paper is "notacolour"/],
    [{ headingSize: NaN }, /^RangeError: stage\(\): headingSize is NaN/],
    [{ headingSize: 0 }, /^RangeError: stage\(\): headingSize is 0/],
    [{ headingSize: Infinity }, /^RangeError: stage\(\): headingSize is Infinity/],
  ];
  for (const [options, refused] of defects) {
    assert.throws(() => stage(scene, options), refused, JSON.stringify(options));
    assert.equal(scene.mobjects.length, 0, `${JSON.stringify(options)}: no backdrop or heading`);
    assert.equal(paletteOf(scene), undefined);
  }
  // No refused stage left a step listener behind: a step draws nothing.
  await scene.step('between', { title: 'Between' });
  assert.equal(scene.mobjects.length, 0, 'a step after the refusals draws no heading');
  // What the options allow still stages: each on a fresh scene.
  for (const options of [{ palette: nord, headingSize: 0.5, numbered: false, heading: 'A title' }, { palette: { ...nord, paper: '#fff' }, heading: false as const }, { heading: 'step', numbered: true }])
    assert.ok(stage(new Scene(new NullSink()), options), JSON.stringify(options));
  // The retry is the scene's one stage: its backdrop once, and its heading follows the next step.
  const s = stage(scene, { heading: 'step' });
  assert.equal(scene.mobjects.filter((m) => m.role === 'backdrop').length, 1);
  await scene.step('after', { title: 'After' });
  assert.equal((s.heading as Text).text, 'After');
  assert.throws(() => stage(scene), /the scene has a stage already/);
});

test('a card or code panel refuses a size or width that is not a finite size above 0', async () => {
  const { card, code } = await import('../explain/drawing.ts');
  const s = stage(new Scene(new NullSink()), { heading: false });
  for (const bad of [0, -1, NaN, Infinity]) {
    assert.throws(() => card(s.drawing, [['a', 1]], { size: bad }), new RegExp(`^RangeError: card\\(\\): size is ${bad}`));
    assert.throws(() => card(s.drawing, [['a', 1]], { width: bad }), new RegExp(`^RangeError: card\\(\\): width is ${bad}`));
    assert.throws(() => code(s.drawing, ['x'], { size: bad }), new RegExp(`^RangeError: code\\(\\): size is ${bad}`));
    assert.throws(() => code(s.drawing, ['x'], { width: bad }), new RegExp(`^RangeError: code\\(\\): width is ${bad}`));
  }
});

test('withoutHeading draws with the heading off the stage, and puts the list back however the draw ends', async () => {
  const { withoutHeading, isHeading } = await import('../explain/stage.ts');
  const scene = new Scene(new NullSink());
  stage(scene, { heading: 'A title' });
  const all = scene.mobjects;
  assert.ok(all.some(isHeading));
  const seen = withoutHeading(scene, () => scene.mobjects.filter(isHeading).length);
  assert.equal(seen, 0);
  assert.equal(scene.mobjects, all);
  assert.equal(await withoutHeading(scene, async () => { await Promise.resolve(); return scene.mobjects.some(isHeading); }), false);
  assert.equal(scene.mobjects, all);
  assert.throws(() => withoutHeading(scene, () => { throw new Error('drawn wrong'); }), /drawn wrong/);
  assert.equal(scene.mobjects, all);
  await assert.rejects(withoutHeading(scene, async () => { throw new Error('drawn wrong'); }), /drawn wrong/);
  assert.equal(scene.mobjects, all);
});

test('the old heading stays on top until it has faded out: what its play adds draws under it', async () => {
  const { isHeading } = await import('../explain/stage.ts');
  const over: string[] = [];
  let added: Rectangle | null = null;
  class Retitled extends Scene {
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'The first title' });
      // An updater that adds a mobject during the next heading's fade, as anything added in that play would be.
      const ticker = new Rectangle({ width: 0.1, height: 0.1 });
      ticker.addUpdater(() => {
        if (!added && this.currentStep?.name === 'two') this.add((added = new Rectangle({ width: 16, height: 9 })));
      });
      this.add(ticker);
      await this.wait(0.2);
      void s;
      await this.step('two', { title: 'The second title' });
      await this.wait(0.2);
    }
  }
  const watch = {
    async frame(scene: Scene) {
      if (!added || !scene.mobjects.includes(added)) return;
      const at = scene.mobjects.indexOf(added);
      for (const [i, m] of scene.mobjects.entries()) if (isHeading(m) && i < at) over.push(`frame ${scene.frameCount}: ${(m as Text).text ?? m.role}`);
    },
  };
  await new Retitled(watch).run();
  assert.ok(added, 'the updater added its rectangle during the fade');
  assert.deepEqual(over, [], 'no part of a heading, old or new, draws under what the fade\'s play added');
});

// ---- explain/diagram-snapshot.ts -----------------------------------------------

test('snapshot JSON with a corrupt point, paint, owner, path, size, finding or chart value is refused, as is one stored under another source', async () => {
  const good = fixture();
  assert.equal(await snapshotResolver({ [diagramKey(spec)]: good }).diagram(spec), good);
  const corruptions = [
    (s: DiagramSnapshot) => {
      s.parts[0]!.shapes[0]!.subpaths[0]![0] = null as unknown as number;
    },
    (s: DiagramSnapshot) => {
      s.parts[0]!.shapes[0]!.style.fill = 'url(https://outside.test/image)';
    },
    (s: DiagramSnapshot) => {
      s.parts[0]!.owner = s.parts[0]!.id;
    },
    (s: DiagramSnapshot) => {
      s.parts[0]!.shapes[0]!.closed = [];
    },
    (s: DiagramSnapshot) => {
      s.width = Infinity;
    },
    (s: DiagramSnapshot) => {
      s.findings = { warnings: [] } as unknown as DiagramSnapshot['findings'];
    },
    (s: DiagramSnapshot) => {
      s.findings.warnings = [{ edge: 'A->B#0' } as unknown as DiagramSnapshot['findings']['warnings'][number]];
    },
    (s: DiagramSnapshot) => {
      s.findings.layout = { edges: [{ from: 'A' } as { from: string; to: string }] };
    },
    (s: DiagramSnapshot) => {
      s.chart = { series: [{ kind: 'bar', values: [1, null as unknown as number] }] };
    },
  ];
  for (const corrupt of corruptions) {
    const broken = JSON.parse(JSON.stringify(good));
    corrupt(broken);
    await assert.rejects(snapshotResolver({ [diagramKey(spec)]: broken }).diagram(spec), /scene\.snapshots: a diagram snapshot is invalid/);
  }
  await assert.rejects(
    snapshotResolver({ [diagramKey(spec)]: { ...good, spec: { source: 'graph LR\\nX-->Y' } } }).diagram(spec),
    /does not match/,
  );
});

test('marker carriers require an explicit semantic connector owner with identical endpoints', async () => {
  const good = fixture();
  good.parts.push({
    ...structuredClone(good.parts.find((p) => p.id === 'edge:A->B#0')!),
    id: 'marker-overlay:0', role: 'chrome', owner: 'edge:A->B#0', markerCarrier: true,
  });
  assert.equal(await snapshotResolver({ [diagramKey(spec)]: good }).diagram(spec), good);
  const corruptions: [string, (s: DiagramSnapshot) => void][] = [
    ...[false, null, 1, 'true', new Boolean(true), {}].map((flag): [string, (s: DiagramSnapshot) => void] => [
      `flag ${String(flag)}`, (s) => { s.parts.at(-1)!.markerCarrier = flag as true; },
    ]),
    ['missing owner', (s) => { delete s.parts.at(-1)!.owner; }],
    ['missing owner part', (s) => { s.parts.at(-1)!.owner = 'missing'; }],
    ['self owner', (s) => { s.parts.at(-1)!.owner = 'marker-overlay:0'; }],
    ['nonconnector carrier', (s) => { s.parts.at(-1)!.kind = 'shape'; }],
    ['nonconnector owner', (s) => { s.parts.at(-1)!.owner = 'A'; }],
    ['another marker carrier as owner', (s) => {
      s.parts.push({ ...structuredClone(s.parts.at(-1)!), id: 'marker-overlay:1', owner: 'marker-overlay:0' });
    }],
    ['missing from', (s) => { delete s.parts.at(-1)!.from; }],
    ['missing to', (s) => { delete s.parts.at(-1)!.to; }],
    ['empty from', (s) => { s.parts.at(-1)!.from = ''; }],
    ['empty to', (s) => { s.parts.at(-1)!.to = ''; }],
    ['different from', (s) => { s.parts.at(-1)!.from = 'B'; }],
    ['different to', (s) => { s.parts.at(-1)!.to = 'A'; }],
  ];
  for (const [name, corrupt] of corruptions) {
    const broken = structuredClone(good);
    corrupt(broken);
    await assert.rejects(snapshotResolver({ [diagramKey(spec)]: broken }).diagram(spec), /scene\.snapshots: a diagram snapshot is invalid/, name);
  }
});

const specArb = fc.record(
  {
    source: fc.oneof(fc.string({ maxLength: 12 }), fc.constantFrom('graph LR\nA-->B', 'a', ' a ', 'a\r\nb', 'a\nb', 'a\rb')),
    style: fc.constantFrom('default', 'nord', ''),
  },
  { requiredKeys: ['source'] },
);

test('diagramKey ignores CRLF, surrounding space, and the default style however it is written', () => {
  fc.assert(
    fc.property(specArb, fc.constantFrom('', ' ', '\n', '\r\n', '\t '), fc.constantFrom('default', '', undefined), (spec, pad, unstyled) => {
      const scenario = { ...spec, source: pad + spec.source.replace(/\r?\n/g, '\r\n') + pad };
      // The default style is the same render whether named, empty or absent.
      if (spec.style === 'default' || spec.style === '') {
        if (unstyled === undefined) delete (scenario as { style?: string }).style;
        else scenario.style = unstyled;
      }
      assert.equal(diagramKey(scenario as never), diagramKey(spec as never));
    }),
    params(),
  );
});

type Written = { source: string; style?: string };
test('diagramKey tells apart specs that differ in source or style', () => {
  const styles = ['nord', 'dusk', 'blueprint'];
  fc.assert(
    fc.property(
      specArb,
      fc.oneof(
        // Another word on the source survives trimming and line-ending changes.
        fc.stringMatching(/^[A-Za-z0-9>-]{1,4}$/).map((w) => (s: Written) => ({ ...s, source: s.source + '\n' + w })),
        fc.constantFrom(...styles).map((style) => (s: Written) => ({ ...s, style: styles.includes(s.style ?? '') ? styles[(styles.indexOf(s.style!) + 1) % 3] : style })),
      ),
      (spec, change) => {
        assert.notEqual(diagramKey(change(spec as never) as never), diagramKey(spec as never));
      },
    ),
    params(),
  );
});

test('a valid snapshot resolves to itself, for every spelling of its spec and after a JSON round trip', async () => {
  await fc.assert(
    fc.asyncProperty(randomSnapshot('graph LR\nA-->B'), fc.constantFrom('', ' ', '\r\n'), fc.boolean(), async (s, pad, json) => {
      const stored = json ? JSON.parse(JSON.stringify(s)) : s;
      const resolver = snapshotResolver({ [diagramKey(s.spec)]: stored });
      assert.equal(await resolver.diagram({ ...s.spec, source: pad + s.spec.source.replace(/\n/g, '\r\n') + pad }), stored);
    }),
    params(),
  );
});

/** Every path to a value in a JSON tree. */
function paths(value: unknown, at: (string | number)[] = []): (string | number)[][] {
  const out = [at];
  if (Array.isArray(value)) value.forEach((v, i) => out.push(...paths(v, [...at, i])));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) out.push(...paths(v, [...at, k]));
  return out;
}
const mutated = randomSnapshot('graph LR\nA-->B').chain((s) => {
  const all = paths(s).filter((p) => p.length > 0);
  return fc.tuple(
    fc.constant(s),
    fc.constantFrom(...all),
    fc.oneof(fc.jsonValue(), fc.constantFrom(null, undefined, NaN, Infinity, -1, '', 'red', '#12', '4,2', '-1', {}, [], [[1]], 'ab', 5)),
  );
});
type Mutation = typeof mutated extends fc.Arbitrary<infer Value> ? Value : never;
const mutate = (s: DiagramSnapshot, path: (string | number)[], value: unknown) => {
  const copy = JSON.parse(JSON.stringify(s));
  let at = copy;
  for (const k of path.slice(0, -1)) at = at[k];
  at[path.at(-1)!] = value;
  return copy as DiagramSnapshot;
};

test('a snapshot with any one field replaced is accepted or refused with the documented error, never a TypeError', async () => {
  await fc.assert(
    fc.asyncProperty(mutated, async ([s, path, value]) => {
      const broken = mutate(s, path, value);
      const key = diagramKey(s.spec);
      try {
        await snapshotResolver({ [key]: broken }).diagram(s.spec);
      } catch (error) {
        assert.match((error as Error).message, /^scene\.snapshots: (a diagram snapshot is invalid|a snapshot's source does not match its key)/, `${path.join('.')} = ${JSON.stringify(value)}`);
      }
    }),
    params(),
  );
});

test('whatever the validator accepts, a Diagram can draw and describe without invalid values', async () => {
  await fc.assert(
    fc.asyncProperty(mutated, async ([s, path, value]) => {
      const broken = mutate(s, path, value);
      let ok: DiagramSnapshot;
      try {
        ok = await snapshotResolver({ [diagramKey(s.spec)]: broken }).diagram(s.spec);
      } catch (error) {
        assert.match((error as Error).message, /^scene\.snapshots: (a diagram snapshot is invalid|a snapshot's source does not match its key)/);
        return;
      }
      const scene = new Scene(new NullSink());
      const d = new Diagram(scene, ok.spec, ok, { box: 'side' });
      await d.build();
      await d.enlarge('all');
      for (const p of d.describe().parts) assert.equal(typeof p.name, 'string');
      for (const p of d.parts.values())
        for (const m of p.mob.family()) {
          for (const a of m.pointArrays()) assert.ok(a.every(Number.isFinite), `${path.join('.')} = ${JSON.stringify(value)}: point`);
          assert.ok(!/NaN/.test(JSON.stringify(m.style) + String(m.style.dashArray)), `${path.join('.')} = ${JSON.stringify(value)}: ${JSON.stringify(m.style)}`);
        }
    }),
    params<[Mutation]>(300, { examples: ['valueOf', 'constructor', '__proto__', 'toString', 'hasOwnProperty'].map((family): [Mutation] => [[fixture(), ['family'], family]]) }),
  );
});

test('two diagrams on one stage have two frames, each a part of its own with the role frame', async () => {
  const scene = new Scene(new NullSink());
  const other = fixedSnapshot({ ...spec, source: spec.source + '\n%% another' }, fixture().parts, { palette: fixture().palette });
  const [a, b] = [new Diagram(scene, spec, fixture(), { box: 'left' }), new Diagram(scene, other.spec, other, { box: 'right' })];
  await a.build();
  await b.build();
  const frames = scene.familyMembers().filter((m) => m.role === 'frame');
  assert.equal(frames.length, 2);
  assert.notEqual(frames[0]!.key, frames[1]!.key, 'one key per part, the frames too');
  assert.equal(a.get('__frame'), frames[0], 'the frame is still found by its id in the snapshot');
});

test('a hidden diagram leaves the stage, so nothing describes it, and reveal brings it back', async () => {
  const s = fixture();
  const ok = await snapshotResolver({ [diagramKey(s.spec)]: s }).diagram(s.spec);
  const scene = new Scene(new NullSink());
  const d = new Diagram(scene, ok.spec, ok, { box: 'side' });
  await d.build();
  assert.ok(scene.mobjects.includes(d.root));
  await d.hide();
  assert.ok(!scene.mobjects.includes(d.root));
  await d.reveal(['A']);
  assert.ok(scene.mobjects.includes(d.root));
});

test('a canvas so large the diagram fits to a point still draws finite points (CI counterexample)', async () => {
  const s = { ...fixture(), width: 129312739843.01703 };
  const ok = await snapshotResolver({ [diagramKey(s.spec)]: s }).diagram(s.spec);
  const d = new Diagram(new Scene(new NullSink()), ok.spec, ok, { box: 'side' });
  await d.build();
  await d.enlarge('all');
  for (const p of d.parts.values()) for (const m of p.mob.family()) for (const a of m.pointArrays()) assert.ok(a.every(Number.isFinite));
});

test('a label width beyond float32 is refused, not drawn as Infinity (property counterexample)', async () => {
  const style = { fill: '#000', stroke: 'none', fillOpacity: 1, strokeOpacity: 1, opacity: 1, strokeWidth: 0 };
  const run = { text: 'A', x: 0, y: 0, size: 11, anchor: 'start', matrix: [1, 0, 0, 1, 0, 0] };
  const withLabel = (width: number) => {
    const s = fixture();
    s.parts[1]!.shapes.push({ subpaths: [], closed: [], style, text: 'A', fontSize: 0.11, textRun: { ...run, width } } as never);
    return snapshotResolver({ [diagramKey(s.spec)]: s }).diagram(s.spec);
  };
  await withLabel(24);
  await assert.rejects(withLabel(3.4028235677973366e38), /scene\.snapshots: a diagram snapshot is invalid/);
});

test('resolving a snapshot never changes it', async () => {
  await fc.assert(
    fc.asyncProperty(randomSnapshot(), async (s) => {
      const before = JSON.stringify(s);
      await snapshotResolver({ [diagramKey(s.spec)]: s }).diagram(s.spec);
      assert.equal(JSON.stringify(s), before);
    }),
    params(),
  );
});

// A part with an empty id passed the validator, and the Diagram then refused to key it (a FULL=1 counterexample).
test('a part with an empty id is refused', async () => {
  await fc.assert(
    fc.asyncProperty(randomSnapshot().filter((s) => s.parts.length > 0).chain((s) => fc.tuple(fc.constant(s), fc.nat({ max: s.parts.length - 1 }))), async ([s, i]) => {
      const copy: DiagramSnapshot = JSON.parse(JSON.stringify(s));
      copy.parts[i]!.id = '';
      await assert.rejects(snapshotResolver({ [diagramKey(s.spec)]: copy }).diagram(s.spec), /scene\.snapshots: a diagram snapshot is invalid/);
    }),
    params(50),
  );
});

// An empty owner named no part, yet reveal read it as one (a FULL=1 counterexample): it is a dangling owner.
test('ownership cycles, and owners that are empty or name no part, are refused', async () => {
  await fc.assert(
    fc.asyncProperty(
      randomSnapshot()
        .filter((s) => s.parts.length > 0)
        .chain((s) => fc.tuple(fc.constant(s), fc.array(fc.nat(), { minLength: 1, maxLength: 4 }), fc.boolean(), fc.oneof(fc.constant(''), fc.string()))),
      async ([s, chain, dangling, ghost]) => {
        const copy: DiagramSnapshot = JSON.parse(JSON.stringify(s));
        const ids = chain.map((i) => copy.parts[i % copy.parts.length]!);
        if (dangling) {
          fc.pre(!copy.parts.some((p) => p.id === ghost));
          ids[0]!.owner = ghost;
        } else ids.forEach((p, i) => (p.owner = ids[(i + 1) % ids.length]!.id));
        await assert.rejects(snapshotResolver({ [diagramKey(s.spec)]: copy }).diagram(s.spec), /scene\.snapshots: a diagram snapshot is invalid/);
      },
    ),
    params(),
  );
});

test('a missing snapshot is refused', async () => {
  await fc.assert(
    fc.asyncProperty(randomSnapshot(), fc.array(randomSnapshot('other'), { maxLength: 2 }), async (s, others) => {
      const store = Object.fromEntries(others.map((o) => [diagramKey(o.spec), o]));
      fc.pre(!(diagramKey(s.spec) in store));
      await assert.rejects(snapshotResolver(store).diagram(s.spec), /scene\.snapshots: there is no snapshot of/);
    }),
    params(),
  );
});

test('a snapshot stored under another spec is refused', async () => {
  await fc.assert(
    fc.asyncProperty(randomSnapshot(), specArb, async (s, other) => {
      fc.pre(diagramKey(other as never) !== diagramKey(s.spec));
      await assert.rejects(snapshotResolver({ [diagramKey(other as never)]: s }).diagram(other as never), /does not match/);
    }),
    params(),
  );
});

test('a scene\'s diagram resolver is the one last bound to it, and an unbound scene is refused under the call made', () => {
  fc.assert(
    fc.property(fc.array(fc.nat({ max: 3 }), { maxLength: 10 }), (binds) => {
      const scenes = Array.from({ length: 4 }, () => new Scene(new NullSink()));
      const last = new Map<Scene, unknown>();
      for (const i of binds) {
        const r = snapshotResolver({});
        useDiagrams(scenes[i]!, r);
        last.set(scenes[i]!, r);
      }
      for (const scene of scenes)
        if (last.has(scene)) assert.equal(resolverOf(scene, 'Diagram.measure()'), last.get(scene));
        else assert.throws(() => resolverOf(scene, 'Diagram.measure()'), /^Error: Diagram\.measure\(\): no diagram snapshots are bound to this scene/);
    }),
    params(),
  );
});

/** A multigraph in global edge order, its per-pair part ids, and the verifier's layout. */
const multigraph = fc
  .tuple(fc.uniqueArray(fc.oneof(fc.stringMatching(/^[A-Za-z]{1,3}$/), fc.constantFrom('a->b', 'x#1', 'n-1', '#')), { minLength: 1, maxLength: 4 }), fc.array(fc.tuple(fc.nat(), fc.nat()), { maxLength: 10 }), fc.boolean())
  .map(([nodes, pairs, layout]) => {
    const edges = pairs.map(([a, b]) => ({ from: nodes[a % nodes.length]!, to: nodes[b % nodes.length]! }));
    const seen = new Map<string, number>();
    const ids = edges.map((e) => {
      const k = `${e.from}->${e.to}`;
      const n = seen.get(k) ?? 0;
      seen.set(k, n + 1);
      return `edge:${k}#${n}`;
    });
    const parts = edges.map((e, i) => ({ id: ids[i]!, role: 'edge', kind: 'connector', shapes: [], from: e.from, to: e.to }));
    const s = { parts, findings: { ok: true, warnings: [], ...(layout ? { layout: { edges } } : {}) } } as unknown as DiagramSnapshot;
    return { s, edges, ids };
  });

test('edgePartOf names the part of the k-th edge, with or without the verifier layout', () => {
  fc.assert(
    fc.property(multigraph, ({ s, edges, ids }) => {
      const oldProducer = { ...s, renderer: 'agentic-mermaid@0.4.1' } as unknown as DiagramSnapshot;
      edges.forEach((e, k) => {
        assert.equal(edgePartOf(s, `${e.from}->${e.to}#${k}`), ids[k]);
        assert.equal(edgePartOf(oldProducer, `${e.from}->${e.to}#${k}`), ids[k]);
      });
    }),
    params(),
  );
});

test('current producer warnings name multigraph parts per pair regardless of global order or layout availability', () => {
  fc.assert(fc.property(multigraph, ({ s, ids }) => {
    const current: DiagramSnapshot = { ...s, renderer: RENDERER };
    for (const id of ids) assert.equal(edgePartOf(current, id.slice('edge:'.length)), id);
    const warnings = ids.map((id) => ({ code: 'DECISION_BRANCH_UNLABELED', edge: id.slice('edge:'.length) }));
    assert.deepEqual(diagramFindings({ ...current, findings: { ...current.findings, warnings } }).map((w) => w.part), ids);
    assert.equal(edgePartOf(current, 'missing->edge#0'), undefined);
    const authored = { ...current, parts: current.parts.map((p, i) => ({ ...p, id: `edge:authored_${i}` })) };
    authored.parts.forEach((p) => assert.equal(edgePartOf(authored, p.id.slice('edge:'.length)), p.id));
  }), params());
});

test('edgePartOf finds nothing for a name whose index or endpoints do not match an edge', () => {
  fc.assert(
    fc.property(multigraph, fc.string(), fc.oneof(fc.integer({ min: -3, max: 30 }), fc.constant(1e21)), ({ s, edges }, name, k) => {
      const e = edges[k];
      fc.pre(!e || name !== `${e.from}->${e.to}`);
      assert.equal(edgePartOf(s, `${name}#${k}`), undefined);
      assert.equal(edgePartOf(s, name.replace(/#\d+$/, '')), undefined);
    }),
    params(),
  );
});

test('diagramFindings keeps each warning, gives the part its edge names (never a stale one), and copies rather than mutates', () => {
  fc.assert(
    fc.property(
      multigraph.chain((m) =>
        fc.tuple(
          fc.constant(m),
          fc.array(
            fc.record(
              {
                code: fc.string(),
                // An edge the verifier names by its global index, or a name with no index, which names no part.
                edge: fc.oneof(fc.string().filter((e) => !/#\d+$/.test(e)), ...(m.edges.length ? [fc.nat({ max: m.edges.length - 1 })] : [])),
                part: fc.string(),
              },
              { requiredKeys: ['code'] },
            ),
          ),
        ),
      ),
      ([{ s, edges, ids }, written]) => {
        const warnings = written.map((w) => (typeof w.edge === 'number' ? { ...w, edge: `${edges[w.edge]!.from}->${edges[w.edge]!.to}#${w.edge}` } : w));
        const snap = { ...s, findings: { ...(s.findings as object), warnings } } as DiagramSnapshot;
        const before = JSON.stringify(warnings);
        const out = diagramFindings(snap);
        assert.equal(out.length, warnings.length);
        out.forEach((f, i) => {
          const { part: _stale, ...rest } = warnings[i]!;
          const k = written[i]!.edge;
          assert.deepEqual(f, typeof k === 'number' ? { ...rest, part: ids[k] } : rest);
          assert.notEqual(f, warnings[i]);
        });
        assert.equal(JSON.stringify(warnings), before);
      },
    ),
    params(),
  );
});

test('scale probe: keys, validation and edge lookup on very large inputs', { timeout: 120_000 }, async () => {
  const source = 'graph LR\n' + 'A-->B\n'.repeat(200_000);
  assert.equal(diagramKey({ source: source.replace(/\n/g, '\r\n') }), diagramKey({ source }));
  const s = fc.sample(randomSnapshot(), { numRuns: 1, seed: 1 })[0]!;
  const huge = JSON.parse(JSON.stringify(s)) as DiagramSnapshot;
  huge.parts.push({ id: 'big', role: 'node', kind: 'shape', shapes: [{ subpaths: [Array.from({ length: 6 * 100_000 + 2 }, (_, i) => i % 7)], closed: [false], style: { fill: '#000000', stroke: '#ffffff', strokeWidth: 0.01, fillOpacity: 1, strokeOpacity: 1, opacity: 1 } }] });
  assert.equal(await snapshotResolver({ [diagramKey(huge.spec)]: huge }).diagram(huge.spec), huge);
  const edges = Array.from({ length: 100_000 }, (_, i) => ({ from: 'n' + (i % 100), to: 'n' + ((i * 7) % 100) }));
  const g = { parts: [], findings: { layout: { edges }, warnings: Array.from({ length: 200 }, (_, i) => ({ code: 'W', edge: `${edges[i * 400]!.from}->${edges[i * 400]!.to}#${i * 400}` })) } } as unknown as DiagramSnapshot;
  assert.equal(diagramFindings(g).length, 200);
  assert.equal(htmlEscape('<&>"\''.repeat(1_000_000)).length, 1_000_000 * (4 + 5 + 4 + 6 + 5));
});

// ---- explain/look.ts and colours -------------------------------------------------

/** Colours the snapshot validator accepts: 3, 4, 6 and 8 hex digits, either case, and 'none'. */
const anyHex = fc.oneof(
  hexColor,
  fc.stringMatching(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/),
  fc.constant('none'),
);
const anyPalette = fc.record({ paper: anyHex, ink: anyHex, accent: anyHex, muted: anyHex });
const channels = (c: string) => parseColor(c);

/** WCAG relative luminance and contrast. */
const lum = (c: string) => {
  const [r, g, b] = channels(c)!.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
};

test('soft, raised and rule give a colour for every palette the snapshot validator accepts', () => {
  fc.assert(
    fc.property(anyPalette, (p) => {
      for (const c of [soft(p), raised(p), rule(p)])
        assert.ok(c === 'none' || [p.paper, p.ink].includes(c) || /^#[0-9a-f]{6}$/.test(c), `${c} from ${JSON.stringify(p)}`);
    }),
    params(),
  );
});

test('a panel, its rule and secondary text step from the paper toward the ink, in that order', () => {
  fc.assert(
    fc.property(fc.record({ paper: hexColor, ink: hexColor, accent: hexColor, muted: hexColor }), (p) => {
      const [paper, ink] = [channels(p.paper)!, channels(p.ink)!];
      const far = (c: string) => channels(c)!.map((v, i) => Math.abs(v - paper[i]!));
      const [a, b, c] = [far(raised(p)), far(rule(p)), far(soft(p))];
      for (let i = 0; i < 3; i++) assert.ok(a[i]! <= b[i]! && b[i]! <= c[i]! && c[i]! <= Math.abs(ink[i]! - paper[i]!), `${a} ${b} ${c}`);
    }),
    params(),
  );
});

test('an unknown style is refused even when its name belongs to Object.prototype', () => {
  for (const name of ['valueOf', 'constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'not-a-style'])
    assert.throws(() => palette(name), (e: unknown) => e instanceof RangeError && e.message.startsWith(`palette(): ${JSON.stringify(name)} is not a style`), name);
});

/** Whether each built-in style's accent is a hue (else emphasis falls back to an orange), as its palette shows. */
const HUED: Record<string, boolean> = {
  'hand-drawn': false, 'pen-and-ink': false, blueprint: false, nord: true, 'github-light': true, 'tokyo-night': true, excalidraw: true,
  dracula: true, 'github-dark': true, dusk: true, 'catppuccin-mocha': true, chalkboard: true, 'one-dark': true,
};
test('on every built-in style, secondary text reaches 4.5:1 and emphasis and outcome colours 3:1; monochrome styles get an orange', () => {
  assert.deepEqual(Object.keys(HUED).sort(), Object.keys(PALETTES).sort());
  for (const name of Object.keys(PALETTES)) {
    const p = palette(name);
    const at = (c: string) => `${name}: ${c} on ${p.paper} is ${contrast(c, p.paper).toFixed(2)}:1`;
    assert.ok(contrast(soft(p), p.paper) >= 4.5, at(soft(p)));
    for (const c of [emphasis(p), good(p), bad(p)]) assert.ok(contrast(c, p.paper) >= 3, at(c));
    if (HUED[name]) assert.equal(emphasis(p), p.accent, name);
    else assert.ok(['#ffb454', '#d9480f'].includes(emphasis(p)), `${name}: ${emphasis(p)}`);
  }
});

test('secondary text reaches 4.5:1 on any paper whose ink can, and is the ink itself where the ink cannot', () => {
  fc.assert(
    fc.property(hexColor, hexColor, (paper, ink) => {
      const p = { paper, ink, accent: ink, muted: ink };
      if (contrast(ink, paper) >= 4.5) assert.ok(contrast(soft(p), paper) >= 4.5, `${soft(p)} on ${paper}`);
      // With contrast to spare, secondary text is visibly lighter than the ink it stands beside.
      if (contrast(ink, paper) >= 9) assert.ok(contrast(soft(p), paper) < contrast(ink, paper) - 1, `${soft(p)} reads as ink on ${paper}`);
      else assert.ok(contrast(soft(p), paper) >= 4.5 || soft(p) === lerpColor(ink, paper, 0), `${soft(p)} on ${paper}`);
    }),
    params(),
  );
});

test('emphasis is the accent or one of the two warm oranges, and ignores ink and muted', () => {
  fc.assert(
    fc.property(anyPalette, anyHex, anyHex, (p, ink, muted) => {
      const e = emphasis(p);
      assert.ok([p.accent, '#ffb454', '#d9480f'].includes(e));
      assert.equal(emphasis({ ...p, ink, muted }), e);
    }),
    params(),
  );
});

test('a grey accent is never emphasis', () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 255 }), hexColor, (v, paper) => {
      const grey = '#' + v.toString(16).padStart(2, '0').repeat(3);
      assert.notEqual(emphasis({ paper, ink: '#000000', accent: grey, muted: grey }), grey);
    }),
    params(),
  );
});

test('the fallback emphasis is the warm orange that contrasts more with the paper', () => {
  fc.assert(
    fc.property(hexColor, fc.integer({ min: 0, max: 255 }), (paper, v) => {
      const grey = '#' + v.toString(16).padStart(2, '0').repeat(3);
      const e = emphasis({ paper, ink: '#000000', accent: grey, muted: grey });
      const other = e === '#ffb454' ? '#d9480f' : '#ffb454';
      assert.ok(contrast(e, paper) >= contrast(other, paper), `${e} on ${paper}: ${contrast(e, paper).toFixed(2)} < ${contrast(other, paper).toFixed(2)}`);
    }),
    params(),
  );
});

test('dimmed ink reaches 3:1 on the paper of every built-in style, at the least opacity that does', () => {
  for (const name of Object.keys(PALETTES)) {
    const p = palette(name);
    const at = (a: number) => contrast(lerpColor(p.paper, p.ink, a), p.paper);
    const a = dimOpacity(p);
    assert.ok(at(a) >= 3, `${name}: ${at(a).toFixed(2)}:1 at ${a}`);
    assert.ok(a === 0.2 || at(a - 0.01) < 3, `${name}: ${a} is more than needed`);
  }
});

const regionName = fc.constantFrom(...(Object.keys(REGIONS) as (keyof typeof REGIONS)[]));

test('regionBox returns a fresh copy of a region or box: changing it changes nothing else', () => {
  fc.assert(
    fc.property(fc.oneof(regionName, fc.tuple(fc.double(), fc.double(), fc.double(), fc.double())), fc.nat({ max: 3 }), fc.double(), (r, i, v) => {
      const source = typeof r === 'string' ? REGIONS[r] : r;
      const before = [...source];
      const b = regionBox(r as never);
      assert.deepEqual(b, before);
      b[i] = v;
      assert.deepEqual([...source], before);
    }),
    params(),
  );
});

// REGIONS is a fixed table, so these two check every entry rather than sample.
test('every region lies in the stage, below the heading line, with positive area', () => {
  for (const [name, [x0, y0, x1, y1]] of Object.entries(REGIONS))
    assert.ok(x0 >= REGIONS.full[0] && x1 <= REGIONS.full[2] && y0 >= REGIONS.full[1] && y1 <= 3.25 && x1 > x0 && y1 > y0, name);
});

test('the regions meant to sit side by side never overlap', () => {
  for (const [a, b] of [['left', 'right'], ['main', 'side'], ['top', 'bottom']] as const)
    assert.ok(REGIONS[a][2] <= REGIONS[b][0] || REGIONS[b][3] <= REGIONS[a][1], `${a} and ${b} overlap`);
});

test('the explain entry point exports exactly its documented names', async () => {
  assert.deepEqual(Object.keys(await import('../explain/index.ts')).sort(), [
    'explain', 'setting',
  ]);
  assert.deepEqual(Object.keys(await import('../explain/model.ts')).sort(), [
    'having', 'isRefusal', 'refuse',
  ]);
  // The tooling went to rayner/testing.
  assert.deepEqual(Object.keys(await import('../explain/testing.ts')).sort(), [
    'TraceSink', 'assertStepState', 'assertSteps', 'assertViewFollowsState', 'describeExplainer',
    'diagramFindings', 'diagramOf', 'exploreModel', 'loadFonts',
    'loadProject', 'loadSnapshots', 'measure', 'pictureWordsAt', 'sampleAnimation', 'settingsOf', 'stage', 'studio', 'traceScene', 'withIntent', 'withSettings',
  ]);
});

test('assertStepState passes when the named fields match the step\'s state, and names the step, the field and both values when one does not', () => {
  const trace = { steps: [{ step: 'first', meta: {}, after: { count: 1, items: ['a'], nested: { ok: true } } }] };
  assertStepState(trace, 'first', { count: 1, items: ['a'], nested: { ok: true } });
  assertStepState(trace, 'first', { missing: undefined });
  assert.throws(() => assertStepState(trace, 'first', { count: 2 }), /^Error: assertStepState\(\): step "first" .*count 1, not 2/);
  assert.throws(() => assertStepState(trace, 'first', { items: ['a', 'b'] }), /^Error: assertStepState\(\): .*\["a"\]/);
  assert.throws(() => assertStepState(trace, 'first', { nested: { ok: true, extra: 1 } }), /^Error: assertStepState\(\): .*nested/);
  assert.throws(() => assertStepState(trace, 'second', {}), /^RangeError: assertStepState\(\): no step "second".*first/);
});

test('assertSteps passes when the named steps appear in order with others between them, on a path when one is given', () => {
  const trace = { steps: ['a', 'b', 'c', 'd'].map((step) => ({ step, meta: step === 'c' ? { kind: 'detail' as const } : {}, after: {} })) };
  assertSteps(trace, ['a', 'c']);
  assertSteps(trace, ['b', 'd'], 'story');
  assert.throws(() => assertSteps(trace, ['c', 'a']), /^Error: assertSteps\(\): no step "a" after "c"/);
  assert.throws(() => assertSteps(trace, ['c'], 'story'), /^Error: assertSteps\(\): no step "c" on the story path/);
});

test('the testing helpers name a missing step, and find no snapshots where none are pinned', async () => {
  const trace = { steps: [{ step: 'first' }, { step: 'second' }] };
  assert.throws(() => pictureWordsAt(trace, 'third'), /pictureWordsAt\(\): the trace has no step "third"/);
  assert.deepEqual(pictureWordsAt(trace, 'second'), { summary: '', full: '' });
  assert.deepEqual(await loadSnapshots('test/fixtures/no-such-explainer'), {});
});

test('loadProject awaits every resting picture in one run per setting and releases lettering after a failed assertion', async () => {
  const folder = 'test/fixtures/lettering', seen: string[] = [];
  let runs = 0;
  class Counted extends GreekLettering {
    override async construct() { runs++; await super.construct(); }
  }
  takeMissingGlyphs();
  const project = await loadProject(Counted, folder, {
    async atRest(scene, step, values) {
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.ok(scene instanceof Counted);
      assert.equal(scene.currentStep, step);
      new Text('Ελληνικά'); // The pinned faces are still active after the await.
      assert.ok(Object.isFrozen(values));
      assert.equal(scene.frameCount, step.frame1);
      assert.equal(scene.familyMembers().some(m => m instanceof Text && m.text === 'Ελληνικά'), step.name === 'code');
      seen.push(values.word + '/' + step.name);
    },
  });
  assert.equal(runs, 2);
  assert.deepEqual(seen, ['logos/word', 'logos/code', 'phos/word', 'phos/code']);
  assert.deepEqual([...takeMissingGlyphs().keys()], []);
  const plain = await loadProject(GreekLettering, folder);
  assert.deepEqual(project.scenarios.map(s => s.trace), plain.scenarios.map(s => s.trace));

  const failure = new Error('picture mismatch');
  await assert.rejects(loadProject(Counted, folder, {
    async atRest() { throw failure; },
  }), error => error === failure);
  assert.equal(runs, 3, 'a failed check stops before the next scenario');
  await traceScene(withSettings(GreekLettering, {}));
  assert.ok(takeMissingGlyphs().has('Ελληνικά'), 'the embedded faces are back after failure');
});

test('loadProject draws a scene\'s lettering from the scene.lettering.json beside it, and refuses one missing or stale', async () => {
  // Outline lettering: font-metrics' italic and its Garamond measurements need its snapshot, which the class alone lacks.
  await assert.rejects(traceScene(FontMetrics), /new Text\(\): italic text needs meta\.lettering\.styles/);
  const metrics = await loadProject(FontMetrics, 'scenes/explainers/font-metrics');
  const layout = metrics.scenario().trace.steps.find((s) => s.step === 'layout')!.state!.layout as { actual: number; wrong: number };
  assert.ok(layout.actual < layout.wrong, `Garamond ${layout.actual} is narrower than JetBrains Mono ${layout.wrong}`);
  // Subset lettering: the pinned Greek cuts draw every Greek letter during the runs, and the embedded faces, which draw none, return after.
  takeMissingGlyphs();
  await loadProject(GreekLettering, 'test/fixtures/lettering');
  assert.deepEqual([...takeMissingGlyphs().keys()], []);
  await traceScene(withSettings(GreekLettering, {}));
  assert.ok(takeMissingGlyphs().has('Ελληνικά'), 'the embedded faces are back after loadProject');
  const asking = (lettering: object) => { const Lettered = class extends Scene {}; (Lettered as { meta?: object }).meta = { lettering }; return Lettered; };
  await assert.rejects(loadProject(asking({ scripts: ['Grek'] }), 'test/fixtures/lettered'),
    /^Error: loadProject\(\): test\/fixtures\/lettered\/scene\.ts .*no scene\.lettering\.json/);
  // A snapshot pinned for another request: Cyrillic asked where Greek is cut, maths where faces and styles are.
  await assert.rejects(loadProject(asking({ scripts: ['Cyrl'] }), 'test/fixtures/lettering'), /^Error: scene\.lettering\.json: it does not hold the lettering test\/fixtures\/lettering\/scene\.ts asks for/);
  await assert.rejects(loadProject(asking({ math: true }), 'scenes/explainers/font-metrics'), /^Error: scene\.lettering\.json: it does not hold the lettering/);
});

// ---- explain/trace.ts ------------------------------------------------------------

test('htmlEscape output has no markup characters and decodes back to the text', () => {
  const decode = (s: string) => s.replace(/&(lt|gt|quot|#39|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' })[e as string]!);
  fc.assert(
    fc.property(fc.oneof(fc.string({ unit: 'binary' }), fc.string({ unit: fc.constantFrom('&', '<', '>', '"', "'", 'a', ';', '#', '\0') }), fc.integer(), fc.double(), fc.boolean(), fc.constant(null)), (value) => {
      const out = htmlEscape(value);
      assert.doesNotMatch(out, /[<>"']/);
      assert.doesNotMatch(out, /&(?!(lt|gt|quot|#39|amp);)/);
      assert.equal(decode(out), String(value));
    }),
    params(),
  );
});

// ---- state diagrams: composites and regions ---------------------------------------

test('state diagrams name [*] dots by their state and region, count composites as states, and dim keeps a composite whole', async () => {
  const { COMPOSITE, REGIONS } = await import('./fixtures/state-composite/scene.ts');
  const { wordsFor } = await import('../explain/words.ts');
  const store = await loadSnapshots('test/fixtures/state-composite');
  const draw = async (source: string) => {
    const captured = Object.values(store).find((s) => s.spec.source === source);
    assert.ok(captured, 'the fixture snapshot is captured');
    const d = new Diagram(new Scene(new NullSink()), captured.spec, captured, { box: 'full' });
    await d.build();
    return d;
  };
  const names = (d: Diagram) => d.describe().parts.map((p) => p.name);

  // A composite's start dot is named by its state; links to it use that name, not on_start.
  const composite = await draw(COMPOSITE);
  assert.equal(composite.describe().blank, undefined);
  assert.match(composite.describe().what, /\b5 states, 6 transitions$/, 'off, on, idle, brewing, ready; the dot is not a state');
  for (const name of ['start of on', 'start of on → idle', 'on → off: POWER_OFF']) assert.ok(names(composite).includes(name), name);

  // Each concurrent region's start is numbered; the diagram's own start is just "start".
  const regions = await draw(REGIONS);
  assert.equal(regions.describe().blank, undefined);
  assert.match(regions.describe().what, /\b6 states, 9 transitions$/, 'off, on and four region states');
  for (const name of ['start', 'start → off', 'start of on, region 1 → paused', 'start of on, region 2 → unmuted'])
    assert.ok(names(regions).includes(name), name);
  assert.ok(!names(regions).some((n) => /__r\d|_start\b/.test(n)), 'no part falls back to a capture id');

  // Keeping the composite keeps what is drawn inside it; the outside state and its links fade.
  const kept = regions.picture({}, { dim: ['on'] }) as unknown as SeenSource;
  const dimmed = new Set(kept[seenSource]().parts.filter((p) => p.dimmed).map((p) => p.name));
  for (const name of ['off', 'start → off', 'on → off: POWER_OFF', 'off → on: POWER']) assert.ok(dimmed.has(name), `${name} fades`);
  for (const name of ['paused', 'muted', 'start of on, region 2', 'paused → playing: PLAY', 'unmuted → muted: MUTE'])
    assert.ok(!dimmed.has(name), `${name} stays`);

  assert.equal(wordsFor('fr').pseudostate('start', 'on', 2), 'début d’on, région 2');
  assert.equal(wordsFor('fr').pseudostate('end', 'veille'), 'fin de veille');
  assert.equal(wordsFor('en').pseudostate('end'), 'end');
});

test('a picture of an architecture diagram dims and marks services named by their bare ids, and says so', async () => {
  const store = await loadSnapshots('scenes/explainers/traffic-policy');
  const withHop = Object.values(store).find((x) => x.spec.source.includes('align row a b c') && x.spec.source.includes('k3:L --> R:d'))!;
  const d = await diagramOf(withHop);
  // The edge between two kept services stays undimmed; one to a dimmed pod does not.
  const parts = (d.picture({}, { dim: ['lb', 'k3'] }) as unknown as SeenSource)[seenSource]().parts;
  assert.equal(parts.find((p) => p.name === 'Load balancer → Node 3 · 10.240.0.3')?.dimmed, undefined);
  assert.equal(parts.find((p) => p.name === 'Node 3 · 10.240.0.3 → Pod d')?.dimmed, true);
  const marked = d.picture({ 'group:n3': { color: '#ff0000', as: 'fails the health check' }, k3: { color: '#ff0000', as: 'fails the health check' } });
  assert.equal((marked as unknown as SeenSource)[seenSource]().parts.find((p) => p.name === 'Node 3 · 10.240.0.3')?.mark, 'fails the health check');
});

test('a scene with no meta.id is named by one rule: its folder for scene.ts, else its file', () => {
  assert.equal(sceneIdOf('scenes/explainers/hanoi/scene.ts'), 'hanoi');
  assert.equal(sceneIdOf('scenes\\explainers\\hanoi\\scene.ts'), 'hanoi');
  assert.equal(sceneIdOf('recipes/extensions.ts'), 'extensions');
  assert.equal(sceneIdOf('/abs/dir/scene.ts'), 'dir');
  // The command's own rule once read the file's name alone: scene.ts would have named every explainer "scene".
  assert.notEqual(sceneIdOf('a/b/scene.ts'), 'scene');
  // A name that is not a page id is refused, as such a meta.id is.
  assert.throws(() => sceneIdOf('scenes/My Scene/scene.ts'), /^RangeError: meta\.id: .*"My Scene" is not a page id/);
  for (const file of ['a/b.c.ts', 'a/.ts', 'scene.ts']) assert.throws(() => sceneIdOf(file), /is not a page id/, file);
  // A folder name the site's evidence would refuse (capitals, _) or Windows cannot write (con) is refused here, by the one rule.
  for (const file of ['a/My_Scene/scene.ts', 'a/Push/scene.ts', 'a/con/scene.ts', 'a/b/Scene.ts']) assert.throws(() => sceneIdOf(file), /is not a page id/, file);
});

test('loadProject holds every scenario to the step rules the command holds', async () => {
  class Still extends Scene {
    static meta = { id: 'still' };
    override async construct() { await this.step('one', { caption: 'One.' }); await this.step('empty'); await this.step('two', { caption: 'Two.' }); }
  }
  await assert.rejects(loadProject(Still, 'test/fixtures/no-such-explainer'), /^Error: loadProject\(\): step "empty" of the scenario \{\} draws no frame of its own/);
  class Twice extends Scene {
    static meta = { id: 'twice' };
    override async construct() { await this.step('Push', { caption: 'One.' }); await this.step('push', { caption: 'Two.' }); }
  }
  await assert.rejects(loadProject(Twice, 'test/fixtures/no-such-explainer'), /^Error: loadProject\(\): two steps of the scenario \{\} share the name "push", ignoring case/);
});

test('a measured diagram supplies complete, independent pictures without entering the scene', async () => {
  const scene = new Scene(new NullSink());
  useDiagrams(scene, snapshotResolver({ [diagramKey(spec)]: fixture() }));
  const measured = await Diagram.measure(scene, spec, { box: 'main' });
  const first = measured.picture();
  const parts = first.family().filter(m => m.key && m.role !== 'frame');
  assert.deepEqual(parts.map(m => m.key).sort(), ['A', 'B', 'edge-label:A->B#0', 'edge:A->B#0']);
  const node = parts.find(m => m.key === 'B');
  assert.ok(node && node.box(), 'a measured node has geometry');
  const position = node.center();
  node.shift([1, 1]);
  const next = measured.picture().family().find(m => m.key === 'B');
  assert.deepEqual(next?.center(), position);
  assert.deepEqual(measured.get('B').center(), position);
  assert.equal(measured.presentation.kind, 'detached');
  assert.equal(scene.mobjects.length, 0);
  assert.equal(scene.time, 0);
});

test('prepared diagram sources draw synchronously from state and reject a stale source picture', async () => {
  const other = { ...spec, source: 'graph LR\nA -->|different| B' };
  const changed = { ...fixture(), ...fixedSnapshot(other, fixture().parts, { palette: fixture().palette }) };
  changed.parts = changed.parts.filter(p => p.id !== 'B');
  const demo = (sync: boolean) => class Demo extends Scene {
    override state = { changed: false };
    override async construct() {
      const s = stage(this, { style: 'nord' });
      const before = this.time;
      const draw = await s.prepareDiagrams([spec, other, spec]);
      assert.equal(this.time, before, 'preparation does not play a hidden scene');
      const first = draw(spec);
      await s.clear();
      const second = draw(spec);
      assert.ok(second.family().some(m => m.key === 'B'), 'prepared sources survive clearing the stage');
      assert.notEqual(first, second);
      assert.ok(first.family().some(m => m.key === 'B'));
      assert.ok(!draw(other).family().some(m => m.key === 'B'));
      assert.throws(() => draw({ source: 'graph LR\nUnknown' }), /source was not declared/);
      const v = view(this, st => draw(st.changed ? other : spec), { place: false });
      this.add(v);
      await this.step('change');
      this.state.changed = true;
      if (sync) await this.play(v.sync());
      await this.step('done');
      if (sync) assert.ok(!v.family().some(m => m.key === 'B'));
    }
  }
  const { ViewSink, FanSink } = await import('../tools/lib/explain-check.ts');
  for (const sync of [false, true]) {
    const checks = new ViewSink();
    const Bound = bindSnapshots(demo(sync), { [diagramKey(spec)]: fixture(), [diagramKey(other)]: changed });
    await new Bound(new FanSink([new NullSink(), checks])).run();
    assert.ok(checks.checked >= 2);
    if (sync) assert.deepEqual(checks.problems, []);
    else assert.ok(checks.problems.length > 0, 'rayner check must reject the retained old source');
  }
});
