import { join } from 'node:path';
import { ROOT } from './roots.ts';
import { packageImports as toPackageImports } from './entry-points.ts';

/**
 * `rayner init` writes the explainer docs/TUTORIAL.md builds from a blank folder: a rule as a function, its
 * test against JavaScript's own calendar, three steps of labelled values and one setting.
 */
export const STARTER = join(ROOT, 'scenes/tutorial/leap-year');
export const STARTER_FILES = ['script.md', 'scene.ts', 'model.ts', 'model.test.ts'] as const;

/**
 * `rayner init --machine` writes a machine explainer (docs/MACHINES.md): its intent script, a model whose
 * `next` refuses events with reasons, the model's test, a scene whose view (picture.ts) draws the state
 * and whose last step is live, and the review's subjects. It passes `rayner check` and `rayner review` as written.
 */
export const MACHINE_STARTER = join(ROOT, 'scenes/tutorial/door');
export const MACHINE_STARTER_FILES = ['script.md', 'scene.ts', 'picture.ts', 'model.ts', 'model.test.ts', 'scene.review.json'] as const;

/**
 * `rayner init --diagram` writes an explainer whose picture is a Mermaid state diagram: a circuit
 * breaker, with the diagram declared in `explain({ diagrams })` and its marked state drawn from the
 * model. Its captured diagram (scene.snapshots/) comes with it, so it passes `rayner check` and
 * `rayner review` as written, without the diagram add-on; changing the diagram's source needs the add-on.
 */
export const DIAGRAM_STARTER = join(ROOT, 'scenes/tutorial/breaker');
export const DIAGRAM_STARTER_FILES = ['script.md', 'scene.ts', 'model.ts', 'model.test.ts'] as const;
/** The diagram starter's captured diagrams, copied as they are. */
export const DIAGRAM_STARTER_SNAPSHOTS = 'scene.snapshots';

/** A starter file as an author's project holds it: the repository's engine imports become the package's. */
export const packageImports = (source: string): string => toPackageImports(source);

/**
 * `rayner init --blank` writes the start of an explainer of the author's own: a script whose intent
 * header says on each line what to write, a model stub, a model test whose oracle test fails until it
 * compares the model with something real, and a scene that draws one step from the model's state.
 * Every part still to write says TODO:, and `rayner check` fails with a to-do list until none does
 * (tools/lib/explain-evidence.ts, placeholderTodo). `question`, when given, is the script's `#` heading.
 */
export const BLANK_FILES = ['script.md', 'model.ts', 'model.test.ts', 'scene.ts'] as const;
export function blankStarter(question?: string): Record<(typeof BLANK_FILES)[number], string> {
  if (question !== undefined && (!question.trim() || /[\r\n]/.test(question)))
    throw new TypeError('--question takes the reader\'s question as one line of text, such as --question "Why does [10, 9, 1].sort() give [1, 10, 9]?"');
  return {
    'script.md': `# ${question?.trim() ?? 'TODO: the reader\'s question, as they would ask it; it is the page\'s title'}

- **Reader:** TODO: who is following the story and what they already know.
- **Answer:** TODO: the sentence the reader should remember. Include it in the step that reveals the answer.
- **Checked against:** TODO: the real system the model is compared with, and where: \`model.test.ts\`.
- **Grounding:** TODO: live, recorded, read or none, then a colon and the system with its version (recorded: Postgres 18.6, run on 2026-10-25).
- **Leaves out:** TODO: what the explainer does not cover, so its last step can say where the claim stops.
`,
    'model.ts': `export const start = () => ({ count: 0 });
`,
    'model.test.ts': `import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from './model.ts';

// Compare the same state the picture shows with an independent result.
test('the model agrees with the real system', () => {
  const expected = assert.fail('TODO: replace this placeholder with the expected state from an independent source: a live reference implementation, published test vectors or a recorded run');
  assert.deepEqual(model.start(), expected);
});
`,
    'scene.ts': `import { explain } from 'rayner/explain';
import { start } from './model.ts';

export default explain({
  narrative(say) {
    say('start', {
      example: start(),
      title: 'TODO: what this picture shows',
      caption: 'TODO: explain what changed and why.',
    });
  },
});
`,
  };
}
