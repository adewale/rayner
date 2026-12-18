import { Group, Text, Transform, AnimationGroup, Succession, keyed } from '../../../src/index.ts';
import type { Choreography, DrawContext } from '../../../explain/drawing.ts';
import type { ScheduledAnimation, Mobject } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { having } from '../../../explain/model.ts';
import { monty, montyExample, threeDoorWorlds, threeDoorCells, oddsAfter, roundStart, roundNext, roundDoor, roundResult, ROUND_EVENTS } from './model.ts';
import type { Host, Round, RoundEvent } from './model.ts';
import { label, tile, stat, emphasised } from '../../../explain/drawing.ts';
import { door, X0, X1, F, SLOT, NAME, HEADS, ALONE, left, strip, heads, type Cell } from './picture.ts';
import { listed, percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

const HOSTS: readonly Host[] = ['informed', 'random'];
type Rule = Host | 'leftmost';
const HOST: Record<Rule, string> = { informed: 'Fair tie-break', random: 'Random host', leftmost: 'B wins ties' };

/** Which picture is shown: the round, the strips, the odds or the worlds. */
type Chapter = 'choice' | 'predict' | 'rounds' | 'odds' | 'worlds' | 'ties';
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

export default explain({
  meta: {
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
      { says: 'Even a host who must show a goat sometimes opens C', test: 'model.test.ts: the host who knows always opens the only goat left' },
    ],
  },
  settings: [
    setting('host', 'Host rule', [
      ['informed', 'Knows where the car is; opens a goat at random'],
      ['random', 'Opens a random unchosen door'],
    ]),
  ],
  style: 'github-light', headingSize: 0.6,
  model: ({ host }): MontyState => roundStart(host),
  shown: { chapter: 'choice' as Chapter },
  narrative(say, options) {
    const host = options.host,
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
    const otherReveal = oddsAfter(choice, 'leftmost', C);
    const tie = { cells: threeDoorCells(choice, 'leftmost'), seen: oddsAfter(choice, 'leftmost', B) };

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
    const doors = (s: DrawContext, r: Round, chapter: 'choice' | 'predict') => {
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
          keyed(label(s, door(i), { at: [DOOR_X(i), 2.7], color: s.look.soft, size: 0.64 }), `monty-letter-${i}`),
          tile(s, i === r.opened ? r.shows! : revealed ? (i === r.car ? 'car' : 'goat') : '?', {
            at: [DOOR_X(i), DOOR_Y],
            width: 3.5,
            height: 2.5,
            active: i === yours,
            bad: i === r.opened && r.shows === 'car',
            size: 0.8,
            key: `door-${i}`,
          }),
        ]),
        keyed(label(s, said, { at: [0, -1.25], size: 0.62 }), 'monty-said'),
        // The size of the lines around it: a phone's close-up is set by the line that changes, the result.
        keyed(label(s, rule, { at: [0, -2.45], color: s.look.soft, size: 0.62 }), 'monty-rule'),
        keyed(label(s, outcome, { at: [0, -3.65], size: 0.62 }), 'monty-result'),
      );
    };
    /** Switching's chance for a host, right of his name: over every round, or (as) over the rounds left after the seen goat. */
    const readout = (s: DrawContext, y: number, chance: number, key: string) =>
      keyed(new Text(`switch wins ${percent(chance)}`, { fontSize: F, color: s.look.ink }).moveTo([X1, y], [1, 0]), key);
    const conditional = (s: DrawContext, y: number, chance: number, key: string) =>
      keyed(new Text(`Switch given B opened   ${percent(chance)}`, { fontSize: F, color: s.look.ink }).moveTo([X1, y], [1, 0]), key);
    const allWins = tie.seen.swapSixths + otherReveal.swapSixths;
    const policy = `B wins ties · Switch given C  ${otherReveal.swapSixths}/${otherReveal.sixths}    All rounds  ${allWins}/6`;
    const titleOf = (s: DrawContext, h: Rule, y: number) => left(HOST[h], X0, y, h === host ? s.look.emphasis : s.look.ink, F, `monty-name-${h}`);
    const describeStrip = (h: Rule, list: readonly Cell[], dim: (c: Cell) => boolean = () => false) =>
      `${HOST[h]}: ` +
      list.map((c) => `car behind ${c.prize}, he opens ${c.opened}: ${c.shows}, ${c.stay === 'ends' ? 'game over' : c.stay === 'win' ? 'staying wins' : 'switching wins'}, ${c.sixths} sixth${c.sixths > 1 ? 's' : ''}${dim(c) ? ' (greyed)' : ''}`).join('; ');
    const cellKey = (s: DrawContext, y: number) => keyed(label(s, KEY, { at: [0, y], color: s.look.soft, size: F }), 'monty-key');

    /**
     * The picture for a chapter: the round (the model) while the doors show, else a function of what is
     * shown alone, so the trace's view check and rayner check can redraw it.
     */
    const picture = (s: DrawContext, chapter: Chapter, state: MontyState): Group => {
      switch (chapter) {
        case 'choice':
        case 'predict':
          return doors(s, having(state, 'pick'), chapter);
        case 'rounds':
        case 'odds': {
          // The key sits under the strip it explains; in odds the two figures take the stage's lower part, clear of it.
          const dy = chapter === 'rounds' ? ALONE : 0,
            y = SLOT.informed + dy,
            ruled = chapter === 'odds' ? dim : undefined;
          return new Group(
            heads(s, HEADS + dy),
            titleOf(s, host, y + NAME),
            strip(s, cells[host], y, host, ruled),
            cellKey(s, y - NAME),
            ...(chapter === 'odds'
              ? [
                  stat(s, 'Stay', percent(seen[host].stayChance), { at: [-3.25, -2.85], key: 'monty-stay' }),
                  stat(s, 'Switch', percent(seen[host].switchChance), { at: [3.25, -2.85], key: 'monty-switch' }),
                ]
              : []),
          );
        }
        case 'ties':
          return new Group(
            heads(s, HEADS),
            titleOf(s, 'informed', SLOT.informed + NAME),
            conditional(s, SLOT.informed + NAME, seen.informed.switchChance, 'monty-readout-informed'),
            strip(s, cells.informed, SLOT.informed, 'informed', dim),
            titleOf(s, 'leftmost', SLOT.random + NAME),
            conditional(s, SLOT.random + NAME, tie.seen.switchChance, 'monty-readout-leftmost'),
            strip(s, tie.cells, SLOT.random, 'leftmost'),
            keyed(label(s, policy, { at: [0, SLOT.random - NAME], size: F }), 'monty-key'),
          );
        case 'worlds': {
          return new Group(
            heads(s, HEADS),
            ...HOSTS.flatMap((h) => [
              titleOf(s, h, SLOT[h] + NAME),
              readout(s, SLOT[h] + NAME, seen[h].switchChance, `monty-readout-${h}`),
              strip(s, cells[h], SLOT[h], h, dim),
            ]),
            cellKey(s, SLOT.random - NAME),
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
    const draw = (st: MontyState, s: DrawContext, { chapter }: { chapter: Chapter }) => {
      const drawn = keyed(picture(s, chapter, st), 'monty-picture');
      if (chapter === 'choice') {
        const r = round(st);
        const yours = roundDoor(r), mine = yours === null ? undefined : drawn.find(`door-${yours}`);
        if (mine) emphasised(mine, `your door: ${door(yours!)}`);
        const opened = r.opened === null ? undefined : drawn.find(`door-${r.opened}`);
        if (opened) emphasised(opened, `opened: ${door(r.opened!)}, ${r.shows}`);
      }
      return drawn;
    };
    // A redraw or a preview of another state cannot overwrite the current description.
    const describe = (state: MontyState, { chapter }: { chapter: Chapter }) => {
      if (chapter === 'choice' || chapter === 'predict') return roundWords(round(state));
      if (chapter === 'ties') return [describeStrip('informed', cells.informed, dim), describeStrip('leftmost', tie.cells), policy].join('. ');
      const hosts = chapter === 'rounds' || chapter === 'odds' ? [host] : HOSTS;
      return [...hosts.map(h => describeStrip(h, cells[h], chapter === 'rounds' ? undefined : dim)), KEY].join('. ');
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
    const reveals = ROUND_EVENTS.filter(event => event.startsWith('open') || event.startsWith('car'));
    say('choice', { draw, describe,
      title: `You pick ${X}. The host opens ${B}. A goat!`,
      line: 'Two closed doors. Should you switch? Try the same reveal under both host rules.',
      caption: `You’re one decision away from driving home in a new car. The game show has three doors, each equally likely to hide the car. Two hide goats. You pick ${X}.\n\n` +
        (host === 'informed'
          ? `The host knows where the car is. He must open an unpicked door with a goat behind it. If he has a choice he flips a fair coin. He opens ${B}, shows you a goat and offers to trade your door for ${C}.`
          : `The host has no idea where the car is. He flipped a fair coin between ${B} and ${C}. He opened ${B} and happened to reveal a goat. Showing the car would have ended the game. Instead he offers to trade your door for ${C}.`),
      send: [`pick ${X}`, `open ${B}: goat`] as RoundEvent[],
      events: ROUND_EVENTS,
      next: (st, event) => roundNext(round(st), event),
      runTime: ({ event }) => reveals.includes(event) ? 1.22 : event === 'switch' ? 1.66 : 0.6,
      transition: (c, { event, before, after }) => {
        if (reveals.includes(event)) {
          const r = round(after);
          const doors = event.startsWith('open') ? swing(c, r.opened!) : together(closedDoors(r).map(i => swing(c, i)));
          return new Succession([doors, sayResult(c)]);
        }
        if (event !== 'switch') return c.rest({ runTime: 0.6 });
        // Lift the outline across the open door and settle it on the offered door.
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
    });

    say('predict', { shown: { chapter: 'predict' }, describe,
      title: `Stay with ${X}, or switch to ${C}?`,
      line: 'Would changing the host’s rule change your odds?',
      // It matters when the two hosts' switching chances differ, as the last step shows.
      predict: { options: ['Yes', 'No'], answer: seen.informed.switchChance !== seen.random.switchChance ? 'Yes' : 'No', reveal: 'worlds' },
      caption: `Two doors left, one car. It sounds like an even bet. But imagine replaying the show with the car behind each door in turn. How often would you see exactly what you saw tonight?\n\n` +
        (host === 'informed'
          ? `Even a host who must show a goat sometimes opens C. With the car behind ${X} he has two goats to choose from. With the car behind ${C} his hand is forced.`
          : `Keep both clues. The host opened ${B}, and it hid a goat. A coin could just as easily have made him open ${C}. In some games that would have given the whole thing away.`),
    });

    const rounds: MontyFacts = { odds, cells: cells[host] };
    say('rounds', {
      title: `Which of these rounds could open ${B} to a goat?`,
      line: `Keep only rounds showing a goat at ${B}. Compare their widths. Does counting cells give the same odds?`,
      caption: `The strip lays out every round for a pick of ${X}. Use six equal tickets. Give each car position one heads and one tails.\n\n` +
        (host === 'informed'
          ? `A wide cell holds two tickets because heads and tails lead to the same door. With the car at ${X}, the coin decides between ${others.join(' and ')}. Keep the one ticket that opens ${B}. With the car at ${B}, both tickets open ${C}. Discard them. With the car at ${C}, ${B} is the only goat you didn’t pick. Keep both tickets. The coin makes no difference.`
          : `The coin decides between ${others.join(' and ')} in every game. Discard the three tickets that open ${C}. Of the three that open ${B}, discard the one that reveals the car. The two tickets left both show the goat you saw.`),
      // Switching's chance once the goat is seen, from the model's cells.
      predict: { prompt: `Once ${B} shows a goat, how often does switching win?`, options: chances.map(([label]) => label), answer: wins(host) },
      state: rounds, shown: { chapter: 'rounds' },
    });

    say('odds', {
      title: host === 'informed' ? `When the host who knows opens ${B}, switching wins ${wins(host)}` : `When a random host opens ${B} to a goat, switching wins ${wins(host)}`,
      line:
        host === 'informed'
          ? `With the car behind ${C}, he must open ${B}; with it behind ${X}, he opens ${B} half the time.`
          : `Wherever the car is, he opens ${B} half the time, so ${X} and ${C} keep equal shares.`,
      caption: host === 'informed'
        ? `One ticket says stay with ${X}. Two say switch to ${C}. Switching wins ${seen.informed.swapSixths} of the ${seen.informed.sixths} surviving tickets, or ${percent(seen.informed.switchChance)}. There are two possible places for the car, but the show you watched happens twice as often with the car at ${C}.`
        : `One ticket says stay with ${X}. One says switch to ${C}. Switching wins ${seen.random.swapSixths} of the ${seen.random.sixths} surviving tickets, or ${percent(seen.random.switchChance)}. The show you watched happens equally often with the car at either remaining door.`,
      state: { ...rounds, opened: B, seen: seen[host] }, shown: { chapter: 'odds' },
    });

    const comparison = { choice, host, worlds, odds, informedWorlds, randomWorlds, cells, opened: B, seen, informed, random };
    say('worlds', {
      predict: {
        prompt: 'Keep the top host’s rule, but have him choose B whenever both goats are available. After seeing B, how often does switching win?',
        options: chances.map(([label]) => label),
        answer: chances.find(([, value]) => value === tie.seen.switchChance)![0],
      },
      title: `One goat behind ${B}, two hosts: switching wins ${wins('informed')} or ${wins('random')}`,
      line: `With the car behind ${C}, the host who knows always opens ${B}; the random host opens it half the time.`,
      caption: `Take the two tickets with the car at ${C}. The host who knows always opens ${B}. A random host tosses a coin regardless of the car. He opens ${B} in only one of them and opens the car in the other.\n\n${this.answer}.`,
      // Enter both strips together so no strip crosses its readout on the way down.
      state: comparison, shown: { chapter: 'worlds' }, draw: (state, ctx, sh) => draw(state, ctx, sh), describe,
    });

    say('ties', {
      title: 'Both hosts know. Only one flips a coin.',
      line: 'Cover the other columns. Which half of the first column changes?',
      caption: `Tell a second informed host to favour ${B} whenever possible. Both hosts always show a goat. Now a goat at ${B} leaves two tickets for ${X} and two for ${C}. Switching wins ${tie.seen.swapSixths} out of ${tie.seen.sixths}.\n\nIf he opens ${C}, the car must be at ${B}. Switching wins both remaining games. Across all six it still wins ${allWins}, exactly when your first pick was wrong. The tie rule changes what a particular open door tells you.`,
      state: { ...comparison, tie }, shown: { chapter: 'ties' },
    });
  },
});
