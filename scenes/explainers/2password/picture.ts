import { Group } from '../../../src/index.ts';
import type { run } from './model.ts';
import { flow, label } from '../../../explain/drawing.ts';
import type { DrawContext } from '../../../explain/index.ts';


/** Desktop approvals authenticate op, as the scene's run step assumes. */
export function frames(answer: string, launched: ReturnType<typeof run>) {
  const ref = launched.opEnv.API_KEY!, value = launched.childEnv.API_KEY!;
  const keyRequest = { needs: 'API_KEY', agentHasValue: false };
  const firstPicture = {
    kind: 'short' as const, id: 'ask',
    title: 'An agent must start an app without reading its key',
    line: 'Predict: you rotate the key. What changes on the next launch?',
    predict: {
      options: ['The request', 'The app’s value', 'Both'],
      answer: 'The app’s value',
    },
    caption:
      'Paste an API key into chat and it stays in the conversation. Instead the agent sends a name. If you replace the value under that name, what changes next time?',
    example: keyRequest,
    draw: (st: typeof keyRequest, s: DrawContext) =>
      new Group(
        flow(s, ['Agent', '?', 'Application'], { key: 'reader-flow' }),
        // As large as the tiles' names and no wider than the tiles, so a phone opens on all of it.
        label(s, `needs ${st.needs}`, { at: [4.8, -0.3], size: 0.62 }),
        ...(st.agentHasValue ? [] : [label(s, 'must not read', { at: [-4.8, -0.3], color: s.look.bad, size: 0.62 }), label(s, 'the value', { at: [-4.8, -1.15], color: s.look.bad, size: 0.62 })]),
      ),
  };
  const childProcess = { ref, value, agentHasValue: false, childHasValue: !!value };
  const secondPicture = {
    kind: 'short' as const, id: 'reader-boundary',
    title: 'Answer: only the app gets a different value',
    line: `Switch the fictional key. The reference stays the same.`,
    caption: `${answer}. Switch the fictional key and launch again. Follow the same reference from the agent to op. Each time, op looks up the current value in the vault. The app receives that value, so you still need to trust the app.`,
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
