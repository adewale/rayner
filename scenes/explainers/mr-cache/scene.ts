import {
  Scene,
  Code,
  Group,
  Create,
  FadeIn,
  FadeOut,
  Transform,
  TransformDiff,
  diffLines,
  SurroundingRectangle,
  Circumscribe,
} from '../../../src/index.ts';
import type { Box, Mobject } from '../../../src/index.ts';
import { stage, setting, settingsOf, answerOf } from '../../../explain/index.ts';
import type { Side, ExplainerMeta } from '../../../explain/index.ts';
// The merge request: the two texts TransformDiff animates, which
// fidelity.ts holds to the real git diff.
import { BEFORE_CODE, AFTER_CODE, BEFORE_SPANS, AFTER_SPANS, PATH, readCount, type Request } from './code.ts';
import { frames as readerFrames, panel, inWords, linesBox, selection, lineBar, drawRequestPaths } from './picture.ts';
import { counted, numberWord } from '../lib/format.ts';
import { callout } from '../../../explain/drawing.ts';
import { field } from '../lib/field.ts';

const BEFORE = 'graph LR\nRequest[Request] --> H[Handler]\nH --> D1[(D1)]';
const AFTER =
  'graph LR\nRequest[Request] --> H[Handler]\nH --> KV[KV cache]\nKV -->|miss| D1[(D1)]\nKV -->|hit| Reply[Reply]\nD1 --> Reply';
const OPS = [
  { kind: 'remove_edge', id: 'H->D1#0' },
  { kind: 'add_node', id: 'KV', label: 'KV cache' },
  { kind: 'add_node', id: 'Reply', label: 'Reply' },
  { kind: 'add_edge', from: 'H', to: 'KV' },
  { kind: 'add_edge', from: 'KV', to: 'D1', label: 'miss' },
  { kind: 'add_edge', from: 'KV', to: 'Reply', label: 'hit' },
  { kind: 'add_edge', from: 'D1', to: 'Reply' },
];
/** Where the code sits: the bottom region, with a column on the right for callouts on what the diff did. */
const CODE_BOX: Box = [-7.55, -4.25, 3.35, 0.1],
  NOTES_LEFT = 3.65;

// How the flow diagram is shown, apart from its source: the hops walked, its notes and what stays
// undimmed. That is `shown`, not the model; its view draws it, and each change is a sync.
type FlowState = { walked: readonly (readonly [string, string])[]; notes: { id: string; text: string; side: Side }[]; dim: string[] | null };
/** How many database reads the change leaves, then the request followed and its reads. */
type CacheState = { databaseReads?: string; request?: Request; reads?: number };

export default class CacheMRExplainer extends Scene {
  override state: CacheState = {};
  override shown: { flow?: FlowState } = {};

