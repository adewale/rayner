import { table } from '../../../explain/drawing.ts';

import { setting, explain } from '../../../explain/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { gitStory, currentFiles, history, moveMainToFeature, unreachable } from './model.ts';
import type { GitFrame } from './model.ts';
import { picture } from './picture.ts';

export default explain({
  meta: {
    sources: [
      'https://git-scm.com/docs/git-merge/2.52.0',
      'https://git-scm.com/docs/git-branch/2.52.0',
      'https://learngitbranching.js.org/',
    ],
  },
  settings: [
    setting('history', 'Main history', [
      ['diverged', 'Main makes its own commit'],
      ['linear', 'Main stays at the shared commit'],
    ]),
  ],
  style: 'github-light', headingSize: 0.6,
  narrative(say, options) {
    const frames = gitStory(options.history === 'diverged'),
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
      'Your site’s colour lives in colour.txt. The main and feature branches start at commit A, where the file says blue. Your teammate changes it to green on feature and makes commit B.';
    say('question', {
      title: 'A one-line change on a branch',
      line: advanced
        ? 'Predict: if the main label moved to B, which edit would main lose?'
        : 'Predict: if the main label moved to B, would main lose anything?',
      caption: `${intro} ${advanced ? 'Meanwhile you add title.txt on main, with the word Home. That commit is C.' : 'You make no changes on main. It still points at A.'}\n\nYou check out main and run git merge feature. Sometimes Git simply moves main to B. Sometimes it writes another commit. Why would bringing in the same green edit take different work?`,
      example: shown(before),
      // Compare checkouts to answer the question about lost edits.
      predict: advanced
        ? { options: ['Nothing', 'The green edit', 'The Home edit'], answer: was.title && !now.title ? 'The Home edit' : was.colour === 'green' && now.colour !== 'green' ? 'The green edit' : 'Nothing' }
        : { options: ['Yes, an edit', 'No, nothing'], answer: lost.length ? 'Yes, an edit' : 'No, nothing' },
      draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'Arrows point from a commit to its parent.'),
    });
    if (advanced) say('lost', {
      title: 'Where did Home go?',
      line: `B’s history is ${history(moved, 'B').join(', then ')}; C is not in it.`,
      caption: 'Imagine moving main straight to B. A branch name points to one commit. The files you check out come from that commit’s snapshot. B has green in colour.txt and no title.txt.\n\nCould you at least find the title in the history of main? Start at B and follow its parent link. You reach A, then stop. Git still stores C, but neither branch leads to it anymore.',
      example: { ...shown(moved), lost },
      draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'C is outside both branch histories.'),
    });
    say('merge', {
      title: advanced ? 'A commit with two parents' : 'One step back from B',
      line: `Predict: ${advanced ? 'without C' : 'with C on main'}, would Git move main to B or create M?`,
      caption: advanced
        ? 'Git has to keep both histories. Here the edits touch different files, so Git can put green and Home together in one snapshot without asking you to resolve a conflict. It writes a new commit M with two parents, C and B.\n\nNow main points at M. Follow one parent to find your title and the other to find the colour change. The feature branch still points at B.'
        : 'Each branch name points to one commit. Each commit records a snapshot of the files and links to its parents. Follow B’s parent link and you reach A, the current tip of main.\n\nMoving main to B keeps every commit main could already reach. Now both names point at B and colour.txt says green. Git calls that move a fast-forward. The --no-ff option can request a commit anyway.',
      example: shown(merged),
      // Whether the other history's merge writes a commit, from the model.
      predict: predictMerge(other),
      draw: drawMerge,
    });
    say('countercase', {
      title: advanced ? 'Suppose you never added the title' : 'Suppose you also added a title',
      line: advanced ? 'A is in B’s history, so moving main to B loses nothing.' : 'M has parents C and B, so main keeps both edits.',
      caption: advanced
        ? 'This time main stays at A while feature moves to B. Follow B back one step and you reach A. Moving main to B now preserves its entire history. Git calls that a fast-forward. The default policy makes no new commit, though --no-ff can request one.'
        : 'This time you commit title.txt with the word Home on main. Call that commit C. Its parent is A. Walking backwards from B, you reach A and stop. You miss C entirely.\n\nMoving main to B would lose Home from the checkout and C from the branch’s history. Git combines the two edits in a new commit M with parents C and B. Main moves to M.',
      predict: { ...predictMerge(empty), reveal: 'empty', prompt: 'Suppose main makes an empty commit C after A. What does git merge feature do by default?' },
      example: shown(other),
      draw: drawMerge,
    });
    say('files', {
      title: 'Two identical checkouts',
      line: 'Can the files tell you which merge needed a commit?',
      caption: 'So far you could explain the extra commit by pointing to title.txt. Git had to put the two edits together.\n\nTry a stranger experiment. Make two copies of the repository with main at A. Leave the first alone. In the second, make an empty commit C on main. Merge feature into main in each copy. Both checkouts end up with green in colour.txt and no title.txt. Can the files tell you which merge made a commit?',
      example: { files: [currentFiles(linear), currentFiles(empty)] },
      draw: (st: { files: ReturnType<typeof currentFiles>[] }, s: DrawContext) =>
        table(s, ['Checkout', 'colour.txt', 'title.txt'], st.files.map((files, i) => ({
          key: String(i), cells: [i + 1, files.colour, files.title ?? 'absent'],
        })), { key: 'checkout-files', columns: { left: -7, right: 7 }, at: [0, 1.5], gap: 1.5, size: 0.7 }),
      predict: { options: ['The first', 'The second', 'Cannot tell from files'], answer: 'Cannot tell from files' },
    });
    const fork = gitStory(true, null).at(-2)!;
    const canAdvance = history(fork, fork.feature!).includes(fork.main);
    say('ancestry', {
      title: 'What an empty commit changes',
      line: 'Starting at B, can you reach C by following parent arrows?',
      caption: 'Before the second merge, C has exactly the files of A. But C is a separate commit with its own parent link to A. Trace the history from B. Do you ever reach C?',
      example: shown(fork),
      draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'Trace the parents of B.'),
      predict: { options: ['Yes', 'No'], answer: canAdvance ? 'Yes' : 'No' },
    });
    say('policy', {
      title: 'Two children of A',
      line: 'What does git merge --ff-only feature do here?',
      caption: 'B and C both lead back to A. Neither leads to the other. Moving main straight to B would still drop C from main’s history, even though C changed no files.\n\nNow add a condition to your command. Running git merge --ff-only feature tells Git to refuse the merge if it would have to make a commit.',
      example: shown(fork),
      draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'main is still at C.'),
      predict: { options: ['Move main to B', 'Create M', 'Refuse and stay at C'], answer: canAdvance ? 'Move main to B' : 'Refuse and stay at C' },
    });
    say('empty', {
      title: 'The same history, two policies',
      line: 'B leads back to A and misses C.',
      caption: 'With --ff-only Git refuses. Main stays at C. Under the default policy Git creates M. Its files match B’s exactly. Its parents preserve both histories.\n\nIf main already reaches feature, you’re up to date. If feature reaches main, you can fast-forward. A merge needs a new commit when each branch has a commit the other lacks.',
      example: { frame: empty, files: currentFiles(empty) },
      draw: (st: Shown, s: DrawContext) => picture(s, st.frame, 'Same files as B. Two paths back to A.'),
    });
  },
});
