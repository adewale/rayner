import { frames as readerFrames } from './picture.ts';

import { production } from '../lib/production.ts';
import { setting } from '../../../explain/index.ts';
import type { DiagramPicture } from '../../../explain/drawing.ts';
import {
  GUIDELINES,
  LEVELS,
  PRINCIPLES,
  PUBLISHED,
  VERSIONS,
  compareVersions,
  guidelinesIn,
  opened,
  principleOf,
} from './model.ts';
import type { Change, Criterion, Level, Tally, Version } from './model.ts';
import { listed } from '../lib/format.ts';

// Of the light styles, github-light draws the root's label plainly; hand-drawn, excalidraw and pen-and-ink
// outline it in the paper colour on a dark circle, which smears it. A mark's colour stands for a version:
// the accent for 2.1, green for 2.2, red for the removal.
const STYLE = 'github-light';
// w3c/wcag at tag WCAG22-20241212, commit 1dfe1647bdecf32fb4f76b9ce1cc33139505630c.
const REPO = 'https://github.com/w3c/wcag/blob/1dfe1647bdecf32fb4f76b9ce1cc33139505630c/guidelines/';
// Mind map labels reach 14 px at a 1280 px stage only with Mermaid's node padding cut to 4; nodes up to
// 300 px wide keep the longest criterion names on one line, so 7 rows fit on a side.
const HEAD = '---\nconfig:\n  mindmap:\n    padding: 4\n    maxNodeWidth: 300\n---\n';

/** Topic ids: root, p2 (a principle), g2_4 (a guideline), c2_4_11 (a criterion). */
const pid = (num: string) => `p${num}`;
const gid = (num: string) => `g${num.replace('.', '_')}`;
const cid = (num: string) => `c${num.replaceAll('.', '_')}`;
const nameOfPrinciple = (num: string) => PRINCIPLES.find((p) => p.num === num)!.name;
const guideline = (num: string) => GUIDELINES.find((g) => g.num === num)!;

interface Topic {
  id: string;
  label: string;
  parent?: string;
  shape: 'circle' | 'square';
}
/** The whole map for one version: root, principles, guidelines, each with the criteria the level asks for. */
function mapTopics(t: Tally): Topic[] {
  const v = t.version;
  const out: Topic[] = [{ id: 'root', label: `WCAG ${v} · ${t.total}`, shape: 'circle' }];
  for (const p of PRINCIPLES) {
    out.push({ id: pid(p.num), label: `${p.num} ${p.name} · ${t.principles[p.num]}`, parent: 'root', shape: 'square' });
    for (const g of guidelinesIn(v).filter((g) => principleOf(g.num) === p.num))
      out.push({
        id: gid(g.num),
        label: `${g.num} ${g.name} · ${t.guidelines[g.num]}`,
        parent: pid(p.num),
        shape: 'square',
      });
  }
  return out;
}
/** The versions a criterion is part of: "2.2", or "2.0 to 2.1" for one removed in 2.2. */
const span = (c: Criterion) => (c.removed ? `${c.added} to ${VERSIONS[VERSIONS.indexOf(c.removed) - 1]}` : c.added);
/** One guideline as its own root, with every criterion it has held at the level: its level, and the version that added it. */
function openTopics(num: string, current: number, history: Criterion[]): Topic[] {
  const g = guideline(num);
  const out: Topic[] = [
    { id: gid(num), label: `${num} ${g.name} · ${current}`, shape: 'circle' },
  ];
  for (const c of history)
    out.push({
      id: cid(c.num),
      label: `${c.num} ${c.name} · ${c.level}, ${span(c)}`,
      parent: gid(num),
      shape: 'square',
    });
  return out;
}
function source(topics: readonly Topic[]): string {
  const lines = ['mindmap'];
  const walk = (t: Topic, pad = '  ') => {
    lines.push(t.shape === 'circle' ? `${pad}${t.id}((${t.label}))` : `${pad}${t.id}[${t.label}]`);
    for (const c of topics.filter((x) => x.parent === t.id)) walk(c, pad + '  ');
  };
  walk(topics.find((t) => !t.parent)!);
  return HEAD + lines.join('\n');
}
/** The edits that turn one map into the next: new topics, then changed labels. */
function edits(before: readonly Topic[], after: readonly Topic[]) {
  const had = new Map(before.map((t) => [t.id, t]));
  const ops: Record<string, unknown>[] = [];
  for (const t of after)
    if (!had.has(t.id)) {
      const siblings = after.filter((x) => x.parent === t.parent);
      ops.push({
        kind: 'add_node',
        id: t.id,
        label: t.label,
        parent: t.parent,
        shape: 'rect',
        index: siblings.indexOf(t),
      });
    } else if (had.get(t.id)!.label !== t.label) ops.push({ kind: 'set_label', id: t.id, label: t.label });
  return ops;
}

