import type { Diagram, CodeBlock, DiagramPicture, DrawContext, Side } from '../../../explain/drawing.ts';
import type { Arrow, BraceLabel, Group, Text } from '../../../src/index.ts';
import type { Scene } from '../../../src/index.ts';
import type { Evidence, Box } from '../../../src/index.ts';
import { table, regionBox } from '../../../explain/drawing.ts';
import { FadeOut } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio, type View } from '../../../explain/testing.ts';
import { having } from '../../../explain/model.ts';
import { type Repo, parseTree } from './model.ts';
import { objectLines, secondCommit } from './objects.ts';
import { short, blobCells, blobIdRow, rowWords, hashArrow, abbrevBrace, commitRows, sharedBlob, idLabel, changedId, pairCounts } from './picture.ts';
import type { RowState } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';

const STYLE = 'catppuccin-mocha';
const DIAGRAM = regionBox('top', { bottom: -0.85 }),
  BOTTOM = regionBox('bottom', { top: -1.1 }),
  LEFT = regionBox('bottom', { top: -1.1, right: -0.15 }),
  RIGHT = regionBox('bottom', { top: -1.1, left: 0.15 });
/** "<type> <length>\0", the header Git hashes in front of an object's bytes. */
const objectHeader = (repo: Repo, id: string) => `${repo.objects[id]!.type} ${repo.objects[id]!.bytes.length}\\0`;
/** A tree as the steps record it: its header and its entries, read back from its stored bytes. */
interface TreeState { header: string; entries: { mode: string; name: string; id: string }[] }
const treeOf = (repo: Repo, id: string): TreeState => ({
  header: objectHeader(repo, id),
  entries: parseTree(repo.objects[id]!.bytes).map(([mode, name, child]) => ({ mode, name, id: child })),
});
// Keep the same two pieces as the moving blob id. Its prefix names it in the diagram.
const idLines = (label: string, id: string) => [`${label} ${short(id)}`, `  ${id.slice(short(id).length)}`];
const treeLines = (tree: TreeState, id: string) => [
  `header ${tree.header}`,
  ...tree.entries.flatMap(e => [`${e.mode} ${e.name}\\0`, ...idLines('blob', e.id)]),
  ...idLines('sha1', id),
];
/** How the model is shown, apart from it: each code panel's focus, the diagram's marks and its notes. */
interface GitShown {
  focus?: Record<string, [number, number]>;
  diagram?: { source: string; marks: NonNullable<DiagramPicture['marks']> };
  notes?: { id: string; part: string; text: string; side: Side }[];
  /** Whether the shared blob has been copied into commit two's row. */
  copied?: boolean;
  /** Whether the new ids are coloured where they agree with the old. */
  idsChanged?: boolean;
}
/** Each part from the step that records it. */
interface GitState {
  hello?: string;
  blob?: { id: string; bytes: number[]; header: number };
  t1?: string;
  c1?: string;
  head?: string;
  nextBlob?: string;
  t2?: string;
  c2?: string;
  trees?: Record<string, TreeState>;
  commits?: Record<string, string[]>;
  rows?: { commits: RowState[]; shared: string | null };
  samePlace?: { tree: number; commit: number };
  paired?: { tree: number; commit: number };
  /** Whether the second commit shares hello.txt's blob with the first. */
  shared?: boolean;
}
/** What the last `n` matching transforms of the scene recorded (Scene.record): their pairing, as evidence. */
const lastMatches = (scene: Scene, n: number): Evidence[] => {
  const found = scene.evidence.filter((e) => e.kind === 'match').slice(-n);
  if (found.length !== n) throw new Error(`Expected ${n} recorded matches, found ${found.length}`);
  return found;
};
/** In how many of the 40 positions two ids hold the same hex digit. */
const samePlace = (a: string, b: string) => [...a].filter((c, i) => b[i] === c).length;


