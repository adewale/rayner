import { Scene, keyed } from '../../../src/index.ts';
import type { View, ExplainerMeta } from '../../../explain/index.ts';
import { stage, settingsOf, answerOf } from '../../../explain/index.ts';
import {
  POSITIONS,
  CAPACITY,
  NIST_UP_TO,
  NIST_EXCEPTIONS,
  predicted,
  listed,
  coreOf,
  counted,
  membersOf,
  gaps,
  symbolOf,
  atomicNumber,
  configText,
  subshellText,
  shorthand,
  beyondCore,
} from './model.ts';
import type { Symbol } from './model.ts';
import { listed as list, ordinal, upperFirst } from '../lib/format.ts';
import { PAPER, INK, SOFT, RUNS, ROW_CELLS, samePlace, nameOf, drawTable, drawNotes, sayPeriodic } from './picture.ts';
import type { Followed, Member, PeriodicState } from './picture.ts';

const ELEMENTS = ['Na', 'Cl', 'Fe', 'Cu', 'He'] as const satisfies readonly Symbol[];

/** Of the 108 elements in the NIST reference, how many it lists as the filling rule predicts. */
const RULE_MATCHES = NIST_UP_TO - Object.keys(NIST_EXCEPTIONS).length;

/** A jump down a column as the row it adds: 8 = 2 + 6, from the subshell capacities. */
function rowSum(jump: number): string {
  const row = ROW_CELLS.indexOf(jump) + 1;
  if (!row) throw new Error(`A jump of ${jump} is not one row`);
  const runs = RUNS.filter(run => run.row === row);
  return `${jump} = ${runs.map(run => run.sub.electrons).join(' + ')}`;
}

export default class PeriodicGroupsExplainer extends Scene {
  private readonly choice = settingsOf(this, PeriodicGroupsExplainer).element;
  private readonly symbol = ELEMENTS.find(symbol => symbol.toLowerCase() === this.choice)!;
  private readonly z = atomicNumber(this.symbol);
  override state: PeriodicState = { element: this.symbol, z: this.z, group: POSITIONS[this.z - 1]!.group!, note: 'column' };

  static meta = {
    player: { minStageWidth: 880 },
    sources: [
      'https://en.wikipedia.org/w/index.php?title=Group_(periodic_table)&oldid=1381612279',
      'https://en.wikipedia.org/w/index.php?title=Aufbau_principle&oldid=1360487775',
      'https://physics.nist.gov/PhysRefData/ASD/ionEnergy.html',
      'https://github.com/adewale/rayner/blob/main/scenes/explainers/periodic-groups/model.ts',
    ],
    // Sentences that speak for all 118 elements, not only the five scenarios, and the test that holds each.
    claims: [
      { says: 'every full run is 2, 6, 10 or 14 long', test: 'model.test.ts: the filling rule fills runs of 2, 6, 10 and 14' },
      { says: 'every jump down step 1’s column is one of those row lengths', test: 'model.test.ts: down a group, each jump in atomic number is one whole period' },
      { says: 'Slide every run of 6 to the right edge and every run of 10 into the middle', test: 'model.test.ts: stack into the s, d, p and f columns, helium apart' },
      { says: 'Every group 1 element ends in one s electron', test: 'model.test.ts: every group 1 element ends in one s electron' },
      { says: 'Every halogen ends in two s and five p electrons', test: 'model.test.ts: every halogen in two s and five p electrons' },
      { says: 'Each badge counts the electrons after the noble gas that closes the row above', shown: true as const },
    ],
  } satisfies ExplainerMeta;
  static settings = [{
    id: 'element', label: 'Follow an element', default: ELEMENTS[0].toLowerCase(),
    options: ELEMENTS.map(symbol => ({ value: symbol.toLowerCase(), label: upperFirst(nameOf(symbol)) })),
  }] as const;
  table: View | null = null;
  notes: View | null = null;

