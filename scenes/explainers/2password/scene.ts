import { frames as readerFrames } from './picture.ts';
import { Scene, Arrow, Create } from '../../../src/index.ts';
import { stage, setting, settingsOf, regionBox, answerOf, having } from '../../../explain/index.ts';
import { code } from '../../../explain/drawing.ts';
import type { DiagramPicture, ExplainerMeta } from '../../../explain/index.ts';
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

export default class PasswordExplainer extends Scene {
  override state: PasswordState = {};
  override shown: DiagramPicture = {};

  static meta = {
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
  } satisfies ExplainerMeta;
  static settings = [setting('credential', 'Fictional key', [['original', 'Original'], ['rotated', 'Rotated']])];
  override async construct() {
    const s = stage(this, { headingSize: 0.6, style: STYLE }),
      hot = s.look.emphasis;
    const items = settingsOf(this, PasswordExplainer).credential === 'rotated' ? ROTATED : ITEMS;
    const found = find(QUERIES, items),
      [hitQuery, missQuery] = QUERIES,
      match = found.matches[0]!,
      suggested = (found.suggestions ?? []).filter(s => s.query === missQuery).map(s => s.title);

    const ref = match.ref;
    const launched = run('desktop', { API_KEY: ref }, ['app'], items);
    await readerFrames(s, answerOf(this), launched);
    await this.step('boundary', {
      title: 'To pick a key, the agent searches titles, never values',
      kind: 'detail',
      line: `Predict: it asks for “${hitQuery}” and the typo “${missQuery}”. What comes back?`,
      // What the model's find returns for the two queries.
      predict: {
        options: ['A match and a suggestion', 'A match, and nothing for the typo', 'Two matches', 'Nothing at all'],
        answer: found.matches.length > 1 ? 'Two matches' : found.matches.length ? (suggested.length ? 'A match and a suggestion' : 'A match, and nothing for the typo') : 'Nothing at all',
      },
      caption: `find chooses items by comparing the query with their titles, so it needs no field values to choose. Here “${hitQuery}” and “${missQuery}” search ${items.length} sample titles.`,
    });
    await s.clear();
    const boundary = await s.show({ source: BOUNDARY }, { box: 'top' });
    const handled: [string, string][] = [
      ['Agent', 'Find'],
      ['Find', 'Op'],
    ];
    await boundary.walk(handled);
    s.diagramView(boundary, (_state, shown) => shown);
    await s.change({ shown: { ...this.shown, marks: boundary.trail(handled) } });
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

    const near = suggested[0]!, word = near.toLowerCase();
    const editWords = counted(distance(missQuery, word), 'edit');
    await this.step('match', {
      kind: 'detail',
      title: `Answer: a match for “${hitQuery}”, a suggestion for “${missQuery}”`,
      line: `${match.title} contains every word of “${hitQuery}”; ${near} is ${editWords} from “${missQuery}”.`,
      caption: `${match.title} contains every word of “${hitQuery}”, so it matches. No title contains “${missQuery}”, so find compares spellings instead: “${missQuery}” is ${editWords} from “${word}”, close enough that ${near} comes back as a suggestion. Both answers compare the query with titles; neither looks at a secret.`,
    });
    await s.change({ shown: { ...this.shown, dim: ['Agent', 'Find'] } });
    await s.change({ state: { ...this.state, found } });

    // What reached the agent: every sample value, searched for in find's printed result.
    const values = items.flatMap((i) => i.fields.map((f) => f.value));
    const printed = JSON.stringify(found),
      leaked = values.filter((v) => printed.includes(v)).length;
    const approvals = PROMPTS_PER_COMMAND.desktop;
    const rotated = run('desktop', { API_KEY: ref }, ['app'], items === ITEMS ? ROTATED : ITEMS);
    await this.step('references', {
      title: 'Which reply contains the key?',
      line: `${found.opCalls.length} op calls; every sample value is searched for in the output.`,
      predict: {
        prompt: 'Rotate the key and relaunch. Which API_KEY entry changes?',
        options: ['Both', 'App only', 'Neither'],
        answer: launched.opEnv.API_KEY !== rotated.opEnv.API_KEY ? 'Both'
          : launched.childEnv.API_KEY !== rotated.childEnv.API_KEY ? 'App only' : 'Neither',
      },
      caption: `Follow the two return arrows. The op CLI sends item details for ${found.fetched.join(' and ')} to 2password. That reply contains the values. The wrapper strips them out. The agent gets references and matching metadata. Could it detect a rotation from that reply alone?`,
    });
    await s.clear();
    this.shown = {};
    const sequence = await s.show(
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
    );
    const reply = 'message:T->A#0';
    s.diagramView(sequence, state => state.leaked === undefined ? {} : {
      marks: { [reply]: sequence.emphasis },
      notes: [
        { id: 'O', text: `${having(state, 'found').found.opCalls.length} calls, ${counted(approvals, 'approval')}`, side: 'right' },
        { id: reply, text: `secret values: ${state.leaked || 'none'}`, side: 'below' },
      ],
    });
    await s.change({ state: { ...this.state, leaked } });

    await this.step('run', {
      title: 'op swaps the reference for the key as it starts the app',
      line: 'Switch the fictional key. Which environment changes?',
      caption: 'The reference from the agent’s reply appears unchanged in the command and in API_KEY on the left. The app on the right receives the value that op resolves at launch. Switch the fictional key. Which side could tell two launches apart? By default op run masks secrets in terminal output. The app can still read them.',
    });
    await s.clear();
    this.state = { ...this.state, argv: launched.argv, opEnv: launched.opEnv };
    const invocation = ['2password run --env API_KEY=\\', `"${ref}" \\`, '  -- app'];
    await s.code(state => ({
      lines: [...invocation, `→ ${having(state, 'argv').argv.join(' ')}`],
      at: 'top',
      size: 0.3,
      lit: state.childEnv ? { lines: invocation.length } : null,
      key: 'command',
    }));
    // A complete reference fits a phone line when it follows its name.
    const entries = (env: Record<string, string>) => Object.entries(env).flatMap(([name, value]) => [`${name}:`, `  ${value}`]);
    const before = code(s.drawing, entries(having(this.state, 'opEnv').opEnv), {
      at: regionBox('full', { right: -0.75, top: 0.7 }),
      title: "op's environment",
      size: 0.26,
    });
    await s.enter(before);
    const resolved = { ...this.state, childEnv: launched.childEnv };
    const child = code(s.drawing, entries(resolved.childEnv), {
      at: regionBox('full', { left: 0.75, top: 0.7 }),
      title: "app's environment", key: 'app-env',
      size: 0.26,
    });
    const yArrow = (before.panel.box()![1] + before.panel.box()![3]) / 2;
    const pass = new Arrow([before.panel.box()![2] + 0.1, yArrow], [child.panel.box()![0] - 0.1, yArrow], {
      stroke: hot,
      strokeWidth: 0.035,
      tipLength: 0.22,
      tipWidth: 0.18,
    });
    await this.play(
      new Create(s.keep(pass, { describe: 'An arrow from op’s environment to the app’s' })),
      s.enter(child),
      s.change({ state: resolved }),
    );
  }
}
