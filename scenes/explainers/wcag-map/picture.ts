import { Group, Line, Rectangle, keyed } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { criteria, type compareVersions, CRITERIA, LEVELS, VERSIONS, GUIDELINES, PRINCIPLES, inVersion, atLevel } from './model.ts';
import type { Criterion, Level, Version } from './model.ts';
import { tile, label, table, legend } from '../../../explain/drawing.ts';

/**
 * Every criterion some version asks for at `level`, one column each: grouped by level, and within a
 * level 2.0's kept criteria, then the one 2.2 removed, then 2.1's additions, then 2.2's.
 */
export function columns(level: Level): Criterion[] {
  const at = (c: Criterion) => (c.removed ? 1 : c.added === '2.0' ? 0 : c.added === '2.1' ? 2 : 3);
  const num = (c: Criterion) => c.num.split('.').map(Number);
  return CRITERIA.filter((c) => atLevel(c, level) && VERSIONS.some((v) => inVersion(c, v))).sort((a, b) => {
    const d = LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || at(a) - at(b);
    if (d) return d;
    const [x, y] = [num(a), num(b)];
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
    return 0;
  });
}

/** The versions step's model: the level, each version's count, the columns, and each version's row of criterion numbers. */
interface Lists { level: Level; totals: number[]; columns: string[]; rows: Record<string, string[]> }
/** One row per version, one cell per column it asks for, coloured by the version that added it;
 *  level brackets above, each version's count at the right, and 4.1.1 Parsing's gap named below. */
function lists(st: Lists, s: DrawContext) {
  const cols = st.columns.map((num) => CRITERIA.find((c) => c.num === num)!);
  const levels = LEVELS.slice(0, LEVELS.indexOf(st.level) + 1);
  const GAP = 0.3,
    x0 = -5.0,
    x1 = 5.0;
  const pitch = (x1 - x0 - GAP * (levels.length - 1)) / cols.length;
  const x = (i: number) => x0 + pitch * (i + 0.5) + GAP * levels.indexOf(cols[i]!.level);
  const rowY = (r: number) => 0.95 - r * 1.2;
  const colour: Record<Version, string> = { '2.0': s.look.soft, '2.1': s.look.emphasis, '2.2': s.look.good };
  const g = new Group();
  for (const l of levels) {
    const at = cols.flatMap((c, i) => (c.level === l ? [i] : []));
    const a = x(at[0]!) - pitch / 2,
      b = x(at.at(-1)!) + pitch / 2;
    g.add(new Line([a, 1.75], [b, 1.75], { stroke: s.look.ink, strokeWidth: 0.03 }), label(s, l, { at: [(a + b) / 2, 2.25], size: 0.6 }));
  }
  g.add(label(s, 'Criteria', { at: [6.45, 2.25], size: 0.6 }));
  VERSIONS.forEach((v, r) => {
    const y = rowY(r);
    g.add(label(s, v, { at: [-5.85, y], size: 0.62 }), label(s, st.totals[r]!, { at: [6.45, y], size: 0.62 }));
    cols.forEach((c, i) => {
      if (st.rows[v]!.includes(c.num))
        g.add(
          new Rectangle({ width: pitch * 0.78, height: 0.8, fill: c.removed ? s.look.bad : colour[c.added], stroke: 'none' }).moveTo([x(i), y]),
        );
      else if (c.removed && v === c.removed) {
        const gap = new Rectangle({ width: pitch * 0.78, height: 0.8, fill: 'none', stroke: s.look.bad, strokeWidth: 0.03 }).moveTo([x(i), y]);
        gap.style.dashArray = '0.08 0.06';
        g.add(gap);
      }
    });
  });
  const parsing = cols.findIndex((c) => c.removed);
  const below = rowY(VERSIONS.length - 1) - 0.4;
  g.add(
    new Line([x(parsing), below - 0.05], [x(parsing), below - 0.55], { stroke: s.look.bad, strokeWidth: 0.03 }),
    label(s, '4.1.1 Parsing', { at: [x(parsing), below - 0.95], color: s.look.bad, size: 0.6 }),
  );
  // The key: each cell's colour names the version that added its criterion, and the dashed outline the gap 2.2 left.
  // The strip carries its own key so the colours read with the caption hidden.
  const lead = label(s, 'Added in', { size: 0.6 }).moveTo([0, 0], [-1, 0]);
  const swatches = legend(
    s,
    [
      { label: '2.0', fill: colour['2.0'] },
      { label: '2.1', fill: colour['2.1'] },
      { label: '2.2', fill: colour['2.2'] },
      { label: 'Removed', fill: s.look.bad },
      { label: 'Gap', fill: 'none', stroke: s.look.bad, dashed: true },
    ],
    { size: 0.6, stack: 'row', gap: 0.18, key: 'versions-legend' },
  );
  swatches.moveTo([lead.width() + 0.24, 0], [-1, 0]);
  const key = new Group(lead, swatches);
  keyed(key, 'versions-key');
  // Under the table, starting where its rows start, so the key is never wider than the table: a
  // phone's opening must show both whole.
  g.add(key.moveTo([g.box()![0], -3.75], [-1, 0]));
  return g;
}