  override async construct() {
    const answer = answerOf(this);
    const symbol = this.symbol;
    const { z, group } = this.state;
    const name = nameOf(symbol),
      Name = upperFirst(name);
    const here = POSITIONS[z - 1]!;
    const core = coreOf(z),
      coreSymbol = core ? symbolOf(core) : null;
    const members = membersOf(group);
    const jumps = gaps(group);
    const filling = predicted(z);
    const actual = listed(z);
    const family: Member[] = members.map((m) => {
      if (m.z > NIST_UP_TO)
        return { symbol: m.symbol, z: m.z, config: null, core: null, counted: '', uncounted: '', count: null };
      const c = listed(m.z),
        past = beyondCore(c, m.z),
        k = coreOf(m.z);
      return {
        symbol: m.symbol,
        z: m.z,
        config: shorthand(c, m.z),
        core: k ? `[${symbolOf(k)}]` : null,
        uncounted: configText(past.filter((s) => s.l === 'f')),
        counted: configText(past.filter((s) => s.l !== 'f')),
        count: counted(c, m.z),
      };
    });

    // Atlas stays inside the picture; the step number uses the shared player's teal.
    const s = stage(this, { palette: { paper: PAPER, ink: INK, accent: '#176166', muted: SOFT }, headingSize: 0.6 });

    // How each state looks is picture.ts's; the steps below set the state.
    const followed: Followed = { z, group, name, Name, members, jumps, family };
    const base = { element: symbol, z, group };

    // ---- 1. the column: a puzzle to predict ------------------------------------------
    const distinct = [...new Set(jumps)].sort((a, b) => a - b);
    await this.step('column', {
      title: `Why are the jumps down ${name}’s column uneven?`,
      line: `Predict: what makes the jumps down the column ${list(distinct.map(String))}?`,
      // Each jump is a row length the filling rule makes, so rows lower down are longer; the next step shows the rows.
      predict: { options: ['Longer rows lower down', 'Missing elements', 'Heavier atoms'], answer: jumps.every((j) => ROW_CELLS.includes(j)) ? 'Longer rows lower down' : 'Missing elements' },
      caption: `${Name} is element ${z}, in group ${group}. Down its column the atomic number rises by ${list(jumps.map(String))}. Compare the jumps with the shape of the table.`,
    });
    this.state = { ...base, note: 'column', band: true, members: members.map((m) => m.z), gaps: jumps };
    // Both pictures are drawn from this.state, so every resting picture is the state it shows.
    const table = keyed(s.view(state => drawTable(state, followed)), 'periodic:table');
    const notes = keyed(s.view(state => drawNotes(state, followed)), 'periodic:notes');
    this.table = table;
    this.notes = notes;
    await s.enter(table, notes, { runTime: 0.8, describe: () => sayPeriodic(this.state, followed) });
    // Commit one change to the table and its explanation together, keeping all cell keys.
    const show = async (next: PeriodicState, runTime: number) => {
      this.state = next;
      const motion = { runTime, match: samePlace, staged: false };
      await this.play(table.sync(motion), notes.sync(motion));
    };

    // ---- 2. fill: every electron in order, the runs laid side by side in rows -------------
    const own = filling.map((sub) => sub.electrons);
    const last = filling.at(-1)!,
      partial = last.electrons < CAPACITY[last.l];
    const full = partial ? own.slice(0, -1) : own;
    const ownRuns = partial
      ? `${Name}’s ${z} are runs of ${list(full.map(String))}, then ${last.electrons} into a run of ${CAPACITY[last.l]}.`
      : `${Name}’s ${z} fill ${full.length === 1 ? `one run of ${full[0]}` : `runs of ${list(full.map(String))}`}.`;
    // The landing column, from the run widths: 2 columns first, then 10, then 6.
    const preceding = last.l === 's' ? [] : last.l === 'd' ? [CAPACITY.s] : [CAPACITY.s, CAPACITY.d];
    const widths = [...preceding, last.electrons];
    const landed = widths.reduce((total, n) => total + n);
    const sum = preceding.length ? `${widths.join(' + ')} = ${landed}` : String(landed);
    // The first two cells stay put. Everything after the detached run slides left by its width.
    const position = last.l === 's' ? landed : landed + CAPACITY.f;
    const place = ordinal(position);
    const longRows = members.slice(-2);
    const middle = CAPACITY.s + CAPACITY.f;
    const options = [landed, middle, last.l === 's' ? ROW_CELLS.at(-1)! : position].map(ordinal);
    await this.step('fill', {
      title: 'One electron per cell, in runs laid side by side',
      line: `Find ${symbol} in row ${here.period}. Then trace the second cell in each of the first two rows.`,
      predict: {
        prompt: `Stack by run width. Which cell in each 32-cell row will line up with ${symbol} when the black runs of 14 move below?`,
        options,
        answer: place,
      },
      caption: `Atomic number counts electrons in a neutral atom. Here every full run is 2, 6, 10 or 14 long. ${ownRuns} Runs of 2 start rows of ${list(ROW_CELLS.map(String))} cells, so every jump down step 1’s column is one of those row lengths. Where does grouping pairs put helium?`,
    });
    {
      const fillState = (lit: number, runs: number, done: boolean): PeriodicState => ({
        ...base,
        note: 'fill',
        layout: 'rows',
        lit,
        filling: configText(filling),
        runs: own.slice(0, runs),
        ...(done ? { rows: ROW_CELLS } : {}),
      });
      for (const [i, run] of RUNS.entries()) {
        // The scenario's last run stops at its own electron first.
        if (run.from <= z && z < run.to) await show(fillState(z, own.length, false), 0.6);
        await show(fillState(run.to, Math.min(own.length, i + 1), false), run.to <= z ? Math.min(0.75, 0.25 + run.sub.electrons * 0.05) : 0.2);
      }
      await show(fillState(POSITIONS.length, own.length, true), 0.6);
    }

    // ---- 3. stack: runs of one length share columns, and the table appears --------------
    const landingRun = `${Name}’s last electron: ${ordinal(last.electrons)} of a run of ${CAPACITY[last.l]}, column ${sum}`;
    // Keep the labels and explanations for one chosen element together.
    const example = {
      Na: {
        stack: `Sodium’s 11th electron starts a run of 2. The ${place} cell stays in column ${landed} in each row.`,
        landing: [`${Name}: ${configText(filling)}`, `${subshellText(last)} starts a run of ${CAPACITY.s}: s column ${landed}, group ${group}.`],
        blocks: 'Sodium’s 3s¹ follows 2p⁶ because n + l is 3 for both and 2p has the lower n.',
        title: 'Every group 1 element ends in one s electron',
        family: 'Lithium to francium each carry the previous noble gas plus one s electron, and hydrogen’s 1s¹ ends the same way. Each jump is the row the upper member starts: 2 from hydrogen to lithium, 8 from lithium to sodium.',
      },
      Cl: {
        stack: `The ${place} cell slides left 14 places to meet chlorine’s 17th electron, 5th in a run of 6, in column ${sum}.`,
        landing: [
          `${Name}: ${configText(filling)}`,
          `${ordinal(last.electrons)} p column, after ${CAPACITY.s} s and ${CAPACITY.d} d: ${sum}.`,
          `Its ${here.count} after neon alone would say ${here.count}: ${group - here.count} short.`,
        ],
        blocks: 'Chlorine has 7 electrons after neon yet sits in group 17: 3d (n + l = 5) waits until after 4s, and shell 2 has no d, so rows 2 and 3 have no d run.',
        title: 'Every halogen ends in two s and five p electrons',
        family: 'Each halogen ends in s² p⁵. From bromine down, a full d¹⁰ sits beneath that ending and the count reaches 17; fluorine and chlorine count 7 and take the same column. Tennessine is outside our NIST reference. From chlorine to bromine the jump is row 4’s 18 cells.',
      },
      Fe: {
        stack: `The ${place} cell slides left 14 places to meet iron’s 26th electron, 6th in a run of 10, in column ${sum}.`,
        landing: [
          `[Ar] = ${configText(predicted(atomicNumber('Ar')))}`,
          `${Name}: ${shorthand(filling, z)}`,
          `${ordinal(last.electrons)} d column, after ${CAPACITY.s} s: ${sum}.`,
        ],
        blocks: 'Iron’s 4s² comes before its 3d⁶ because n + l is 4 for 4s and 5 for 3d.',
        title: 'Iron, ruthenium and osmium each end with 8 s and d electrons',
        family: 'NIST lists ruthenium as 4d⁷ 5s¹ where iron has 3d⁶ 4s², yet 7 + 1 is still 8. Osmium and hassium carry 4f¹⁴ and 5f¹⁴, which the count leaves out. Ruthenium is 18 after iron, the length of row 5, and osmium 32 after ruthenium, the length of row 6.',
      },
      Cu: {
        stack: `${list(longRows.map(m => m.symbol))} each start in the ${place} cell. Move 14 below and they line up with Cu in column ${sum}.`,
        landing: [
          `Filling rule: ${shorthand(filling, z)}, so ${sum}.`,
          `NIST lists ${shorthand(actual, z)}, so ${beyondCore(actual, z).map(s => s.electrons).join(' + ')} = ${counted(actual, z)}.`,
          `One fewer in 4s, one more in 3d. Still group ${group}.`,
        ],
        blocks: 'Copper is one of the 20 exceptions: the rule gives 4s² 3d⁹ and NIST lists 3d¹⁰ 4s¹. Both put 11 electrons after argon, so the group is 11 either way.',
        title: 'Copper, silver and gold all end in d¹⁰ s¹',
        family: 'NIST lists silver and gold with copper’s d¹⁰ s¹ ending. Gold also carries 4f¹⁴, which the count leaves out because f electrons have their own 14 unnumbered columns. Roentgenium is outside our NIST reference. Silver sits one row of 18 below copper, and gold a row of 32 below silver.',
      },
      He: {
        stack: `Helium lines up with the ${place} cell by width. Should helium’s two electrons decide its column?`,
        landing: [`${Name}: ${configText(filling)}, column ${landed} by its run (He?),`, 'but 1s² fills shell 1, as 2s² 2p⁶ fills neon’s shell 2.'],
        blocks: 'Helium’s run puts it in column 2, the cell marked He?, but the table moves it over neon: 1s² completes shell 1, which has no p subshell, as 2s² 2p⁶ completes neon’s shell 2.',
        title: 'Neon to radon end in s² p⁶; helium ends in 1s²',
        family: 'From neon to radon, each noble gas ends in s² p⁶, a full s and p subshell; helium’s 1s² is shorter because shell 1 has no p subshell. Neon and argon count 8, ten short of their column, because rows 2 and 3 have no d run; from krypton on the count is 18.',
      },
    }[symbol];
    await this.step('stack', {
      title: 'Stack runs of one length in the same columns',
      line: 'Three dots mark helium above beryllium on the left and neon on the right.',
      predict: {
        prompt: 'Helium fills shell 1 with two electrons. Shell 2 holds another 2 + 6. Which neighbour also fills its outer shell, Be with 4 electrons in total or Ne with 10?',
        options: ['Beryllium', 'Neon'],
        answer: counted(listed(10), 10) === CAPACITY.s + CAPACITY.p ? 'Neon' : 'Beryllium',
      },
      caption: `Slide every run of 6 to the right edge and every run of 10 into the middle. Width puts helium over beryllium. Which dot belongs under helium if both atoms must have full outer shells? ${answer}. ${example.stack}`,
    });
    await show({
      ...base,
      note: 'stack',
      lit: POSITIONS.length,
      blocks: true,
      helium: 'over-be',
      slid: true,
      strip: 'runs',
      landed,
      landingRun,
    }, 2.4);

    // Name only what the picture now needs; configuration machinery stays in the details.
    await this.step('names', {
      title: 'Helium finishes a shell, just like neon',
      line: 'Follow He from its old spot, marked He?, to the far right.',
      caption: `Beryllium fills the first run of two in shell 2. It still has six empty places. Neon fills those too. Two electrons fill helium’s entire first shell. Each run is a subshell. In neon’s 2s² 2p⁶, the leading 2 names the shell and the raised numbers count the electrons. Which neighbour of helium would you choose to illustrate a filled s subshell with room left in the shell?`,
    });
    await show({ ...base, note: 'names', blocks: true, lit: POSITIONS.length, strip: 'named', helium: 'over-ne', ghost: true, capacity: CAPACITY }, 1.2);

    // ---- 4. blocks: the runs named as subshells, and their order ----------------------------
    await this.step('blocks', {
      kind: 'detail',
      title: `Which run fills next: ${name}’s ${z} electrons in order`,
      line: `The solid cells are ${name}’s ${z} electrons, in the order they fill.`,
      caption: `Subshells fill lowest n + l first, where n is the shell and l runs from 0 for s to 3 for f, and lower n first on a tie: Madelung’s empirical rule, which NIST’s reference configurations follow for ${RULE_MATCHES} of the first ${NIST_UP_TO} elements. ${example.blocks}`,
    });
    await show({
      ...base,
      note: 'blocks',
      band: true,
      lit: POSITIONS.length,
      trail: z,
      core,
      coreSymbol,
      strip: 'named',
      capacity: CAPACITY,
      ruleMatches: RULE_MATCHES,
      block: here.block,
      landed,
      landing: example.landing,
      count: here.count,
      adjustment: here.adjustment,
      listed: shorthand(actual, z),
      listedCount: counted(actual, z),
      ghost: symbol === 'He',
    }, 1.2);
    s.opening(notes);

    // ---- 5. the family: the jumps, explained --------------------------------------------
    await this.step('family', {
      kind: 'detail',
      title: example.title,
      line: `Each jump is a row: ${distinct.map(rowSum).join(', ')}.`,
      caption: `Each badge counts the electrons after the noble gas that closes the row above (every electron, in row 1), leaving out f electrons. ${example.family}`,
    });
    await show({
      ...base,
      note: 'family',
      band: true,
      lit: z,
      core,
      blocks: true,
      strip: 'named',
      family: family.map((m) => ({ symbol: m.symbol, config: m.config, count: m.count })),
    }, 1);
  }
}
