import type { CodeBlock, Diagram, DiagramPicture, PictureNote } from '../../../explain/drawing.ts';
import { Group, Text, keyed } from '../../../src/index.ts';
import type { Box, Mobject } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio } from '../../../explain/testing.ts';
import { regionBox, code } from '../../../explain/drawing.ts';
import { having } from '../../../explain/model.ts';
// This explainer has no model of its own: its reports are agentic-mermaid 0.5.6's, for small three-node
// flowcharts, captured with each diagram's snapshot (the broken source's is written below). It does not
// establish what Mermaid implementations in general accept, and the cache-hit check is our own
// test of these two examples. DECISION_BRANCH_UNLABELED applies to a decision with two or more exits, not to
// every edge; edge names carry an occurrence count because parallel edges can share endpoints.
const STYLE = 'blueprint';
const BAD = 'graph LR\nA{Cached} --> B[Reply]\nA --> C[Database]';
const GOOD = 'graph LR\nA{Cached} -->|yes| B[Reply]\nA -->|no| C[Database]';
/** The same two edges with their labels swapped: yes now leads to Database. */
const SWAPPED = 'graph LR\nA{Cached} -->|no| B[Reply]\nA -->|yes| C[Database]';
/** Yes on the edge to Reply, no on the edge to Database: replayed on BAD or SWAPPED, they must give GOOD. */
const OPS = [
  { kind: 'set_label', target: 'A->B#0', label: 'yes' },
  { kind: 'set_label', target: 'A->C#0', label: 'no' },
];
const SWAP = [
  { kind: 'set_label', target: 'A->B#0', label: 'no' },
  { kind: 'set_label', target: 'A->C#0', label: 'yes' },
];
type Edit = 'missing' | 'complete' | 'swapped';
const FIRST: Record<Edit, string> = { missing: BAD, swapped: SWAPPED, complete: GOOD };
/** Each scenario's first edit with the edge to Database cut off after its arrow: an edge with no node at its end. */
export const BROKEN: Record<Edit, string> = Object.fromEntries(
  Object.entries(FIRST).map(([edit, source]) => [edit, source.replace(/ C\[Database\]$/, '')]),
) as Record<Edit, string>;
/**
 * What the pinned verifier, agentic-mermaid 0.5.6, returns for every BROKEN source. A diagram that fails verify
 * cannot be captured, so this report is written here, and scene.test.ts runs verifyMermaid on each
 * BROKEN source and requires exactly this.
 */
export const BROKEN_REPORT = {
  ok: false,
  warnings: [
    { code: 'RENDER_FAILED', severity: 'error' },
    { code: 'UNSUPPORTED_SYNTAX', severity: 'warning', syntax: 'flowchart_dangling_edge' },
  ],
  checks: { renderability: 'failed', taskCorrectness: 'not-checked' },
} as const;
const SIDE = regionBox('side'),
  GAP = 0.3;
/** How Agentic Mermaid names an edge, said in the first step whose findings or edits name one. */
const NAMING =
  'Edge names give both ends and a count. A->C#0 is the first edge from Cached (A) to Database (C).';
/** What the warning code means, said where the first one appears. */
const UNLABELED =
  'At a decision with multiple exits, each unlabelled exit triggers DECISION_BRANCH_UNLABELED';

type Slot = 'main' | 'wrong' | 'right' | 'history';
type MermaidState = {
  sources: Partial<Record<Slot, string>>;
  report?: ReturnType<typeof reportOf>;
  ops?: typeof OPS;
  comparison?: Record<'wrong' | 'right', ReturnType<typeof compare>>;
};

/** Use the report captured with the actual drawing, including the verifier’s own scope. */
function reportOf(d: Diagram) {
  const { ok, checks } = d.snapshot.findings as { ok: boolean; checks?: { renderability?: string; taskCorrectness?: string } };
  if (checks?.renderability !== 'passed' || checks.taskCorrectness !== 'not-checked') throw new Error('Unexpected verifier scope');
  const warnings = d.findings().map(({ code, edge, part }) => {
    if (!edge || !part) throw new Error('A branch warning must identify its edge');
    return { code, edge, part };
  });
  return { ok, warnings, taskCorrectness: checks.taskCorrectness };
}

