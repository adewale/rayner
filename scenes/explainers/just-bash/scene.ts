import { frames as readerFrames, files, prints, shellsPicture, shellsWords, commandLine, faded } from './picture.ts';
import type { Choreography, Diagram, DiagramPicture, PictureNote, View, ExplainerMeta } from '../../../explain/index.ts';
import { Scene, Text, Transform, AnimationGroup, Succession } from '../../../src/index.ts';
import type { Animation } from '../../../src/index.ts';
import { stage, regionBox, answerOf, Machine, having } from '../../../explain/index.ts';
import type { CardRow } from '../../../explain/drawing.ts';
import { exec, FILE, PIPELINE } from './model.ts';
import type { Shell } from './model.ts';
import { sessionOfShells, sessionNextShell, scriptBound, BASH_EVENTS } from './model.ts';
import type { BashEvent, ShellSession } from './model.ts';
import { field } from '../lib/field.ts';
const STYLE = 'chalkboard';
const q = (v: string) => JSON.stringify(v);
/** Ask the model whether it can run a command name. Pure: no animation inside the catch. */
function lookup(name: string): 'builtin' | 'unsupported' {
  try {
    exec({ fs: {}, steps: 0 }, [[name]]);
    return 'builtin';
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Unknown model command')) return 'unsupported';
    throw error;
  }
}
const TOP = regionBox('top', { bottom: -0.2 }),
  BOTTOM = regionBox('bottom', { top: -0.5 }),
  BOTTOM_LEFT = regionBox('left', { top: -0.5 }),
  BOTTOM_RIGHT = regionBox('right', { top: -0.5 });
/**
 * The two shells a redirect leaves (and what cat printed on the returned one), then the caller's
 * session of shells that the lesson's machine drives.
 */
type BashState = { oldShell?: Shell; newShell?: Shell; stdout?: string; cat?: string } & Partial<ShellSession>;
// Only one diagram and one script are visible at a time. The original and returned
// cards overlap and can both stay lit, so their highlighted rows are independent.
type BashShown = DiagramPicture & {
  focus?: { lines: number | [number, number] };
  written?: boolean;
  original?: { row: string };
  returned?: { row: string };
};

export default class BashExplainer extends Scene {
  override state: BashState = {};
  override shown: BashShown = {};

