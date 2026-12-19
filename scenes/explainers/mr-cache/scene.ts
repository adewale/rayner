import { Code, Group, Create, FadeIn, FadeOut, Transform, TransformDiff, diffLines, SurroundingRectangle, Circumscribe } from '../../../src/index.ts';
import type { Box, Mobject } from '../../../src/index.ts';
import { production } from '../lib/production.ts';
import { setting } from '../../../explain/index.ts';
import type { Side } from '../../../explain/drawing.ts';
// The merge request: the two texts TransformDiff animates, which
// fidelity.ts holds to the real git diff.
import { BEFORE_CODE, AFTER_CODE, BEFORE_SPANS, AFTER_SPANS, PATH, readCount, type Request } from './code.ts';
import { frames as readerFrames, panel, inWords, linesBox, selection, lineBar, decision, drawRequestPaths } from './picture.ts';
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

export default production({
  meta: {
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
  },
  settings: [setting('request', 'Follow a request', [['hit', 'Cache hit'], ['miss', 'Cache miss']])],
  headingSize: 0.6, style: 'hand-drawn',
  model: (): CacheState => ({}),
  shown: {} as { flow?: FlowState },
  async *construct(s, options) {
    const which = options.request;

    const path = PATH[which], reads = readCount(which);
    // The only edit replaces the old query. Git checks the hunk, including its bounds.
    const hunks = diffLines(BEFORE_CODE, AFTER_CODE), edit = hunks[0];
    if (hunks.length !== 1 || edit?.oldLines !== 1) throw new Error('Expected a single edit replacing the D1 query');
    const first = edit.newStart - 1, last = first + edit.newLines - 1;
    yield* readerFrames(which, s.answer);
    yield { id: 'before',
      kind: 'detail',
      title: 'Before: every request reads D1',
      line: `getUser is one D1 query, the outlined line ${edit.oldStart}.`,
      caption:
        'Two requests for Ada arrive one after the other. The outlined line asks D1, the database, for user 7. The handler keeps no copy of the row, so every lookup is a database read.',
    };
    const flow = await s.action({ draw: s.show({ source: BEFORE }, { box: 'top' }) });
    this.shown.flow = { walked: [], notes: [], dim: null };
    s.diagramView(flow, (_st, sh) => {
      const { walked, notes, dim } = field(sh, 'flow');
      return { marks: flow.trail(walked), notes, dim };
    });
    const showFlow = (change: Partial<FlowState>) => {
      return s.action({ shown: { ...this.shown, flow: { ...field(this.shown, 'flow'), ...change } }, runTime: 0.45 });
    };
    const codeStyle = { fontSize: 0.21, color: s.look.ink };
    const before = new Code(BEFORE_CODE, { ...codeStyle, spans: BEFORE_SPANS }),
      after = new Code(AFTER_CODE, { ...codeStyle, spans: AFTER_SPANS });
    const title = 'users.ts', { shown, merged, label } = panel(s.drawing, before, after, CODE_BOX, title);
    const right = merged.box()![2];
    const panelWords = () => inWords(title, this.mobjects.includes(after) ? after : before);
    yield { add: [shown, label, before], describe: panelWords, runTime: 0.4 };
    const handled = [['Request', 'H'], ['H', 'D1']] as const;
    await flow.walk(handled);
    await showFlow({ walked: handled });
    const old = selection(before, edit.oldStart - 1);
    const query = s.keep(new SurroundingRectangle(old.box, { ...old.style, stroke: s.look.emphasis }), {
      describe: `${old.lines}, the D1 query, outlined`,
    });
    await this.play(new Create(query, { runTime: 0.5 }));
    this.state.databaseReads = 'every request';

    yield { id: 'diff',
      kind: 'detail',
      title: `${numberWord(edit.newLines - edit.oldLines, { capital: true })} added lines and one rewritten`,
      line: 'Line 4 returns a saved row before the database query.',
      caption:
        'The old handler above still goes straight to D1. In the outlined code below, line 4 tests the value from KV. A saved row passes if (hit), so only a miss reaches D1. A saved null fails that check even when the entry is fresh. The diagram needs a second way home.',
    };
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
    s.opening(after.lines[db - 1]!);

    yield { id: 'after',
      kind: 'detail',
      title: 'Which path does a saved null take?',
      line: 'Follow the two arrows out of KV cache.',
      caption:
        'The handler asks KV first. A row takes the shortcut to Reply. A saved null takes the same path as an empty cache. Select Cache miss to follow that path through D1, then compare the shortcut under Cache hit.',
    };
    // The diff's bars and what they said go; the diagram takes the same edit.
    const file = [merged, label, after];
    await this.play(...[bars, lookup.outline, ...said, ...file].map((m) => new FadeOut(m, { runTime: 0.4 })));
    await showFlow({ notes: [] });
    await s.liveDiagram(flow, () => flow.morph({ source: AFTER }, { ops: OPS }));
    await showFlow({ notes: [{ id: 'KV', text: 'TTL 300 s', side: 'above' }] });

    const guard = decision(s.drawing);
    yield { add: guard, runTime: 0.35 };
    s.opening(guard);

    const hit = which === 'hit';
    yield { id: 'request',
      kind: 'detail',
      title: hit ? `In the merged code, a hit stops at line ${db}` : `In the merged code, a miss runs on to line ${last + 1}`,
      line: hit
          ? `${hitPath.lines} return before the D1 query on line ${db + 1}.`
          : `${missPath.lines} read D1, write KV and return.`,
      caption: `Now Ada’s two requests take different paths. On the miss, getUser(7, env) reads D1 and saves Ada’s row under user:7 for 300 seconds. Once the entry is visible and fresh, the hit returns Ada at line ${db}. D1 reads drop from ${readCount('miss')} to ${readCount('hit')}. Other locations can take 60 seconds or longer to see the write.`,
    };
    await this.play(new FadeOut(guard, { runTime: 0.3 }));
    await this.play(...file.map(m => new FadeIn(m, { runTime: 0.3 })));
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
    const result = drawRequestPaths(which, s.look);
    yield { draw: result,
      describe: `The guard ${AFTER_CODE[db - 1]!.trim()} Two request paths, ${which} highlighted: hit goes from KV to Reply with 0 D1 reads; miss goes from KV through D1 to Reply with 1 D1 read and caches the row for 300 seconds.`,
    };
  },
});
