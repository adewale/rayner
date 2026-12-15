import { table } from '../../../explain/drawing.ts';
import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage } from '../../../explain/index.ts';
import type { DrawContext, ExplainerMeta } from '../../../explain/index.ts';
import { gitStory, currentFiles, history, moveMainToFeature, unreachable } from './model.ts';
import type { GitFrame } from './model.ts';
import { picture } from './picture.ts';

export default class GitBranches extends Scene {
  static meta = {
    sources: [
      'https://git-scm.com/docs/git-merge/2.52.0',
      'https://git-scm.com/docs/git-branch/2.52.0',
      'https://learngitbranching.js.org/',
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('history', 'Main history', [
      ['diverged', 'Main makes its own commit'],
      ['linear', 'Main stays at the shared commit'],
    ]),
  ];
  override async construct() {
    const frames = gitStory(settingsOf(this, GitBranches).history === 'diverged'),
      before = frames.at(-2)!,
      merged = frames.at(-1)!,
      moved = moveMainToFeature(before),
      lost = unreachable(moved),
      advanced = merged.merge === 'commit',
      other = gitStory(!advanced).at(-1)!,
      empty = gitStory(true, null).at(-1)!;
    const was = currentFiles(before), now = currentFiles(moved);
    const linear = advanced ? other : merged;
    const shown = (frame: GitFrame) => ({
      frame,
      files: currentFiles(frame),
      advanced: frame.commits.some(c => c.id === 'C'),
    });
    type Shown = { frame: GitFrame };
    const drawMerge = ({ frame }: Shown, s: DrawContext) => picture(s, frame,
      frame.merge === 'commit' ? 'M records parents C and B.' : 'main moves to existing commit B.');
    const predictMerge = (frame: GitFrame) => ({ options: ['Move main to B', 'Create M'], answer: frame.merge === 'commit' ? 'Create M' : 'Move main to B' });
    const intro =
      'Both branches started at A, where colour.txt is blue. On feature, B made it green.';
    const lessons = [
      {
        id: 'question',
        title: advanced ? 'Both branches moved on. Can a merge just move main to B?' : 'Main stayed at A. Can a merge just move main to B?',
        line: advanced
          ? 'Predict: if the main label moved to B, which edit would main lose?'
          : 'Predict: if the main label moved to B, would main lose anything?',
        caption: `${intro} ${advanced ? 'On main, C added title.txt with the word Home.' : 'Main still points at A.'} HEAD marks main as checked out, so the files below belong to ${before.main}. Start at B and follow parent arrows. Can you reach ${before.main}?`,
        state: shown(before),
        // Compare checkouts to answer the question about lost edits.
        predict: advanced
          ? { options: ['Nothing', 'The green edit', 'The Home edit'], answer: was.title && !now.title ? 'The Home edit' : was.colour === 'green' && now.colour !== 'green' ? 'The green edit' : 'Nothing' }
          : { options: ['Yes, an edit', 'No, nothing'], answer: lost.length ? 'Yes, an edit' : 'No, nothing' },
        draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'Arrows point from a commit to its parent.'),
      },
      ...(advanced
        ? [
            {
              id: 'lost',
              title: 'Answer: the Home edit. No branch would reach C',
              line: `B’s history is ${history(moved, 'B').join(', then ')}; C is not in it.`,
              caption: `Follow B back to A. Neither label reaches C, so title.txt disappears from the checkout. C is still stored. To preserve history, the new tip must lead back to the old tip. A merge needs a new commit when each branch has a commit the other lacks.`,
              state: { ...shown(moved), lost },
              draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'C is outside both branch histories.'),
            },
          ]
        : []),
      {
        id: 'merge',
        title: advanced ? 'So git merge writes M, a commit with two parents' : 'Answer: nothing. git merge just moves main to B',
        line: `Predict: ${advanced ? 'without C' : 'with C on main'}, would Git move main to B or create M?`,
        caption: advanced
          ? 'Compare two outcomes starting with main at C. Moving main straight to B leaves title.txt absent. git merge feature puts main at M instead. Follow M’s two arrows to C and B. The edits touch different files, so M keeps both Home and green. Feature stays at B.'
          : 'B’s files differ from A’s, but B’s parent arrow leads back to A. git merge feature moves main from A to B without a new commit, which Git calls a fast-forward and does by default, and colour.txt turns green. A merge needs a new commit when each branch has a commit the other lacks; here A is already reachable from B.',
        state: shown(merged),
        // Whether the other history's merge writes a commit, from the model.
        predict: predictMerge(other),
        draw: drawMerge,
      },
      {
        id: 'countercase',
        title: advanced ? 'Without C, main just moves to B' : 'With C on main, the merge needs M',
        line: advanced ? 'A is in B’s history, so moving main to B loses nothing.' : 'M has parents C and B, so main keeps both edits.',
        caption: advanced
          ? 'Here main started at A. Both labels point to B after the merge. B’s arrow leads back to A, so Git could move main to B without a new commit. This is a fast-forward. Git fast-forwards by default; the option --no-ff would make a merge commit here anyway, by choice, though no edit would be lost without one.'
          : 'Here main made C, adding Home. B does not contain C, so moving main to B would drop that edit from main’s history. git merge feature creates M with parents C and B, keeping green and Home. --no-ff can request a commit even when a fast-forward could keep both histories.',
        predict: { ...predictMerge(empty), reveal: 'empty', prompt: 'Suppose main makes an empty commit C after A. What does git merge feature do by default?' },
        state: shown(other),
        draw: drawMerge,
      },
      {
        id: 'files',
        title: 'Two checkouts after merging',
        line: 'Can the files tell you which merge needed a commit?',
        caption: 'One checkout came from a fast-forward. The other began with an empty commit on main. Look for evidence of that commit in the files. What would you need to know about B’s parents to decide?',
        state: { files: [currentFiles(linear), currentFiles(empty)] },
        draw: (st: { files: ReturnType<typeof currentFiles>[] }, s: DrawContext) =>
          table(s, ['Checkout', 'colour.txt', 'title.txt'], st.files.map((files, i) => ({
            key: String(i), cells: [i + 1, files.colour, files.title ?? 'absent'],
          })), { key: 'checkout-files', columns: { left: -7, right: 7 }, at: [0, 1.5], gap: 1.5, size: 0.7 }),
        predict: { options: ['The first', 'The second', 'Cannot tell from files'], answer: 'Cannot tell from files' },
      },
      {
        id: 'empty',
        title: 'Even an empty C makes Git create M here',
        line: 'Follow the arrows from B. Can you reach C?',
        caption: 'Files alone cannot decide it. Look at the files below M. You get green and no title.txt, just as when main moved straight to B. What changed? C has A’s files but its own identity. Follow B’s arrow back to A and you miss C. M keeps C and B as parents, preserving both histories even when the checked-out files are identical.',
        state: { frame: empty, files: currentFiles(empty) },
        draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'M and B have identical files.'),
      },
    ];
    await stage(this, { style: 'github-light', headingSize: 0.6 }).steps(lessons);
  }
}
