import type { DrawContext, DiagramPicture } from '../../../explain/drawing.ts';
import { Scene } from '../../../src/index.ts';
import { table, regionBox } from '../../../explain/drawing.ts';
import { having } from '../../../explain/model.ts';
import { Text } from '../../../src/index.ts';
import type { EndedStep } from '../../../src/index.ts';
import { production } from '../lib/production.ts';
import { RATE_SETTING, RATES, TIMES, runAt } from '../token-bucket/example.ts';
import { PLACEMENTS } from '../traffic-policy/model.ts';
import { drawChoice, drawOffered, drawTimeline, drawUnbuilt, perSecond } from './picture.ts';
import type { Choice, RateRun, SentenceState, Timing } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';
import { counted, numberWord } from '../lib/format.ts';
import { field } from '../lib/field.ts';
// This explainer has no model of its own. Its rate rows run the token bucket's model and request schedule,
// with a 0.1-rate run held beside the three offered rates: it is not a run against a deployed rate limiter.
// Lantern's Worker is read from its source at commit 2c7bad5, not measured by running it. The traffic-policy
// scenario count comes from that scene's settings; this page does not draw its six scenarios. The timing
// detail uses this page's own trace and the default caption reading speed.
const STYLE = 'github-light';
// Upstream Lantern at the fork base, 2c7bad5: README "Outputs", app/worker.ts, src/mermaid.ts, src/doc.ts.
const LANTERN =
  'graph LR\nDoc[JSON doc]\nParser[Flowchart parser]\nScene[Scene class]\nClock[Fixed dt clock]\nPlayer[Dev player]\nWorker[Worker]\nFrames[SVG frames]\nDoc --> Scene\nParser --> Scene\nScene --> Clock\nClock --> Player\nClock --> Worker\nClock --> Frames';
// The fork: docs/UPSTREAM.md and the design record's table of what is inherited and what changes.
const FORK =
  'graph LR\nSettings[Settings]\nCapture[Agentic Mermaid]\nSnaps[Snapshots]\nScene[Scene class]\nClock[Fixed dt clock]\nPage[Embed page]\nFrames[SVG frames]\nImage[PNG stills]\nCheck[rayner check]\nSettings --> Scene\nCapture --> Snaps\nSnaps --> Scene\nScene --> Clock\nClock --> Page\nClock --> Frames\nFrames --> Image\nClock --> Check';
// Show the options the two scenes actually use.
const SETTINGS = [
  'static settings = [setting(',
  `  '${RATE_SETTING.id}', '${RATE_SETTING.label}',`,
  ...RATE_SETTING.options.map(({ value, label }, i) => `  ${i ? ' ' : '['}['${value}', '${label}'],`),
  `  ], '${RATE_SETTING.default}')];`,
];
const UNBUILT = 0.1;
// scenes/explainers/traffic-policy/scene.ts: its two settings, externalTrafficPolicy and where the pods run.
const POLICIES = ['Local', 'Cluster'];
const PODS = Object.keys(PLACEMENTS);
const SCENARIOS = PODS.length * POLICIES.length;
/** The diagram families the explainers name and describe; fidelity.ts holds it to explain/words.ts. */
const FAMILIES = 15;
const GONE = ['Doc', 'Parser', 'Player', 'Worker'];
// The diagram takes the top three fifths; cards sit under it.
const ABOVE = regionBox('top', { bottom: -1.1 }),
  BELOW = regionBox('bottom', { top: -1.35 });

/**
 * The opening's runs and the rate the page never built; after the staged steps, the count of
 * diagram families and the timing of the 'fork' step.
 */
