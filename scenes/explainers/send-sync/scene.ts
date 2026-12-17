import type { Diagram } from '../../../explain/index.ts';
import { Group } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { studio } from '../lib/production.ts';
import { card } from '../../../explain/drawing.ts';
import type { DiagramPicture } from '../../../explain/index.ts';
import { SINGLES, WRAPS, INNERS, OPENING, OPENING_TYPE, build, nameOf, layer, threads } from './model.ts';
import type { Wrapper, Inner, Quadrant, Layer } from './model.ts';
import { SIZE, SPOT, QUADRANT, chart, LEFT, RIGHT, ZOOM, valueName, columnLines, quadrantMap } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';

// Sources, all at rust-lang/rust tag 1.99.1 unless named otherwise; lines are quoted in model.ts
// and model.test.ts.
const RUST = 'https://github.com/rust-lang/rust/blob/1.99.1/library/';
const REFERENCE =
  'https://github.com/rust-lang/reference/blob/d9d9ed57a120e3c87033fd598f191bbb84aad097/src/types/closure.md';
const NOMICON =
  'https://github.com/rust-lang/nomicon/blob/60ed8f3bb9d22a60865197a0ac74911436703430/src/send-and-sync.md';

const wrapperLabel = (wrapper: Wrapper) => WRAPS[wrapper].reduce<string>((type, ctor) => `${ctor}<${type}>`, 'T');
const yesNo = (b: boolean) => (b ? 'yes' : 'no');
const traits = ({ send, sync }: Layer) =>
  send && sync ? 'Send and Sync' : send ? 'Send but not Sync' : sync ? 'Sync but not Send' : 'neither Send nor Sync';
/** What the steps record, accumulated: the fields the views below draw from, each from the step that records it. */
interface SendSyncState {
  /** The refused program's two threads. */
  opening?: ReturnType<typeof threads>;
  /** The quadrant the step's point is in, which the small map fills. */
  here?: Quadrant;
  singles?: Record<string, { send: boolean; sync: boolean }>;
  /** The single type the step shows. */
  shown?: string;
  opened?: Layer;
  layers?: Layer[];
  built?: Layer;
  /** In a wrapper step: the wrapper, and the type it wraps. */
  wrap?: { ctor: string; inside: Layer };
  threads?: ReturnType<typeof threads>;
}
// At any one stop there is a chart or a code panel, never two of either.
type SendSyncShown = DiagramPicture & { focus?: { lines: [number, number]; as: string } };