export default explain({
  meta: {
    sources: [
      'https://git-scm.com/book/en/v2/Git-Internals-Git-Objects',
      'https://github.com/ivarvong/lantern/blob/2c7bad5/scenes/lib/gitmodel.ts',
    ],
    claims: checkedBy(
      'model.test.ts: Git writes only the objects whose bytes are new',
      'Git writes only the objects whose bytes are new',
      'Changed bytes change every id above them',
    ),
  },
  settings: [setting('change', 'The second commit', [['add', 'Add world.txt'], ['edit', 'Edit hello.txt']])],
  headingSize: 0.6, style: STYLE,
  model: (): GitState => ({}),
  shown: {} as GitShown,
  narrative(say, options) {
    const answer = this.answer;
    const which = options.change,
      add = which === 'add';
    // ── blob: the bytes that are hashed ────────────────────────────────
    const { repo, hello, t1, c1, nextBlob, t2, c2, written } = secondCommit(which);
    // Derive names, links, row labels and the prediction from the stored entries.
    if (!nextBlob) throw new Error('Both illustrated changes must write a blob');
    const trees = { [t1]: treeOf(repo, t1), [t2]: treeOf(repo, t2) };
    const first = trees[t1]!, second = trees[t2]!;
    const shared = second.entries.find(e => e.id === hello)?.name ?? null;
    const reused = shared !== null;
    const object = repo.objects[hello]!,
      header = new TextEncoder().encode(`${object.type} ${object.bytes.length}\0`),
      all = [...header, ...object.bytes];
    say('blob', {
      render: paintBlob,
      title: `Where is hello.txt in these ${all.length} bytes?`,
      line: 'Does a complete snapshot require another copy of the files?',
      caption: `Change one file in a project of a thousand. If each commit preserves a complete snapshot, must Git copy the other 999?\n\nStart with hello.txt. The five letters “hello” and a newline make a ${object.bytes.length}-byte blob. Git puts “blob ${object.bytes.length}” and a zero byte in front. In this repository it hashes all ${all.length} bytes with SHA-1. The resulting id begins ${short(hello)}. Where did the filename go?` });
    say('tree', {
      render: paintTree,
      title: 'A tree gives those bytes a name',
      line: 'The name hello.txt is in the tree entry, not in the blob.',
      caption: `A tree describes a directory. Its entry for this file starts with 100644, the mode for a regular file that isn’t executable. Next come hello.txt, a zero byte and the blob’s 20-byte id.\n\nThink of making a second entry for copy.txt with the same id. You’d have two names and just one set of contents.` });
    say('commit', {
      render: paintCommit,
      title: 'How main leads back to hello.txt',
      line: 'main → commit → tree → blob: each holds the next one’s id.',
      predict: {
        prompt: `You ${add ? 'add world.txt' : 'edit hello.txt'}. Will the new tree still name the original hello blob?`,
        options: ['Yes', 'No'],
        answer: reused ? 'Yes' : 'No',
      },
      caption: `The branch named main holds the id of a commit. The commit records the id of the root tree. Look up hello.txt in that tree and you get the id of the blob. Now you can read all six bytes.\n\nMake a second commit. This time ${add ? 'add world.txt' : 'edit hello.txt'}. Will the original blob still be part of the snapshot?` });
    // ── change: a second commit writes only what is new ────────────────
    const mainMove = `${short(c1)} → ${short(c2)}`;
    say('change', {
      render: paintChange,
      title: reused ? `Tree two names blob ${short(hello)} again` : 'A change to hello.txt reaches the commit',
      line: reused
        ? `${written.length} new objects: world’s blob, tree two and commit two.`
        : 'Changed bytes change every id above them.',
      caption: reused
        ? `Both trees point to ${short(hello)} for hello.txt. The second tree also needs an entry for world.txt. Git writes three objects here, the new file’s blob, the tree and a commit naming that tree.\n\n${answer}. There’s still one loose end. The branch main points to the first commit, ${short(c1)}.`
        : `The name stays the same, but the blob id changes from ${short(hello)} to ${short(nextBlob!)}. The new id changes the tree’s bytes. Its new id goes into the commit. That makes three new objects.\n\n${answer}. The branch main still points to the first commit, ${short(c1)}.` });
    // ── head: the branch moves; HEAD follows it ─────────────────────────
    const renamed = secondCommit('rename');
    say('head', {
      render: paintHead,
      predict: {
        prompt: 'Start from commit one. Rename hello.txt to greeting.txt. How many new objects does that commit need?',
        options: ['1', '2', '3'], answer: String(renamed.written.length), reveal: 'rename',
      },
      title: 'Moving main to commit two changes one reference',
      line: `main moves ${mainMove}. Both commit rows stay the same.`,
      caption: `To finish the commit, Git updates main to ${short(c2)}. HEAD names main, so following HEAD now gets you the new snapshot. You can still reach ${short(c1)} through the second commit’s parent link.\n\nNeither snapshot had to change when the branch moved. What if you just wanted a new filename?` });
    // ── hashes: every id covers the ids beneath it ──────────────────────
    // Positions where the new id holds the old id's digit: the coloured digits, counted place for place.
    const inPlace = { tree: samePlace(t1, t2), commit: samePlace(c1, c2) },
      kept = inPlace.tree + inPlace.commit;
    say('hashes', {
      render: paintHashes,
      kind: 'detail',
      title: 'Commit two’s bytes hold its tree’s and parent’s ids',
      line: `${kept} of 80 digits match in place, about the ${80 / 16} chance gives.`,
      caption: `The second commit contains its tree id and its parent’s id. Both are part of the bytes Git hashes. Even a new commit message can change a commit id while leaving the tree alone.\n\nA few matching digits can occur by chance. These short prefixes are handy in conversation. Compare the full ids to check whether two references name the same object.` });
    const entry = treeOf(renamed.repo, renamed.t2).entries[0]!;
    const renamedFiles = {
      rows: [
        { file: 'hello.txt', mode: '100644', blob: hello, tree: t1, commit: c1 },
        { file: entry.name, mode: entry.mode, blob: entry.id, tree: renamed.t2, commit: renamed.c2 },
      ],
    };
    const drawEntries = (st: typeof renamedFiles, drawing: DrawContext) => table(drawing, ['File', 'Mode', 'Blob', 'Tree', 'Commit'],
        st.rows.map(r => ({ key: r.file + r.mode, cells: [r.file, r.mode, short(r.blob), short(r.tree), short(r.commit)] })),
        { key: 'rename-ids', columns: { left: -7.5, right: 7.5 }, at: [0, 1.5], gap: 1.5, size: 0.56 });
    const executable = secondCommit('mode');
    const mode = treeOf(executable.repo, executable.t2).entries[0]!;
    say('rename', {
      example: renamedFiles, draw: drawEntries,
      predict: {
        prompt: 'Keep hello.txt and its bytes. Change just the mode to 100755. Which object changes first?',
        options: ['Blob', 'Tree', 'Commit'], answer: mode.id === hello ? 'Tree' : 'Blob',
      },
      title: 'A rename writes a tree and a commit',
      line: 'The filename changes. The six content bytes stay put.',
      caption: `Go back to commit one and rename hello.txt to ${entry.name}. The name belongs to the tree. The blob still starts ${short(hello)}. Git writes just ${renamed.written.length} objects, the new tree and the commit that names it.\n\nCan a tree change even when both the names and file contents stay the same?` });

    say('mode', {
      example: { rows: [renamedFiles.rows[0]!, { file: mode.name, mode: mode.mode, blob: mode.id, tree: executable.t2, commit: executable.c2 }] },
      draw: drawEntries,
      title: 'The executable bit belongs to the tree entry',
      line: 'Compare the mode and blob columns for the same path.',
      caption: `Keep the name and all six bytes. Change the mode from 100644 to 100755 to mark hello.txt executable. The tree and commit change again. The blob survives.\n\nIn the thousand-file project, a new snapshot can still reach all 999 unchanged files by reusing their ids. That explains which objects a commit needs. How much space they occupy after packing and compression is a separate question.`,
    });

    const { scene: canvas, stage: s } = studio(this);
    const emphasis = s.look.emphasis;
    const colours = s.look;
    // A panel owns its highlight. Its key, recorded focus and view share one name.
    const codePanel = (name: string, at: Box, lines: (g: GitState) => string[]) => {
      const enter = s.code((state, shown) => {
        const lit = shown.focus?.[name];
        return { lines: lines(state), at, key: `exgit-${name}`, lit: lit ? { lines: lit } : null };
      });
      const focus = (first: number, last = first) => {
        const focus = { ...canvas.shown.focus, [name]: [first, last] as [number, number] };
        return s.action({ shown: { ...canvas.shown, focus }, match: 'index', runTime: 0.4 });
      };
      return { enter, focus };
    };
    let body: View<Group, GitState, GitShown>;
    let head: View<Group, GitState, GitShown>;
    let arrow: Arrow;
    let how: Text;
    let idView: View<Group, GitState, GitShown>;
    let abbrev: View<BraceLabel, GitState, GitShown>;
    let tree: View<CodeBlock, GitState, GitShown>;
    let B1: string;
    let T1: string;
    let d: Diagram;
    let C1: string;
    let commitCode: ReturnType<typeof codePanel>;
    let objects: string;
    let rows: View<Group, GitState, GitShown>;
    let same: View | null;

    // The diagram of the objects, from the source the state records, built from the model's ids. It is laid out
    // from its pinned snapshot by the live diagram, which builds and morphs it; between morphs a view draws it
    // with the marks the state records, and the live diagram, off the stage, keeps its geometry and description.
    const picture = (_state: GitState, shown: GitShown) => {
      const g = field(shown, 'diagram');
      if (d.spec.source !== g.source) throw new Error('The diagram on show is not the one the state records');
      return { marks: g.marks };
    };
    const mark = async (marks: NonNullable<DiagramPicture['marks']>) => {
      const diagram = { ...field(canvas.shown, 'diagram'), marks };
      await s.action({ shown: { ...canvas.shown, diagram }, match: 'index', runTime: 0.45 });
    };
    const highlighted = (...parts: string[]) => Object.fromEntries(parts.map(part => [part, { color: emphasis, as: 'marked' }]));
    // Notes beside the diagram's parts, each its own view of the state, as Diagram.note draws and places one;
    // each describes itself and says what it emphasises.
    const notes: View[] = [];
    const notePicture = (id: string) => (_state: GitState, _: DrawContext, shown: GitShown) => {
      const n = field(shown, 'notes').find((x) => x.id === id)!;
      return d.notePicture(n.part, n.text, { side: n.side, color: emphasis, key: `exgit-note:${id}` });
    };
    const note = async (id: string, part: string, text: string, side: Side) => {
      canvas.shown.notes = [...(canvas.shown.notes ?? []), { id, part, text, side }];
      const v = await s.action({ add: notePicture(id), runTime: 0.35, shift: [0, -0.06] });
      notes.push(v);
    };
    /** The marks go and the notes fade, then the live diagram, back in the view's place, morphs to `next`. */
    const morph = async (next: string) => {
      const going = notes.splice(0);
      if (going.length || Object.keys(field(canvas.shown, 'diagram').marks).length) {
        if (going.length) await canvas.play(...going.map(v => new FadeOut(v, { runTime: 0.4 })));
        await s.action({ shown: { ...canvas.shown, diagram: { ...field(canvas.shown, 'diagram'), marks: {} }, notes: [] },
          match: 'index', runTime: 0.4 });
      }
      await s.liveDiagram(d, async () => {
        await d.morph({ source: next });
        canvas.shown.diagram = { source: next, marks: {} };
      });
    };
    const walk = async (hops: [string, string][]) => {
      await d.walk(hops);
      await mark(d.trail(hops));
    };

    async function paintBlob() {
      canvas.state.hello = hello;
      // The bytes Git hashes: the header's and the content's, and the id they hash to.
      canvas.state.blob = { id: hello, bytes: all, header: header.length };
      body = await s.action({ add: (state) => blobCells(field(state, 'blob'), 'content', colours),
        runTime: 0.5,
        describe: `The content bytes ${JSON.stringify(repo.text(hello))}, one cell each with its hex value`,
      });
      head = await s.action({ add: (state) => blobCells(field(state, 'blob'), 'header', colours),
        runTime: 0.6,
        shift: [0.6, 0],
        describe: `The header bytes “${new TextDecoder().decode(header.slice(0, -1))}” and a zero byte, in front of the content`,
      });
      ({ arrow, how } = hashArrow(s.look.soft));
      await s.action({ add: [arrow, how], runTime: 0.4, describe: 'An arrow labelled SHA-1 from the bytes to their id' });
      idView = await s.action({ add: (state) => blobIdRow(field(state, 'blob').id, colours), runTime: 0.6, describe: `The blob id ${hello}, its first seven digits highlighted` });
      // The short name every later picture uses is this prefix of the real id.
      abbrev = await s.action({ add: (state) => abbrevBrace(field(state, 'blob').id, colours),
        runTime: 0.4,
        describe: `A brace under the first seven digits, ${short(hello)}: the name later pictures give the blob`,
      });
    }

    async function paintTree() {
      // The bytes go; their id is carried into the tree entry that names it, where the tree's bytes take it up.
      await canvas.play(...[head, body, arrow, how, abbrev].map((m) => new FadeOut(m, { runTime: 0.4 })));
      canvas.state.t1 = t1;
      canvas.state.trees = { [t1]: first };
      const treeCode = codePanel('tree', BOTTOM, (g) => {
        const { trees, t1 } = having(g, 'trees', 't1');
        return treeLines(trees[t1]!, t1);
      });
      tree = treeCode.enter.value;
      // Carry the two existing pieces to their matching digits, preserving the highlighted prefix.
      const digits = idView.texts;
      await canvas.play(...idView.current.children.map((part, i) =>
        s.carry(part, tree.current.code.token(2 + i, digits[i]!).box()!)));
      await canvas.play(treeCode.enter, new FadeOut(idView, { runTime: 0.4 }));
      B1 = `Hello["blob<br/>${short(hello)}"]`;
      T1 = `T1["tree ${short(t1)}<br/>${first.entries[0]!.name}"]`;
      const TREE = `graph LR\n${T1}\n${B1}\nT1 --> Hello`;
      d = await s.show({ source: TREE }, { box: DIAGRAM });
      canvas.shown.diagram = { source: TREE, marks: {} };
      const diagramView = s.diagramView(d, picture);
      s.keep(diagramView);
      await treeCode.focus(1, 3);
    }

    async function paintCommit() {
      repo.refs['refs/heads/main'] = c1;
      C1 = `C1["commit<br/>${short(c1)}"]`;
      const COMMIT = `graph LR\nMain([main])\n${C1}\n${T1}\n${B1}\nMain --> C1\nC1 --> T1\nT1 --> Hello`;
      Object.assign(canvas.state, { c1, head: repo.resolve('refs/heads/main'), commits: { [c1]: objectLines(repo, c1) } });
      commitCode = codePanel('commit', BOTTOM, (g) => {
        const { commits, c1 } = having(g, 'commits', 'c1');
        return commits[c1]!;
      });
      await canvas.play(new FadeOut(tree), commitCode.enter, { runTime: 1 });
      await morph(COMMIT);
      await walk([
        ['Main', 'C1'],
        ['C1', 'T1'],
        ['T1', 'Hello'],
      ]);
      await commitCode.focus(0);
    }

    async function paintChange() {
      const B2 = `New["blob<br/>${short(nextBlob!)}"]`,
        T2 = `T2["tree ${short(t2)}<br/>${second.entries.map(e => e.name).join(', ')}"]`,
        C2 = `C2["commit<br/>${short(c2)}"]`;
      objects = `${C2}\n${C1}\n${T2}\n${T1}\n${B2}\n${B1}\n` +
        `C1 --> T1\nT1 --> Hello\nC2 --> C1\nC2 --> T2\n` +
        second.entries.map(e => `T2 --> ${e.id === hello ? 'Hello' : 'New'}`).join('\n');
      const CHANGE = `graph LR\nMain([main])\n${objects}\nMain --> C1`;
      Object.assign(canvas.state, { nextBlob, t2, c2 });
      canvas.shown.focus = {};
      await canvas.play(new FadeOut(commitCode.enter.value, { runTime: 0.3 }));
      await morph(CHANGE);
      await note('parent', 'edge:C2->C1#0', 'parent', 'below');
      // Below the graph, each commit's row as native boxes with the model's ids:
      // the commit, then its tree holding each entry's blob, as the state records them from the stored bytes.
      const rowOf = (label: string, commit: string): RowState => {
        const text = objectLines(repo, commit),
          tree = text.find((l) => l.startsWith('tree '))!.slice(5);
        return {
          label,
          commit,
          tree,
          parents: text.filter((l) => l.startsWith('parent ')).map((l) => l.slice(7)),
          entries: trees[tree]!.entries.map(({ name: file, id: blob }) => ({ file, blob, text: repo.text(blob) })),
        };
      };
      // The rows the state records: commit one's alone, then both, with the blob they share outlined in each.
      const original = rowOf('commit one', c1);
      canvas.state.rows = { commits: [original], shared: null };
      const rowsInWords = () => {
        const r = field(canvas.state, 'rows');
        return r.commits.length === 1
          ? `The row of ${rowWords(r.commits[0]!)}`
          : `Two rows, ${rowWords(r.commits[0]!)}; under it, ${rowWords(r.commits[1]!)}` +
              (r.shared ? `. The ${r.shared} blob ${short(r.commits[0]!.entries.find((e) => e.file === r.shared)!.blob)} is outlined in both trees: one object, named twice` : '');
      };
      rows = await s.action({ add: (state) => commitRows(field(state, 'rows'), colours), runTime: 0.5, describe: rowsInWords });
      // Redrawn with commit two's row under it, morphed by shape: what is the same stays, the rest grows in.
      await s.action({ change: { rows: { commits: [original, rowOf('commit two', c2)], shared } }, match: 'shapes', staged: false, runTime: 1.2 });
      const [grown] = lastMatches(canvas, 1);
      if (grown!.removed !== 0 || grown!.morphed !== 0) throw new Error('The morph did not keep commit one’s row whole');
      // The diagram's marks come first, so commit one's redrawn row has settled before anything copies from it.
      if (reused) {
        await mark(highlighted('Hello', 'edge:T1->Hello#0', 'edge:T2->Hello#0'));
        await note('shared', 'Hello', 'one blob, two trees', 'above');
      } else {
        await mark(highlighted('C2', 'T2', 'New'));
        await note('new', 'New', 'new bytes, new id', 'below');
      }
      same = null;
      if (shared) {
        // Tree two names the very object tree one names: the same box moves across, id and all.
        // Drawn first over commit one's box, then in tree two's row: a copy of the box, moved across.
        canvas.shown.copied = false;
        same = await s.action({ add: (state, _, shown) => sharedBlob(field(state, 'rows'), shown.copied ? 1 : 0, colours),
          describe: rowsInWords, runTime: 0 });
        await s.action({ shown: { ...canvas.shown, copied: true }, match: 'index', runTime: 0.9 });
      }
    }

    async function paintHead() {
      repo.refs['refs/heads/main'] = c2;
      repo.refs.HEAD = { symbolic: 'refs/heads/main' };
      canvas.state.head = repo.resolve('HEAD');
      const HEADS = `graph LR\nHEAD([HEAD])\nMain([main])\n${objects}\nHEAD --> Main\nMain --> C2`;
      // Only the references change: each says what it holds, and both commits' rows stay below, untouched.
      await morph(HEADS);
      await note('head', 'HEAD', 'ref: refs/heads/main', 'above');
      await note('main', 'Main', mainMove, 'below');
      await walk([
        ['HEAD', 'Main'],
        ['Main', 'C2'],
        ['C2', 'T2'],
        ['T2', 'New'],
      ]);
      await note('parent', 'edge:C2->C1#0', 'parent', 'below');
    }

    async function paintHashes() {
      canvas.record('samePlace', inPlace);
      canvas.state.samePlace = inPlace;
      // Everything but the diagram goes: the rows, the shared blob and the notes.
      const leaving = [rows, ...(same ? [same] : []), ...notes];
      canvas.shown.notes = [];
      await canvas.play(...leaving.map((m) => new FadeOut(m, { runTime: 0.3 })));
      canvas.state.commits = { ...canvas.state.commits, [c2]: objectLines(repo, c2) };
      const bodyCode = codePanel('body', LEFT, (g) => {
        const { commits, c2 } = having(g, 'commits', 'c2');
        return commits[c2]!;
      });
      await bodyCode.enter;
      // The two ids above the change: each old id stays, and a copy of it morphs, glyph by glyph,
      // into the new id under it. The morph pairs equal digits wherever they sit, longest runs
      // first, so a paired digit may fly in from another column; the coloured digits are the
      // ones equal place for place, which the morph does not single out.
      const idX = RIGHT[0] + 0.3,
        label = (text: string, y: number) => idLabel(text, idX, y, s.look.soft);
      const idLabels = [label('Ids that changed, old above new', -1.35), label('tree one', -1.8), label('tree two', -2.1), label('commit one', -2.6), label('commit two', -2.9)];
      /** One id of the state, old or new, coloured where it agrees with the other place for place. */
      const idView2 = (kind: 'tree' | 'commit', age: 'old' | 'new') =>
        (state: GitState, _: DrawContext, shown: GitShown) => {
          const g = having(state, 't1', 't2', 'c1', 'c2');
          const [old, now] = kind === 'tree' ? [g.t1, g.t2] : [g.c1, g.c2];
          return changedId({ old, now }, kind, age, !!shown.idsChanged, idX, colours);
        };
      canvas.shown.idsChanged = false;
      const ids = { treeOld: idView2('tree', 'old'), commitOld: idView2('commit', 'old'), treeNew: idView2('tree', 'new'), commitNew: idView2('commit', 'new') };
      await s.action({ add: [...idLabels, ids.treeOld, ids.commitOld],
        runTime: 0.4,
        describe: () => `Tree one’s id ${canvas.state.t1} and commit one’s id ${canvas.state.c1}, each with a line left under it for the id that replaced it`,
      });
      await s.action({ add: [ids.treeNew, ids.commitNew], runTime: 0,
        describe: () => `Tree two’s id ${canvas.state.t2} under tree one’s, and commit two’s id ${canvas.state.c2} under commit one’s; each digit equal to the old id’s in the same place is coloured`,
      });
      await s.action({ shown: { ...canvas.shown, idsChanged: true }, match: 'text', staged: false, runTime: 1.5 });
      const [treeMatch, commitMatch] = lastMatches(canvas, 2);
      // What the two morphs paired, recorded with what the coloured digits show.
      canvas.state.paired = { tree: treeMatch!.matched as number, commit: commitMatch!.matched as number };
      await s.action({ add: (state, drawing) => {
        const g = having(state, 'paired', 'samePlace');
        return pairCounts(g.paired, g.samePlace, idX, drawing.look.soft);
      }, runTime: 0.4 });
      await mark({});
      await mark(highlighted('C2', 'T2', 'C1', 'edge:C2->T2#0', 'edge:C2->C1#0'));
      await note('parent', 'edge:C2->C1#0', 'parent', 'below');
      await bodyCode.focus(0, 1);
      Object.assign(canvas.state, { shared: reused });
    }
  },
});