/** Follow the drawn label to its owner, then read the destination node's text. */
function branchOf({ snapshot: { parts, spec } }: Diagram, label: 'yes' | 'no') {
  const labels = parts.filter(p => p.role === 'edge-label' && p.shapes.some(sh => sh.textRun?.text === label));
  const edge = parts.find(p => p.id === labels[0]?.owner);
  const node = parts.find(p => p.id === edge?.to)?.shapes.find(sh => sh.textRun)?.textRun?.text;
  if (labels.length !== 1 || !edge?.from || !edge.to || !node) throw new Error(`${spec.source} needs one ${label} edge to a named node`);
  return { edge: edge.id, from: edge.from, to: edge.to, node };
}
function compare(d: Diagram) {
  return { report: reportOf(d), hit: branchOf(d, 'yes'), miss: branchOf(d, 'no') };
}

// scene.test.ts runs the pinned verifier on each check question's diagram.
export default explain({
  meta: {
    sources: [
      'https://github.com/adewale/agentic-mermaid',
      'https://www.npmjs.com/package/agentic-mermaid/v/0.5.6',
      'https://github.com/adewale/agentic-mermaid/blob/main/AGENT_NATIVE.md',
    ],
  },
  settings: [
    setting('edit', 'The agent’s first edit', [
      ['swapped', 'Labels yes to Database'],
      ['missing', 'Leaves out branch labels'],
      ['complete', 'Labels yes to Reply'],
    ]),
  ],
  headingSize: 0.6, style: STYLE,
  model: (): MermaidState => ({ sources: {} }),
  shown: {} as Partial<Record<Slot, DiagramPicture>>,
  narrative(say, options) {
    const answer = this.answer;
    const edit = options.edit,
      missing = edit === 'missing',
      swapped = edit === 'swapped';
    say('source', {
      render: paintSource,
      title: `Can you approve the cache diagram?`,
      line: swapped
        ? 'Follow yes out of Cached: it reaches Database.'
        : missing
          ? 'Neither exit from Cached carries a label.'
          : 'Yes reaches Reply and no reaches Database.',
      predict: {
        options: ['Accept', 'Accept with warnings', 'Reject'],
        answer: missing ? 'Accept with warnings' : 'Accept',
      },
      caption: `An agent asks you to review a flowchart for a cache. A cache hit means we already have the answer. The request should go straight to Reply. A miss needs a trip to Database first. Otherwise there’s nothing to send back.\n\nThe decision says “Cached”. ${swapped ? "The yes arrow goes to Database. The no arrow goes straight to Reply. Both routes are backwards." : missing ? "One arrow goes to Reply and the other to Database. Neither says which answer to follow." : "The yes arrow goes to Reply and the no arrow goes to Database. That looks right."} Before approving the edit, you run verify(flow) in Agentic Mermaid 0.5.6.` });
    say('verify', {
      render: paintVerify,
      predict: {
        prompt: 'Where should a hit go first, and where should a miss go first?',
        options: ['Both to Reply', 'Hit → Reply, miss → Database', 'Hit → Database, miss → Reply', 'Both to Database'],
        answer: 1,
        reveal: 'meaning',
      },
      title: missing ? 'verify(flow) returns ok: true, with two warnings' : 'verify(flow) returns ok: true, with no warnings',
      line: missing
        ? 'One DECISION_BRANCH_UNLABELED warning per unlabelled edge, named by its id.'
        : swapped
          ? 'Yes leads to Database. The verifier accepts that route even though it mishandles a hit.'
          : 'Yes leads to Reply. Would swapping the labels change the report?',
      caption: `${missing ? `${UNLABELED}. ${NAMING} The two warnings point to the missing labels.` : `The renderer can draw the diagram. Both exits have labels. ${swapped ? "Even with both routes backwards, the report is clean." : "Would it still pass if we swapped the labels?"}`}\n\nThe report has a telling field, taskCorrectness, marked “not-checked”. ${answer}.` });
    say('broken', {
      example: { broken: { source: BROKEN[edit], ...BROKEN_REPORT } }, draw: brokenPicture,
      kind: 'detail',
      title: `An error the tool can catch`,
      line: 'With no node at the end of its last arrow, can this source be drawn at all?',
      caption: `Delete the destination from the last arrow to Database. The arrow now points nowhere. The renderer can’t finish the drawing. RENDER_FAILED makes ok false, and UNSUPPORTED_SYNTAX tells you where the arrow broke off.\n\nThe tool can diagnose that mistake without knowing anything about caches.` });
    if (swapped) {
      say('flagged', {
        render: paintFlagged,
        kind: 'detail',
        title: `Put the destination back`,
        line: 'Both arrows have destinations. Can the renderer draw them without labels?',
        caption: `Restore Database and erase the words yes and no. Both arrows can be drawn, so ok goes back to true. Two warnings appear.\n\n${UNLABELED}. ${NAMING} The tool can tell you exactly which arrows need labels. It will take either label on either arrow.` });
    }
    if (missing) {
      say('repair', {
        render: paintRepair,
        kind: 'detail',
        title: `Give each arrow a name`,
        line: 'Each operation names the edge it changes by its id.',
        caption: `Restore both destinations. Use set_label twice, putting yes on A->B#0, the arrow to Reply, and no on A->C#0, the arrow to Database. Both warnings disappear. Would the tool have objected if you’d got those two names backwards?` });
    }
    say('meaning', {
      render: paintMeaning,
      title: `Two clean reports, two different answers`,
      line: 'Follow yes for a hit and no for a miss. We check those destinations ourselves.',
      caption: `${edit === "complete" ? NAMING + " " : ""}Label the arrow to Database “yes” and the arrow to Reply “no”. Try a hit. It sends you to Database for an answer you already have. Try a miss and you reach Reply with no answer at all. Exchange the labels and both routes work. Both versions get ok with zero warnings.\n\nYou need two tests of your own. The hit has to reach Reply directly. The miss has to reach Database. A diagram that sends both answers straight to Reply would pass the first test and fail the second.` });
    say('history', {
      render: paintHistory,
      kind: 'detail',
      title: `What to save with the edit`,
      line: 'Three commits in order, the last with the verifier’s findings.',
      caption: `The history keeps the original source, the edit and the checked snapshot in separate commits. The snapshot records what this version of the renderer drew and what it reported. The taskCorrectness field still says “not-checked”.\n\nSave the two route tests with the requirement. The next time someone edits the arrows, you’ll know both whether the diagram still renders and whether a cache miss can still find an answer.` });

    const { scene: canvas, stage: s } = studio(this);
    const first = FIRST[edit];
    /** A code panel; `lit` puts its bar on line i or lines [a, b]. */
    const block = (lines: readonly string[], fontSize = 0.3, at: Box = SIDE, lit?: number | [number, number]) =>
      code(s.drawing, lines, { at, size: fontSize, ...(lit != null ? { lit: { lines: lit } } : {}) });
    /** Side panels share one left edge and one gap, stacked and centred beside the diagram. */
    const stack = (...panels: Mobject[]) => {
      const total = panels.reduce((h, p) => h + p.height(), 0) + GAP * (panels.length - 1);
      let top = (SIDE[1] + SIDE[3]) / 2 + total / 2;
      for (const p of panels) {
        p.moveTo([SIDE[0], top], [-1, 1]);
        top -= p.height() + GAP;
      }
      return panels;
    };

    // Bind a diagram to its source once. Only the two simultaneous pictures need separate key spaces.
    const annotate = (d: Diagram, slot: Slot = 'main') => {
      canvas.state.sources[slot] = d.spec.source;
      canvas.shown[slot] = slot === 'wrong' || slot === 'right' ? { prefix: slot + ':' } : {};
      s.diagramView(d, (state, shown) => {
        if (state.sources[slot] !== d.spec.source) throw new Error(`Unexpected source for ${slot}`);
        return shown[slot]!;
      });
      return async (change: DiagramPicture, runTime = 0.45) => {
        await s.action({ shown: { ...canvas.shown, [slot]: { ...canvas.shown[slot], ...change } }, staged: false, runTime });
      };
    };
    const reportLines = (r: ReturnType<typeof reportOf>) => [
      `verify(flow).ok: ${r.ok}`,
      `warnings: ${r.warnings.length}`,
      ...r.warnings.flatMap((w) => [`  ${w.code}`, `    edge ${w.edge}`]),
      `taskCorrectness: ${r.taskCorrectness}`,
    ];
    /** Each edge's name, said on the edge: the one to Reply above, the one to Database below. */
    const edgeNames = (d: Diagram): PictureNote[] =>
      d.snapshot.parts.filter((p) => p.role === 'edge').map((p) => ({ id: p.id, text: p.id.replace(/^edge:/, ''), side: p.to === 'B' ? 'above' : 'below' }));

    const mark = (parts: string[], as: string) =>
      Object.fromEntries(parts.map(part => [part, { color: s.look.emphasis, as }]));
    const showWarnings = async (d: Diagram, update: ReturnType<typeof annotate>, report: ReturnType<typeof reportOf>) => {
      await update({ notes: edgeNames(d) }, 0.35);
      await update({ marks: mark(['A', ...report.warnings.map(w => w.part)], 'flagged') });
    };
    const follow = async (d: Diagram, update: ReturnType<typeof annotate>, hit: ReturnType<typeof branchOf>) => {
      await d.walk([[hit.from, hit.to]]);
      const color = hit.node === 'Reply' ? s.look.good : s.look.bad;
      await update({ marks: { [hit.edge]: { color, as: `yes, to ${hit.node}` } } });
    };
    let d: Diagram;
    let main: (change: DiagramPicture, runTime?: number) => Promise<void>;
    let sourceAt: (st: MermaidState) => CodeBlock;
    let pair: NonNullable<MermaidState['comparison']>;

    // A source the renderer cannot draw: its text, the pinned verifier's report on it, the line that breaks it.
    function brokenPicture(st: { broken: typeof BROKEN_REPORT & { source: string } }) {
      // The line that breaks it in focus.
      const source = block(st.broken.source.split('\n'), 0.42, regionBox('main'), 2);
      const report = block([
        `verify(flow).ok: ${st.broken.ok}`,
        `warnings: ${st.broken.warnings.length}`,
        ...st.broken.warnings.map((w) => `  ${w.code} (${w.severity})`),
        `renderability: ${st.broken.checks.renderability}`,
        `taskCorrectness: ${st.broken.checks.taskCorrectness}`,
      ]);
      const note = new Text('The renderer cannot draw this source: no picture', { fontSize: 0.28, color: s.look.soft, shaping: canvas.textShaping }).moveTo([-3.2, -2.6]);
      return new Group(source, ...stack(report), note);
    }

    async function paintSource() {
      d = await s.show({ source: first }, { box: 'main' });
      main = annotate(d);
      // The source beside it, near the top of the side, leaving room under it for the report the next step adds.
      sourceAt = (st: MermaidState) => {
        const source = block(st.sources.main!.split('\n'));
        return source.moveTo([SIDE[0], SIDE[3] - 0.5], [-1, 1]);
      };
      await s.action({ add: (st) => keyed(sourceAt(st), 'mermaid-source'), runTime: 0.35 });
    }

    async function paintVerify() {
      canvas.state.report = reportOf(d);
      if (canvas.state.report.warnings.length) await showWarnings(d, main, canvas.state.report);
      else await follow(d, main, branchOf(d, 'yes'));
      // The verifier's report sits under the source it checked.
      await s.action({ add: (st) => {
        const report = block(reportLines(having(st, 'report').report));
        return keyed(report.moveTo([SIDE[0], sourceAt(st).box()![1] - GAP], [-1, 1]), 'mermaid-report');
      }, runTime: 0.35 });
    }

    async function paintFlagged() {
        const flagged = await s.action({ draw: s.show({ source: BAD }, { box: 'main' }) });
        canvas.state.report = reportOf(flagged);
        await showWarnings(flagged, annotate(flagged), canvas.state.report);
        await s.action({ add: st => {
          const source = block(st.sources.main!.split('\n'));
          const report = block(reportLines(having(st, 'report').report));
          return keyed(new Group(...stack(source, report)), 'mermaid-flagged-column');
        }, runTime: 0.35 });
    }

    async function paintRepair() {
        const repaired = await s.action({ draw: s.show({ source: BAD }, { box: 'main' }) });
        canvas.state.ops = OPS;
        /** The edits as code, in the side column, all in focus. */
        const opsBlock = (st: MermaidState) => {
          const ops = having(st, 'ops').ops;
          return stack(block(ops.flatMap((op) => [`{ kind: '${op.kind}',`, `  target: '${op.target}',`, `  label: '${op.label}' }`]), 0.3, SIDE, [0, ops.length * 3 - 1]))[0]!;
        };
        await s.action({ add: (st) => keyed(opsBlock(st), 'mermaid-ops'), runTime: 0.35 });
        // The edits are replayed through Agentic Mermaid at build time, and must give the labelled source.
        await repaired.morph({ source: GOOD }, { ops: canvas.state.ops });
        canvas.state.report = reportOf(repaired);
        await annotate(repaired)({ marks: mark(canvas.state.ops.map(op => `edge:${op.target}`), 'marked') });
        await s.action({ add: (st) => {
          const panel = block(reportLines(having(st, 'report').report).slice(0, 2));
          return keyed(panel.moveTo([SIDE[0], opsBlock(st).box()![1] - GAP], [-1, 1]), 'mermaid-rerun');
        }, runTime: 0.35 });
    }

    async function paintMeaning() {
      canvas.state = { sources: {} };
      canvas.shown = {};
      // Compare the failed hit test on the left with the passing one on the right. The scenario's own edit makes
      // one from the other: the swapped scenario repairs the unlabelled diagram, the others swap the right one's labels.
      // Where a cache hit goes is read from each drawn snapshot (the edge labelled yes, and the node at its end); the
      // reports below them are the pinned verifier's findings for the same sources.
      const bottom = regionBox('top')[1];
      // Match the outer margins to the centre gap so the edge labels stay readable.
      const leftBox = regionBox('left', { bottom, left: -7.7 });
      const rightBox = regionBox('right', { bottom, right: 7.7 });
      const wrong = await s.action({ draw: s.show({ source: swapped ? SWAPPED : GOOD }, { box: leftBox }) });
      const right = await s.show({ source: swapped ? BAD : GOOD }, { box: rightBox });
      if (swapped) await right.morph({ source: GOOD }, { ops: OPS });
      else await wrong.morph({ source: SWAPPED }, { ops: SWAP });
      pair = canvas.state.comparison = { wrong: compare(wrong), right: compare(right) };
      const leftView = annotate(wrong, 'wrong'), rightView = annotate(right, 'right');
      if (edit === 'complete') await leftView({ notes: edgeNames(wrong) }, 0.35);
      for (const [diagram, update, routes] of [[wrong, leftView, pair.wrong], [right, rightView, pair.right]] as const) {
        const { hit, miss } = routes;
        await diagram.walk([[hit.from, hit.to]]);
        await diagram.walk([[miss.from, miss.to]]);
        await update({ marks: {
          [hit.edge]: { color: hit.node === 'Reply' ? s.look.good : s.look.bad, as: `yes, to ${hit.node}` },
          [miss.edge]: { color: miss.node === 'Database' ? s.look.good : s.look.bad, as: `no, to ${miss.node}` },
        } });
      }
      // Align the reports across the centre gutter so both fit in the phone opening at reading size.
      const reportBelow = (slot: 'wrong' | 'right') =>
        (state: MermaidState) => {
          const { report, hit: { node }, miss } = having(state, 'comparison').comparison[slot];
          const section = (title: string, ...rows: string[]) => new Group(
            ...[title, ...rows].map((text, i) => new Text(text, {
              fontSize: 0.4, weight: i ? 'normal' : 'bold', color: i ? s.look.ink : s.look.emphasis,
            }).moveTo([0, -i * 0.62], [-1, 0])),
          );
          const tool = section('Tool report', `ok: ${report.ok}   warnings: ${report.warnings.length}`);
          const tests = section('Our cache tests', `Hit  → ${node}: ${node === 'Reply' ? 'pass' : 'fail'}`,
            `Miss → ${miss.node}: ${miss.node === 'Database' ? 'pass' : 'fail'}`);
          const panel = new Group(...stack(tool, tests));
          panel.moveTo([slot === 'wrong' ? leftBox[2] : rightBox[0], regionBox('bottom')[3]], [slot === 'wrong' ? 1 : -1, 1]);
          return keyed(panel, `mermaid-report-${slot}`);
        };
      await s.action({ add: [reportBelow('wrong'), reportBelow('right')], runTime: 0.35 });
      // On a phone the step opens on the two reports, followed by our separate tests;
      // the diagrams and their coloured paths follow in the close-up tour.
      s.opening('mermaid-report-wrong', 'mermaid-report-right');
    }

    async function paintHistory() {
      const committed = pair.right.report;
      canvas.state = { sources: {}, report: committed };
      canvas.shown = {};
      const git = await s.action({ draw: s.show({ source: 'gitGraph TB:\n commit id: "source"\n commit id: "typed edit"\n commit id: "checked snapshot"' }, { box: 'full' }) });
      const history = annotate(git, 'history');
      // Each commit's note: the file, the edit the scenario made, and the committed report's findings.
      const notes: PictureNote[] = [
        { id: 'source', text: 'flow.mmd', side: 'right', size: 0.34 },
        { id: 'typed edit', text: missing || swapped ? '2 set_label ops' : 'labels in first edit', side: 'right', size: 0.34 },
        { id: 'checked snapshot', text: `${committed.warnings.length} warnings; task: ${committed.taskCorrectness}`, side: 'right', size: 0.34 },
      ];
      for (const [i] of notes.entries()) await history({ notes: notes.slice(0, i + 1) }, 0.35);
    }
  },
});
