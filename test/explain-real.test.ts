// The explain helpers on what Agentic Mermaid really captured: every pinned
// snapshot in scenes/explainers, and the step descriptions of three shipped
// explainers. Synthetic snapshots (explain-diagrams.property.test.ts) cover
// the space; these hold the helpers to the shapes capture actually writes
// (outlined labels inside node groups, links that own their labels, actor:
// and class: ids named by bare names, axes, grid lines and branches).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/index.ts';
import { NullSink } from '../src/timeline.ts';
import { diagramFindings, loadFonts, loadProject, loadSnapshots, pictureWordsAt } from '../explain/testing.ts';
import type { Mobject } from '../src/index.ts';
import { Diagram } from '../explain/diagrams.ts';
import { dimOpacity } from '../explain/look.ts';
import type { DiagramSnapshot } from '../explain/drawing.ts';
import { TEST_SCENES } from './lib/scene-inventory.ts';

await loadFonts();

const corpus: { id: string; s: DiagramSnapshot }[] = [];

for (const { id } of TEST_SCENES)
  for (const s of Object.values(await loadSnapshots(`scenes/explainers/${id}`))) corpus.push({ id, s });

const where = ({ id, s }: (typeof corpus)[number]) => `${id}: ${s.spec.source.split('\n')[0]}`;

/** The pinned snapshot of explainer `id` whose source contains `text`. */
const pinned = (id: string, text: string) => {
  const found = corpus.find((c) => c.id === id && c.s.spec.source.includes(text));
  assert.ok(found, `no pinned ${id} diagram with ${text}`);
  return found.s;
};

async function shown(s: DiagramSnapshot) {
  const d = new Diagram(new Scene(new NullSink()), s.spec, s, {});
  await d.build();
  return d;
}

const tops = (d: Diagram) => [...d.parts.values()].filter((p) => !p.info.owner).map((p) => p.info.id);

/** The drawn leaves of a part's words: outlines under a label. */
const labelLeaves = (d: Diagram) =>
  [...d.parts.values()].flatMap((p) =>
    p.mob.family().filter((m) => {
      for (let a: Mobject | null = m; a && a !== p.mob.parent; a = a.parent) if (typeof (a as { text?: unknown }).text === 'string') return !m.children.length;
      return false;
    }),
  );

test('the corpus holds every family the explainers use', () => {
  assert.deepEqual([...new Set(corpus.map((c) => c.s.family))].sort(), ['architecture', 'class', 'er', 'flowchart', 'gantt', 'gitgraph', 'journey', 'mindmap', 'pie', 'quadrant', 'radar', 'sequence', 'state', 'timeline', 'xychart']);
});

/** Each live member's copy in a picture of the diagram (picture() copies the root whole, member for member). */
const drawnIn = (d: Diagram, picture: Mobject) => {
  const live = d.root.family(), drawn = picture.family();
  return (m: Mobject) => drawn[live.indexOf(m)]!;
};

test('on every pinned snapshot, a picture marking every part keeps each label its ink', async () => {
  for (const c of corpus) {
    const d = await shown(c.s);
    const leaves = labelLeaves(d);
    assert.ok(leaves.length > 0, `${where(c)} has words`);
    const ink = leaves.map((m) => m.style.fill);
    const drawn = drawnIn(d, d.picture(Object.fromEntries(tops(d).map((id) => [id, '#ff0000']))));
    assert.deepEqual(leaves.map((m) => drawn(m).style.fill), ink, where(c));
  }
});

test('on every pinned snapshot, a picture dimming everything spares the frame and each family’s scaffolding (lifelines, axes, grids, branches, sections, rails, plates, groups)', async () => {
  // The scaffolding a reader keeps their bearings by, as each family's ids name it.
  const scaffold = (id: string) =>
    ['__frame', 'rail', 'border', 'score-guide'].includes(id) ||
    /^(actor|lifeline|axis|grid|branch|section|section-band|section-label|plate|divider|quadrant-label|group|junction|ring|spoke|leader|tick|tick-box|axis-label):/.test(id);
  for (const c of corpus) {
    const d = await shown(c.s);
    const opacity = (id: string, as: (m: Mobject) => Mobject = (m) => m) => d.get(id).family().map((m) => as(m).style.opacity ?? 1);
    const before = new Map(tops(d).map((id) => [id, opacity(id)]));
    const drawn = drawnIn(d, d.picture({}, { dim: [] }));
    const faint = dimOpacity(c.s.palette);
    for (const id of tops(d))
      assert.deepEqual(opacity(id, drawn), before.get(id)!.map((o) => (scaffold(id) ? o : o * faint)), `${where(c)}: ${id}`);
  }
});

