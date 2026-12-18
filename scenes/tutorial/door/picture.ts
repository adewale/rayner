import { Rectangle, Text } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { isRefusal } from '../../../explain/model.ts';
import { doorNext, doorStart, type DoorState } from './model.ts';

/** The door as the state says: its frame, its panel (shut, or swung open at the hinge), the bolt when locked, and the word. */
export function drawDoor(st: DoorState, { look: { ink, paper, soft, emphasis } }: DrawContext) {
  const shut = st.door !== 'open';
  const frame = new Rectangle({ width: 2.6, height: 4, stroke: ink, strokeWidth: 0.06, fill: paper }).moveTo([0, 0.1]);
  const panel = new Rectangle({ width: shut ? 2.3 : 0.5, height: shut ? 3.7 : 3.9, stroke: ink, strokeWidth: 0.04, fill: soft, fillOpacity: 0.35 })
    .moveTo([shut ? 0 : -1.1, 0.1]);
  const word = new Text(st.door, { fontSize: 0.6, color: st.door === 'locked' ? emphasis : ink }).moveTo([0, -2.55]);
  return {
    'door:frame': frame,
    'door:panel': panel,
    'door:word': word,
    ...(st.door === 'locked' && {
      'door:bolt': new Rectangle({ width: 0.7, height: 0.32, stroke: 'none', fill: emphasis }).moveTo([0.95, 0.1]),
    }),
  };
}

// Keep the two pushes beside the actual panel. A refusal leaves the door in its starting state.
export function pushComparison(state: DoorState, ctx: DrawContext) {
  function push(before: DoorState, x: number, key: string) {
    const after = doorNext(before, 'open');
    const result = drawDoor(isRefusal(after) ? before : after, ctx);
    const label = new Text(`Push ${before.door} door`, { fontSize: 0.56, color: ctx.look.ink });
    const outcome = new Text(isRefusal(after) ? 'Refused' : 'Accepted', { fontSize: 0.6, color: ctx.look.ink });
    return {
      ...Object.fromEntries(Object.entries(result).map(([part, shape]) => [key + part, shape.shift([x, 0])])),
      [key + 'push']: label.moveTo([x, 2.53]),
      [key + 'outcome']: outcome.moveTo([x, -3.35]),
    };
  }
  return {
    ...push(doorStart(), -4.95, 'first:'),
    ...push(state, 4.95, 'second:'),
    'door:action': new Text('Turn key', { fontSize: 0.56, color: ctx.look.ink }).moveTo([0, 2.53]),
  };
}
