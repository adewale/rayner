import { Scene, Group, Text, Transform, AnimationGroup, Succession, keyed } from '../../../src/index.ts';
import type { Choreography, Transition, ExplainerMeta } from '../../../explain/index.ts';
import type { ScheduledAnimation, Mobject, Match } from '../../../src/index.ts';
import { stage, setting, settingsOf, Machine, having } from '../../../explain/index.ts';
import { monty, montyExample, threeDoorWorlds, threeDoorCells, oddsAfter, roundStart, roundNext, roundDoor, roundResult, ROUND_EVENTS } from './model.ts';
import type { Host, Round, RoundEvent } from './model.ts';
import { label, tile, stat, emphasised } from '../../../explain/drawing.ts';
import { door, X0, X1, F, SLOT, NAME, HEADS, ALONE, left, strip, heads, type Cell } from './picture.ts';
import { listed, percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

const HOSTS: readonly Host[] = ['informed', 'random'];
type Rule = Host | 'leftmost';
const HOST: Record<Rule, string> = { informed: 'Fair tie-break', random: 'Random host', leftmost: 'B wins ties' };

/**
 * Morphs pair parts by key: shapes by their place in the keyed part, a keyed word only with the
 * same word, and anything unkeyed by its place in the picture.
 */
const byKey: Match = { by: 'key', text: 'whole', unkeyed: 'by-place' };
/** Which picture is shown: the round, the strips, the odds, the copy or the worlds. */
type Chapter = 'choice' | 'predict' | 'rounds' | 'odds' | 'copy' | 'worlds' | 'ties';
/** What the later steps record: the odds and the strips' cells, then the door opened and what it leaves, then every world. */
type MontyFacts = {
  tie?: { cells: Cell[]; seen: ReturnType<typeof oddsAfter> };
  odds: ReturnType<typeof monty>;
  cells: Cell[] | Record<Host, Cell[]>;
  opened?: string;
  seen?: ReturnType<typeof oddsAfter> | Record<Host, ReturnType<typeof oddsAfter>>;
  choice?: number;
  host?: Host;
  worlds?: ReturnType<typeof threeDoorWorlds>;
  informedWorlds?: ReturnType<typeof threeDoorWorlds>;
  randomWorlds?: ReturnType<typeof threeDoorWorlds>;
  informed?: ReturnType<typeof monty>;
  random?: ReturnType<typeof monty>;
};
/** The round a reader plays (the machine's), then the facts the strips are drawn from. */
type MontyState = Round | MontyFacts;

export default class MontyHall extends Scene {
  private readonly host = settingsOf(this, MontyHall).host;
  override state: MontyState = roundStart(this.host);
  override shown: { chapter?: Chapter } = {};

  static meta = {
    sources: ['https://mathigon.org/course/probability/monty-hall', 'https://doi.org/10.1080/00031305.1975.10479121'],
    // Sentences that reach past the strip on screen, and the test that holds each over every first pick.
    claims: [
      { says: 'Only one flips a coin', test: 'model.test.ts: each round’s chance and the odds after a seen door match a host simulated door by door' },
      { says: 'Both hosts always show a goat', test: 'model.test.ts: each round’s chance and the odds after a seen door match a host simulated door by door' },
      { says: 'The strip lays out every round for a pick of', shown: true as const },
      ...checkedBy(
        'model.test.ts: the host who knows always opens the only goat left',
        'is the only goat you didn’t pick',
        'the host who knows always opens',
      ),
      { says: 'in only one of them and opens the car in the other', test: 'model.test.ts: the random host opens it in only half those rounds' },
      { says: 'had known where the car was and always shown a goat', test: 'model.test.ts: the host who knows always opens the only goat left' },
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('host', 'Host rule', [
      ['informed', 'Knows where the car is; opens a goat at random'],
      ['random', 'Opens a random unchosen door'],
    ]),
  ];
  override async construct() {
    const host = this.host,
      other: Host = host === 'informed' ? 'random' : 'informed',
      // The first pick is A: picking B or C only relabels the doors.
      choice = 0,
      example = montyExample(choice, 'switch'),
      informed = monty(3, 'informed'),
      random = monty(3, 'random'),
      informedWorlds = threeDoorWorlds(choice, 'informed'),
      randomWorlds = threeDoorWorlds(choice, 'random'),
      cells = { informed: threeDoorCells(choice, 'informed'), random: threeDoorCells(choice, 'random') };
    const X = door(choice),
      B = door(example.opened),
      C = door(example.offered),
      others = [0, 1, 2].filter((i) => i !== choice).map(door);
    const seen = { informed: oddsAfter(choice, 'informed', B), random: oddsAfter(choice, 'random', B) };
    const tie = { cells: threeDoorCells(choice, 'leftmost'), seen: oddsAfter(choice, 'leftmost', B) };
    const s = stage(this, { style: 'github-light', headingSize: 0.6 });
    // The first strip shows every round; from the next on, only the rounds where he opened B to a goat count and the rest are greyed.
    const dim = (c: Cell) => c.opened !== B || c.shows === 'car';
    const KEY = 'Each cell: opens · shows · wins';
    const odds = { informed, random }[host];
    const worlds = { informed: informedWorlds, random: randomWorlds }[host];
    const chances = [
      ['1 in 3', 1 / 3], ['1 in 2', 1 / 2], ['2 in 3', 2 / 3],
    ] as const;
    const wins = (h: Host) => chances.find(([, value]) => Math.abs(value - seen[h].switchChance) < 1e-9)![0];

    // The round, drawn from the machine's state: every part keyed, so a transition can move each.
    const DOOR_X = (i: number) => (i - 1) * 4.6,
      DOOR_Y = 0.95;
    const closedDoors = (r: Round) => [0, 1, 2].filter((i) => i !== r.opened);
    const roundWords = (r: Round) => {
      const yours = roundDoor(r),
        said = ['Doors A, B and C'];
      if (r.pick === null) said.push('none is picked yet; all three are closed');
      else {
        said.push(
          r.decision === 'switch'
            ? `you picked ${door(r.pick)} and switched to ${door(yours!)}`
            : r.decision === 'stay'
              ? `you picked ${door(r.pick)} and stayed`
              : `${door(r.pick)} is your pick`,
        );
        if (r.opened !== null) said.push(`${door(r.opened)} is open and shows ${r.shows === 'car' ? 'the car' : 'a goat'}`);
        const shown = r.car !== null && r.decision !== null;
        for (const i of closedDoors(r))
          if (shown) said.push(`${door(i)} shows ${i === r.car ? 'the car' : 'a goat'}`);
          else if (i !== r.pick) said.push(`${door(i)} is closed`);
      }
      return said.join('; ');
    };
    const doors = (r: Round, chapter: 'choice' | 'predict') => {
      const yours = roundDoor(r),
        result = roundResult(r),
        revealed = r.car !== null && r.decision !== null;
      const P = r.pick === null ? '' : door(r.pick),
        O = r.opened === null ? '' : door(r.opened);
      const offered = r.pick === null || r.opened === null ? '' : door([0, 1, 2].find((i) => i !== r.pick && i !== r.opened)!);
      const said =
        r.pick === null
          ? 'Pick a door'
          : r.opened === null
            ? `You picked ${P}`
            : r.shows === 'car'
              ? `You picked ${P}; he opened ${O}: the car`
              : r.decision === 'stay'
                ? `You picked ${P}; he opened ${O}; you stay with ${P}`
                : r.decision === 'switch'
                  ? `You picked ${P}; he opened ${O}; you switch to ${offered}`
                  : `You picked ${P}; he opened ${O}; ${offered} is offered`;
      const rule =
        r.host === 'informed'
          ? 'Knows where the car is; opens a goat at random'
          : r.shows === null
            ? 'Opens a random door'
            : `Opens a random door; this time ${r.shows === 'car' ? 'the car' : 'a goat'}`;
      const closed = closedDoors(r).map(door);
      const outcome =
        chapter === 'predict'
          ? 'Predict: stay or switch?'
          : result === 'over'
            ? `The round is over: the car was behind ${O}.`
            : result
              ? `The car is behind ${door(r.car!)}: ${r.decision === 'switch' ? 'switching' : 'staying'} ${result === 'win' ? 'wins' : 'loses'}.`
              : `The car is behind ${listed(closed, { or: true })}.`;
      return new Group(
        ...[0, 1, 2].flatMap((i) => [
          keyed(label(s.drawing, door(i), { at: [DOOR_X(i), 2.7], color: s.look.soft, size: 0.64 }), `monty-letter-${i}`),
          tile(s.drawing, i === r.opened ? r.shows! : revealed ? (i === r.car ? 'car' : 'goat') : '?', {
            at: [DOOR_X(i), DOOR_Y],
            width: 3.5,
            height: 2.5,
            active: i === yours,
            bad: i === r.opened && r.shows === 'car',
            size: 0.8,
            key: `door-${i}`,
          }),
        ]),
        keyed(label(s.drawing, said, { at: [0, -1.25], size: 0.62 }), 'monty-said'),
        // The size of the lines around it: a phone's close-up is set by the line that changes, the result.
        keyed(label(s.drawing, rule, { at: [0, -2.45], color: s.look.soft, size: 0.62 }), 'monty-rule'),
        keyed(label(s.drawing, outcome, { at: [0, -3.65], size: 0.62 }), 'monty-result'),
      );
    };
    /** Switching's chance for a host, right of his name: over every round, or (as) over the rounds left after the seen goat. */
    const readout = (y: number, chance: number, key: string) =>
      keyed(new Text(`switch wins ${percent(chance)}`, { fontSize: F, color: s.look.ink }).moveTo([X1, y], [1, 0]), key);
    const titleOf = (h: Rule, y: number) => left(HOST[h], X0, y, h === host ? s.look.emphasis : s.look.ink, F, `monty-name-${h}`);
    const describeStrip = (h: Rule, list: readonly Cell[], dim: (c: Cell) => boolean = () => false) =>
      `${HOST[h]}: ` +
      list.map((c) => `car behind ${c.prize}, he opens ${c.opened}: ${c.shows}, ${c.stay === 'ends' ? 'game over' : c.stay === 'win' ? 'staying wins' : 'switching wins'}, ${c.sixths} sixth${c.sixths > 1 ? 's' : ''}${dim(c) ? ' (greyed)' : ''}`).join('; ');
    const cellKey = (y: number) => keyed(label(s.drawing, KEY, { at: [0, y], color: s.look.soft, size: F }), 'monty-key');

    /**
     * The picture for a chapter: the round (the model) while the doors show, else a function of what is
     * shown alone, so the trace's view check and rayner check can redraw it.
     */
    const strips = (chapter: Chapter, h: Host) => chapter === 'copy' && h === other ? cells[host] : cells[h];
    const picture = (chapter: Chapter, state: MontyState): Group => {
      switch (chapter) {
        case 'choice':
        case 'predict':
          return doors(having(state, 'pick'), chapter);
        case 'rounds':
        case 'odds': {
          // The key sits under the strip it explains; in odds the two figures take the stage's lower part, clear of it.
          const dy = chapter === 'rounds' ? ALONE : 0,
            y = SLOT.informed + dy,
            ruled = chapter === 'odds' ? dim : undefined;
          return new Group(
            heads(s.drawing, HEADS + dy),
            titleOf(host, y + NAME),
            strip(s.drawing, cells[host], y, host, ruled),
            cellKey(y - NAME),
            ...(chapter === 'odds'
              ? [
                  stat(s.drawing, 'Stay', percent(seen[host].stayChance), { at: [-3.25, -2.85], key: 'monty-stay' }),
                  stat(s.drawing, 'Switch', percent(seen[host].switchChance), { at: [3.25, -2.85], key: 'monty-switch' }),
                ]
              : []),
          );
        }
        case 'ties':
          return new Group(
            heads(s.drawing, HEADS),
            titleOf('informed', SLOT.informed + NAME),
            readout(SLOT.informed + NAME, seen.informed.switchChance, 'monty-readout-informed'),
            strip(s.drawing, cells.informed, SLOT.informed, 'informed', dim),
            titleOf('leftmost', SLOT.random + NAME),
            readout(SLOT.random + NAME, tie.seen.switchChance, 'monty-readout-leftmost'),
            strip(s.drawing, tie.cells, SLOT.random, 'leftmost', dim),
            cellKey(SLOT.random - NAME),
          );
        case 'copy':
        case 'worlds': {
          // Copy: the other host's strip starts as a copy of this host's, then takes its own rounds.
          return new Group(
            heads(s.drawing, HEADS),
            ...HOSTS.flatMap((h) => [
              titleOf(h, SLOT[h] + NAME),
              ...(chapter === 'worlds' ? [readout(SLOT[h] + NAME, seen[h].switchChance, `monty-readout-${h}`)] : []),
              strip(s.drawing, strips(chapter, h), SLOT[h], h, dim),
            ]),
            cellKey(SLOT.random - NAME),
          );
        }
      }
    };
    // Before the first step the picture is the choice, with no door picked yet.
    // Which picture is shown (`shown.chapter`) is not part of the model: the round, the host and the odds are.
    /** The machine's round: the state while the round is played. */
    const round = (st: MontyState) => having(st, 'pick');
    // What the round marks is emphasis the phone's close-ups visit first and review holds to the
    // caption: your door, and the door the host opened, while the round plays (the prediction asks
    // about the same doors; its caption is the question, so it marks nothing new).
    const main = s.view((st, sh) => {
      const chapter = sh.chapter ?? 'choice';
      const drawn = keyed(picture(chapter, st), 'monty-picture');
      if (chapter === 'choice') {
        const r = round(st);
        const yours = roundDoor(r), mine = yours === null ? undefined : drawn.find(`door-${yours}`);
        if (mine) emphasised(mine, `your door: ${door(yours!)}`);
        const opened = r.opened === null ? undefined : drawn.find(`door-${r.opened}`);
        if (opened) emphasised(opened, `opened: ${door(r.opened!)}, ${r.shows}`);
      }
      return drawn;
    });
    // A redraw or a preview of another state cannot overwrite the current description.
    const describe = () => {
      const chapter = this.shown.chapter ?? 'choice';
      if (chapter === 'choice' || chapter === 'predict') return roundWords(round(this.state));
      if (chapter === 'ties') return [describeStrip('informed', cells.informed, dim), describeStrip('leftmost', tie.cells, dim), KEY].join('. ');
      const hosts = chapter === 'rounds' || chapter === 'odds' ? [host] : HOSTS;
      return [...hosts.map(h => describeStrip(h, strips(chapter, h), chapter === 'rounds' ? undefined : dim)), KEY].join('. ');
    };
    const morph = async (chapter: Chapter, runTime: number) => {
      this.shown = { chapter };
      await main.sync({ match: byKey, staged: false, runTime });
    };

    // One round a reader could play: each event is one move, refused when the rules forbid it, so
    // exploration walks every legal round. The host's door opening, the switch and the reveal are authored.
    /** A line whose words changed crossfades; one that did not stays still. */
    const crossfade = (c: Choreography, keys: readonly string[], runTime: number): ScheduledAnimation[] =>
      keys.flatMap((key) => ((c.from(key) as Text).text === (c.to(key) as Text).text ? [] : [c.leave(key, { runTime }), c.enter(key, {}, { runTime })]));
    const LINES = ['monty-said', 'monty-rule', 'monty-result'];
    /** A door folded to its hinge line: what a door looks like edge on. */
    const edgeOn = (m: Mobject) => m.copy().stretch(0.04, 0);
    /** A door turns to its edge as it fades, and turns back showing what is behind it. */
    const swing = (c: Choreography, i: number): ScheduledAnimation => {
      const key = `door-${i}`,
        shut = c.from(key);
      const fold = new Transform(shut, edgeOn(shut).setOpacity(0), { runTime: 0.35 });
      const gone = c.leave(key, { runTime: 0.02 });
      const open = c.insert(key, edgeOn(c.to(key)));
      return new Succession([fold, gone, new Transform(open, c.to(key), { runTime: 0.4 })]);
    };
    const together = (anims: ScheduledAnimation[]) => new AnimationGroup(anims);
    const sayResult = (c: Choreography) => together([...crossfade(c, LINES, 0.45), c.rest({ runTime: 0.45 })]);
    // The host opens one door. The final reveal opens both remaining doors at once.
    const reveal = (t: Transition<MontyState, RoundEvent>) => {
      const c = t.choreograph(main), r = round(t.after);
      const doors = t.event.startsWith('open') ? swing(c, r.opened!) : together(closedDoors(r).map(i => swing(c, i)));
      return new Succession([doors, sayResult(c)]);
    };
    const reveals = ROUND_EVENTS.filter(event => event.startsWith('open') || event.startsWith('car'));
    const machine = new Machine(this, {
      events: ROUND_EVENTS,
      next: (st, event) => roundNext(round(st), event),
      views: [main],
      runTime: ({ event }) => reveals.includes(event) ? 1.22 : event === 'switch' ? 1.66 : 0.6,
      transition: {
        ...Object.fromEntries(reveals.map(event => [event, reveal])),
        // The outline lifts off the first door, passes over the open one and settles on the offered door.
        switch: t => {
          const { before, after } = t, c = t.choreograph(main);
          const from = roundDoor(round(before))!,
            to = roundDoor(round(after))!;
          // The outline alone, unfilled: a filled copy of the door's box would hide the doors' words it passes over.
          const outline = c.from(`door-${from}`).find(`door-${from}:box`)!.copy().setStyle({ fill: 'none' });
          const at = (i: number, lift: number) => outline.copy().moveTo([DOOR_X(i), DOOR_Y + lift]);
          const yours = c.insert('monty-yours', outline);
          return new Succession([
            new Transform(yours, at(from, 0), { runTime: 0.01 }),
            together([new Transform(yours, at(from, 0.45), { runTime: 0.25 }), c.morph(`door-${from}`, { runTime: 0.25 })]),
            new Transform(yours, at(to, 0.45), { runTime: 0.6 }),
            new Transform(yours, at(to, 0), { runTime: 0.25 }),
            together([c.morph(`door-${to}`, { runTime: 0.1 }), c.leave('monty-yours', { runTime: 0.1 })]),
            sayResult(c),
          ]);
        },
      },
    });

    await this.step('choice', {
      title: `You pick ${X}; the host opens ${B}: a goat`,
      line: 'Two closed doors. Should you switch? Try the same reveal under both host rules.',
      caption:
        host === 'informed'
          ? `Each door is equally likely to hide the car. The other two hide goats. You pick ${X}. The host knows where the car is and must show a goat behind a door you didn’t pick. If both qualify, he flips a fair coin. He opens ${B} and offers you ${C}.`
          : `Each door is equally likely to hide the car. The other two hide goats. You pick ${X}. The host doesn’t know where the car is. He flipped a fair coin between the two doors you didn’t pick. He opened ${B} and happened to reveal a goat. Showing the car would have ended the round. He offers you ${C}.`,
    });
    this.shown = { chapter: 'choice' };
    await s.enter(main, { describe, runTime: 0.6 });
    // The round is played: you pick, and the host opens a door.
    await machine.sendSequence([`pick ${X}`, `open ${B}: goat`] as RoundEvent[]);

    await this.step('predict', {
      title: `Stay with ${X}, or switch to ${C}?`,
      line: 'Would changing the host’s rule change your odds?',
      // It matters when the two hosts' switching chances differ, as the last step shows.
      predict: { options: ['Yes', 'No'], answer: seen.informed.switchChance !== seen.random.switchChance ? 'Yes' : 'No', reveal: 'worlds' },
      caption:
        host === 'informed'
          ? 'Two doors are closed and you have seen a goat. Would switching win more often than staying? And would your answer change if the host had opened a door at random and happened to show a goat?'
          : 'Two doors are closed and you have seen a goat. Would switching win more often than staying? And would your answer change if the host had known where the car was and always shown a goat?',
    });
    // The same round, unchanged: only the question under it is new.
    await morph('predict', 0.5);

    await this.step('rounds', {
      title: `Which of these rounds could open ${B} to a goat?`,
      line: `Keep only rounds showing a goat at ${B}. Compare their widths. Does counting cells give the same odds?`,
      caption:
        host === 'informed'
          ? `The strip lays out every round for a pick of ${X}, each as wide as its chance; the car is behind each door a third of the time. Behind ${X}, he tosses a coin between ${others.join(' and ')}: a sixth each. Behind ${C}, ${B} is the only goat you didn’t pick, so he opens it in that whole third; behind ${B}, he must open ${C}. You saw ${B} open to a goat: add up the matching cells’ widths.`
          : `The strip lays out every round for a pick of ${X}, each as wide as its chance. The car is behind each door a third of the time, and wherever it is he tosses a coin between ${others.join(' and ')}, so each round is a sixth. In two of those rounds the door he opens hides the car and the game is over. You saw ${B} open to a goat: add up the matching cells’ widths.`,
      // Switching's chance once the goat is seen, from the model's cells.
      predict: { prompt: `Once ${B} shows a goat, how often does switching win?`, options: chances.map(([label]) => label), answer: wins(host) },
    });
    await s.clear({ runTime: 0.3 });
    this.state = { odds, cells: cells[host] };
    this.shown = { chapter: 'rounds' };
    main.rebuild();
    await s.enter(main, { describe, runTime: 0.5 });

    await this.step('odds', {
      title: host === 'informed' ? `When the host who knows opens ${B}, switching wins ${wins(host)}` : `When a random host opens ${B} to a goat, switching wins ${wins(host)}`,
      line:
        host === 'informed'
          ? `With the car behind ${C}, he must open ${B}; with it behind ${X}, he opens ${B} half the time.`
          : `Wherever the car is, he opens ${B} half the time, so ${X} and ${C} keep equal shares.`,
      caption:
        host === 'informed'
          ? `Two cells open ${B} to a goat. Counting them equally gives the wrong answer. With the car at ${X}, a coin decided which goat to show. With the car at ${C}, the host had no choice. That cell is twice as wide. Switching wins ${seen.informed.swapSixths} of the ${seen.informed.sixths} surviving sixths (${percent(seen.informed.switchChance)}).`
          : `Two cells open ${B} to a goat. The cell where ${B} hid the car cannot count. This host tossed a coin wherever the car was. The two surviving cells are equally wide, one sixth each. Switching wins ${seen.random.swapSixths} of the ${seen.random.sixths} surviving sixths (${percent(seen.random.switchChance)}).`,
    });
    this.state = { ...this.state, opened: B, seen: seen[host] };
    await morph('odds', 0.9);

    await this.step('worlds', {
      predict: {
        prompt: 'Keep the top host’s rule, but have him choose B whenever both goats are available. After seeing B, how often does switching win?',
        options: chances.map(([label]) => label),
        answer: chances.find(([, value]) => value === tie.seen.switchChance)![0],
      },
      title: `One goat behind ${B}, two hosts: switching wins ${wins('informed')} or ${wins('random')}`,
      line: `With the car behind ${C}, the host who knows always opens ${B}; the random host opens it half the time.`,
      caption: `Switching wins ${wins('informed')} if the host knows where the car is and picks at random between two goats, but ${wins('random')} if he opened a random door and showed a goat. Behind ${C}, the host who knows opens ${B} in both sixths; the random host opens ${B} in only one of them and opens the car in the other, so the host who knows shows that goat twice as often.`,
    });
    this.state = {
      choice, host, worlds, odds, informedWorlds, randomWorlds, cells, opened: B, seen, informed, random,
    };
    await morph('copy', 0.8);
    await morph('worlds', 1.3);

    await this.step('ties', {
      title: 'Both hosts know. Only one flips a coin.',
      line: 'Cover the other columns. Which half of the first column changes?',
      caption: `Both hosts always show a goat. With the car behind ${C}, both must open ${B}. With the car behind ${X}, the bottom host opens ${B} even when the coin would have sent him to ${C}. That adds one sixth to staying. Switching wins two of the ${tie.seen.sixths} surviving sixths. What would opening ${C} tell you about your first pick under the bottom rule?`,
    });
    this.state = { ...this.state, tie };
    await morph('ties', 1.1);
  }
}
