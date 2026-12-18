import { run } from '../../../scenes/tutorial/lru-mru/model.ts';

// The same requests and the same three slots, observed through two policies.
export function contents({ requests }: { requests: string }) {
  const cache = (policy: 'lru' | 'mru') => run(policy, 3, [...requests]).at(-1)?.cache.join(' ') ?? 'empty';
  return { Requests: [...requests].join(' ') || 'none', LRU: cache('lru'), MRU: cache('mru') };
}
