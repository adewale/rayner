import type { Diagram, DiagramPicture } from '../../../explain/drawing.ts';
import { Group } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { studio } from '../../../explain/testing.ts';
import { card, table, type DrawContext } from '../../../explain/drawing.ts';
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
      title: 'Why does a move fail a sharing check?',
      line: 'Predict: isn’t Arc the thread-safe pointer? Why is x refused?',
      // functions.rs:125-129: spawn needs F: Send + 'static. The error lines are rustc's, checked in
      // model.test.ts.
      caption: 'Your worker has one job. Set a number to 1. You put the number in a Cell<i32>, wrap it in Arc and call the result x. Then you write thread::spawn(move || x.set(1)).\n\nRust refuses. The error says the Cell can’t be shared between threads. But you wrote move, and you haven’t even cloned x. Who else could possibly write to it?',
    });
    // ------------------------------------------------------------------ the two questions
    // A type's quadrant as a prediction's options, answered by the model's Send and Sync.
    const QUADRANTS = [QUADRANT[1], QUADRANT[4], QUADRANT[2], QUADRANT[3]];
    const quadrant = (point: Layer) => QUADRANTS.indexOf(QUADRANT[point.quadrant]);
    say('questions', {
      render: paintQuestions,
      title: 'What crosses the thread boundary?',
      line: 'A closure takes Cell<i32> by value or by shared reference. Which works?',
      predict: { options: QUADRANTS, answer: quadrant(cellLayer) },
      caption: 'Start with two ways to hand something to the worker. You can give it the value itself. A type that can safely change hands between threads is Send.\n\nOr you can keep the value and lend the worker a shared reference. If sending that reference is safe, the type is Sync. In Rust’s terms, T is Sync exactly when &T is Send.',
    });
    say('cell', {
      render: paintCell,
      kind: 'main',
      title: 'Give the worker the Cell',
      line: 'Now wrap the Cell in Arc and trace both writers.',
      // marker.rs:541-548: Cell::set takes &self and performs no synchronization, so Cell cannot
      // be Sync. cell.rs:320 Send where T: Send; cell.rs:328 !Sync.
      caption: 'Remove the Arc. When you move the whole Cell<i32> into the worker, you lose access. The worker can call set safely.\n\nNow try lending the worker a shared reference. Cell::set takes &self, so both of you could write to the same storage at once. There’s no lock. That puts Cell<i32> in the “Send only” category.',
    });
    const writers = { owners: 2, payload: 'Cell', lock: 'Mutex' };
    say('writers', {
      title: 'One move can leave two writers',
      line: 'Trace both writes. Where must one writer wait for the other?',
      caption: 'Put the Arc back. Imagine cloning it just before the move. You keep one handle and send the other. Both of you could now call set on the same Cell.\n\nArc updates its owner count atomically. That leaves the writes to the Cell exposed. To make the writers take turns, put a single Mutex around that Cell. Whoever gets the lock first must release it before the other can get in.',
      example: writers,
      draw: (st: typeof writers, s: DrawContext) => table(s, ['Arc owners', 'Caller', 'Payload', 'Worker'], [
        { key: 'bare', cells: [st.owners, 'set →', st.payload, '← set'] },
        { key: 'locked', cells: [st.owners, 'lock →', `${st.lock}(${st.payload})`, '← lock'] },
      ], { key: 'writers', columns: { left: -7, right: 7 }, at: [0, 1.5], gap: 1.35, size: 0.64 }),
      predict: { prompt: 'Even before cloning, which traits does Arc<Cell<i32>> have?', options: QUADRANTS, answer: QUADRANT[arcCell.quadrant] },
    });
    say('arc-cell', {
      render: paintArcCell,
      title: 'Even a single owner gets the error',
      line: 'Arc protects the count. The shared mutex protects the Cell.',
      // sync.rs:135-147: Arc gives shared ownership of the data but adds no thread safety to it.
      // sync.rs:284, 286: Send and Sync for Arc<T> both need T: Send + Sync.
      caption: `Rust checks what the type allows. Even a sole owner has the type Arc<Cell<i32>>. The trait bound applies before anyone clones it.\n\n${answer}. T needs Sync because several owners can reach it, and Send because the last owner can take the value out on another thread. Cell<i32> fails the first of those requirements. Likewise, a plain Cell<u8> can move. A sole Arc<Cell<u8>> fails.`,
    });
    say('rc', {
      render: paintRc,
      kind: 'detail',
      title: 'What if the count itself is unsafe?',
      line: 'Rc is the single-threaded Arc: its owner count is a plain integer.',
      // marker.rs:74-79: two threads cloning Rcs to one value could update the count at once,
      // undefined behaviour because Rc does not use atomic operations. rc.rs:334 and :342.
      caption: 'Replace Arc with Rc and put a plain i32 inside. Even if nobody ever writes to that integer, cloning or dropping a handle updates the owner count. Rc uses a non-atomic count. Two threads updating it together could cause a data race. Rc<i32> is neither Send nor Sync.',
    });
    say('i32', {
      render: paintI32,
      kind: 'detail',
      title: 'The integer on its own',
      line: 'Predict: three quadrants are filled. What could be Sync but not Send?',
      // marker.rs:92 and :657 declare both as auto traits; :521 says primitive types are Sync;
      // the Nomicon (lines 20-23) says almost all primitives are Send and Sync.
      caption: 'You can move an i32 to another thread. You can also give it a shared reference to the integer, since that reference only permits reading. So i32 is both Send and Sync.\n\nRust calls these auto traits. A type normally inherits them from its parts, though the library can supply specific rules, as it does for Rc and Cell.',
    });
    say('guard', {
      render: paintGuard,
      kind: 'detail',
      title: 'A value you can lend but can’t send',
      line: 'Predict: what could make the opening’s Cell safe to share?',
      // mutex.rs:282-289: not Send because with POSIX threads a lock must be released on the thread
      // that acquired it. mutex.rs:291-294: Sync if T: Sync, because &MutexGuard gives &T.
      caption: 'Taking a mutex lock gives you a MutexGuard. Dropping the guard releases the lock. Some platforms require the same thread to do both, so Rust keeps the guard on the thread that acquired it.\n\nYou can still lend another thread a shared reference to a MutexGuard<i32>. It can read the integer without taking responsibility for unlocking. This is the fourth possibility, Sync without Send. Across the two traits, every combination occurs.',
    });
    // ------------------------------------------------------------------ the wrapper rules
    const original = wrapper === 'arc' && inner === 'cell';
    const layers = original ? opening : build(wrapper, inner);
    const ctors = WRAPS[wrapper];
    say('rules', {
      render: paintRules,
      title: 'What the lock still needs',
      line:
        wrapper === 'arc'
          ? 'Arc clones on several threads reach one T with no added safety.'
          : wrapper === 'mutex'
            ? 'One thread at a time holds the lock, so T need not be Sync.'
            : 'With T: Send, Mutex<T> is Send and Sync, as Arc needs.',
      // sync.rs:135-147: Arc gives shared ownership of the data but adds no thread safety to it.
      // mutex.rs:240-256: Mutex gives one thread at a time access to T, so T need not be Sync.
      caption: 'Return to the two writers. With a single mutex, each must wait for exclusive access. The value inside can safely lack Sync. But one thread could put a value in and another could take it out. That transfers ownership.\n\nFor the types here, Mutex<T> needs only T: Send to be both Send and Sync. That’s enough to satisfy Arc. The order matters. Put the lock around the Cell first, then share the lock.',
    });

    // The narrative and the diagram both visit the wrappers from the inside out.
    const wrapping = ctors.map((ctor, i) => ({
      id: `wrap-${ctor.toLowerCase()}`, ctor, was: layers[i]!, now: layers[i + 1]!,
    }));
    for (const { id, was, now, ctor } of wrapping) {
      say(id, {
        render: () => paintWrapper(was, now, ctor),
        title: `${now.name} is ${traits(now)}`,
        line: `${ctor} needs T: ${ctor === 'Arc' ? 'Send + Sync' : 'Send'}; ${was.name} is ${traits(was)}.`,
        caption: ctor === 'Mutex'
          ? was.send
            ? `A thread can take ${was.name} out of the lock safely because it’s Send. ${was.sync ? 'The integer was already safe to share.' : 'The Cell alone couldn’t be shared. Now the two writers share the lock, and each gets the Cell to itself while it writes.'}`
            : `Putting ${was.name} in a lock leaves a loophole. An Rc clone outside the lock could still be using the same owner count. The lock requires Send and the Rc fails that test.`
          : now.send
            ? `The Arc now owns ${was.name}. ${inner === 'cell' ? 'A writer has to acquire the shared lock to call set. The last owner can also take the lock and Cell to another thread.' : 'Its contents can safely change hands, and several owners can safely share access.'} Both of Arc’s requirements hold.`
            : `Arc needs both Send and Sync. ${was.name} is ${traits(was)}. ${inner === 'cell' ? 'We’re back at the original problem. A second handle would give another writer unrestricted access to set.' : 'The atomic count in Arc can’t make the Rc count safe.'}`,
      });
    }

    // ------------------------------------------------------------------ what the thread APIs accept
    const run = original ? openRun : threads(wrapper, inner);
    const both = run.spawnMove && run.scopeBorrow;
    say('threads', {
      render: paintThreads,
      title: 'What the worker can take',
      line: `Move x: ${yesNo(run.spawnMove)}. Share &x: ${yesNo(run.scopeBorrow)}.`,
      // functions.rs:125-129: spawn needs F: Send + 'static. scoped.rs:201-204: Scope::spawn needs
      // F: Send + 'scope. The Reference (types/closure.md:734): a closure is Send if values it captures
      // by shared reference are Sync and values it captures by move are Send (marker.rs:105, :537).
      caption: `With thread::spawn, a move closure that owns x is Send only if x is Send. A scoped thread borrowing &x needs x to be Sync. Here x is ${run.name}. ${both ? 'Both transfers pass.' : 'Neither passes.'}\n\n${inner === 'cell' ? original ? 'For one writer, move the Cell directly. For two, share a lock.' : 'The worker can write through the lock.' : inner === 'rc' ? 'Another Rc owner could still update its count elsewhere.' : 'The integer already allowed both transfers.'} When a move fails, ask what access survives in the caller. The thread API’s lifetime requirements still apply.`,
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
        'After a clone', 'caller → Cell ← worker',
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
