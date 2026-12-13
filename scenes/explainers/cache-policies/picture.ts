import { Group, keyed } from '../../../src/index.ts';
import { label, tile } from '../../../explain/drawing.ts';
import type { DrawContext } from '../../../explain/index.ts';
import { SLOTS, type Cache, type Comparison, type Policy } from './model.ts';

export function drawCache(s: DrawContext, policy: Policy, state: Cache): Group {
  const x = policy === 'lru' ? -3.6 : 3.6, g = new Group();
  const say = (text: string, y: number, size = 0.64, suffix = text) => g.add(keyed(label(s, text, { at: [x, y], size }), `${policy}:${suffix}`));
  say(policy.toUpperCase(), 2.35, 0.85);
  say('Newest → oldest', 1.45);
  for (let i = 0; i < SLOTS; i++) g.add(tile(s, state.order[i] ?? '–', { at: [x + (i - (SLOTS - 1) / 2) * 1.65, 0.35], width: 1.4, height: 1.15, size: 0.85, key: `${policy}:slot:${i}` }));
  say(`Hits ${state.hits} · misses ${state.misses}`, -0.8, 0.64, 'counts');
  say(`Evicted: ${state.evicted ?? 'none'}`, -1.65, 0.64, 'evicted');
  say(state.hit === null ? 'Empty cache' : state.hit ? 'Last request: hit' : 'Last request: miss', -2.45, 0.64, 'outcome');
  return g;
}

export function drawRequests(s: DrawContext, state: Comparison): Group {
  return new Group(keyed(label(s, `Requests: ${state.history.join(' ') || 'none'}`, { at: [0, -3.55], size: 0.62, color: s.look.soft }), 'cache:requests'));
}