  static meta = {
    sources: [
      'https://github.com/elixir-ai-tools/just_bash',
      'https://github.com/ivarvong/lantern/blob/2c7bad5/scenes/just-bash.ts',
    ],
    claims: [
      { says: 'leaves the shell you passed in unchanged', test: 'model.test.ts: exec leaves any shell it is given unchanged' },
      { says: 'only the returned one holds shout.txt', shown: true as const },
    ],
  } satisfies ExplainerMeta;
  override async construct() {
    const s = stage(this, { headingSize: 0.6, style: STYLE }),
      ink = s.look.ink,
      accent = s.look.emphasis;
    const old: Shell = { fs: {}, steps: 0 };
    const focus = (panel: View, lines: number | [number, number]) => {
      this.shown.focus = { lines };
      return panel.sync({ runTime: 0.4 });
    };
    // As the command runs, keep the route already taken and each result beside its command.
    const route = (d: Diagram) => {
      const view = s.diagramView(d, (_, shown) => shown);
      const note = (next: PictureNote) => {
        this.shown.notes = [...(this.shown.notes ?? []), next];
        return view.sync({ runTime: 0.45 });
      };
      const walk = async (hops: [string, string][], color?: string) => {
        await d.walk(hops);
        this.shown.marks = { ...this.shown.marks, ...d.trail(hops, color) };
        await view.sync({ runTime: 0.45 });
      };
      return { view, note, walk };
    };
    // ── command: a line of text and a shell value ──────────────────────
    await readerFrames(s, answerOf(this), { kind: 'short' });
    await this.step('command', {
      kind: 'detail',
      title: 'A command line and the empty shell it runs on',
      line: 'Two commands, a pipe and a redirect; the shell starts with no files.',
      caption:
        'Read | as “pass this text to the next command” and > as “save the result in a file”. Where can that file live? This teaching shell keeps files in memory, inside a shell value. Other shell libraries can handle writes differently.',
    });
    await s.clear();
    const echo = PIPELINE[0].join(' '), tr = PIPELINE[1].join(' ');
    const parts: [string, string][] = [
      [echo, 'command'],
      ['|', 'pipe'],
      [tr, 'command'],
      ['>', 'redirect'],
      [FILE, 'file'],
    ];
    const { line, roles } = commandLine(parts, ink, accent, s.look.soft);
    await s.enter(line, { runTime: 0.5 });
    await s.enter(roles, { runTime: 0.5 });
    const api = await s.code((_, shown) => ({
      key: 'api', at: BOTTOM, size: 0.3, lit: shown.focus,
      lines: [
        `shell = { fs: ${JSON.stringify(old.fs)}, steps: ${old.steps} }`,
        'exec(shell, pipeline, redirect)',
        '  → { shell, stdout }',
      ],
    }));
    await focus(api, 0);
    // ── parse: the command is a tree ────────────────────────────────────
    await this.step('parse', {
      kind: 'detail',
      title: 'The command line parses into a tree',
      line: 'Echo and tr sit under the pipeline; the redirect is not a command.',
      caption:
        'A script holds a pipeline of two commands, echo and tr; the redirect records where the final output goes. The tree becomes the arguments the executor receives.',
    });
    await s.clear();
    this.shown = {};
    const ast = await s.show(
      {
        source:
          `graph TD\nScript[Script] --> Pipeline[Pipeline]\nPipeline --> Echo[${echo}]\nPipeline --> Tr[${tr}]\nScript --> Redirect[redirect to ${FILE}]`,
      },
      { box: 'main' },
    );
    const astRoute = route(ast);
    const call = await s.code((_, shown) => ({
      key: 'call', at: 'side', size: 0.3, lit: shown.focus,
      lines: ['exec(shell,', ...PIPELINE.map((args, i) =>
        `  ${i ? ' ' : '['}[${args.map(q).join(', ')}]${i === PIPELINE.length - 1 ? ']' : ''},`), `  "${FILE}")`],
    }));
    const builtin = { color: ast.emphasis, as: 'marked' };
    this.shown.marks = { Echo: builtin, Tr: builtin };
    await astRoute.view.sync({ runTime: 0.45 });
    await focus(call, [1, PIPELINE.length]);
    await astRoute.note({ id: 'Redirect', text: 'not a command', side: 'below' });
    // ── reduce: stdout threads through the builtins ─────────────────────
    const afterEcho = exec(old, [PIPELINE[0]]).stdout,
      afterTr = exec(old, PIPELINE).stdout;
    await this.step('reduce', {
      kind: 'detail',
      title: 'A pipeline is a reduce over strings',
      line: `Echo sets stdout to ${q(afterEcho)}; tr turns it into ${q(afterTr)}.`,
      caption:
        'Read stdout as the text a command produces. Start with an empty string. Echo replaces it with hello and a newline. The loop hands that string to tr, which uppercases it. That is what “reduce” means here. Each command takes the previous result and supplies the next one.',
    });
    await s.clear();
    this.shown = {};
    const pipeline = `graph LR\nInput[empty stdin] --> Echo[${echo}]\nEcho --> Tr[${tr}]\nTr --> `;
    const flow = await s.show({ source: pipeline + 'Output[stdout]' }, { box: TOP });
    const flowRoute = route(flow);
    const loop = await s.code((_, shown) => ({
      key: 'loop', at: BOTTOM, size: 0.3, lit: shown.focus,
      lines: [
        'stdout = ""',
        'for each [name, ...args] in stages:',
        '  echo: stdout = args + "\\n"',
        '  tr:   stdout = upper(stdout)',
      ],
    }));
    await focus(loop, 0);
    await flowRoute.walk([['Input', 'Echo']]);
    await focus(loop, 2);
    await flowRoute.note({ id: 'Echo', text: q(afterEcho), side: 'below' });
    await flowRoute.walk([['Echo', 'Tr']]);
    await focus(loop, 3);
    await flowRoute.note({ id: 'Tr', text: q(afterTr), side: 'below' });
    await flowRoute.walk([['Tr', 'Output']]);
    const run = exec(old, PIPELINE, FILE);
    this.state = { oldShell: old, newShell: run.shell, stdout: run.stdout };
    // ── redirect: the write lands in a new value ────────────────────────
    await this.step('redirect', {
      title: 'The redirect writes into a copy, and exec returns the copy',
      line: `The returned shell holds ${FILE}; the original still has no files.`,
      caption:
        'The redirect stores HELLO in shout.txt and empties stdout, but the file does not go into the shell the caller passed in. exec copies that shell’s files into a new shell value, adds shout.txt there and returns it, so the original shell on the left still has no files and its step count is still 0.',
    });
    // The code panel goes, and the diagram's notes and trail with it; the live diagram takes the edit.
    this.shown = {};
    await this.play(flowRoute.view.sync({ runTime: 0.3 }), s.clearOverlays());
    await s.liveDiagram(flow, () => flow.morph({
      source: pipeline + `File[${FILE}]`,
    }));
    await flowRoute.note({ id: 'File', text: q(run.shell.fs[FILE]!), side: 'below' });
    const side = { align: 'top', size: 0.3, width: 5.2 } as const;
    const before = await s.card((st, sh) => {
      const shell = field(st, 'oldShell');
      return {
        ...side, at: BOTTOM_LEFT, title: 'Original shell', key: 'before', lit: sh.original,
        rows: [['files', files(shell)], ['steps run', shell.steps]],
      };
    });
    // The copy receives the same write that removed the output from stdout.
    const after = await s.card((st, sh) => {
      const { oldShell, newShell, stdout } = having(st, 'oldShell', 'newShell', 'stdout');
      const shell = sh.written ? newShell : oldShell;
      return {
        ...side, at: BOTTOM_RIGHT, title: 'Returned shell', key: 'after', lit: sh.returned,
        rows: [
          ['files', files(shell)],
          [FILE, shell.fs[FILE] == null ? '—' : q(shell.fs[FILE]!)],
          ['steps run', shell.steps],
          ['stdout', q(sh.written ? stdout : afterTr)],
        ],
      };
    });
    this.shown.written = true;
    await after.sync({ runTime: 0.45 });
    this.shown.returned = { row: FILE };
    await after.sync({ runTime: 0.4 });
    this.shown.original = { row: 'files' };
    await before.sync({ runTime: 0.4 });
    // ── lookup: names resolve through a policy ──────────────────────────
    await this.step('lookup', {
      kind: 'detail',
      title: 'The model runs echo, tr and cat and refuses ls',
      line: 'A name with no branch falls to the last line and throws.',
      caption:
        'Exec dispatches on the command name: echo, tr and cat each have a branch, and any other name, such as ls, falls through to the last line and throws “Unknown model command”.',
    });
    await s.clear();
    this.shown = {};
    const names = [...PIPELINE.map(([name]) => name), 'cat', 'ls'];
    const builtins = names.filter(n => lookup(n) === 'builtin');
    const unsupported = names.filter(n => !builtins.includes(n));
    const policy = await s.show(
      {
        source:
          'graph LR\nName[command name] --> Builtin[look up the builtin]\nBuiltin --> Run[found: run on values]\nBuiltin --> Error[missing: refuse]',
      },
      { box: TOP },
    );
    const policyRoute = route(policy);
    const dispatch = await s.code((_, shown) => ({
      key: 'dispatch', at: BOTTOM, size: 0.3, lit: shown.focus,
      lines: [
        ...builtins.map((name, i) => `${i ? 'else ' : ''}if (name === ${q(name)}) …`),
        'else throw Error("Unknown model command")',
      ],
    }));
    await policyRoute.walk([
      ['Name', 'Builtin'],
      ['Builtin', 'Run'],
    ]);
    await policyRoute.note({
      id: 'Run',
      text: builtins.join(' · '),
      side: 'above',
    });
    await policyRoute.walk([['Builtin', 'Error']], s.look.bad);
    await policyRoute.note({
      id: 'Error',
      text: unsupported.join(' · '),
      side: 'below',
    });
    await focus(dispatch, builtins.length);
    // ── cat: the same command against two shells ────────────────────────
    const chosen = run.shell,
      result = exec(chosen, [['cat', FILE]]),
      other = exec(old, [['cat', FILE]]);
    await this.step('cat', {
      kind: 'detail',
      title: 'cat reads the returned shell',
      line: `The returned shell has ${FILE}, so cat ${prints(result.stdout)}.`,
      caption:
        'cat looks up shout.txt in the shell you pass it. In the returned shell it finds HELLO. In the original the file is missing, and this model prints nothing. An empty file would look the same, so check the file list too.',
    });
    await s.clear();
    this.shown = {};
    await s.code([`exec(${'returned'}, [["cat", "${FILE}"]])`], {
      at: regionBox('top', { bottom: 1.6 }),
      size: 0.4,
    });
    const shellRows = (sh: Shell, out: string): CardRow[] => [
      ['files', files(sh)],
      [FILE, sh.fs[FILE] == null ? 'missing' : q(sh.fs[FILE]!)],
      ['cat stdout', q(out)],
    ];
    const oldResult = other.stdout,
      newResult = result.stdout;
    const oldCard = await s.card(shellRows(old, oldResult), { at: regionBox('left', { top: 1.3 }), title: 'Original shell', size: 0.32 });
    // The returned shell's card is the one cat reads: its cat stdout row lights, from `shown`.
    const newCard = await s.card((st, sh) => ({
      at: regionBox('right', { top: 1.3 }), title: 'Returned shell', size: 0.32, key: 'picked', lit: sh.returned,
      rows: shellRows(field(st, 'newShell'), newResult),
    }));
    await this.play(new Transform(oldCard, faded(oldCard), { runTime: 0.4 }));
    this.shown.returned = { row: 'cat stdout' };
    await newCard.sync({ runTime: 0.4 });
    this.state.cat = result.stdout;
    // ── lesson: the shell as a chain of values ──────────────────────────

    await this.step('lesson', {
      title: 'Keep the returned shell: the caller holds both and can cat either',
      line: `On s1 cat ${prints(newResult)}, on s0 it ${prints(oldResult)}; s0.fs is still ${JSON.stringify(old.fs)}.`,
      caption:
        'exec returns a new shell s1 and leaves s0 alone. Only s1 holds the file. Press “Fresh session”, then “cat on the newest shell”. Run the pipeline and press that same cat button again. Which shell did it read each time?',
    });
    await s.clear();
    this.shown = {};
    // The caller's shells, drawn from the session: each command line is an event of a machine whose model is exec.
    this.state = sessionOfShells();
    const chain = s.view((st, _shown, drawing) => shellsPicture(having(st, 'shells', 'cats'), drawing));
    const session = () => having(this.state, 'shells', 'cats');
    // Checked on every frame, and through every transition from every state rayner check reaches: whatever ran, s0
    // is the empty shell the caller started with, in the model and in the picture.
    this.addInvariant('s0 stays the empty shell', (scene) => {
      const st: BashState = scene.state;
      if (!Array.isArray(st.shells)) return false;
      if (JSON.stringify(st.shells[0]) !== JSON.stringify(old)) return `s0 is ${JSON.stringify(st.shells[0])}`;
      const said = chain.current.find('shell:0:files')?.family().filter((m): m is Text => m instanceof Text).map((t) => t.text) ?? [];
      if (said.length && said.join(' ') !== `files: ${files(old)}`) return `the picture says s0 holds ${said.join(' ')}`;
      return true;
    });
    await s.enter(chain, { describe: () => shellsWords(session()), runTime: 0.4 });
    // The script's code, its focus bar on the line the lesson runs next: shown, set between replays. The cat
    // command is named once, so each line fits one of the live step's phone close-ups whole and reads there.
    const script: { line: string; event?: BashEvent }[] = [
      { line: `s1 = exec(s0, pipeline, "${FILE}").shell`, event: 'RUN_PIPELINE' },
      { line: `catFile = [["cat", "${FILE}"]]` },
      { line: `exec(s1, catFile).stdout   // ${q(newResult)}`, event: 'CAT_NEWEST' },
      { line: `exec(s0, catFile).stdout   // ${q(oldResult)}`, event: 'CAT_S0' },
      { line: `s0.fs                      // ${JSON.stringify(old.fs)}` },
    ];
    const machine = new Machine(this, {
      events: BASH_EVENTS,
      // What the player's buttons say: the script's lines as the reader would run them.
      labels: { FRESH: 'Fresh session', RUN_PIPELINE: 'Run the pipeline', CAT_NEWEST: 'cat on the newest shell', CAT_S0: 'cat on s0', LS: 'ls' },
      next: (st, event) => sessionNextShell(having(st, 'shells', 'cats'), event),
      bound: (st, event) => scriptBound(having(st, 'shells', 'cats'), event),
      views: [chain],
      runTime: ({ event }) => (event === 'RUN_PIPELINE' ? 2.15 : 1.3),
      transition: t => commandRuns(t.choreograph(chain)),
    });
    this.shown.focus = { lines: script.findIndex(x => x.event) };
    const story = await s.code((_, sh) => ({
      lines: script.map(x => x.line), at: BOTTOM, size: 0.3, lit: sh.focus, key: 'story',
    }));
    for (const [line, { event }] of script.entries()) {
      if (!event) continue;
      await focus(story, line);
      await machine.send(event);
    }
    await focus(story, script.findIndex(x => x.event === 'CAT_NEWEST'));
  }
}