test('a diagram is described by the counts its source declares, and bare names name participants and classes', async () => {
  const cases: [DiagramSnapshot, string][] = [
    [pinned('state-machine', 'stateDiagram'), 'State diagram: 4 states, 3 transitions'],
    [pinned('lantern', 'classDiagram'), 'Class diagram: 4 classes, 3 relationships'],
    [pinned('oauth-pkce', 'participant X as Malicious app'), 'Sequence diagram: 3 participants, 7 messages'],
    [pinned('2password', 'participant O as op CLI'), 'Sequence diagram: 3 participants, 6 messages'],
    [pinned('agentic-mermaid', 'gitGraph'), 'Git graph: 3 commits, 2 links'],
    [pinned('2password', 'graph LR'), 'Flowchart: 4 nodes, 3 links'],
    [pinned('cert-renewal', 'Longest a public TLS'), 'Timeline “Longest a public TLS certificate may last”: 4 periods'],
    [pinned('send-sync', 'Rc<i32>'), 'Quadrant chart: 1 point'],
  ];
  for (const [s, what] of cases) assert.equal((await shown(s)).describe().what, what);
  const classes = await shown(pinned('lantern', 'classDiagram'));
  assert.equal(classes.get('Scene'), classes.get('class:Scene'));
  const seq = await shown(pinned('oauth-pkce', 'participant X as Malicious app'));
  assert.equal(seq.get('X'), seq.get('actor:X'));
});

test('the current verifier’s raw warnings name captured edge parts per endpoint pair', async () => {
  const s = pinned('agentic-mermaid', 'A{Cached} --> B[Reply]');
  assert.deepEqual(s.findings.warnings.map((w) => w.edge), ['A->B#0', 'A->C#0']);
  assert.deepEqual(diagramFindings(s).map((f) => f.part), ['edge:A->B#0', 'edge:A->C#0']);
  assert.deepEqual((await shown(s)).findings(), diagramFindings(s));
});

/** Each step's picture in words in an explainer's first scenario, by step name. */
async function steps(id: string) {
  const { default: Explainer } = await import(`../scenes/explainers/${id}/scene.ts`);
  const { trace } = (await loadProject(Explainer, `scenes/explainers/${id}`)).scenarios[0]!;
  return new Map(trace.steps.map((s) => [s.step, pictureWordsAt(trace, s.step)]));
}

test('shipped explainers describe their steps: chart values, marks, focus, walks and what is new', async () => {
  const bucket = await steps('token-bucket');
  const summary = (name: string) => bucket.get(name)!.summary;
  // The run is a native chart drawn from the same allow() calls that move the gauge
  assert.match(summary('later'), /A chart of the balance over time: it climbs at 1 a second between calls and drops one token for each 200\./);
  assert.match(summary('trace'), /1 \/ s: R6, R7 and R9 get 429/);
  assert.match(summary('trace'), /2 \/ s: R6 and R9 get 429/);
  assert.match(summary('trace'), /4 \/ s: R6 gets 429/);
  for (const step of ['balance', 'burst']) {
    assert.match(summary(step), /Six requests share a clock fixed at 0 s/);
    assert.doesNotMatch(bucket.get(step)!.full, /tokens = min\(5/);
  }
  assert.match(summary('burst'), /R6 at 0\.0 is under the one-token line and got 429/);
  // Each step describes its picture even on a direct link.
  const refill = bucket.get('refill')!;
  assert.match(refill.full, /2:   tokens = min\(5/);
  assert.match(refill.full, /3:     saved \+ \(now - lastSpend\) \* rate\)/);
  assert.doesNotMatch(refill.full, /the rest as in the previous step/);

  const machine = await steps('state-machine');
  const open = machine.get('open')!.summary;
  assert.match(open, /^State diagram: 4 states, 3 transitions; /);
  // The trail is the machine's: its picture of the diagram draws the travelled link as a trail, and
  // the diagram says it once, among its marks.
  assert.match(open, /; travelled: CONNECTING → OPEN: accepted\. /);
  assert.equal(open.match(/travelled: /gi)?.length, 1);
  assert.match(open, /A ring around OPEN, the readyState the socket is in/);
  // The six-line excerpt starts at the CONNECTING guard. Its box and spoken line numbers must
  // agree on the complete throw, including the message and exception name.
  const answer = machine.get('source')!.summary;
  assert.match(answer, /Code, 6 lines/);
  assert.match(answer, /A red box around the throw in send\(\): readyState is CONNECTING\. Run: 3: throw new DOMException\(; 4: "Sent before connected\."; 5: "InvalidStateError"\)\.$/);

  const pkce = await steps('oauth-pkce');
  // Only the first message is revealed, and what it carries is a note on it.
  const authorize = pkce.get('authorize')!.summary;
  assert.match(authorize, /^Sequence diagram: 3 participants, 1 message\. /);
  assert.match(authorize, /Note: “challenge \+ S256; verifier not sent” beside Client → Auth server/);
});