  static meta = {
    sources: [
      'https://github.com/ivarvong/lantern/blob/2c7bad5/scenes/mr-cache.ts',
      'https://developers.cloudflare.com/kv/api/read-key-value-pairs/',
    ],
    watch: [{ source: 'model', key: "databaseReads", label: 'Database reads' }, { source: 'model', key: "request", label: 'Request' }, { source: 'model', key: "reads", label: 'D1 reads' }] as const,
    // Each speaks of the code drawn in its own step.
    claims: [
      { says: 'Before: every request reads D1', shown: true as const },
      { says: 'every lookup is a database read', shown: true as const },
      { says: 'so only a miss reaches D1', shown: true as const },
    ],
  } satisfies ExplainerMeta;
  static settings = [setting('request', 'Follow a request', [['hit', 'Cache hit'], ['miss', 'Cache miss']])];
  override async construct() {
    const which = settingsOf(this, CacheMRExplainer).request,
      s = stage(this, { headingSize: 0.6, style: 'hand-drawn' });

    const path = PATH[which], reads = readCount(which);
    // The only edit replaces the old query. Git checks the hunk, including its bounds.
    const hunks = diffLines(BEFORE_CODE, AFTER_CODE), edit = hunks[0];
    if (hunks.length !== 1 || edit?.oldLines !== 1) throw new Error('Expected a single edit replacing the D1 query');
    const first = edit.newStart - 1, last = first + edit.newLines - 1;
    await readerFrames(s, which, answerOf(this));
    await this.step('before', {
      kind: 'detail',
      title: 'Before: every request reads D1',
      line: `getUser is one D1 query, the outlined line ${edit.oldStart}.`,
      caption:
        'Trace getUser(7, env) twice. The outlined line asks D1, the database, for user 7. The handler keeps no copy of the row, so every lookup is a database read.',
    });
    await s.clear();
    const flow = await s.show({ source: BEFORE }, { box: 'top' });
    this.shown.flow = { walked: [], notes: [], dim: null };
    s.diagramView(flow, (_st, sh) => {
      const { walked, notes, dim } = field(sh, 'flow');
      return { marks: flow.trail(walked), notes, dim };
    });
    const showFlow = (change: Partial<FlowState>) => {
      return s.change({ shown: { ...this.shown, flow: { ...field(this.shown, 'flow'), ...change } }, runTime: 0.45 });
    };
    const codeStyle = { fontSize: 0.21, color: s.look.ink };
    const before = new Code(BEFORE_CODE, { ...codeStyle, spans: BEFORE_SPANS }),
      after = new Code(AFTER_CODE, { ...codeStyle, spans: AFTER_SPANS });
    const title = 'users.ts', { shown, merged, label } = panel(s.drawing, before, after, CODE_BOX, title);
    const right = merged.box()![2];
    const panelWords = () => inWords(title, this.mobjects.includes(after) ? after : before);
    await s.enter(shown, label, before, { describe: panelWords, runTime: 0.4 });
    const handled = [['Request', 'H'], ['H', 'D1']] as const;
    await flow.walk(handled);
    await showFlow({ walked: handled });
    const old = selection(before, edit.oldStart - 1);
    const query = s.keep(new SurroundingRectangle(old.box, { ...old.style, stroke: s.look.emphasis }), {
      describe: `${old.lines}, the D1 query, outlined`,
    });
    await this.play(new Create(query, { runTime: 0.5 }));
    this.state.databaseReads = 'every request';

    await this.step('diff', {
      kind: 'detail',
      title: `${numberWord(edit.newLines - edit.oldLines, { capital: true })} added lines and one rewritten`,
      line: 'Compare the old diagram with line 4 of the new code.',
      caption:
        'The diagram shows the original handler. Every request goes straight to D1. In the new code, find env.DB.prepare below the outlined early return. A saved row passes if (hit), so only a miss reaches D1. A saved null fails that check even when the entry is fresh. Which arrow would let a row skip D1?',
    });
    await showFlow({ walked: [], notes: [{ id: 'H', text: 'Before the change', side: 'above' }] });
    await this.play(new FadeOut(query, { runTime: 0.3 }));
    s.keep(merged, after, { describe: panelWords });
    const diff = new TransformDiff(before, after, { hunks, runTime: 1.6 });
    await this.play(diff, new Transform(shown, merged, { replace: true, runTime: 1.6 }));
    this.state.databaseReads = 'misses only';
    // The rewritten query divides the edit into an early return and a miss path.
    const { changed, removed, added } = diff.plan;
    if (changed.length !== 1 || removed.length || added[0] !== first || added.at(-1) !== last)
      throw new Error('Expected one rewritten query surrounded by the new cache code');
    const db = changed[0]![1];
    const hitPath = selection(after, first, db - 1), missPath = selection(after, db, last);
    const runs = [
      { from: first, to: db - 1, what: 'added', color: '#2ea043' },
      { from: db, to: db, what: 'rewritten', color: '#bf8700' },
      { from: db + 1, to: last, what: 'added', color: '#2ea043' },
    ];
    const bars = new Group(...runs.flatMap(({ from, to, color }) =>
      after.lines.slice(from, to + 1).map((_, i) => lineBar(after, merged, from + i, color))));
    const descriptions = runs.map(({ from, to, what }) =>
      `${from === to ? `line ${from + 1}` : `lines ${from + 1} to ${to + 1}`} ${what}`);
    s.keep(bars, { describe: `Bars behind the lines the diff touched: ${descriptions.join(', ')}` });
    this.add(bars);
    this.add(after); // the code stays in front of its bars
    await this.play(new FadeIn(bars, { runTime: 0.5 }));
    const said: Mobject[] = [];
    for (const r of runs) {
      const box = linesBox(after, r.from, r.to);
      const note = s.keep(
        callout(s.drawing, [right - 0.1, box[1], right - 0.1, box[3]], `${counted(r.to - r.from + 1, 'line')} ${r.what}`, {
          side: 'right',
          gap: NOTES_LEFT - right + 0.15,
          color: r.color,
          size: 0.24,
        }),
      );
      await this.play(new Create(note, { runTime: 0.6, lagRatio: 0.15 }));
      said.push(note);
    }
    const lookup = new Circumscribe(hitPath.box, { ...hitPath.style, keep: true, color: s.look.emphasis });
    s.keep(lookup.outline, { describe: `${hitPath.lines}, the KV lookup and early return, outlined` });
    await this.play(lookup);

    await this.step('after', {
      kind: 'detail',
      title: 'Replayed on the diagram, the diff adds KV and a hit path',
      line: 'Follow null. Does the handler take the hit or miss path?',
      caption:
        'The handler asks KV first. A row takes the shortcut to Reply. A saved null takes the same path as an empty cache. Select Cache miss to follow that path through D1, then compare the shortcut under Cache hit.',
    });
    // The diff's bars and what they said go; the diagram takes the same edit.
    await this.play(...[bars, lookup.outline, ...said].map((m) => new FadeOut(m, { runTime: 0.4 })));
    await showFlow({ notes: [] });
    await s.liveDiagram(flow, () => flow.morph({ source: AFTER }, { ops: OPS }));
    await showFlow({ notes: [{ id: 'KV', text: 'TTL 300 s', side: 'above' }] });

    const hit = which === 'hit';
    await this.step('request', {
      kind: 'detail',
      title: hit ? `In the merged code, a hit stops at line ${db}` : `In the merged code, a miss runs on to line ${last + 1}`,
      line: hit
          ? `${hitPath.lines} return before the D1 query on line ${db + 1}.`
          : `${missPath.lines} read D1, write KV and return.`,
      caption: `Compare Ada’s two lookups. On the miss, getUser(7, env) reads D1 and saves Ada’s row under user:7 for 300 seconds. Once the entry is visible and fresh, the hit returns Ada at line ${db}. D1 reads drop from ${readCount('miss')} to ${readCount('hit')}. Other locations can take 60 seconds or longer to see the write.`,
    });
    await showFlow({ notes: [], dim: [...new Set(path.flat())] });
    await flow.walk(path);
    await showFlow({ walked: path });
    // A hit runs the lookup and returns; a miss runs the lookup too, then the lines outlined here.
    const selected = hit ? hitPath : missPath;
    const ran = s.keep(new SurroundingRectangle(selected.box, { ...selected.style, stroke: s.look.emphasis }), {
      describe: `${selected.lines}, ${hit ? 'the ones this request runs' : 'the ones only a miss runs'}, outlined`,
    });
    await this.play(new Create(ran, { runTime: 0.5 }));
    await showFlow({ notes: [{ id: 'D1', text: counted(reads, 'read'), side: 'below' }] });
    this.state.request = which;
    this.state.reads = reads;
    // Keep the comparison together. The preceding walk follows the captured
    // program path; its result now replaces the detailed diagram/code view.
    await s.clear();
    const result = drawRequestPaths(which, s.look);
    await s.enter(result, {
      describe: `Two request paths, ${which} highlighted: hit goes from KV to Reply with 0 D1 reads; miss goes from KV through D1 to Reply with 1 D1 read and caches the row for 300 seconds.`,
    });
  }
}
