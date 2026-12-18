import { page } from '../page.ts'
// Evidence: pg-page/model.test.ts compares these scenarios to Postgres 18.6 pageinspect and page counts.
import { scenarioOf, BLCKSZ, PAGE_HEADER, LINE_POINTER } from '../../../scenes/explainers/pg-page/model.ts'
const cases=(['int4','int8','int4-text','int8-text'] as const).map(c=>scenarioOf(c,100))
const bars=cases.slice(0,2).map(({column,tuple},i)=>`<text x="0" y="${23+38*i}">${column}</text>${tuple.bytes.map((b,j)=>`<rect x="${42+j*9}" y="${7+38*i}" width="8" height="22" fill="${{header:'#516c77',padding:'#e1b67c',data:'#008572'}[b]}"/>`).join('')}`)
const rows=cases.map(({label,tuple,page})=>`<tr><th>${label}</th><td>${tuple.lpLen} → ${tuple.stored}</td><td>${tuple.perRow}</td><td>${page.rows}</td></tr>`)
export default page('Why can int4 and int8 rows take the same space?',`
<p>On this 64-bit Postgres build, a heap page gives each row a slot rounded up to a multiple of eight bytes. Changing one integer from eight bytes to four can turn the saving into unused padding.</p>
<figure><svg viewBox="0 0 334 74" style="font:15px monospace" role="img" aria-label="Both rows occupy 32 bytes. Four bytes of end padding in int4 become data in int8.">${bars.join('')}</svg>
<figcaption>One square per byte. Blue marks the row header, gold the padding and green the integer.</figcaption></figure>
<p>The header uses 23 bytes and one more aligns the start of data. Add int4 and the row ends at 28 bytes, rounded up to 32. Add int8 instead and it ends exactly at 32. Each also needs a ${LINE_POINTER}-byte line pointer elsewhere on the page.</p>
<pre>${BLCKSZ} − ${PAGE_HEADER} page header = ${BLCKSZ-PAGE_HEADER} usable bytes
${cases[0]!.page.rows} × 36 = ${cases[0]!.page.rows*36} bytes
${cases[0]!.page.free} remain · one pointer short</pre>
<h2>When do four bytes matter?</h2>
<p>Append the same short text to both rows. Its eleven ASCII characters and one length byte add twelve bytes before rounding.</p>
<figure><table><tr><th>Columns</th><th>Raw → slot</th><th>With pointer</th><th>Rows per page</th></tr>${rows.join('')}</table></figure>
<aside>The smaller integer now saves a whole eight-byte step and fits <strong>28 more rows</strong>. Compare complete rows when sizing a table. These figures cover fresh 8 KiB heap pages at fillfactor 100, with no nulls or indexes included.</aside>`)
