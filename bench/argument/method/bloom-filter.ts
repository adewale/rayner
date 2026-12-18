import { page } from '../page.ts'
import { rowStart, check, take, clearBits, bloomStory, type Row } from '../../../scenes/explainers/bloom-filter/model.ts'

// Evidence: bloom-filter/model.test.ts uses fixtures/fnv.json for locations. Sample counts are model measurements.
const small = rowStart(16), large = rowStart(32)
function probes(row: Row, word: string) {
  const q = check(row, word).check!
  return `<tr><th>${row.size} bits</th>${q.locations.map(i =>
    `<td>${i}<br>${row.owners[i]!.join(' + ') || '<b>0</b>'}</td>`).join('')}<td>${q.maybe ? 'Maybe' : 'No'}</td></tr>`
}
const lost = check(clearBits(small,'dog'),'cat').check!

export default page('Why does a Bloom filter answer “maybe”?',`
<p>A Bloom filter knows which bits are set. It forgets <strong>who set them</strong>. Someone registering a username can get a “maybe taken” even when the name is free.</p>
<p>Start with all zeros. Hash each name three ways to get three positions. Register <code>cat</code>, turning its positions to 1. Do the same for <code>dog</code>. Now test <code>wolf</code> with the same hashes.</p>
<figure><table><tr><th>Row</th><th colspan="3">Wolf’s three positions</th><th>Taken?</th></tr>
${probes(small,'wolf')}${probes(large,'wolf')}</table>
<figcaption>A name under a position shows who set it to 1. A zero means nobody did. These labels come from replaying the inserts. The filter itself stores only bits.</figcaption></figure>
<p>The small row gives wolf a false positive. Every position is already set by cat or dog. Check the real database before rejecting the name. Rebuild with twice the space and position 23 is clear, ruling wolf out without a read.</p>
<p><b>Why is one zero conclusive?</b> Inserting wolf would have set every one of those bits, and later insertions can only turn bits on. This guarantee assumes all taken names were inserted and nothing clears bits.</p>
<details><summary>Now take eel in the 32-bit row. Does wolf pass?</summary>
<p>Yes. Eel covers the missing bit. Owl still finds zeros.</p>
<table><tr><th>Query</th><th colspan="3">Positions and owners</th><th>Taken?</th></tr>
${['wolf','owl'].map(w => probes(take(large,'eel'),w).replace('32 bits',w)).join('')}</table></details>
<details><summary>Can we clear dog’s bits if dog leaves?</summary>
<p>In the small row dog shares bit 1 with cat. Clearing it makes the filter answer “${lost.maybe ? 'maybe' : 'no'}” for cat while cat is still taken. That would break the guarantee.</p></details>
<p>For these hashes and 10,000 test names with only cat and dog registered, growing the row cut false positives from ${bloomStory(16).sampleFalsePositives} to ${bloomStory(32).sampleFalsePositives}. Your names and hashes will give different rates.</p>
`)
