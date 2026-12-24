import { Dot, keyed, AnimationGroup, Succession, CurvedArrow } from '../../../src/index.ts';
import type { Match, Box, Mobject, Arrow } from '../../../src/index.ts';
import type { DrawContext, Choreography, Transition } from '../../../explain/drawing.ts';
import { regionBox } from '../../../explain/drawing.ts';
import { having } from '../../../explain/model.ts';
import { explain } from '../../../explain/index.ts';
import { CONTROLS, RUNS, player, coffee, coffeeWithFrother, flatten, playerRun, activeStates, chartCounts, flatCounts, send, drivenStart, drivenNext, events as chartEvents } from './model.ts';
import type { StateNode, Driven } from './model.ts';
import { SUBTITLES, FLAT, CHART, TRACE, COFFEE, fit, scaleFor, coffeeLayout, coffeePicture, flatPicture, chartPicture, tracePicture } from './picture.ts';
import type { Drawn } from './picture.ts';

/** Morphs pair parts by key: shapes by their place in the keyed part, a keyed word only with the same word. */
const byKey: Match = { by: 'key', text: 'whole' };
type Chapter = 'machine' | 'copies' | 'parent' | 'multiply' | 'regions' | 'flatten' | 'question' | 'frother';
// The picture is a function of the model and of which picture is shown. The model, for the two
// charts a reader could drive, is their configuration (`config`) and the boxes it is in
// (`current`); otherwise just the boxes followed, if any. Which picture is `shown.chapter`. So a View
// checks it against the trace, and rayner check can draw any state a Machine reaches.
type Model = Driven | { current: string[] | null };
type Shown = { chapter: Chapter };

