import { frames as readerFrames } from './picture.ts';
import { Arrow, Create } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio } from '../../../explain/testing.ts';
import { regionBox, code } from '../../../explain/drawing.ts';
import { having } from '../../../explain/model.ts';
import type { DiagramPicture } from '../../../explain/drawing.ts';
import {
  ITEMS,
  ROTATED,
  SOURCE,
  PROMPTS_PER_COMMAND,
  find,
  run,
  distance,
  terms,
} from './model.ts';
import { counted } from '../lib/format.ts';

const STYLE = 'excalidraw';
const QUERIES = ['cloud api', 'databse'] as const;
const BOUNDARY = 'graph LR\nAgent[Agent] --> Find[2password find]\nFind --> Op[op CLI]\nOp --> Vault[1Password vault]';
const pad = (v: unknown, n: number) => String(v).padEnd(n);

/** What each step finds out: the matches, what find printed, the values it leaked, and what op started. */
type PasswordState = {
  found?: ReturnType<typeof find>;
  leaked?: number;
  argv?: string[];
  opEnv?: Record<string, string>;
  childEnv?: Record<string, string>;
};

export default explain({
  meta: {
    sources: [
      `${SOURCE}/src/discover.ts`,
      `${SOURCE}/src/op.ts`,
      `${SOURCE}/src/env.ts`,
      'https://www.1password.dev/cli/reference/commands/run',
      `${SOURCE}/README.md`,
      'https://developer.1password.com/docs/cli/secret-references/',
      'https://developer.1password.com/docs/service-accounts/use-with-1password-cli/',
    ],
    // Sentences that reach past the scenarios on screen, and what holds each.
    claims: [
      { says: 'The agent handles only an op:// reference', test: 'model.test.ts: 2password find returns references and no field value' },
      { says: 'the agent searches titles, never values', test: 'model.test.ts: compares queries with titles alone' },
      { says: 'only the app gets a different value', test: 'model.test.ts: rotating the key changes only the value' },
      { says: 'contains every word of', shown: true as const },
      { says: 'every sample value is searched for in the output', shown: true as const },
    ],
  },
  settings: [setting('credential', 'Fictional key', [['original', 'Original'], ['rotated', 'Rotated']])],
  headingSize: 0.6, style: STYLE,
  model: (): PasswordState => ({}),
  shown: {} as DiagramPicture,
  narrative(say, options) {
    const items = options.credential === 'rotated' ? ROTATED : ITEMS;
    const found = find(QUERIES, items),
      [hitQuery, missQuery] = QUERIES,
      match = found.matches[0]!,
      suggested = (found.suggestions ?? []).filter(s => s.query === missQuery).map(s => s.title);
    const ref = match.ref;
    const launched = run('desktop', { API_KEY: ref }, ['app'], items);
    const [firstPicture, secondPicture] = readerFrames(this.answer, launched);
    const { id: firstId, ...firstDetail } = firstPicture;
    const { id: secondId, ...secondDetail } = secondPicture;
    say(firstId, firstDetail);
    say(secondId, secondDetail);
    say('boundary', {
      render: paintBoundary,
      title: 'To pick a key, the agent searches titles, never values',
      kind: 'detail',
      line: `Predict: it asks for “${hitQuery}” and the typo “${missQuery}”. What comes back?`,
      // What the model's find returns for the two queries.
      predict: {
        options: ['A match and a suggestion', 'A match, and nothing for the typo', 'Two matches', 'Nothing at all'],
        answer: found.matches.length > 1 ? 'Two matches' : found.matches.length ? (suggested.length ? 'A match and a suggestion' : 'A match, and nothing for the typo') : 'Nothing at all',
      },
      caption: `Say the agent knows it needs the cloud API key but doesn’t know the field address. It asks 2password, a wrapper around op, to find “${hitQuery}”. In the same request it misspells another item as “${missQuery}”.\n\nWith just ${items.length} item titles, the wrapper can decide which items are worth looking up.` });
    const near = suggested[0]!, word = near.toLowerCase();
    const editWords = counted(distance(missQuery, word), 'edit');
    say('match', {
      render: paintMatch,
      kind: 'detail',
      title: `A match for “${hitQuery}”, a suggestion for “${missQuery}”`,
      line: `${match.title} contains every word of “${hitQuery}”; ${near} is ${editWords} from “${missQuery}”.`,
      caption: `${match.title} contains every word of “${hitQuery}”, so it matches. Cloud Login has the first word but lacks the second. No title contains “${missQuery}”. The wrapper checks spellings and finds that “${word}” is just ${editWords} away. It offers ${near} as a suggestion.\n\nChoosing by title takes no secret values. Fetching the field addresses is a different matter.` });
    const rotated = run('desktop', { API_KEY: ref }, ['app'], items === ITEMS ? ROTATED : ITEMS);
    say('references', {
      render: paintReferences,
      title: 'The wrapper sees more than it tells the agent',
      line: `${found.opCalls.length} op calls; every sample value is searched for in the output.`,
      predict: {
        prompt: 'Suppose you rotate the key and relaunch. Which API_KEY entry changes?',
        options: ['Both', 'App only', 'Neither'],
        answer: launched.opEnv.API_KEY !== rotated.opEnv.API_KEY ? 'Both'
          : launched.childEnv.API_KEY !== rotated.childEnv.API_KEY ? 'App only' : 'Neither',
      },
      caption: `To get that address, the agent asked 2password, a wrapper around op, to find ${counted(QUERIES.length, 'item', { words: true })} by title. The wrapper asks op for the details of ${found.fetched.join(' and ')}. Those details include the values. The wrapper removes them before it replies to the agent.\n\nThe agent gets references. The wrapper is trusted with secrets. Even a reference can tell someone the names of your vault and its items.` });
    say('run', {
      render: paintRun,
      title: 'op swaps the reference for the key as it starts the app',
      line: 'This explainer stops at launch. It leaves out what the app prints or sends later.',
      caption: `In this example, op starts with API_KEY set to ${ref}. The app starts with API_KEY set to ${launched.childEnv.API_KEY}.\n\nThe app can read the key and could print or send it, so choose the program you launch with care.\n\nSwitch Fictional key to ${options.credential === 'rotated' ? 'Original' : 'Rotated'} and the same command gives the app ${rotated.childEnv.API_KEY}. Two identical command logs can’t tell you which value the app got.` });

    const { scene: canvas, stage: s } = studio(this);
    const hot = s.look.emphasis;
    let leaked: number;
    let approvals: number;

    async function paintBoundary() {
      const boundary = await s.action({ draw: s.show({ source: BOUNDARY }, { box: 'top' }) });
      const handled: [string, string][] = [
        ['Agent', 'Find'],
        ['Find', 'Op'],
      ];
      await boundary.walk(handled);
      s.diagramView(boundary, (_state, shown) => shown);
      await s.action({ shown: { ...canvas.shown, marks: boundary.trail(handled) } });
      // The listing changes when find returns. Match membership and suggestion rows come from its reply.
      await s.code(({ found }) => {
        const W = 14;
        const cell = (title: string) => {
          if (found?.matches.some(m => m.title === title && 'queries' in m && m.queries.includes(hitQuery))) return 'match';
          return 'no ' + terms(hitQuery).filter(t => !title.toLowerCase().includes(t)).join(', ');
        };
        const close = (title: string) => found?.suggestions?.some(s => s.query === missQuery && s.title === title);
        // Group returned titles only after the prediction. Preserve input order within each group.
        const returned = new Set(found?.fetched);
        const results = items.toSorted((a, b) => Number(returned.has(b.title)) - Number(returned.has(a.title)));
        const lines = found
          ? [pad('title', W) + pad(hitQuery, 16) + missQuery,
              ...results.map(i => pad(i.title, W) + pad(cell(i.title), 16) + (close(i.title) ? 'close: suggested' : 'not close'))]
          : [pad('title', W) + pad('category', 16) + 'vault',
              ...items.map(i => pad(i.title, W) + pad(i.category, 16) + i.vault)];
        const count = found ? returned.size : items.length;
        return {
          lines,
          at: [-5.5, -4.25, 5.5, -0.5], size: 0.3, key: 'listing',
          lit: count ? { lines: [1, count] } : null,
        };
      });
    }

    async function paintMatch() {
      await s.action({ shown: { ...canvas.shown, dim: ['Agent', 'Find'] } });
      await s.action({ state: { ...canvas.state, found } });

      // What reached the agent: every sample value, searched for in find's printed result.
      const values = items.flatMap((i) => i.fields.map((f) => f.value));
      const printed = JSON.stringify(found);
      leaked = values.filter((v) => printed.includes(v)).length;
      approvals = PROMPTS_PER_COMMAND.desktop;
    }

    async function paintReferences() {
      canvas.shown = {};
      const sequence = await s.action({ draw: s.show(
        {
          source: [
            'sequenceDiagram',
            ' participant A as Agent',
            ' participant T as 2password',
            ' participant O as op CLI',
            ' A->>T: find with two queries',
            ` T->>O: ${found.opCalls[0]!.split(' --')[0]}`,
            ' O-->>T: ids and titles',
            ` T->>O: item get for ${found.fetched.length} items`,
            ' O-->>T: item details',
            ' T-->>A: op:// references',
          ].join('\n'),
        },
        { box: 'full' },
      ) });
      const reply = 'message:T->A#0';
      s.diagramView(sequence, state => state.leaked === undefined ? {} : {
        marks: { [reply]: sequence.emphasis },
        notes: [
          // The approval count is the upstream README's, which nobody observed here: the note says where it comes from,
          // in no more width than the phone's close-ups allow. The line above the picture counts the calls.
          { id: 'O', text: `docs: ${counted(approvals, 'approval')}`, side: 'right' },
          { id: reply, text: `values in reply: ${state.leaked || 'none'}`, side: 'below' },
        ],
      });
      await s.action({ state: { ...canvas.state, leaked } });
    }

    async function paintRun() {
      canvas.state = { ...canvas.state, argv: launched.argv, opEnv: launched.opEnv };
      const invocation = ['2password run --env API_KEY=\\', `"${ref}" \\`, '  -- app'];
      await s.action({ draw: s.code(state => ({
        lines: [...invocation, `→ ${having(state, 'argv').argv.join(' ')}`],
        title: 'Launch only · later app output unmodeled',
        at: 'top',
        size: 0.3,
        lit: state.childEnv ? { lines: invocation.length } : null,
        key: 'command',
      })) });
      // A complete reference fits a phone line when it follows its name.
      const entries = (env: Record<string, string>) => Object.entries(env).flatMap(([name, value]) => [`${name}:`, `  ${value}`]);
      const before = code(s.drawing, entries(having(canvas.state, 'opEnv').opEnv), {
        at: regionBox('full', { right: -0.75, top: 0.7 }),
        title: "op's environment", key: 'op-env',
        lit: { lines: [2, 3], as: 'reference' },
        size: 0.26,
      });
      await s.action({ add: before });
      const resolved = { ...canvas.state, childEnv: launched.childEnv };
      const child = code(s.drawing, entries(resolved.childEnv), {
        at: regionBox('full', { left: 0.75, top: 0.7 }),
        title: "app's environment", key: 'app-env',
        lit: { lines: [2, 3], as: 'resolved value' },
        size: 0.26,
      });
      const yArrow = (before.panel.box()![1] + before.panel.box()![3]) / 2;
      const pass = new Arrow([before.panel.box()![2] + 0.1, yArrow], [child.panel.box()![0] - 0.1, yArrow], {
        stroke: hot,
        strokeWidth: 0.035,
        tipLength: 0.22,
        tipWidth: 0.18,
      });
      await canvas.play(
        new Create(s.keep(pass, { describe: 'An arrow from op’s environment to the app’s' })),
        s.action({ add: child }),
        s.action({ state: resolved }),
      );
    }
  },
});