/** The script's one-sentence answer (script.md), stated by the version step. */
export function* frames(versions: ReturnType<typeof compareVersions>, guideline: string, answer: string) {
  const { v20: t20, v21: { tally: t21, change: c21 }, v22: { tally: total, change: c22 } } = versions;
  const { level } = total;
  const cols = columns(level);
  const selected = total.guidelines[guideline]!;
  const focusVisible = CRITERIA.find(c => c.num === '2.4.7')!;
  const branch = GUIDELINES.find(g => focusVisible.num.startsWith(g.num + '.'))!;
  const parent = PRINCIPLES.find(p => branch.num.startsWith(p.num + '.'))!;
  const path = [parent, branch, focusVisible].map(item => item.num + ' ' + item.name).join(' → ');
  const focus = atLevel(focusVisible, level) && inVersion(focusVisible, '2.2');
  const title = cols.find(c => c.num === '2.4.2')!;
  const levels = LEVELS.map((l, i) => ({
    level: l, includes: LEVELS.slice(0, i + 1).join(' + '), total: criteria('2.2', l).length, requiresTitle: atLevel(title, l),
  }));
  const a = levels[0]!.total, aa = levels[1]!.total;
  const focused = 'Pay';
  const buttons = ['Cancel', focused],
    at = (button: string, row: readonly string[]) => -3.5 + 7 * row.indexOf(button);
  const checkoutForm = { buttons, focused };
  yield {
    kind: 'short' as const, id: 'checkout',
    title: 'You want to pay. Is it safe to press Enter?',
    line: 'A button has keyboard focus. Which one?',
    caption: 'You’ve filled in a checkout form using the keyboard. You’re ready to pay. You look away for a moment and lose your place. Enter will activate whichever button now has focus. Can you tell which one that is?',
    predict: {
      prompt: 'What can you tell from this screen?',
      options: ['Pay has focus', 'Cancel has focus', 'Cannot tell'],
      answer: 'Cannot tell',
    },
    example: checkoutForm,
    draw: (st: typeof checkoutForm, s: DrawContext) => new Group(
      ...st.buttons.map(b => tile(s, b, { at: [at(b, st.buttons), 1.3], width: 5, height: 1 })),
    ),
  };
  // An illustration of Focus Visible, not a claim that an outline alone meets every focus-related criterion.
  const visibleFocus = { ...checkoutForm, level, focusRequired: focus };
  yield {
    kind: 'short' as const, id: 'reader-focus',
    title: 'The outline reveals what Enter will do',
    line: 'Keep focus on the same button and restore its outline.',
    predict: {
      prompt: `Can checkout still meet WCAG 2.2 level ${level} with no page title?`,
      options: ['Yes', 'No'],
      answer: levels.find(r => r.level === level)!.requiresTitle ? 'No' : 'Yes',
    },
    caption: 'Enter activates Pay in both forms. The upper form gives you no way to tell. The outline below lets you check without pressing a key. WCAG calls this requirement Focus Visible. It sits under Navigable because you need to know where you are to move around. That makes it part of Operable.',
    // The form both drawings show, and the button Tab reached, which only the lower one outlines.
    example: visibleFocus,
    draw: (st: typeof visibleFocus, s: DrawContext) =>
      new Group(
        label(s, 'No visible focus', { at: [0, 2.5], color: s.look.soft, size: 0.7 }),
        ...st.buttons.map((b) => tile(s, b, { at: [at(b, st.buttons), 1.3], width: 5, height: 1 })),
        label(s, `Visible focus on ${st.focused}`, { at: [0, -0.2], size: 0.7 }),
        ...st.buttons.map((b) => tile(s, b, { at: [at(b, st.buttons), -1.5], width: 5, height: 1 })),
        new Rectangle({ width: 5.45, height: 1.45, fill: 'none', stroke: s.look.emphasis, strokeWidth: 0.09 }).moveTo([
          at(st.focused, st.buttons), -1.5,
        ]),
        label(s, path, { at: [0, -3.3], size: 0.62, color: s.look.emphasis }),
      ),
  };
  const requirements = {
    level,
    total: total.total,
    guideline,
    count: selected,
    levels,
  };
  yield {
    kind: 'short' as const, id: 'reader-levels',
    title: `Level ${level} asks for ${total.total} criteria in WCAG 2.2`,
    line: `Focus Visible is AA. Level ${level} ${focus ? 'includes it' : 'does not include it'}.`,
    caption: `Keep the outline and remove the page title. Now a screen reader user switching tabs lacks a title to identify checkout. With no conforming alternate version, failing ${title.num} ${title.name} at A rules out all three levels. Read across AA. It includes all ${a} A criteria plus the ${aa - a} labelled AA, including Focus Visible. In Details, open the history of guideline ${guideline} to trace its ${selected} criteria at level ${level}.`,
    // `levels`: the table the picture shows, each level with the levels it includes and its WCAG 2.2 count.
    example: requirements,
    draw: (st: typeof requirements, s: DrawContext) =>
      table(s, ['Level', 'Includes', 'WCAG 2.2', 'No title'], st.levels.map((r) => [r.level, r.includes, r.total, r.requiresTitle ? 'Fails' : '—']), { key: 'comparison', columns: { left: -7, right: 7 }, gap: 1.5, at: [0, 2.6] }),
  };
  const versionCounts = {
    level,
    totals: [t20.total, t21.total, total.total],
    added21: c21.added.length,
    added22: c22.added.length,
    removed22: c22.removed,
    columns: cols.map((c) => c.num),
    rows: Object.fromEntries(
      VERSIONS.map((v) => [v, cols.filter((c) => inVersion(c, v)).map((c) => c.num)]),
    ),
  };
  yield {
    kind: 'short' as const, id: 'reader-versions',
    title: `Level ${level} asks for ${t20.total}, ${t21.total} or ${total.total} criteria, by version`,
    line: `One column per criterion, one row per version: 2.2 adds ${c22.added.length} and leaves a gap at 4.1.1 Parsing.`,
    caption: `Each row lists criteria through ${level}. Colour tells you when each arrived. WCAG 2.1 added ${c21.added.length}; 2.2 added ${c22.added.length} and removed 4.1.1 Parsing, the dashed gap in its row. ${answer}.\n\nBack at checkout, the outline tells you what Enter will do. A conformance claim needs both version and level. Together they tell you what else to check.`,
    example: versionCounts,
    draw: (st: typeof versionCounts, s: DrawContext) => lists(st, s),
  };
}