type ForkState = Partial<SentenceState> & {
  unbuilt?: { rate: number; r10: number; found: number };
  families?: number;
  timing?: Timing;
};
export default production({
  meta: {
    sources: [
      'https://github.com/ivarvong/lantern/blob/2c7bad5/README.md',
      'https://github.com/ivarvong/lantern/blob/2c7bad5/app/worker.ts',
      'https://github.com/ivarvong/lantern/blob/2c7bad5/src/mermaid.ts',
      'https://github.com/adewale/rayner/blob/main/docs/UPSTREAM.md',
      'https://github.com/adewale/rayner/blob/main/scenes/explainers/token-bucket/scene.ts',
    ],
    // Sentences about every rate, scenario or combination, and the test that holds each.
    claims: [
      ...checkedBy(
        "test/explain-fidelity.test.ts: every authored scenario exposes the program's answers at step boundaries",
        'R10 is accepted at every rate',
        'the only rates its reader can choose',
        'The sentence holds at every rate the page built',
        'tokens have come back, so R10 gets 429',
      ),
      ...checkedBy(
        'test/explain-gates.test.ts: the build makes every combination of options a scenario, rayner check tests each, and a reader can open no other',
        'Rayner builds every scenario before anyone reads it',
        'A reader can choose only a rate the scene lists',
        'Every combination of options is a scenario the build makes and rayner check tests',
      ),
    ],
  },
  headingSize: 0.6, style: STYLE,
  model: (): ForkState => ({}),
  shown: {} as DiagramPicture,
  async *construct(s, options) {
    const answer = s.answer;

    /** The colours the pictures are drawn in. */
    const colours = s.look;
    // One run per rate drives its answer row, prediction and link destination.
    const run = (rate: number): RateRun => {
      const calls = runAt(rate);
      return {
        rate,
        offered: RATES.includes(rate),
        responses: calls.map(c => c.ok ? 200 : 429),
        found: Number(calls.at(-1)!.found.toFixed(2)),
      };
    };
    const offered = RATES.map(run), slow = run(UNBUILT);
    const r10 = (r: RateRun) => r.responses.at(-1)!;
    if (slow.offered || offered.some(r => r10(r) !== 200) || r10(slow) !== 429)
      throw new Error('R10 must be accepted at every offered rate and refused at the unbuilt one');

    // 1. A sentence that is true of every scenario the page offers.
    const sentence = (state: ForkState) => having(state, 'offered', 'runs', 'pending');
    yield { id: 'sentence',
      predict: { options: ['Yes', 'No'], answer: r10(slow) === 200 ? 'Yes' : 'No' },
      title: '“R10 is accepted at every rate”',
      line: `Would R10 pass at ${perSecond(UNBUILT)}?`,
      caption: `You’re about to publish that sentence. You replay ten requests at ${RATES.join(', ')} tokens a second. These are the only rates its reader can choose. The tenth request, R10, passes in all three runs.\n\nLook at what buys it a place. The first five requests empty the bucket. R10 arrives five seconds later and needs a whole token. How slowly could you refill it before that sentence breaks?`,
    };
    this.state.offered = offered.map(r => ({ rate: r.rate, r10: r10(r) }));
    this.state.runs = offered;
    this.state.pending = { rate: UNBUILT };
    // The offered rates' rows, R10's column outlined, with the header and the key: a picture of the runs the state records.
    yield { add: (st) => drawOffered(sentence(st), colours),
      describe: () => {
        const offered = sentence(this.state).runs.filter((r) => r.offered);
        return `The token bucket’s ${counted(TIMES.length, 'request', { words: true })} at ${offered.map((r) => perSecond(r.rate)).join(', ')}: ${offered.map((r) => `${r.responses.filter((c) => c !== 200).length} refused`).join(', ')}; R10, outlined, is accepted at each, finding ${offered.map((r) => r.found.toFixed(1)).join(', ')} tokens.`;
      },
    };
    // Under them, the rate the page never built: a question mark until its run is in the state, then its row.
    yield { add: (st) => drawUnbuilt(sentence(st), TIMES.length, colours),
      describe: () => {
        const slow = sentence(this.state).runs.find((r) => !r.offered);
        return slow
          ? `Added below the ${numberWord(sentence(this.state).offered.length)} offered rates: the ${counted(slow.responses.length, 'request', { words: true })} at ${perSecond(slow.rate)}, not offered, where only ${slow.responses.filter((c) => c === 200).length} are accepted and R10 finds ${slow.found.toFixed(1)} tokens and is refused.`
          : `Below, a row for ${perSecond(sentence(this.state).pending.rate)} with a question mark where R10’s answer goes.`;
      },
    };

    // 2. The answer, from the same model at a rate the page never built.
    yield { id: 'untested',
      predict: {
        prompt: `Open the saved page with ?rate=${UNBUILT}. Which rate runs?`,
        options: [perSecond(UNBUILT), `The default, ${perSecond(Number(RATE_SETTING.default))}`],
        answer: slow.offered ? 0 : 1,
      },
      title: `At ${perSecond(UNBUILT)}, R10 finds ${slow.found.toFixed(1)} tokens and is refused`,
      line: 'The sentence holds at every rate the page built. The bottom row breaks it.',
      caption: `Five seconds at ${perSecond(UNBUILT)} means only ${slow.found.toFixed(1)} tokens have come back, so R10 gets 429. That means “too many requests”. The three rates on the page all gave it 200, a success. One word rescues the sentence. “R10 is accepted at every rate shown.” Can a link make the saved page show the fourth?`,
    };
    const unbuilt = { rate: slow.rate, r10: r10(slow), found: slow.found };
    // The question mark goes and the row of answers comes in under the offered rates.
    yield { state: { ...this.state, unbuilt, runs: [...offered, slow] }, staged: false, runTime: 0.6 };

    // 3. Why no reader meets that row: a link picks one of the scenarios the build made, or gets the default.
    // A link naming a listed rate opens it; any other is refused with the message the page's settings
    // resolver gives, written here from the setting, and fidelity.ts holds both to that resolver.
    const rates: string[] = RATE_SETTING.options.map((o) => o.value);
    const open = (asked: string) =>
      rates.includes(asked)
        ? { asked, opens: asked }
        : { asked, opens: RATE_SETTING.default, refused: `resolveSettings(): ${JSON.stringify(asked)} is not an option of the setting ${JSON.stringify(RATE_SETTING.id)}; it takes ${rates.join(', ')}` };
    const listed = rates.at(-1)!;
    const links: Choice['links'] = [open(listed), open(String(UNBUILT))];
    const fallback = links[1];
    const byDefault = perSecond(Number(RATE_SETTING.default));
    if (!fallback.refused || links[0].opens !== listed) throw new Error('A listed rate must open its scenario and 0.1 must be refused');
    const choice: Choice = {
      setting: RATE_SETTING,
      scenarios: offered.map(r => ({ rate: String(r.rate), r10: r10(r), default: String(r.rate) === RATE_SETTING.default })),
      links,
    };
    // The scenarios the setting makes, the slot a 0.1 scenario would fill, and where each link lands: all from the choice the state records.
    const decision = { choice };
    yield {
        id: 'choice',
        title: `The build made ${RATES.length} scenarios, and a link opens one of them`,
        line: `?rate=${listed} opens ${perSecond(Number(listed))}. ?rate=${UNBUILT} opens ${byDefault}.`,
        caption: `${answer}. ?rate=${UNBUILT} opens the default row, where R10 gets ${choice.scenarios.find(row => row.default)!.r10}. To offer ${UNBUILT}, add that option, rebuild and check the new row. The caption “R10 is accepted at every rate shown” would then be false. The bucket obeys the same rule throughout. What changes is the set of cases your sentence promises to cover.`,
        example: decision,
        draw: ({ choice }: typeof decision) => drawChoice(choice, colours),
        opening: ['fork-choice-scenarios', 'fork-choice-fallback'],
      };

    // 4. Where the live page went: Lantern rendered whatever was asked; Rayner offers what it built.
    // The diagram, its mark and the settings listing are the same in every scenario: Lantern's
    // architecture at the fork base and the token bucket's source, not values a model computes.
    yield { id: 'live',
      kind: 'detail',
      title: 'Lantern, the engine Rayner was forked from, rendered frames on request',
      line: 'A reader can choose only a rate the scene lists, and each listed rate is a scenario the build runs.',
      caption: `Lantern’s Worker rendered requested scene times on demand. Rayner prepares the page and diagrams ahead of reading instead. A reader can choose only a rate the scene lists. That gives an author a finite set of outcomes to inspect, but publishing a prepared page still does not make an unchecked caption true for arbitrary inputs.`,
    };
    const lantern = await s.action({ draw: s.show({ source: LANTERN }, { box: regionBox(ABOVE, { right: 3 }) }) });
    this.shown = {};
    s.diagramView(lantern, (_, shown) => shown);
    yield { shown: { ...this.shown, marks: { Worker: { color: s.look.emphasis, as: 'renders on request' } } }, runTime: 0.45 };
    // What the Worker did, beside it: GET /frame.svg?scene=&step= or &t=, rendered when asked.
    const worker = lantern.get('Worker').box()!;
    yield { add: new Text('any step or time, on request', { fontSize: 0.24, color: s.look.emphasis, anchor: 'start' }).moveTo(
        [worker[2] + 0.25, (worker[1] + worker[3]) / 2],
        [-1, 0],
      ), describe: 'Beside Worker: any step or time, rendered on request.' };
    await s.code(SETTINGS, { at: BELOW, size: 0.24 });

    // 5. An example of the cost: every combination of settings is a scenario to build and check.
    const alternatives = { scenarios: { count: SCENARIOS, policies: POLICIES, pods: PODS } };
    yield {
        id: 'scenarios',
        kind: 'detail',
        title: `${PODS.length} pod placements × ${POLICIES.length} traffic policies make ${SCENARIOS} scenarios to build`,
        line: 'Every combination of options is a scenario the build makes and rayner check tests.',
        caption: `Prepared inputs have a cost: settings multiply. ${POLICIES.length} policies combined with ${PODS.length} pod placements produce ${SCENARIOS} scenarios, and another setting multiplies that collection again. Finite review becomes more work as the number of combinations grows.`,
        example: alternatives,
        // A row per pod placement and a column per policy, each cell the scenario that combination makes.
        draw: ({ scenarios: { policies, pods } }: typeof alternatives, st: DrawContext) =>
          table(
            st,
            ['Pods per node', ...policies],
            pods.map((placement, r) => [placement.replaceAll('-', ', '), ...policies.map((_, p) => `scenario ${r * policies.length + p + 1}`)]),
            { columns: [-5, 0, 5], at: [0, 2.2], gap: 1.45, key: 'fork-scenarios' },
          ),
        opening: ['fork-scenarios'],
      };

    // Details after the ending: what the build does for each scenario, and what replaced Lantern's live parts.
    // The two architectures, what the fork deleted and the path a page takes are fixed facts of the
    // two code bases, the same in every scenario; the count of diagram families is the describer's own.
    yield { id: 'fork',
      kind: 'detail',
      title: 'The build draws the diagrams ahead of the page',
      line: 'Diagrams are captured at build time, so the page runs no diagram renderer.',
      caption: 'The build captures Agentic Mermaid’s diagrams and saves their geometry. The finished page draws those snapshots without a diagram renderer. Capture runs in Node; only a diagram with natural lettering needs Chromium. Stored snapshots build a page without recapturing.',
    };
    const flow = await s.action({ draw: s.show({ source: LANTERN }, { box: ABOVE }) });
    this.shown = {};
    s.diagramView(flow, (_, shown) => shown);
    yield { shown: { ...this.shown, marks: Object.fromEntries(GONE.map(id => [id, { color: s.look.bad, as: 'deleted' }])) }, runTime: 0.45 };
    yield { shown: {}, runTime: 0.35 };
    await s.liveDiagram(flow, () => flow.morph({ source: FORK }));
    const path: [string, string][] = [
      ['Settings', 'Scene'],
      ['Capture', 'Snaps'],
      ['Snaps', 'Scene'],
      ['Scene', 'Clock'],
      ['Clock', 'Page'],
    ];
    await flow.walk(path);
    // The count of families, said in a note below Capture: drawn from the state. The note describes itself
    // and says what it emphasises.
    const shown = { marks: flow.trail(path), notes: [{ id: 'Page', text: 'no diagram renderer', side: 'above' as const }] };
    yield { state: { ...this.state, families: FAMILIES }, shown, runTime: 0.35 };
    yield { add: (st, drawing) =>
        flow.notePicture('Capture', `${field(st, 'families')} diagram families, captured at build`, {
          side: 'below',
          color: drawing.look.emphasis,
          key: 'fork-families-note',
        }), runTime: 0.35, shift: [0, -0.06] };

    // A detail after the ending: the page holds each resting picture for its caption. Its words read
    // the timing of the 'fork' step, so they are a function of that step, closed with its hold.
    const phases = (fork: EndedStep) => ({
      motion: (fork.hold ?? fork.t1) - fork.t0,
      held: fork.hold == null ? 0 : fork.t1 - fork.hold,
      // The caption is English, so its words are what whitespace separates, as the hold counts them.
      words: String(fork.meta.caption).trim().split(/\s+/).length,
    });
    let timing = { motion: 0, held: 0, words: 0 };
    // The step this detail closes is 'fork'.
    await this.step('timing', (fork) => {
      if (fork) timing = phases(fork);
      const { motion, held } = timing;
      return {
        kind: 'detail',
        title: 'The page holds each resting picture for its caption',
        line: `Moving ${motion.toFixed(1)} s, then still for ${held.toFixed(1)} s.`,
        caption: `The scene clock reserves reading time after motion. The diagram capture caption gets ${(motion + held).toFixed(1)} seconds at ${Scene.captionWpm} words a minute. The ${motion.toFixed(1)}-second animation leaves ${held.toFixed(1)} seconds at rest. The reader can inspect the final diagram while the clock runs.`,
      };
    });
    const { motion, held, words } = timing;
    yield { draw: flow };
    yield { shown: {}, runTime: 0.45 };
    await s.liveDiagram(flow, () => flow.enlarge(['Clock', 'Page', 'Frames', 'Image', 'Check'], { zoom: 0.95 }));
    yield { shown: { ...this.shown, dim: ['Clock', 'Frames', 'Image'] }, runTime: 0.45 };
    this.state.timing = { motion: Number(motion.toFixed(2)), held: Number(held.toFixed(2)), words };
    // One bar per phase of the 'fork' step, to scale: the timing the state records.
    yield { add: (st) => drawTimeline(field(st, 'timing'), colours),
      describe: () => {
        const t = field(this.state, 'timing');
        return `A timeline of the fork step on the page: ${t.motion.toFixed(1)} seconds of motion, then ${t.held.toFixed(1)} seconds still under its ${t.words}-word caption`;
      },
    };
  },
});
