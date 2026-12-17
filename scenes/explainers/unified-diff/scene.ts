import type { DrawContext } from '../../../explain/index.ts';
import { Group, Line, Brace, Create, FadeIn, FadeOut, Succession, SurroundingRectangle, Text, Transform, diffLines, keyed } from '../../../src/index.ts';
import type { Vec } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { illustrate } from '../lib/production.ts';
import { setting } from '../../../explain/index.ts';
import { emphasised } from '../../../explain/drawing.ts';
import { BEFORE, COPIES, HUNK as hunk, LOOKALIKE, NAME, PATCH, WIDE, apply, attempt, header, oldSide, sectionAt } from './model.ts';
import type { PatchState } from './model.ts';
import { CHAR, PITCH, SIZE, codeAt, fileAt, linesBox, rowY, stack, wordsAt } from './picture.ts';
import { listed } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

/** The first row of every block, and where the blocks stand. */
const TOP = 1.95, LABEL_Y = 2.72;
const PATCH_AT: Vec = [-7.2, TOP], FILE_AT: Vec = [0.9, TOP], COPY_AT: Vec = [-3.5, TOP], CARD_X = 1.6;
/** The widest line of the page's files and of its patch, in characters. */
const patchLines = PATCH.trimEnd().split('\n');
const widest = (lines: readonly string[]) => Math.max(...lines.map(l => l.length));
const WIDE_FILE = widest([...BEFORE, ...hunk.lines, ...Object.values(COPIES).flat()]);

/** Words broken into lines of at most `width` characters. */
const wrap = (text: string, width: number): string[] =>
  text.split(' ').reduce<string[]>((lines, word) => (lines.length && (lines.at(-1)! + ' ' + word).length <= width ? [...lines.slice(0, -1), `${lines.at(-1)} ${word}`] : [...lines, word]), []);

