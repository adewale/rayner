// Evidence: model.test.ts checks REQUESTS.loop and REQUESTS.reuse against worked counts and independent Map policies.
import { page } from '../page.ts';
import { run, REQUESTS, KEYS, request, type Key } from '../../../scenes/explainers/cache-policies/model.ts';
const first = run(KEYS);
function trace(keys: Key[]) {
  let state = first;
  const rows = keys.slice(4).map(k => {
    state = request(state, k);
    return `<tr><th>${k}</th>${[state.lru,state.mru].map(c=>`<td>${c.order.join(' ')} · ${c.hit ? '<b>hit</b>' : 'miss'}</td>`).join('')}</tr>`;
  });
  return `<table><tr><th>Ask</th><th>LRU</th><th>MRU</th></tr>${rows.join('')}<tr><th>Hits</th><td>${state.lru.hits}</td><td>${state.mru.hits}</td></tr></table>`;
}
export default page("Can the same requests make LRU and MRU choose different winners?", `
<p>Fill three empty slots with A, B and C. Now ask for D. Both caches miss, but they throw out different things. <b>The very next request can reward either choice.</b></p>
<figure><table><tr><th>Policy</th><th>Evict</th><th>Newest → oldest</th></tr>
${[first.lru,first.mru].map((c,i)=>`<tr><th>${i?'MRU':'LRU'}</th><td>${c.evicted}</td><td>${c.order.join(' ')}</td></tr>`).join('')}</table>
<figcaption>LRU removes the least recently used item. MRU removes the most recently used one. A hit moves that item to the front, and a miss inserts the requested item there.</figcaption></figure>
<p>Ask for A and only MRU hits. Ask instead for C and only LRU hits. B and D are ties. Now see how a single choice can set up a whole run.</p>
<h2>Scan the same four items again</h2>
${trace(REQUESTS.loop)}
<p>LRU evicts B to load A, then C to load B. Each victim is about to be needed. MRU still holds A and B. When C misses, MRU evicts B and retains D for the last hit.</p>
<h2>Reset after D and alternate C and D</h2>
${trace(REQUESTS.reuse)}
<p>LRU already has both. MRU keeps throwing out whichever one just came in, right before we ask for it again.</p>
<aside>Both policies faced the same requests in each experiment. The winner changed because the pattern of future reuse changed.</aside>
`, 'en');