/** What level X asks for, in words. */
const asks: Record<Level, string> = {
  A: 'every level A criterion',
  AA: 'every level A and level AA criterion',
  AAA: 'every criterion at levels A, AA and AAA',
};
/** "n of them at level A or AA", or for AAA, which asks for all of them, nothing. */
const ofThem = (n: number, all: number, level: Level) =>
  level === 'AAA'
    ? ''
    : `, ${n === all ? 'all' : n === 0 ? 'none' : n} of them at level ${level === 'A' ? 'A' : 'A or AA'}`;

/** Each version's tally and change, the criteria 2.2 removed, and the guideline opened. */
type WcagState = Partial<ReturnType<typeof compareVersions>> & {
  removed?: Change['removed'];
  opened?: Criterion[];
};

export default production({
  meta: {
    sources: [
      'https://www.w3.org/WAI/WCAG22/wcag.json',
      REPO + 'index.html#L93',
      REPO + 'index.html#L418-L421',
      REPO + 'sc/20/parsing.html#L3-L5',
      REPO + 'sc/20/focus-visible.html#L5',
      'https://www.w3.org/TR/2008/REC-WCAG20-20081211/',
      'https://www.w3.org/TR/2018/REC-WCAG21-20180605/#new-features-in-wcag-2-1',
      'https://www.w3.org/TR/2023/REC-WCAG21-20230921/',
      'https://www.w3.org/TR/2024/REC-WCAG22-20241212/',
      'https://www.w3.org/TR/2023/REC-WCAG22-20231005/#changelog',
      'https://www.w3.org/TR/2020/WD-WCAG22-20200227/#focus-visible',
      'https://www.w3.org/TR/2023/CRD-WCAG22-20230125/#focus-visible',
      'https://www.w3.org/TR/2023/CRD-WCAG22-20230517/#focus-visible',
      'https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/',
    ],
    claims: [
      {
        says: 'means meeting every',
        test: 'model.test.ts: every version and level includes everything the level below it asks for',
      },
      { says: 'Every one dates from 2.0', shown: true as const },
    ],
  },
  settings: [
    setting('level', 'Conformance level', LEVELS, 'AA'),
    {
      id: 'guideline',
      label: 'Guideline to open',
      default: '2.4',
      options: ['1.4', '2.4', '2.5', '4.1'].map((g) => ({ value: g, label: `${g} ${guideline(g).name}` })),
    },
  ] as const,
  style: STYLE, headingSize: 0.6,
  model: (): WcagState => ({}),
  shown: {} as DiagramPicture,
  async *construct(s, options) {
    const { level, guideline: open } = options;

    const versions = compareVersions(level);
    const { v20: t20, v21: { tally: t21, change: c21 }, v22: { tally: t22, change: c22 } } = versions;

    // ------------------------------------------------------------------ 2.0
    yield* readerFrames(versions, open, s.answer);
    let topics = mapTopics(t20);
    yield { id: 'v20',
      kind: 'detail' as const,
      title: `The same list as a tree: ${PRINCIPLES.length} principles and ${guidelinesIn('2.0').length} guidelines in WCAG 2.0`,
      line: `Each number counts the criteria level ${level} asks for under that topic.`,
      caption: `Both checkout rules belong on the path from 2 Operable to 2.4 Navigable. Now follow a different branch, 4 Robust → 4.1 Compatible. Start with version 2.0 (${PUBLISHED['2.0']}). Its success criteria sit under ${PRINCIPLES.length} principles and ${guidelinesIn('2.0').length} guidelines. Conforming at level ${level} means meeting ${asks[level]}, and the number on each topic counts those under it. Guideline 4.1 has ${t20.guidelines['4.1']} criteria, including 4.1.1 Parsing.`,
    };
    const d = await s.action({ draw: s.show({ source: source(topics) }, { box: 'full' }) });
    this.state.v20 = t20;
    s.diagramView(d, (_st, shown) => shown);
    const mark = (ids: string[], color: string, as: string) =>
      Object.fromEntries(ids.map(id => [id, { color, as }]));
    // Keep both paths in the same tree so the reader can locate Parsing relative to checkout.
    await s.action({ shown: { marks: {
      ...mark([pid('2'), gid('2.4')], d.emphasis, ''),
      ...mark([pid('4'), gid('4.1')], s.look.bad, ''),
    } } });
    s.opening(gid('4.1'));
    // Remove earlier annotations before moving their topics. Version maps share a root and
    // explicit edits. Opening one guideline changes the root and keeps matching topic IDs.
    const morphMap = async (next: Topic[], marks: DiagramPicture['marks']) => {
      if (Object.keys(this.shown).length) {
        await s.action({ shown: {} });
      }
      const options = topics[0]!.id === next[0]!.id ? { ops: edits(topics, next) } : {};
      await s.liveDiagram(d, () => d.morph({ source: source(next) }, options));
      topics = next;
      const changed = Object.keys(marks ?? {});
      const path = ['root', ...PRINCIPLES.filter(p => changed.some(id => id.startsWith('g' + p.num + '_'))).map(p => pid(p.num)), ...changed];
      await s.action({ shown: { marks, ...(topics[0]!.id === 'root' ? { dim: path } : {}) } });
    };

    // ------------------------------------------------------------------ 2.1
    const gained21 = guidelinesIn('2.1').filter((g) => t21.guidelines[g.num] !== (t20.guidelines[g.num] ?? 0));
    // One new guideline, 2.5 (wcag.json gives it versions 2.1 and 2.2); the tests hold the model to that.
    const fresh = guideline(c21.newGuidelines[0]!);
    yield { id: 'v21',
      kind: 'detail' as const,
      title: `WCAG 2.1’s additions land in ${gained21.length} guidelines, one of them new`,
      line: `Marked guidelines gained criteria; ${fresh.num} ${fresh.name} is new.`,
      caption: `WCAG 2.1 (${PUBLISHED['2.1']}) keeps all of 2.0 and adds ${c21.addedAll} criteria${ofThem(c21.added.length, c21.addedAll, level)}. They land in the ${gained21.length} marked guidelines; ${fresh.num} ${fresh.name}, new under ${nameOfPrinciple(principleOf(fresh.num))}, holds ${t21.guidelines[fresh.num]} of them.`,
    };
    this.state.v21 = versions.v21;
    await morphMap(mapTopics(t21), mark(gained21.map(g => gid(g.num)), d.emphasis, 'gained criteria in 2.1'));

    s.opening(gid(fresh.num));

    // ------------------------------------------------------------------ 2.2
    const gained22 = guidelinesIn('2.2').filter((g) => t22.guidelines[g.num]! > t21.guidelines[g.num]!);
    const lost22 = guidelinesIn('2.2').filter((g) => t22.guidelines[g.num]! < t21.guidelines[g.num]!);
    const where = listed(c22.principlesGained.map(nameOfPrinciple));
    const gain = (num: string) => t22.principles[num]! - t20.principles[num]!;
    const top = Math.max(...PRINCIPLES.map((p) => gain(p.num)));
    const most = PRINCIPLES.filter((p) => gain(p.num) === top);
    yield { id: 'v22',
      kind: 'detail' as const,
      title: `WCAG 2.2 adds criteria under ${where}, and removes 4.1.1 Parsing`,
      line: `Green: guidelines that gained criteria. Red: guideline 4.1, which lost one.`,
      caption: `WCAG 2.2 (${PUBLISHED['2.2']}) adds ${c22.addedAll} criteria${ofThem(c22.added.length, c22.addedAll, level)}, under ${where}. Here the count runs the other way too. WCAG removes 4.1.1 Parsing, so guideline 4.1 drops from ${t21.guidelines['4.1']} to ${t22.guidelines['4.1']}. Since 2.0, ${most.length === 1 ? `${most[0]!.name} has gained the most at level ${level}, from ${t20.principles[most[0]!.num]} to ${t22.principles[most[0]!.num]}` : `${listed(most.map((p) => p.name))} have gained the most at level ${level}, ${top} each`}.`,
    };
    this.state.v22 = versions.v22;
    await morphMap(mapTopics(t22), {
      ...mark(gained22.map(g => gid(g.num)), s.look.good, 'gained criteria in 2.2'),
      ...mark(lost22.map(g => gid(g.num)), s.look.bad, 'lost a criterion in 2.2'),
    });

    s.opening(gid('4.1'));

    // ------------------------------------------------------------------ Parsing
    yield { id: 'parsing',
      kind: 'detail' as const,
      title: '4.1.1 Parsing is obsolete, so WCAG 2.2 drops it',
      line: 'Its markup problems are gone or covered by other criteria.',
      // 2.0 Recommendation, 4.1.1; guidelines/sc/20/parsing.html:5; guidelines/index.html:93.
      caption:
        '4.1.1 asked for well-formed markup: complete start and end tags, correct nesting, no duplicate attributes, unique ids. W3C’s note says assistive technology no longer needs to parse HTML directly, so those problems are gone or covered by other criteria. Anyone held by policy to 2.0 or 2.1 may still need to test and report it.',
    };
    this.shown.dim = ['root', pid('4'), gid('4.1')];
    yield { shown: { ...this.shown, notes: [{ id: gid('4.1'), text: '4.1.1 Parsing removed', side: 'below' as const }] } };
    this.state.removed = c22.removed;
    s.opening(gid('4.1'));

    // ------------------------------------------------------------------ one guideline
    const g = guideline(open);
    const shown = opened(open, level);
    const now = t22.guidelines[open]!;
    const by = (v: Version) => shown.filter((c) => c.added === v).map((c) => c.num);
    const gone = shown.filter((c) => c.removed).map((c) => c.num);
    const later = [...by('2.1'), ...by('2.2')];
    // "2.4.11 to 2.4.13" when the numbers run on without a gap, otherwise each one.
    const last = (n: string) => Number(n.split('.')[2]);
    const range = (xs: readonly string[]) =>
      xs.length > 2 && xs.every((x, i) => i === 0 || last(x) === last(xs[i - 1]!) + 1)
        ? `${xs[0]} to ${xs.at(-1)}`
        : listed(xs);
    const added = (['2.1', '2.2'] as const).filter((v) => by(v).length).map((v) => `${range(by(v))} in ${v}`);
    const forLevel = `for level ${level}`;
    yield { id: 'open',
      kind: 'detail' as const,
      title: gone.length
        ? `Guideline ${open} ${later.length ? `gained ${later.length} and ` : ''}lost 4.1.1 Parsing ${forLevel}`
        : later.length === now
          ? `All ${now} of guideline ${open}’s criteria ${forLevel} came after 2.0`
          : later.length
            ? `${later.length} of guideline ${open}’s ${now} criteria ${forLevel} came after 2.0`
            : `Guideline ${open} has had the same ${now} criteria ${forLevel} since 2.0`,
      line: 'Each criterion shows its level and the version that added it.',
      caption: `Guideline ${open} ${g.name} on its own: each topic gives a criterion’s level and the version that added it, and the number on the guideline, ${now}, counts those level ${level} asks for in 2.2. ${
        later.length
          ? `${later.length === 1 ? 'The marked one was' : 'The marked ones were'} added later: ${added.join('; ')}.`
          : 'Every one dates from 2.0.'
      }${gone.length ? ` 4.1.1 Parsing is marked as removed, and not counted.` : ''}`,
    };
    this.state.opened = shown;
    await morphMap(openTopics(open, now, shown), {
      ...mark(by('2.1').map(cid), d.emphasis, 'added in 2.1'),
      ...mark(by('2.2').map(cid), s.look.good, 'added in 2.2'),
      ...mark(gone.map(cid), s.look.bad, 'removed in 2.2'),
    });
  },
});