export default explain({
  meta: {
    sources: [
      'https://git-scm.com/docs/git-apply/2.43.0',
      'https://github.com/git/git/blob/v2.43.0/apply.c',
      'https://www.gnu.org/software/diffutils/manual/html_node/Detailed-Unified.html',
    ],
    claims: [
      ...checkedBy(
        'model.test.ts: a hunk goes where its context and removed lines match the file, and the nearest such place to its line wins',
        'its line numbers only say where to look first',
        'The line numbers were only a first guess',
        'every place three lines could go',
      ),
      { says: 'every line below them has moved down by two', shown: true as const },
      { says: 'Git says so only if asked', test: 'model.test.ts: the page’s files' },
    ],
  },
  settings: [
    setting('copy', 'Since the patch was made, your copy', [
      ['moved', 'gained two lines at the top'],
      ['edited', 'had its port changed'],
    ]),
  ],
  style: 'github-light', headingSize: 0.6,
  model: (): PatchState => ({ file: [...BEFORE], header: header(hunk) }),
  narrative(say, options) {
    const which = options.copy;
    const made = attempt(BEFORE).final;
    const { before, search, final: yours } = attempt(COPIES[which]);
    const copy = before.file, old = oldSide(hunk);
    const oldEnd = hunk.oldStart + hunk.oldLines - 1, newEnd = hunk.newStart + hunk.newLines - 1;
    say('patch', {
      title: 'A patch names lines to remove, lines to add, and lines to find',
      line: 'Minus: remove. Plus: add. No mark: context, left alone.',
      caption: `A small edit in ${NAME} doubles workers from 2 to 4 under [web] and adds backlog = 64. The patch carries along two lines that stay the same, port and timeout. Those neighbours help Git locate the change. The group under @@ is called a hunk. The section name [web] is outside it.` });
    say('header', {
      title: `-${hunk.oldStart},${hunk.oldLines} says: ${hunk.oldLines} lines, starting at line ${hunk.oldStart}`,
      line: 'The old side of a hunk is its context lines and its minus lines.',
      caption: `Each pair in the @@ header gives a starting line and a count. To reconstruct the old side, cover the plus lines. The unchanged context and the minus line give the ${hunk.oldLines} lines inside the brace, starting at line ${hunk.oldStart}. Now cover the minus line instead. Context and plus lines give ${hunk.newLines} lines starting at line ${hunk.newStart}, the +${hunk.newStart},${hunk.newLines} in the header. Which lines appear on both sides?` });
    say('apply', {
      title: 'In the author’s file the hunk is where its header says',
      line: `Lines ${hunk.oldStart} to ${oldEnd} become lines ${hunk.newStart} to ${newEnd}: +${hunk.newStart},${hunk.newLines}.`,
      caption: `Compare the ends of the brace. The port at line ${made.at} stays put. Replacing one workers line with two lines moves the timeout from line ${oldEnd} to line ${newEnd}. The header gives both ranges for the author’s file. What if your copy differs? ${this.answer}.` });
    // 4. The reader's copy, with the three lines the hunk expects laid beside the lines its header names.
    const drift = diffLines(BEFORE, copy)[0]!;
    const moved = drift.oldLines === 0, changed = drift.newStart, through = changed + drift.newLines - 1;
    say('yours', {
      title: moved ? 'Your copy has two new lines at the top' : 'In your copy the port has changed',
      line: 'Predict: will the patch still apply, and where?',
      caption: moved
        ? `The patch reaches you later, and your copy of ${NAME} has gained two lines at the top, so every line below them has moved down by two. The hunk still says line ${hunk.oldStart}. Beside the file are the three lines it expects there, and the file’s lines ${hunk.oldStart} to ${oldEnd} are not those. Will Git apply the patch at line ${hunk.oldStart}, apply it at another line, or refuse it?`
        : `The patch reaches you later, and in your copy someone has changed the port from 8080 to 8081. Nothing has moved: workers = 2, the line the patch removes, is still line 3. Beside the file are the three lines the hunk expects, starting at line ${hunk.oldStart}. Will Git apply the patch at line ${hunk.oldStart}, apply it at another line, or refuse it?`,
      // The reader commits before the search; the answer is the model's, which model.test.ts holds to Git.
      predict: { options: [`At line ${hunk.oldStart}`, 'At another line', 'Not at all'], answer: !yours.applied ? 'Not at all' : yours.offset ? 'At another line' : `At line ${hunk.oldStart}` } });
    // 5. The search: a frame over three lines of the file and the hunk beside them, tried place by place.
    const { tried } = search;
    say('search', {
      title: yours.applied ? `Git tries lines ${listed(tried)} and finds the hunk at line ${yours.at}` : `Git tries lines ${listed(tried)}: the hunk fits nowhere`,
      line: 'From the line the header names: one down, one up, two down.',
      caption: yours.applied
        ? `Git compares the hunk’s three old lines with the file at the line the header names, then one line down, one up, two down, working outward. At line ${yours.at} all three match, so that is where the hunk goes: an offset of ${yours.offset} from where it was sent. Cover the line numbers. The port, workers and timeout lines still form the exact sequence the patch needs.`
        : `Git compares the hunk’s three old lines with the file at the line the header names, then one line down, one up, two down: every place three lines could go. Nowhere do all three match, because the context line port = 8080 is gone. The frame returns to line ${hunk.oldStart}, the line Git will name. One changed context line refuses the hunk, though the line to remove is right there.` });
    // 6. What Git does and says.
    const said = yours.report;
    const landed = attempt(LOOKALIKE).final;
    if (!landed.applied) throw new Error('the hunk fits the lookalike file');
    const section = sectionAt(LOOKALIKE, landed.at), target = sectionAt(BEFORE, hunk.oldStart);
    say('result', {
      predict: {
        prompt: 'In another copy, both sections match. [admin] starts the match at line 2, [web] at line 6. The author edited [web]. Which section will Git change?',
        options: ['[web]', '[admin]', 'Neither'],
        answer: section,
      },
      title: yours.applied ? `Applied at line ${yours.at}, and Git says so only if asked` : 'Refused, and the file is left untouched',
      line: yours.applied ? `git apply -v: “${said[0]}”` : `git apply: “${said[0]}”`,
      caption: yours.applied
        ? `The match starts at line ${yours.at}. Read the next two lines. You now have four workers and a backlog of 64, just as in the author’s file. The offset tells you how far the match moved. Git shows it with -v and stays silent otherwise.`
        : `Compare the outlined ports. Your file says 8081 and the hunk expects 8080. The workers line still matches, but one changed neighbour blocks the edit. Git reports the hunk’s own line, ${hunk.oldStart}, and writes nothing, even if other hunks fit.` });
    const wide = apply(LOOKALIKE, [WIDE]);
    say('wrong', {
        predict: {
          prompt: 'On the same unpatched copy with three lines of context, the patch now starts with [web] at line 1. Which section will change?',
          options: ['[admin]', '[web]', 'Neither'],
          answer: wide.ok ? sectionAt(LOOKALIKE, wide.placements[0]!.at) : 'Neither',
        },
        title: 'A patch can apply cleanly in the wrong place',
        line: 'Git matched the lines. It cannot know which section was meant.',
        caption: `Read the section above the outline. ${section} already matches at line ${landed.at}, so Git stops looking. ${target} still has two workers. Which line just outside the outline could distinguish these sections? Look one line above the port.` });
    say('guard', {
      title: 'Including the section heading stops the wrong edit',
      line: 'Compare the first lines. Git tries the wider hunk only at the top.',
      caption: `A wider patch changes what Git can see. The narrow hunk leaves line 1 outside its match. With three lines of context this hunk would include ${target} itself and Git would refuse it here. The old side begins at line 1, so Git requires the top of the file to match. It finds ${section} there. Even the later ${target} cannot rescue the patch. When reviewing a clean edit, check the nearest section heading outside the changed lines.` });

    illustrate(this, async function (s, at) {
      if (!made.applied) throw new Error('the patch applies to the file it was made from');
      const ink = s.look.ink, soft = s.look.soft, accent = s.look.emphasis;

      // 1. The patch, and the file it was made from.
      await at('patch');
      const patch = keyed(codeAt(s.drawing, patchLines, PATCH_AT), 'patch');
      const file = fileAt(s.drawing, BEFORE, FILE_AT, 'file');
      const titles = [wordsAt(s.drawing, 'The patch', [PATCH_AT[0], LABEL_Y], { soft: true }), wordsAt(s.drawing, `${NAME}, as its author had it`, [FILE_AT[0], LABEL_Y], { soft: true })];
      await s.action({ add: [patch, ...titles], describe: `The patch: ${patchLines.join(' / ')}` });
      await s.action({ add: [file.code, ...file.numbers], describe: () => `${NAME}, numbered from 1: ${(this.state.result ?? this.state.file).join(' / ')}` });

      // 2. The header's numbers: a brace on the file's lines the old side names, joined to the header at its tip.
      await at('header');
      const outline = emphasised(keyed(new SurroundingRectangle(linesBox(PATCH_AT, 3, 3, widest(patchLines)), { buff: 0.04, cornerRadius: 0.08, stroke: accent, strokeWidth: 0.05 }), 'header:outline'), 'outlined: the hunk’s header');
      const braceOn = (from: number, to: number) => new Brace(linesBox(FILE_AT, from, to, WIDE_FILE, { gutter: true }), [-1, 0], { stroke: ink, strokeWidth: 0.04 });
      const brace = keyed(braceOn(hunk.oldStart, oldEnd), 'brace');
      // The connector runs from the outlined header to the brace's tip: these numbers, these lines.
      const from: Vec = [outline.box()![2], rowY(TOP, 2)];
      const link = keyed(new Line(from, brace.tip(), { stroke: accent, strokeWidth: 0.05 }), 'link');
      s.keep(outline, brace, link, { describe: () => `The header ${this.state.header} is outlined and joined to a brace on the file’s lines ${this.state.applied ? `${hunk.newStart} to ${newEnd}, its new side` : `${hunk.oldStart} to ${oldEnd}, its old side`}` });
      await this.play(new Create(outline, { runTime: 0.5 }));
      await this.play(new Create(link, { runTime: 0.4 }), new Create(brace, { runTime: 0.6 }));

      // 3. Applied to the author's own file: the patch's own hunk moves the lines.
      await at('apply');
      this.state = made;
      const author = file.edit(made);
      const brace2 = braceOn(hunk.newStart, newEnd);
      await this.play(author.diff);
      s.keep(author.after, ...author.extra);
      await this.play(new Transform(brace, brace2, { runTime: 0.6 }), new Transform(link, new Line(from, brace2.tip(), { stroke: accent, strokeWidth: 0.05 }), { runTime: 0.6 }), ...author.extra.map(n => new FadeIn(n, { runTime: 0.4 })));
      await at('yours');
      this.state = before;
      const mine = fileAt(s.drawing, copy, COPY_AT, 'copy');
      const note = keyed(new Brace(linesBox(COPY_AT, changed, through, WIDE_FILE, { gutter: true }), [-1, 0], { stroke: soft, strokeWidth: 0.04 }), 'changed');
      const noted = new Text(moved ? 'added' : 'changed', { fontSize: SIZE, color: soft, shaping: this.textShaping });
      note.putAtTip(noted, 0.12);
      // The hunk's old side, level with the lines the header names.
      const cardAt: Vec = [CARD_X, rowY(TOP, hunk.oldStart - 1)];
      const card = keyed(codeAt(s.drawing, old, cardAt, accent), 'card');
      // The card and, from the next step, the frame around it and the file's lines move as one.
      const probe = keyed(new Group(card), 'probe');
      const expects = wordsAt(s.drawing, 'The hunk expects:', [CARD_X, rowY(TOP, hunk.oldStart - 2)], { soft: true });
      await s.action({ draw: [mine.code, ...mine.numbers, note, noted], describe: () => `Your copy of ${NAME}, numbered from 1: ${(this.state.result ?? this.state.file).join(' / ')}. ${moved ? 'Lines 1 and 2 are marked added' : 'Line 2 is marked changed'}` });
      await s.action({ add: [probe, expects], describe: () => `Beside the file, the three lines the hunk expects: ${old.join(' / ')}${this.state.tried ? `, framed with the file’s lines from line ${this.state.at ?? hunk.oldStart}` : `, level with line ${hunk.oldStart}`}` });
      await at('search');
      this.state = search;
      const frameBox = linesBox(COPY_AT, hunk.oldStart, oldEnd, WIDE_FILE, { gutter: true });
      const frame = keyed(new SurroundingRectangle([frameBox[0], frameBox[1], CARD_X + WIDE_FILE * CHAR + 0.1, frameBox[3]], { buff: 0.03, cornerRadius: 0.1, stroke: accent, strokeWidth: 0.06 }), 'frame');
      probe.add(frame);
      await this.play(new Create(frame, { runTime: 0.5 }), new FadeOut(expects, { runTime: 0.3 }));
      // Where the search started: on a refusal the frame comes back to exactly this.
      probe.saveState();
      const moves = tried.slice(1).map((line, i) => probe.animate.shift([0, -(line - tried[i]!) * PITCH]));
      await this.play(new Succession(moves), { runTime: 0.75 * moves.length });
      if (!yours.applied) await this.play(new Transform(probe, 'saved', { runTime: 0.8 }));
      await at('result');
      this.state = yours;
      if (yours.applied) {
        const { diff, after, extra } = mine.edit(yours);
        const says = stack(s.drawing, ['git apply -v says:', ...said.flatMap((l) => wrap(l, 22))], [1.3, rowY(TOP, 1)], { soft: false });
        await this.play(new FadeOut(probe, { runTime: 0.3 }));
        await this.play(diff, ...extra.map(n => new FadeIn(n, { runTime: 0.4 })));
        s.keep(after, ...extra);
        await s.action({ add: says });
      } else {
        const row = changed - hunk.oldStart + 1;
        const differ = [
          new SurroundingRectangle(linesBox(COPY_AT, changed, changed, WIDE_FILE), { buff: 0, cornerRadius: 0.06, stroke: s.look.bad, strokeWidth: 0.05 }),
          new SurroundingRectangle(linesBox(cardAt, row, row, WIDE_FILE), { buff: 0, cornerRadius: 0.06, stroke: s.look.bad, strokeWidth: 0.05 }),
        ].map((m, i) => emphasised(keyed(m, `differ:${i}`), 'outlined: the lines that differ'));
        const says = stack(s.drawing, said, [COPY_AT[0] - 1.2, rowY(TOP, copy.length + 0.6)], { mono: false });
        s.keep(differ[0]!, differ[1]!, { describe: `Outlined: ${copy[changed - 1]} in the file and ${old[row - 1]} in the hunk, the lines that differ` });
        await this.play(...differ.map((m) => new Create(m, { runTime: 0.5 })));
        await s.action({ add: says });
      }
      // 7. The practical boundary: a copy where the hunk's lines occur in another section, nearer its line.
      const misplaced = { ...landed, landed: section, meant: target } satisfies PatchState;
      await at('wrong', {
          example: misplaced,
          draw: (st: typeof misplaced, s: DrawContext) => {
            const { at } = st;
            const shown = fileAt(s, st.result, COPY_AT, 'copy');
            const box = linesBox(COPY_AT, at, at + hunk.newLines - 1, WIDE_FILE, { gutter: true });
            const mark = emphasised(keyed(new SurroundingRectangle(box, { buff: 0.03, cornerRadius: 0.1, stroke: s.look.emphasis, strokeWidth: 0.06 }), 'landed'), 'outlined: the lines the patch changed');
            const there = st.result.findIndex((l, i) => i > at && l === st.meant) + 1;
            return new Group(shown.code, ...shown.numbers, mark,
              stack(s, ['The patch landed here,', `in ${st.landed}`], [box[2] + 0.5, rowY(TOP, at - 0.5)]),
              stack(s, [`The author meant ${st.meant},`, 'which is unchanged'], [box[2] + 0.5, rowY(TOP, there - 0.5)], { soft: true }));
          } });

      // 8. Replay the wider patch on the original lookalike. It now claims the top of the file.
      if (wide.ok) throw new Error('The wider hunk must refuse this copy');
      const widerPatch = { file: LOOKALIKE, header: header(WIDE), expected: oldSide(WIDE), tried: wide.tried, applied: wide.ok };
      await at('guard', {
        example: widerPatch,
        draw: (st: typeof widerPatch, drawing: DrawContext) => {
          const original = fileAt(drawing, st.file, COPY_AT, 'copy');
          const expected = keyed(codeAt(drawing, st.expected, [CARD_X, TOP], drawing.look.emphasis), 'card');
          const mark = emphasised(keyed(new SurroundingRectangle(
            [COPY_AT[0] - 0.1, TOP - PITCH / 2, CARD_X + st.expected[0]!.length * CHAR + 0.1, TOP + PITCH / 2],
            { buff: 0, cornerRadius: 0.06, stroke: drawing.look.bad, strokeWidth: 0.05 },
          ), 'mismatch'), 'outlined: the two section headings on line 1');
          return new Group(original.code, ...original.numbers, expected, mark,
            wordsAt(drawing, 'Your copy', [COPY_AT[0], LABEL_Y], { soft: true }),
            wordsAt(drawing, 'Hunk expects', [CARD_X, LABEL_Y], { soft: true }));
        } });
    });
  },
});
