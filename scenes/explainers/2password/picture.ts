import { Group } from '../../../src/index.ts';
import type { run } from './model.ts';
import { flow, label } from '../../../explain/drawing.ts';
import type { DrawContext } from '../../../explain/drawing.ts';


/** Desktop approvals authenticate op, as the scene's run step assumes. */
export function frames(answer: string, launched: ReturnType<typeof run>) {
  const ref = launched.opEnv.API_KEY!, value = launched.childEnv.API_KEY!;
  const keyRequest = { needs: 'API_KEY', agentHasValue: false };
  const firstPicture = {
    kind: 'short' as const, id: 'ask',
    title: 'Yesterday’s command still works after a key change',
    line: 'Predict: you rotate the key. What changes on the next launch?',
    predict: {
      options: ['The request', 'The app’s value', 'Both'],
      answer: 'The app’s value',
    },
    caption: `Yesterday an agent started your app. Today you replace the app’s API key in 1Password and revoke the old one. The agent repeats yesterday’s command, letter for letter. The app connects.\n\nIf the command contained yesterday’s key, that should have failed. What did the agent actually pass to the app?`,
    example: keyRequest,
    draw: (st: typeof keyRequest, s: DrawContext) =>
      new Group(
        flow(s, ['Agent', '?', 'Application'], { key: 'reader-flow' }),
        // As large as the tiles' names and no wider than the tiles, so a phone opens on all of it.
        label(s, `needs ${st.needs}`, { at: [4.8, -0.3], size: 0.62 }),
        ...(st.agentHasValue ? [] : [label(s, 'wrapper hides', { at: [-4.8, -0.3], color: s.look.bad, size: 0.62 }), label(s, 'the value', { at: [-4.8, -1.15], color: s.look.bad, size: 0.62 })]),
      ),
  };
  const childProcess = { ref, value, agentHasValue: false, childHasValue: !!value };
  const secondPicture = {
    kind: 'short' as const, id: 'reader-boundary',
    title: 'At launch, only the app gets a different value',
    line: `Switch the Fictional key setting. The reference stays the same.`,
    caption: `The command carries an address, ${ref}. “Personal” names the vault, “Cloud API” the item and “credential” the field. The 1Password command line tool, op, looks up that address each time it launches the app.\n\n${answer}. You can replace what’s in the field without changing its address. How did the agent get that address in the first place?`,
    example: childProcess,
    draw: (st: typeof childProcess, s: DrawContext) =>
      new Group(
        flow(s, ['Agent', 'op CLI', 'Application'], { key: 'reader-flow' }),
        label(s, 'op:// reference', { at: [-2.6, 2.25], color: s.look.emphasis, size: 0.65 }),
        ...(st.childHasValue ? [label(s, 'secret value', { at: [2.6, 2.25], color: s.look.emphasis, size: 0.65 })] : []),
        label(s, st.ref, { at: [0, -1.6], size: 0.62 }),
        label(s, `App gets ${st.value}`, { at: [0, -2.6], size: 0.62, color: s.look.emphasis }),
      ),
  };
  return [firstPicture, secondPicture] as const;
}
