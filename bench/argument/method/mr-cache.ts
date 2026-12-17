import { page } from '../page.ts'
import { AFTER_CODE,readCount } from '../../../scenes/explainers/mr-cache/code.ts'
// Evidence: mr-cache/model.test.ts runs code.ts against local KV/D1 stand-ins for Ada, null and the uncached query. No standalone model.ts.
const hit=readCount('hit'),miss=readCount('miss')
const totals=(hits:number)=>hits*hit+(10-hits)*miss
export default page("What does a cache hit save?",`<p>A hit saves <strong>one database read</strong>. Every lookup still reads the key-value store (KV). A miss runs the original query against the database (D1) and writes the result back to KV.</p>
<figure><table><tr><th>Lookup</th><th>Operations in order</th><th>D1 reads</th></tr>
<tr><th>Before</th><td>Read D1</td><td>1</td></tr>
<tr><th>Miss</th><td>Read KV → read D1 → write KV</td><td>${miss}</td></tr>
<tr><th>Hit</th><td>Read KV</td><td>${hit}</td></tr></table>
<figcaption>Ask for Ada twice, starting empty. The first request fills <code>user:7</code>. If the saved row is visible and fresh, the second returns it. Together they cost ${miss+hit} database read, two KV reads and one KV write.</figcaption></figure>
<h2>Find the line that saves the query</h2>
<pre style="font-size:clamp(13px,3vw,16px)">${AFTER_CODE.map((line,i)=>i===3?'<strong>'+line+'</strong>':line).join('\n')}</pre>
<p>The early return skips everything below it. That also explains an odd case. Suppose user 7 doesn’t exist. The first request stores the text <code>null</code>. The second reads it back as JSON, producing JavaScript <code>null</code>. The condition is false, so it runs the query and writes again. Two lookups now cost ${2*miss} database reads.</p>
<h2>Is the change worth merging?</h2>
<p>With nine hits in ten requests, D1 reads fall from ten to ${totals(9)}. A nightly job that reads ten distinct uncached users once each still makes ${totals(0)} D1 reads and adds twenty KV operations.</p>
<p>Look for repeated, usable results within the 300-second lifetime. These counts assume writes are visible to later requests. You’d need measurements of latency, prices and the actual hit rate to judge the payoff.</p>`)
