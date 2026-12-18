import { Group, Rectangle, keyed } from '../../../src/index.ts';
import { label } from '../../../explain/drawing.ts';
import { explain } from '../../../explain/index.ts';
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

export default explain({
  meta: {
    player: { minStageWidth: 880 },
    sources: [
      'https://en.wikipedia.org/w/index.php?title=Group_(periodic_table)&oldid=1381612279',
      'https://en.wikipedia.org/w/index.php?title=Aufbau_principle&oldid=1360487775',
      'https://physics.nist.gov/PhysRefData/ASD/ionEnergy.html',
      'https://physics.nist.gov/PhysRefData/Handbook/Tables/coppertable1.htm',
      'https://github.com/adewale/rayner/blob/main/scenes/explainers/periodic-groups/model.ts',
    ],
    // Sentences that speak for all 118 elements, not only the five scenarios, and the test that holds each.
    claims: [
      { says: 'every jump down the selected column is one of those row lengths', test: 'model.test.ts: down a group, each jump in atomic number is one whole period' },
      { says: 'Align the sixes on the right and tens in the middle', test: 'model.test.ts: stack into the s, d, p and f columns, helium apart' },
      { says: 'Every group 1 element ends in one s electron', test: 'model.test.ts: every group 1 element ends in one s electron' },
      { says: 'Every halogen ends in two s and five p electrons', test: 'model.test.ts: every halogen in two s and five p electrons' },
      { says: 'Each badge counts the electrons after the noble gas that closes the row above', shown: true as const },
    ],
  },
  settings: [{
    id: 'element', label: 'Follow an element', default: ELEMENTS[0].toLowerCase(),
    options: ELEMENTS.map(symbol => ({ value: symbol.toLowerCase(), label: upperFirst(nameOf(symbol)) })),
  }] as const,
  palette: { paper: PAPER, ink: INK, accent: '#176166', muted: SOFT }, headingSize: 0.6,
  model: ({ element }): PeriodicState => {
    const symbol = ELEMENTS.find(s => s.toLowerCase() === element)!;
    const z = atomicNumber(symbol);
    return { element: symbol, z, group: POSITIONS[z - 1]!.group!, note: 'column' };
  },
  narrative(say) {
    const symbol = ELEMENTS.find(s => s === this.state.element)!;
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

    // How each state looks is picture.ts's; the steps below set the state.
    const followed: Followed = { z, group, name, Name, members, jumps, family };
    const base = { element: symbol, z, group };

    // ---- 1. the column: a puzzle to predict ------------------------------------------
    const distinct = [...new Set(jumps)].sort((a, b) => a - b);
    say('gap', {
      title: 'Why put a gap between elements 12 and 13?',
      line: 'Read Mg and Al side by side. Then line Al up with Ga.',
      caption: `Someone has handed you a jumbled pack of element cards. You put magnesium, number 12, next to aluminium, number 13. Then you check a periodic table. Ten empty spaces separate them. Have you lost ten cards?\n\nLook one row lower. Calcium and gallium have ten neighbours between them, from scandium to zinc. Put magnesium above calcium and aluminium above gallium. That’s where the gap comes from. But why line them up that way?`,
      example: { row: POSITIONS.slice(19, 31).map(p => p.symbol) },
      draw: (st, s) => {
        const g = new Group(), x = (i: number) => (i - 5.5) * 1.06;
        const cell = (name: string, z: number, i: number, y: number, middle = false) => {
          const color = middle ? '#95520c' : s.look.emphasis;
          g.add(keyed(new Group(new Rectangle({ width: 1, height: 1.43, stroke: color, strokeWidth: 0.035,
            fill: color, fillOpacity: 0.08 }).moveTo([x(i), y]),
            label(s, name, { at: [x(i), y + 0.32], size: 0.56, color }),
            label(s, String(z), { at: [x(i), y - 0.34], size: 0.56, color })), `gap-${z}-${i}`));
        };
        cell('Mg', 12, 5, 2.02);
        cell('Al', 13, 6, 2.02);
        cell('Mg', 12, 0, -0.11);
        cell('Al', 13, 11, -0.11);
        st.row.forEach((symbol, i) => cell(symbol, i + 20, i, -1.72, i > 0 && i < 11));
        return g.add(label(s, 'Period 3', { at: [0, -0.1], size: 0.62 }),
          label(s, 'Period 4   ·   Count from Sc to Zn', { at: [0, -3.18], size: 0.62 }));
      },
    });
    say('column', {
      title: `Why are the jumps down ${name}’s column uneven?`,
      line: `Predict: what makes the jumps down the column ${list(distinct.map(String))}?`,
      // Each jump is a row length the filling rule makes, so rows lower down are longer; the next step shows the rows.
      predict: { options: ['Longer rows lower down', 'Missing elements', 'Heavier atoms'], answer: jumps.every((j) => ROW_CELLS.includes(j)) ? 'Longer rows lower down' : 'Missing elements' },
      caption: `A column, or group, brings together elements with related chemical behaviour. Take ${name}, number ${z}, in group ${group}. The jump in atomic number from ${members[0]!.symbol} to ${members[1]!.symbol} is ${jumps[0]}. From ${members.at(-2)!.symbol} to ${members.at(-1)!.symbol} it’s ${jumps.at(-1)}. Both moves take you down one row. What pattern keeps coming back after such different waits?`,
      state: { ...base, note: 'column', band: true, members: members.map((m) => m.z), gaps: jumps },
      draw: [
        keyed((state: PeriodicState) => drawTable(state, followed), 'periodic:table'),
        keyed((state: PeriodicState) => drawNotes(state, followed), 'periodic:notes'),
      ],
      describe: (state: PeriodicState) => sayPeriodic(state, followed),
    });

    // ---- 2. fill: every electron in order, the runs laid side by side in rows -------------
    const own = filling.map((sub) => sub.electrons);
    const last = filling.at(-1)!;
    const rowOrder = (row: number) => RUNS.filter(run => run.row === row).map(run => subshellText(run.sub)).join(' ');
    // Keep the outer shell separate from completed inner subshells such as gallium’s 3d.
    const outer = (symbol: Symbol) => {
      const subshells = listed(atomicNumber(symbol));
      return configText(subshells.filter(sub => sub.n === subshells.at(-1)!.n));
    };
    const relatives = { Al: outer('Al'), Ga: outer('Ga') };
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
    // Pause at the selected element even when it only partly fills a run.
    const stops = RUNS.flatMap(run => run.from <= z && z < run.to ? [z, run.to] : [run.to]);
    const fillAt = (t: number): PeriodicState => {
      const progress = t * stops.length;
      const index = Math.min(stops.length - 1, Math.floor(progress));
      const lit = stops[index]!;
      return {
        ...base, note: 'fill', layout: 'rows', lit, filling: configText(filling),
        runs: own,
        ...(t < 1 ? { revealing: { after: stops[index - 1] ?? 0, opacity: Math.min(1, 1.5 * (progress - index)) } } : {}),
        ...(lit === POSITIONS.length ? { rows: ROW_CELLS } : {}),
      };
    };
    say('fill', {
      title: 'One electron per cell, in runs laid side by side',
      line: `Find ${symbol} in row ${here.period}. Its column has jumps of ${list(distinct.map(String))}.`,
      predict: {
        prompt: `Stack by run width. Which cell in each 32-cell row will line up with ${symbol} when the black runs of 14 move below?`,
        options,
        answer: place,
      },
      caption: `Each new card adds one proton and, for a neutral atom, one electron. Electrons occupy shells divided into subshells. Each subshell gives one run of cards. The s, p, d and f runs hold ${CAPACITY.s}, ${CAPACITY.p}, ${CAPACITY.d} or ${CAPACITY.f} electrons respectively. Read 3p⁶ as six electrons in shell 3’s p subshell.\n\nStart each row with s. Our rule fills 4s before 3d. Row 3 fills ${rowOrder(3)}, then row 4 fills ${rowOrder(4)}. The 3d run adds ten cards.`,
      stateAt: fillAt, runTime: stops.length * 0.24,
    });

    // ---- 3. stack: runs of one length share columns, and the table appears --------------
    const landingRun = `${Name}’s last electron: ${ordinal(last.electrons)} of a run of ${CAPACITY[last.l]}, column ${sum}`;
    // Keep the labels and explanations for one chosen element together.
    const example = {
      Na: {
        stack: `Sodium starts a run of 2. The ${place} cell stays in column ${landed}.`,
        landing: [`${Name}: ${configText(filling)}`, `${subshellText(last)} starts a run of ${CAPACITY.s}: s column ${landed}, group ${group}.`],
        blocks: 'Sodium’s 3s¹ follows 2p⁶ because n + l is 3 for both and 2p has the lower n.',
        title: 'Every group 1 element ends in one s electron',
        family: 'Lithium to francium each carry the previous noble gas plus one s electron, and hydrogen’s 1s¹ ends the same way. Each jump is the row the upper member starts: 2 from hydrogen to lithium, 8 from lithium to sodium.',
      },
      Cl: {
        stack: `The ${place} cell now lines up with chlorine, fifth of six in column ${sum}.`,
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
        stack: `The ${place} cell now lines up with iron, sixth of ten in column ${sum}.`,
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
        stack: `${list(longRows.map(m => m.symbol))} start in the ${place} cell and meet Cu in column ${sum}.`,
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
    say('stack', {
      opening: ['periodic-width:s', 'periodic-width:d', 'periodic-width:p', 'periodic-width:f'],
      match: samePlace, staged: false, runTime: 2.4,
      title: 'Stack runs of one length in the same columns',
      line: 'Three dots mark helium above beryllium on the left and neon on the right.',
      predict: {
        prompt: 'Helium fills shell 1 with two electrons. Shell 2 holds another 2 + 6. Which neighbour also fills its outer shell, Be with 4 electrons in total or Ne with 10?',
        options: ['Beryllium', 'Neon'],
        answer: counted(listed(10), 10) === CAPACITY.s + CAPACITY.p ? 'Neon' : 'Beryllium',
      },
      caption: `Outer electrons shape bonding. Aluminium (${relatives.Al}) and gallium (${relatives.Ga}) each have two outer s electrons and one p electron. Aligning these relatives leaves ten spaces after magnesium.\n\nAlign the sixes on the right and tens in the middle. Moving the 14s below leaves 18 columns. ${example.stack} Now every jump down the selected column is one of those row lengths.`,
      state: {
        ...base,
        note: 'stack',
        relatives,
        lit: POSITIONS.length,
        blocks: true,
        helium: 'over-be',
        slid: true,
        strip: 'runs',
        landed,
        landingRun,
      },
    });

    // The two spots above Be and Ne test where the filling rule stops explaining placement.
    say('names', {
      match: samePlace, staged: false, runTime: 1.2,
      title: 'Helium finishes a shell, just like neon',
      line: 'Run width puts He over Be. A full outer shell puts He over Ne.',
      caption: `Helium’s two electrons fill shell 1. Beryllium also ends a run of two, but shell 2 has six more places. Neon fills those too. Putting helium above neon groups atoms with full outer shells.${symbol === 'Cu' ? `\n\nCopper also tests the rule. After argon it predicts ${configText(beyondCore(filling, z))}. NIST lists ${configText(beyondCore(actual, z))}. Both give ${counted(actual, z)} electrons, so copper keeps its column.` : ''}\n\n${this.answer}. In a single line, magnesium and aluminium touch. In the table, that gap keeps aluminium above gallium.`,
      state: { ...base, note: 'names', blocks: true, lit: POSITIONS.length, strip: 'named', helium: 'over-ne', ghost: true, capacity: CAPACITY },
    });

    // ---- 4. blocks: the runs named as subshells, and their order ----------------------------
    say('blocks', {
      match: samePlace, staged: false, runTime: 1.2,
      kind: 'detail',
      title: `Which run fills next: ${name}’s ${z} electrons in order`,
      line: `The solid cells show ${name}’s ${z} electrons. Read 2p⁶ as six electrons in shell 2’s p subshell.`,
      caption: `In 3d⁹, shell 3’s d subshell holds nine electrons. The letters s, p, d and f indicate capacities of 2, 6, 10 and 14. Madelung’s rule gives them values l of 0, 1, 2 and 3. Fill the lowest sum of shell number n and l first, then lower n on ties.\n\n${example.blocks} The rule matches ${RULE_MATCHES} of ${NIST_UP_TO} reference configurations.`,
      state: {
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
      },
      opening: ['periodic:notes'],
    });

    // ---- 5. the family: the jumps, explained --------------------------------------------
    say('family', {
      match: samePlace, staged: false, runTime: 1,
      kind: 'detail',
      title: example.title,
      line: `Each jump is a row: ${distinct.map(rowSum).join(', ')}.`,
      caption: `Each badge counts the electrons after the noble gas that closes the row above. Count all in row 1 and omit the separate f runs. ${example.family}\n\nA single line puts consecutive numbers together. The gaps bring chemical relatives together.`,
      state: {
        ...base,
        note: 'family',
        band: true,
        lit: z,
        core,
        blocks: true,
        strip: 'named',
        family: family.map((m) => ({ symbol: m.symbol, config: m.config, count: m.count })),
      },
    });
  },
});