export default explain({
  meta: {
    sources: [
      'https://x.com/DavidKPiano/status/2116523008323981315',
      'https://www.state-machine.com/doc/Harel87.pdf',
      'https://www.w3.org/TR/2015/REC-scxml-20150901/',
      'https://www.npmjs.com/package/xstate/v/5.33.3',
    ],
    watch: [{ source: 'model', key: "current", label: 'Current states' }] as const,
    // Sentences that reach past the charts on screen, and the test that holds each against the model and XState.
    claims: [
      { says: 'is always in exactly one of four boxes', test: 'model.test.ts: the coffee machine is always in exactly one state' },
      { says: 'The switch works during grinding but fails during brewing', test: 'model.test.ts: a flat coffee machine copied by hand without brewing’s POWER_OFF cannot be switched off while brewing' },
      { says: 'playback and volume never affect each other', test: 'model.test.ts: every arrow between them changes one word and keeps the other' },
      { says: 'Every name is two words, one per feature', test: 'model.test.ts: every flat state while on names one state per region' },
      { says: 'a further feature adds a region of two states where the flat machine doubles', test: 'model.test.ts: each on/off feature adds a region of two states' },
      { says: 'Only the drawing changes', test: 'model.test.ts: flattening each drawn chart reaches the configurations and transitions XState reaches' },
      { says: 'every state while on would pair one of the four brewing states with still or frothing', test: 'model.test.ts: every pair is reachable' },
    ],
  },
  style: 'github-light', heading: false,
  model: (): Model => ({ current: null }),
  shown: { chapter: 'machine' } as Shown,
  narrative(say) {
    const comparison = playerRun(), playerChart = comparison.chart;
    const brew = coffee(), frother = coffeeWithFrother(),
      flatCoffee = flatten(brew),
      coffeeFlat = flatCounts(flatCoffee),
      coffeePlain = flatCoffee.transitions.filter((t) => t.from !== 'off' && t.to !== 'off').length,
      coffeeChart = chartCounts(brew),
      frotherFlat = flatCounts(flatten(frother)),
      frotherChart = chartCounts(frother),
      playerFlat = flatCounts(comparison.flat),
      // A third feature, as the regions step counts it: the flat machine's states while on, and the chart's states in its regions.
      threeFlat = flatCounts(flatten(player(3))).states - 1,
      threeChart = CONTROLS.slice(0, 3).reduce((n, c) => n + c.states.length, 0);

    const FULL = regionBox('full', { top: 3.05 });
    const big = (b: Box) => fit(b, FULL, scaleFor(b, FULL));
    const liveFrame: Box = [-7.3, -3.9, 7.3, 3.9];
    const liveBig = (b: Box) => fit(b, liveFrame, scaleFor(b, liveFrame));

    // Keep the last combination before POWER turns both regions off.
    const active = activeStates(playerChart, comparison.rows.findLast(row => !row.chart.includes('off'))!.chart);
    let words: string[] = [];
    const picture = (st: Model, drawing: DrawContext, { chapter }: Shown): Drawn => {
      switch (chapter) {
        case 'machine':
          return coffeePicture(drawing, big(coffeeLayout('flat').bounds), 'plain', { follow: [], lit: [] });
        case 'copies':
          return coffeePicture(drawing, big(coffeeLayout('flat').bounds), 'flat', { follow: [], lit: Object.keys(COFFEE.ys).map((id) => `c:arrow:${id}:POWER_OFF:off`) });
        case 'parent':
          return coffeePicture(drawing, liveBig(coffeeLayout('flat').bounds), 'chart', { follow: 'config' in st ? st.config : [], lit: ['c:arrow:grinding:POWER_OFF:off'] }, true);
        case 'multiply': {
          const grid = flatPicture(drawing, playerChart, big(FLAT.bounds), { follow: [], lit: [] });
          // Keep the four cells as the grid opens directly into regions.
          // Their labels travel above the plates they cross.
          const labels = grid.group.children.filter(p => p.key?.startsWith('word:'));
          for (const part of grid.group.children) {
            if (part.key?.match(/^(word|cell):/)) keyed(part, 'r:' + part.key);
          }
          grid.group.add(...labels);
          return grid;
        }
        case 'regions':
          return chartPicture(drawing, playerChart, 'regions', big(CHART.bounds), { follow: st.current ?? [], lit: ['r:arrow:0,0:PLAY:1,0', 'r:arrow:1,0:PAUSE:0,0', 'r:arrow:0,0:MUTE:0,1', 'r:arrow:0,1:UNMUTE:0,0'] });
        case 'flatten':
          return tracePicture(drawing, big(TRACE), comparison);
        case 'question':
          return coffeePicture(drawing, big(coffeeLayout('question').bounds), 'question', { follow: [], lit: [] });
        case 'frother':
          return coffeePicture(drawing, liveBig(coffeeLayout('frother').bounds), 'frother', { follow: st.current ?? [], lit: [] });
      }
    };
    const draw = (st: Model, drawing: DrawContext, sh: Shown) => {
      const frame = picture(st, drawing, sh);
      words = frame.words;
      return frame.group;
    };
    const describe = () => words.join('; ');
    // The two charts a reader could drive, as Machines: each event is the model's send(), and
    // rayner check draws every configuration the events reach. The parent step replays a brew
    // that starts; the frother step the transfer answer's events.
    /** The line an arrow of the chart is drawn along: a straight arrow's line, a curved one's arc. */
    const shaft = (arrow: Mobject) => (arrow instanceof CurvedArrow ? arrow.arc : (arrow as Arrow).line);
    const arrowFor = (chart: StateNode, from: string, event: string) => {
      const find = (n: StateNode): StateNode | undefined => (n.id === from ? n : (n.children ?? []).map(find).find(Boolean));
      const to = find(chart)!.on![event]!;
      return from === 'on' ? 'c:arrow:grinding:POWER_OFF:off' : to === 'on' ? 'c:arrow:off:POWER_ON:idle' : `c:arrow:${from}:${event}:${to}`;
    };
    // An event the configuration does not handle is discarded (SCXML), so its button would be
    // disabled: the model refuses it, naming the boxes without its arrow. One that is handled travels: the boxes it leaves stop being
    // green, a token runs along the arrow of the state that took it (on's own POWER_OFF when the
    // current state has none), and the boxes it enters turn green.
    const replay = (chart: StateNode, chapter: 'parent' | 'frother', events: readonly string[]) => {
      const followed = (st: Driven) => chapter === 'parent' ? st.config : st.current;
      return {
        draw, describe, shown: { chapter }, start: drivenStart(chart),
        send: events, live: true,
        events: chartEvents(chart),
        next: (state: Model, event: string) => drivenNext(chart, having(state, 'config'), event),
        // 0.35 s to leave, 0.8 s along the arrow, 0.5 s to arrive.
        runTime: 1.65,
        transition: (c: Choreography, t: Pick<Transition<Model, string>, 'before' | 'after' | 'event'>, drawing: DrawContext) => {
          const before = having(t.before, 'config'), after = having(t.after, 'config');
          const was = followed(before), now = followed(after);
          const leaving = was.filter((id) => !now.includes(id)), entering = now.filter((id) => !was.includes(id));
          // One token per state that handled the event, travelling its arrow.
          const walks = send(chart, before.config, t.event).sources.map((from, i) =>
            c.travel(`walk:token:${i}`, new Dot({ radius: 0.11, color: drawing.look.emphasis }), shaft(c.from(arrowFor(chart, from, t.event))), { appear: 0.35, move: 0.8, leave: 0.25 }));
          return new Succession([
            new AnimationGroup([...leaving.map((id) => c.morph(`c:${id}`, { runTime: 0.35 })), ...walks.map((w) => w.appear)]),
            new AnimationGroup(walks.map((w) => w.move)),
            new AnimationGroup([
              ...walks.map((w) => w.leave),
              ...entering.map((id) => c.morph(`c:${id}`, { runTime: 0.5 })),
              c.rest({ runTime: 0.5 }),
            ]),
          ]);
        },
      };
    };

    // 1. A concrete machine, and the change that will hurt it.
    say('machine', {
      title: `A power switch for the coffee machine`,
      line: 'Predict: how many arrows let you turn it off from any state and back on again?',
      // The flat machine's transitions beyond the plain cycle's, from the model.
      predict: { options: ['1', '2', '4', '5'], answer: String(coffeeFlat.transitions - coffeePlain) },
      caption: `You start a coffee, then notice there’s no cup under the spout. You press the power switch. The coffee keeps coming.\n\nIn the first draft of the controller the coffee machine is always in exactly one of four boxes. It starts idle, grinds the beans, brews the coffee and signals ready. Each box is a state. Each arrow is a transition to another state. To leave brewing, the machine must finish the coffee.`,
      draw, describe,
    });

    // 2. Shared behaviour is copied.
    say('copies', {
      title: 'The switch works during grinding but fails during brewing',
      line: 'The marked arrows all do the same thing. How could one arrow do the job?',
      caption: `You add an off state. From each stage of the cycle you need a POWER_OFF transition to off, and from off you need POWER_ON to get back to idle. That adds ${coffeeFlat.transitions - coffeePlain} arrows to the original ${coffeePlain}.\n\nIn this hand-written version someone missed a copy. Brewing still has no way out. Why write the same rule four times?`,
      state: { current: null }, shown: { chapter: 'copies' }, match: byKey, staged: false, runTime: 1.2,
    });

    // 3. The box: a parent takes what its children don't. The name arrives here.
    say('parent', {
      title: `Brewing is one way of being on`,
      line: 'Which box handles POWER_OFF during brewing?',
      caption: `Idle, grinding, brewing and ready sit inside a larger state called on. On has one exit for POWER_OFF. During brewing the controller is in two states at once. It is brewing, and it is on.\n\nThe search for a transition starts inside. Brewing has no rule for POWER_OFF, so the search continues to its parent, on, as in XState and SCXML. That rule shuts the machine down. The controller needs ${coffeeChart.transitions} transitions, not ${coffeeFlat.transitions}.`,
      ...replay(brew, 'parent', RUNS.coffee.slice(0, 3)),
    });

    // 4. the reader places a new feature.
    say('question', {
      title: `Meanwhile, the milk is frothing`,
      line: 'Predict: where does the frother go, and how big is the flat machine?',
      predict: { prompt: 'How many states would a flat machine need, off included?', options: ['6', '8', '9', '16'], answer: String(frotherFlat.states) },
      caption:
        `For a cappuccino you want to start the frother while the grinder runs. Put frothing after grinding and the milk has to wait. Replace grinding with frothing and you lose track of what the grinder was doing.\n\nThe frother can be still or frothing at any stage while the machine is on. Where should its two states go?`,
      state: { current: null }, shown: { chapter: 'question' }, runTime: 0.6,
    });

    // 5. a second region.
    say('frother', {
      title: `Stop the milk or stop the machine?`,
      line: `A flat machine would need ${frotherFlat.states} states and ${frotherFlat.transitions} transitions; the statechart draws ${frotherChart.transitions} arrows.`,
      caption: `On now has two parallel regions, one for coffee and one for milk. With the beans grinding and the milk frothing, suppose STOP arrives. The frother goes still and the beans keep grinding. Suppose POWER_OFF arrives instead. It leaves on entirely, and both regions become inactive.\n\nIn a flat machine every state while on would pair one of the four brewing states with still or frothing. That gives ${frotherFlat.states - 1} pairs, plus off: ${frotherFlat.states} states.`,
      ...replay(frother, 'frother', RUNS.frother.slice(0, 3)),
    });

    // 6. The answer: what the two ideas are, and what each saves. The whole chart, with no box followed.
    say('answer', {
      title: 'One switch for the machine, one region for the milk',
      line: 'A shared rule is written once. Independent choices stay apart.',
      // The script's answer, word for word: the scene is also built without its script, in scene.test.ts.
      caption: `A statechart is a state machine whose states can contain other states, active one at a time or several at once.\n\nNesting lets a single switch govern the whole coffee machine. Parallel regions let you stop the milk without stopping the grinder. You save work by writing a shared rule once and keeping independent choices separate.`,
      state: { current: null }, shown: { chapter: 'frother' }, runTime: 0.6,
    });

    // 7. Independent features multiply.
    say('multiply', {
      kind: 'detail',
      title: `Pausing a muted song`,
      line: `Predict: with a third on/off feature, ${SUBTITLES.region}, how many combinations must the flat states name?`,
      predict: { options: ['6', '8', '9', '12'], answer: String(threeFlat) },
      caption: `A music player has the same problem. Suppose you pause a muted song, then resume it. You expect silence. In this model playback and volume never affect each other.\n\nThe picture names the combinations while on. Playing and paused each come in muted and unmuted versions. Every name is two words, one per feature. Add off and the flat player needs ${playerFlat.states} states and ${playerFlat.transitions} transitions.`,
      state: { current: null }, shown: { chapter: 'multiply' }, runTime: 0.6,
    });

    // 8. Regions: the grid's own words move into two small machines.
    say('regions', {
      kind: 'detail',
      title: `What happens when you add subtitles?`,
      line: `Suppose you send ${RUNS.player.join(', ')}. Will the flat player and the chart ever disagree?`,
      // No, when the flattened player ends every event of the run in the chart's own configuration, as the next step's rows show.
      predict: {
        options: ['Yes', 'No'],
        answer: comparison.rows.every(row => row.same) ? 'No' : 'Yes',
      },
      caption: `Take playing · muted. Subtitles could be shown or hidden. The same choice goes with paused · muted and with each unmuted state. Four combinations become ${threeFlat}.\n\nIn this example a further feature adds a region of two states where the flat machine doubles. Three regions need just ${threeChart} states between them. The possible combinations are all still there.`,
      state: { current: active }, shown: { chapter: 'regions' }, match: byKey, staged: false, runTime: 1.2,
    });

    // 9. Same behaviour, smaller drawing.
    say('flatten', {
      kind: 'detail',
      title: `Two controllers play the same song`,
      line: 'The same events go through the flattened player and the chart.',
      caption:
        `Each row sends one event to two versions of the two-feature player, one flat and one with parallel regions. POWER switches both players on. PLAY starts the music. MUTE changes the volume while playback continues. POWER switches off both features. After each event both controllers reach the same configuration. Only the drawing changes.`,
      state: { current: null }, shown: { chapter: 'flatten' }, runTime: 0.6,
    });
  },
});