/**
 * A command line's motion: each part it adds comes in, in order. A new shell's box grows out of the box it was copied
 * from and its words follow; an arrow is drawn from where it starts; then what cat printed fades in under it.
 * Everything else lands with the rest. A command that adds nothing (cat run again on the same shell) only lands.
 */
function commandRuns(c: Choreography): Animation | AnimationGroup {
  const before = new Set(c.keys('from')), added = c.keys('to').filter((k) => !before.has(k));
  const moves: (Animation | AnimationGroup)[] = [];
  for (const key of added.filter((k) => /^shell:\d+:box$/.test(k))) {
    const i = Number(key.split(':')[1]);
    moves.push(c.enter(`run:${i}`, { create: true }, { runTime: 0.7 }));
    moves.push(c.enter(key, { from: `shell:${i - 1}:box` }, { runTime: 0.7 }));
    moves.push(new AnimationGroup([c.enter(`shell:${i}:name`, {}, { runTime: 0.35 }), c.enter(`shell:${i}:files`, {}, { runTime: 0.35 })]));
  }
  for (const key of added.filter((k) => k.startsWith('cat:'))) {
    const i = key.split(':')[1];
    moves.push(c.enter(key, { create: true }, { runTime: 0.5 }));
    moves.push(c.enter(`out:${i}`, {}, { runTime: 0.4 }));
  }
  return new Succession([...moves, c.rest({ runTime: 0.4 })]);
}
