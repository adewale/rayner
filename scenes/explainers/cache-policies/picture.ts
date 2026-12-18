import { Group, keyed } from '../../../src/index.ts';
import { label, tile } from '../../../explain/drawing.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { initial, request, SLOTS, type Cache, type Comparison, type Policy } from './model.ts';

export function drawCache(s: DrawContext, policy: Policy, state: Cache): Group {
  const x = policy === 'lru' ? -3.6 : 3.6, g = new Group();
  const say = (text: string, y: number, size = 0.64, suffix = text) => g.add(keyed(label(s, text, { at: [x, y], size }), `${policy}:${suffix}`));
  say(policy.toUpperCase(), 2.65, 0.75);
  const revealed = state.hits + state.misses > SLOTS;
  const victim = policy === 'lru' ? SLOTS - 1 : 0;
  say(!revealed ? 'Newest → oldest' : policy === 'lru' ? 'Newest → drop oldest' : 'Drop newest → oldest', 1.88, 0.58, 'direction');
  for (let i = 0; i < SLOTS; i++) g.add(tile(s, state.order[i] ?? '–', { at: [x + (i - (SLOTS - 1) / 2) * 1.65, 0.86], width: 1.4, height: 1.15, size: 0.85, active: revealed && i === victim, key: `${policy}:slot:${i}` }));
  say(`Hits ${state.hits} · misses ${state.misses}`, -0.1, 0.60, 'counts');
  say(`Evicted: ${state.evicted ?? 'none'}`, -0.82, 0.56, 'evicted');
  say(state.hit === null ? 'Empty cache' : state.hit ? 'Last request: hit' : 'Last request: miss', -1.54, 0.56, 'outcome');
  return g;
}

export function drawRequests(s: DrawContext, state: Comparison): Group {
  const g = new Group();
  // Replay only the visible prefix. A future reuse is unknown until the reader requests it.
  let prefix = initial();
  const cell = (value: string, x: number, y: number, key: string, size = 0.56) =>
    keyed(label(s, value, { at: [x, y], size }), key);
  const requests = new Group(cell('Requests:', -6.1, -2.32, 'requests:label', 0.60));
  g.add(keyed(requests, 'cache:requests'), cell('LRU drops', -6.1, -3.06, 'lru:drops'), cell('MRU drops', -6.1, -3.8, 'mru:drops'));
  // The three initial fills need little space. The remaining columns
  // have to accommodate a victim and even a two-digit reuse position.
  const columns = state.history.map((key, i) => {
    prefix = request(prefix, key);
    const heading = cell(key, 0, -2.32, `request:${i}`, 0.60);
    requests.add(heading);
    const column = [heading];
    for (const policy of ['lru', 'mru'] as const) {
      const { hit, evicted } = prefix[policy];
      const next = evicted ? state.history.indexOf(evicted, i + 1) : -1;
      const result = hit ? 'hit' : evicted ? evicted + (next < 0 ? '' : `→${next + 1}`) : '–';
      const item = cell(result, 0, policy === 'lru' ? -3.06 : -3.8, `${policy}:drop:${i}`);
      g.add(item);
      column.push(item);
    }
    return { column, width: Math.max(...column.map(c => c.width())) };
  });
  const width = columns.reduce((sum, col) => sum + col.width, 0);
  const gap = Math.max(0.1, Math.min(0.56, (11.8 - width) / Math.max(1, columns.length - 1)));
  const scale = Math.min(1, (11.8 - gap * (columns.length - 1)) / Math.max(1, width));
  let x = -4.32;
  for (const { column, width } of columns) {
    for (const item of column) {
      if (scale < 1) item.setWidth(item.width() * scale, true);
      item.shift([x + width * scale / 2, 0]);
    }
    x += width * scale + gap;
  }
  return g;
}
