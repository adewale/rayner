import { page } from '../page.ts'
import { run, type Policy } from '../../../scenes/tutorial/lru-mru/model.ts'
// Evidence: lru-mru/model.test.ts checks evictions against the four-slot worked examples and tests the two continuations.
const trace=(policy:Policy,tail:string)=>{
  const steps=run(policy,3,[...'ABCD'+tail])
  return `<tr><th>${policy.toUpperCase()}</th>${steps.slice(4).map(r=>`<td>${r.hit?'<b>hit</b>':'−'+r.evicted}<br><code>${r.cache.join('')}</code></td>`).join('')}<td>${steps.filter(r=>r.hit).length}</td></tr>`
}
const compare=(tail:string)=>`<figure><table><tr><th>Ask</th>${[...tail].map(k=>`<th>${k}</th>`).join('')}<th>Hits</th></tr>${trace('lru',tail)}${trace('mru',tail)}</table><figcaption>−A means a miss kicked out A. The letters underneath give the cache after each request, newest first.</figcaption></figure>`
export default page("What is the difference between LRU and MRU?",`
<style>figure{padding:.6em}td,th{font-size:clamp(12px,3.3vw,17px);padding:.3em .15em}</style>
<p>A cache has three slots. Ask for A, B, C in order and all three fit. Ask for D and someone has to go. <strong>LRU</strong> evicts A, the least recently used item. <strong>MRU</strong> evicts C, the most recently used one.</p>
<figure>After D, newest first<br>LRU &nbsp; <code>D C B</code> &nbsp; lost A<br>MRU &nbsp; <code>D B A</code> &nbsp; lost C</figure>
<p>Which loss hurts? Keep those starting states and change only the next four requests. A hit means we already have the item. On a miss, we have to fetch it.</p>
<h2>Read the same file again</h2>
${compare('ABCD')}
<p>LRU just lost A. Fetching A displaces B, exactly what the scan needs next. Every eviction repeats that mistake. MRU kept A and B, and fetching C evicts B, which the scan has already passed. D survives.</p>
<h2>Revisit just the last two items</h2>
${compare('CDCD')}
<p>LRU kept both C and D. MRU kept D, but the moment C comes back it drops D. Then the request for D displaces C. The newest item is now the one we need next.</p>
<aside><b>Choose for the access pattern.</b> A repeated scan larger than the cache can reward MRU. A small group of frequently revisited items favors LRU. Recency updates on hits too. Touch B again just before the first D and MRU would evict ${run('mru',3,[...'ABCBD'])[4]!.evicted}.</aside>`)
