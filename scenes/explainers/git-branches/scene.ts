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
    const advanced = settingsOf(this, GitBranches).history === 'diverged',
      frames = gitStory(advanced),
      before = frames.at(-2)!,
      merged = frames.at(-1)!,
      moved = moveMainToFeature(before),
      lost = unreachable(moved),
      other = gitStory(!advanced).at(-1)!,
      empty = gitStory(true, null).at(-1)!;
    const shown = (frame: GitFrame, extra: Record<string, unknown> = {}) => ({
      frame,
      files: currentFiles(frame),
      advanced,
      ...extra,
    });
    /** A step's picture: its frame, and words under it. */
    type Shown = { frame: GitFrame; advanced: boolean };
    // After the merge: M with two parents when main had moved on, else main moved to B.
    const mergeNote = (st: Shown) => (st.advanced ? 'M records parents C and B.' : 'main moves to existing commit B.');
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
        // What the moved label would lose, from the model: the commits neither branch reaches any more.
        predict: advanced
          ? { options: ['Nothing', 'The green edit', 'The Home edit'], answer: lost.some((id) => moved.commits.find((c) => c.id === id)!.title) ? 'The Home edit' : lost.length ? 'The green edit' : 'Nothing' }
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
              state: shown(moved, { lost }),
              draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'C is outside both branch histories.'),
            },
          ]
        : []),
      {
        id: 'merge',
        title: advanced ? 'So git merge writes M, a commit with two parents' : 'Answer: nothing. git merge just moves main to B',
        line: `Predict: ${advanced ? 'without C' : 'with C on main'}, would Git move main to B or create M?`,
        caption: advanced
          ? 'git merge feature creates M with parents C and B and moves main to it. M’s files have both edits, green and Home, because the two edits touch different files. Feature stays at B, and C stays in main’s history.'
          : 'Main’s commit, A, is B’s parent, so B already holds everything main had. git merge feature moves main from A to B without a new commit, which Git calls a fast-forward and does by default, and colour.txt turns green. A merge needs a new commit when each branch has a commit the other lacks; here A is already reachable from B.',
        state: shown(merged),
        // Whether the other history's merge writes a commit, from the model.
        predict: predictMerge(other),
        draw: (st: Shown, s: DrawContext) => picture(s, st.frame, mergeNote(st)),
      },
      {
        id: 'countercase',
        title: advanced ? 'Without C, main just moves to B' : 'With C on main, the merge needs M',
        line: advanced ? 'A is in B’s history, so moving main to B loses nothing.' : 'M has parents C and B, so main keeps both edits.',
        caption: advanced
          ? 'Here main still points at A, B’s parent. git merge feature moves main to B without a new commit, which Git calls a fast-forward, and colour.txt turns green. Git fast-forwards by default; the option --no-ff would make a merge commit here anyway, by choice, though no edit would be lost without one.'
          : 'Here main made C, adding Home. B does not contain C, so moving main to B would drop that edit from main’s history. git merge feature creates M with parents C and B, keeping green and Home. --no-ff can request a commit even when a fast-forward could keep both histories.',
        predict: { ...predictMerge(empty), prompt: 'Suppose main makes an empty commit C after A. What does git merge feature do by default?' },
        state: { frame: other, files: currentFiles(other), advanced: !advanced },
        draw: (st: Shown, s: DrawContext) => picture(s, st.frame, mergeNote(st)),
      },
      {
        id: 'empty',
        title: 'Even an empty C makes Git create M here',
        line: 'Follow the arrows from B. Can you reach C?',
        caption: 'An empty commit C has exactly the files of its parent A. Before merging, main still has blue and feature has green, just as in the fast-forward case. But B cannot reach C. Git creates M with parents C and B to keep both histories. Compare the files below with the fast-forward result. They match exactly.',
        state: { frame: empty, files: currentFiles(empty) },
        draw: (st: { frame: GitFrame }, s: DrawContext) => picture(s, st.frame, 'M and B have identical files.'),
      },
    ];
    await stage(this, { style: 'github-light', headingSize: 0.6 }).steps(lessons);
  }
}