export default explain({
  meta: {
    sources: [
      RUST + 'alloc/src/sync.rs#L284-L286',
      RUST + 'alloc/src/rc.rs#L334-L342',
      RUST + 'core/src/cell.rs#L320-L328',
      RUST + 'std/src/sync/poison/mutex.rs#L233-L294',
      RUST + 'core/src/marker.rs#L69-L105',
      RUST + 'core/src/marker.rs#L513-L548',
      RUST + 'std/src/thread/functions.rs#L125-L129',
      RUST + 'std/src/thread/scoped.rs#L201-L204',
      REFERENCE + '#L729-L734',
      NOMICON + '#L8-L29',
    ],
    // The sentences that reach beyond the scenario on screen, and what holds them. The rule table test reads the
    // impl lines; the evaluator test holds the model to rustc 1.99.1's answers.
    claims: [
      ...checkedBy(
        'model.test.ts: the rule table is the standard library’s impl lines',
        'Arc<T> is Send only when T is both Send and Sync',
        'Mutex<T> needs only T: Send',
      ),
      { says: 'a move closure that owns x is Send only if', test: 'model.test.ts: the evaluator gives rustc’s answers' },
      { says: 'every combination occurs', shown: true as const },
      // The quadrant's name, as the chart labels it.
      { says: '“Send only”', shown: true as const },
    ],
  },
  settings: [
    // The default fixes the opening's Cell. Arc<T> alone rebuilds the refused x.
    {
      id: 'wrapper', label: 'Wrapper', default: 'arc-mutex',
      options: (Object.keys(WRAPS) as Wrapper[]).map(value => ({ value, label: wrapperLabel(value) })),
    },
    {
      id: 'inner', label: 'T', default: 'cell',
      options: (Object.keys(INNERS) as Inner[]).map(value => ({ value, label: nameOf(INNERS[value]) })),
    },
  ] as const,
  style: 'hand-drawn', headingSize: 0.6,
  model: (): SendSyncState => ({}),
  shown: {} as SendSyncShown,
  narrative(say, options) {
    const answer = this.answer;
    const { wrapper, inner } = options;
    // ------------------------------------------------------------------ the refused program
    // The opening is the same in every scenario: the Arc<Cell<i32>> rustc refuses. The setting picks
    // the type built at the end.
    const opening = build('arc', 'cell'),
      openRun = threads('arc', 'cell');
    const [cellLayer, arcCell] = opening as [Layer, Layer];
    say('spawn', {
      render: paintSpawn,
      title: 'rustc refuses to send this Arc to another thread',
      line: 'Predict: isn’t Arc the thread-safe pointer? Why is x refused?',
      // functions.rs:125-129: spawn needs F: Send + 'static. The error lines are rustc's, checked in
      // model.test.ts.
      caption: 'Two threads can own pointers to the same value through Arc. Here the value is a Cell<i32>. Moving one pointer into a new thread leaves the other owner free to use the very same Cell. That is why error E0277 mentions both Send, required for the move, and Sync, missing from Cell<i32>.',
    });
    // ------------------------------------------------------------------ the two questions
    // A type's quadrant as a prediction's options, answered by the model's Send and Sync.
    const QUADRANTS = [QUADRANT[1], QUADRANT[4], QUADRANT[2], QUADRANT[3]];
    const quadrant = (point: Layer) => QUADRANTS.indexOf(QUADRANT[point.quadrant]);
    say('questions', {
      render: paintQuestions,
      title: 'Moving a value can leave it shared',
      line: 'A closure takes Cell<i32> by value or by shared reference. Which works?',
      predict: { options: QUADRANTS, answer: quadrant(cellLayer) },
      caption:
        'thread::spawn needs everything its closure owns to be Send: safe to move to another thread. Sync covers shared access through &T. The standard library defines T as Sync exactly when &T is Send. rustc answers both questions for a type, so the type lands in one of four quadrants.',
    });
    say('cell', {
      render: paintCell,
      kind: 'main',
      title: 'Answer: Cell<i32> can move but cannot be shared',
      line: 'Predict: now wrap it in Arc. Which quadrant does Arc<Cell<i32>> land in?',
      // marker.rs:541-548: Cell::set takes &self and performs no synchronization, so Cell cannot
      // be Sync. cell.rs:320 Send where T: Send; cell.rs:328 !Sync.
      caption:
        'Cell::set writes through a shared &self without synchronisation. Two threads sharing &Cell could therefore write to the same value at once, so Cell is not Sync. Moving ownership is different: the old owner gives up the Cell rather than keeping shared access to it. Cell<T> is Send when T is, so a whole Cell<i32> can move to another thread.',
      predict: { options: QUADRANTS, answer: quadrant(arcCell) },
    });
    say('arc-cell', {
      render: paintArcCell,
      title: `Answer: ${arcCell.name} is ${traits(arcCell)}`,
      line: 'Arc protects the owner count. Can a mutex protect the Cell?',
      // sync.rs:135-147: Arc gives shared ownership of the data but adds no thread safety to it.
      // sync.rs:284, 286: Send and Sync for Arc<T> both need T: Send + Sync.
      caption: `${answer}, and the same holds for Sync. Cloning the Arc copies a pointer. Both pointers lead to one Cell. If the move compiled, either thread could call set while the other was writing. Follow the point from “${QUADRANT[cellLayer.quadrant]}” to “${QUADRANT[arcCell.quadrant]}”.`,
    });
    say('rc', {
      render: paintRc,
      kind: 'detail',
      title: 'Rc<i32> is neither Send nor Sync, whatever it holds',
      line: 'Rc is the single-threaded Arc: its owner count is a plain integer.',
      // marker.rs:74-79: two threads cloning Rcs to one value could update the count at once,
      // undefined behaviour because Rc does not use atomic operations. rc.rs:334 and :342.
      caption:
        'Rc is the single-threaded version of Arc: it counts its owners with a plain integer, not an atomic one. Two threads cloning Rcs that share one count could update it at the same moment, which is undefined behaviour. Rc is therefore neither Send nor Sync, whatever it holds. Arc’s atomic count fixes exactly that, and nothing about the value inside.',
    });
    say('i32', {
      render: paintI32,
      kind: 'detail',
      title: 'i32 is Send and Sync',
      line: 'Predict: three quadrants are filled. What could be Sync but not Send?',
      // marker.rs:92 and :657 declare both as auto traits; :521 says primitive types are Sync;
      // the Nomicon (lines 20-23) says almost all primitives are Send and Sync.
      caption:
        'Send and Sync are auto traits: a type made of parts that have them gets them too, unless its library opts out, as Rc does for both and Cell does for Sync. Primitives such as i32 have both, so i32 sits in the top-right quadrant. A point’s place inside its quadrant means nothing.',
    });
    say('guard', {
      render: paintGuard,
      kind: 'detail',
      title: 'Answer: MutexGuard<i32> can be shared but cannot move',
      line: 'Predict: what could make the opening’s Cell safe to share?',
      // mutex.rs:282-289: not Send because with POSIX threads a lock must be released on the thread
      // that acquired it. mutex.rs:291-294: Sync if T: Sync, because &MutexGuard gives &T.
      caption:
        'Dropping a MutexGuard unlocks its mutex. Rust supports platforms that require the unlocking thread to be the one that took the lock, so the guard cannot move to another thread: it is not Send. A shared &MutexGuard gives access through &i32 without moving the guard, so it is Sync when the value inside is Sync. Send and Sync really are two separate questions: every combination occurs.',
    });
    // ------------------------------------------------------------------ the wrapper rules
    const original = wrapper === 'arc' && inner === 'cell';
    const layers = original ? opening : build(wrapper, inner);
    const ctors = WRAPS[wrapper];
    say('rules', {
      render: paintRules,
      title: 'The fix: Mutex<T> needs only T: Send, and is Sync too',
      line:
        wrapper === 'arc'
          ? 'Arc clones on several threads reach one T with no added safety.'
          : wrapper === 'mutex'
            ? 'One thread at a time holds the lock, so T need not be Sync.'
            : 'With T: Send, Mutex<T> is Send and Sync, as Arc needs.',
      // sync.rs:135-147: Arc gives shared ownership of the data but adds no thread safety to it.
      // mutex.rs:240-256: Mutex gives one thread at a time access to T, so T need not be Sync.
      caption:
        'Why does a lock require Send? One thread can put a T into a Mutex and another can take it out. That transfers ownership. Only one thread at a time can access the contents, so Mutex<T> needs only T: Send to be both Send and Sync. The lines omit ?Sized and the allocator. Build your type from the inside out.',
    });

    // The narrative and the diagram both visit the wrappers from the inside out.
    const wrapping = ctors.map((ctor, i) => ({
      id: `wrap-${ctor.toLowerCase()}`, ctor, was: layers[i]!, now: layers[i + 1]!,
    }));
    for (const { id, was, now, ctor } of wrapping) {
      const needs = ctor === 'Arc' ? 'both Send and Sync' : 'Send';
      const moved = was.quadrant !== now.quadrant;
      const why =
        ctor === 'Mutex' && now.sync && !was.sync
          ? ' The lock lets one thread at a time reach the value, so Mutex adds Sync.'
          : ctor === 'Arc' && !now.send && was.send
            ? ' Clones of one Arc on several threads would all reach the one value.'
            : '';
      say(id, {
        render: () => paintWrapper(was, now, ctor),
        title: `${now.name} is ${traits(now)}`,
        line: `${ctor} needs T: ${ctor === 'Arc' ? 'Send + Sync' : 'Send'}; ${was.name} is ${traits(was)}.`,
        caption:
          `Wrapping ${was.name} in ${ctor} gives ${now.name}. ${ctor} needs the type inside to be ${needs}, and ${was.name} is ${traits(was)}, so ${now.name} is ${traits(now)}.${why} ` +
          (moved
            ? `The point moves from “${QUADRANT[was.quadrant]}” to “${QUADRANT[now.quadrant]}”.`
            : `The point stays in “${QUADRANT[now.quadrant]}”.`) +
          (now.name === arcCell.name ? ' This is the opening’s x.' : ''),
      });
    }

    // ------------------------------------------------------------------ what the thread APIs accept
    const run = original ? openRun : threads(wrapper, inner);
    const both = run.spawnMove && run.scopeBorrow,
      none = !run.spawnMove && !run.scopeBorrow;
    say('threads', {
      render: paintThreads,
      title: both
        ? 'Both thread APIs accept x'
        : none
          ? 'Neither thread API accepts x'
          : run.spawnMove
            ? 'thread::spawn accepts x; thread::scope cannot share it'
            : 'thread::scope can share x; thread::spawn cannot take it',
      line: `Move x: ${yesNo(run.spawnMove)}. Share &x: ${yesNo(run.scopeBorrow)}.`,
      // functions.rs:125-129: spawn needs F: Send + 'static. scoped.rs:201-204: Scope::spawn needs
      // F: Send + 'scope. The Reference (types/closure.md:734): a closure is Send if values it captures
      // by shared reference are Sync and values it captures by move are Send (marker.rs:105, :537).
      caption: `Match the point for ${run.name} to the two rows. Both examples need a Send closure. That means a move closure that owns x is Send only if x is Send. The scoped closure here carries &x, so its row follows Sync. rustc 1.99.1 ${run.spawnMove ? 'accepts' : 'rejects'} the move and ${run.scopeBorrow ? 'accepts' : 'rejects'} the borrow. For Cell, Arc keeps the owner count safe. A mutex also makes the threads take turns using the value.`,
    });

    const { scene: canvas, stage: s } = studio(this);
    /** Lines of text at the reader's size, wrapped to the right column, from `top` down. */
    const lines = (rows: readonly (string | { text: string; head: true })[], top: number) => columnLines(rows, top, s.look);
    /**
     * A small map of the four quadrants under the right column, the one in view filled, so a close-up
     * of one quadrant keeps its place in the 2 × 2.
     */
    const locator = async (here: Quadrant) => {
      canvas.state.here = here;
      await s.action({ add: (state, drawing) => quadrantMap(field(state, 'here'), drawing.look),
        describe: () => `Map of the four quadrants, “${QUADRANT[field(canvas.state, 'here')]}” filled`
      });
    };
    const zoom = (q: Quadrant) => [`plate:${q}`];
    // A point's model layer supplies its position, two answers and the locator together.
    const start = async (points: Layer[], reveal?: string[]) => {
      canvas.shown = {};
      const source = chart(points.map(p => ({ name: p.name, q: p.quadrant })));
      const d = await s.action({ draw: s.show({ source }, { box: LEFT, ...(reveal ? { build: 'frame' as const } : {}) }) });
      if (reveal) await d.reveal(reveal);
      s.diagramView(d, (_, shown) => shown);
      return d;
    };
    type MapView = Awaited<ReturnType<typeof start>>;
    // The refusal and the reader's chosen wrappers use the same two moves. Rename
    // the value in place, then move it only if the wrapper changes its quadrant.
    const wrap = async (inside: Layer, outside: Layer, previous?: MapView) => {
      const d = previous ?? await start([inside]);
      if (previous) {
        await s.action({ shown: {} });
      }
      const from = previous ? valueName(inside.name) : inside.name;
      const to = valueName(outside.name);
      const at = (q: Quadrant) => ({ source: chart([{ name: to, q }]) });
      await s.liveDiagram(d, async () => {
        await d.morph(at(inside.quadrant), { ops: [{ kind: 'rename_point', from, to }] });
        if (outside.quadrant !== inside.quadrant) {
          const [x, y] = SPOT[outside.quadrant];
          await d.morph(at(outside.quadrant), { ops: [{ kind: 'move_point', label: to, x, y }] });
        }
        await d.enlarge(zoom(outside.quadrant), { zoom: ZOOM });
      });
      return d;
    };
    /** A point's two answers, said on the point, with the column's words and the map beside the chart. */
    const tell = async (
      point: Layer,
      // Words drawn from the state are a view of it; fixed words are just words.
      words: readonly string[] | ((st: SendSyncState) => readonly string[]),
    ) => {
      await s.action({ shown: { ...canvas.shown, notes: [{
        id: `point:${point.name}:label`, text: `Send: ${yesNo(point.send)}, Sync: ${yesNo(point.sync)}`, side: 'below', size: SIZE,
      }] } });
      await s.action({ add: typeof words === 'function'
        ? (state) => new Group(...lines(words(state), RIGHT[3]))
        : new Group(...lines(words, RIGHT[3])) });
      await locator(point.quadrant);
    };
    if (openRun.spawnMove || nameOf(OPENING_TYPE) !== arcCell.name)
      throw new Error('The opening program must be one the model says rustc refuses');

    const single = (name: string) => singles.find((p) => p.name === name)!;
    const place = async (id: string, name: string, source: string, resume = false) => {
      const p = single(name);
      if (resume) {
        map = await start(singles, [...labels, ...parts(cellLayer)]);
      } else {
        await s.action({ draw: map });
        if (canvas.shown.notes) await s.action({ shown: {} });
      }
      const d = map;
      await s.liveDiagram(d, async () => {
        await d.reveal(parts(p));
        await d.enlarge(zoom(p.quadrant), { zoom: ZOOM });
      });
      await tell(p, [
        ...(id === 'cell' ? [
          `Move x: ${yesNo(p.send)}`,
          `Share &x: ${yesNo(p.sync)}`,
          'Cell::set writes through &self.',
        ] : []),
        source,
        ...(p.name === 'i32' ? ['Only the quadrant counts: a point’s place inside it means nothing.'] : []),
      ]);
      canvas.state.shown = p.name;
    };

    // ------------------------------------------------------------------ built from the inside out
    let built: MapView | undefined;
    let singles: Layer[];
    let labels: string[];
    let parts: (point: Layer) => string[];
    let map: Diagram;

    async function paintSpawn() {
      await s.code((_, sh) => ({
        key: 'opener', lit: sh.focus, at: [-7.8, -3.6, 7.8, 2.75], size: SIZE,
        lines: [
          ...OPENING,
          // rustc's lines, wrapped to the reader's size.
          'error[E0277]: `Cell<i32>` cannot be shared',
          '              between threads safely',
          '= help: the trait `Sync` is not implemented',
          '        for `Cell<i32>`',
          '= note: required for `Arc<Cell<i32>>` to',
          '        implement `Send`',
        ],
      }));
      await s.action({ shown: { ...canvas.shown, focus: { lines: [OPENING.length + 2, OPENING.length + 5] as [number, number], as: 'the two traits' } } });
      canvas.state.opening = openRun;
    }

    async function paintQuestions() {
      singles = SINGLES.map(layer);
      labels = Object.keys(QUADRANT).map(q => `quadrant-label:${q}`);
      parts = (point: Layer) => [`point:${point.name}`, `point:${point.name}:label`];
      map = await start(singles, labels);
      await s.action({ add: lines(
          [
            { text: 'Send', head: true },
            'Can a value move to another thread?',
            { text: 'Sync', head: true },
            'Can two threads share a &T to it at once?',
          ],
          RIGHT[3],
        ) });
      canvas.state.singles = Object.fromEntries(singles.map((p) => [p.name, { send: p.send, sync: p.sync }]));
    }

    async function paintCell() {
      await place('cell', cellLayer.name, 'See cell.rs:320, 328.');
    }

    async function paintArcCell() {
      await wrap(cellLayer, arcCell);
      await tell({ ...arcCell, name: valueName(arcCell.name) }, [
        'Arc needs T: Send + Sync',
        `T here: ${cellLayer.name}`,
        'See sync.rs:284, 286.',
      ]);
      canvas.state.opened = arcCell;
    }

    async function paintRc() {

      // ------------------------------------------------------------------ the rest of the map
      // Back to the map of single types, with Cell<i32> already on it, to fill the other quadrants.
      await place('rc', 'Rc<i32>', 'See rc.rs:334, 342.', true);
    }

    async function paintI32() {
      await place('i32', 'i32', 'Both are auto traits.');
    }

    async function paintGuard() {
      await place('guard', 'MutexGuard<i32>', 'See mutex.rs:289, 294.');
    }

    async function paintRules() {
      canvas.shown = {};
      await s.action({ draw: s.code((_, sh) => ({
        key: 'rules', lit: sh.focus, at: [-7.8, -2.6, 7.8, 3.05], size: SIZE,
        lines: [
          '// alloc/src/sync.rs:284, 286',
          'unsafe impl<T: Send + Sync> Send for Arc<T> {}',
          'unsafe impl<T: Send + Sync> Sync for Arc<T> {}',
          '// std/src/sync/poison/mutex.rs:238, 257',
          'unsafe impl<T: Send> Send for Mutex<T> {}',
          'unsafe impl<T: Send> Sync for Mutex<T> {}',
        ],
      })) });
      await s.action({ shown: { ...canvas.shown, focus: {
        lines: [ctors.includes('Arc') ? 1 : 4, ctors.includes('Mutex') ? 5 : 2] as [number, number],
        as: ctors.length > 1 ? 'both wrappers' : 'this wrapper',
      } } });
      await s.note(`Highlighted: the rules for ${wrapperLabel(wrapper)}`, { at: [0, -3.4], size: SIZE });
      canvas.state.layers = layers;
    }

    async function paintWrapper(was: Layer, now: Layer, ctor: typeof ctors[number]) {
        if (built) await s.action({ draw: built });
        built = await wrap(was, now, built);
        canvas.state.built = now;
        // The wrapper and the type it wraps, which the column's lines state.
        canvas.state.wrap = { ctor, inside: was };
        await tell({ ...now, name: valueName(now.name) }, (st) => [
          `${field(st, 'wrap').ctor} needs T: ${field(st, 'wrap').ctor === 'Arc' ? 'Send + Sync' : 'Send'}`,
          `T here: ${field(st, 'wrap').inside.name}`,
        ]);
    }

    async function paintThreads() {
      await s.action({ draw: built! });
      await s.action({ shown: {
        marks: { [`point:${valueName(run.name)}`]: { color: both ? s.look.good : s.look.bad, as: both ? 'accepted' : 'rejected' } },
      } });
      canvas.state.threads = run;
      // Match the lines' left edge rather than centring this narrow card in the column.
      await s.action({ add: (st, drawing) => {
        const { spawnMove, scopeBorrow } = field(st, 'threads');
        const result = card(drawing, [
          ['move x, needs Send', yesNo(spawnMove)],
          ['share &x, needs Sync', yesNo(scopeBorrow)],
        ], { at: RIGHT, align: 'top', size: SIZE, title: 'Compiles?' });
        return result.shift([RIGHT[0] + 0.1 - result.box()![0], 0]);
      } });
      await locator(layers.at(-1)!.quadrant);
    }
  },
});
