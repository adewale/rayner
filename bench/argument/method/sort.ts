import { page } from '../page.ts'
import { input, ordered } from '../../../scenes/tutorial/sort/model.ts'
// Evidence: tutorial/sort/model.test.ts compares both result orders with Array.prototype.sort on nine arrays.
const show=(xs:readonly number[])=>'['+xs.join(', ')+']'
const rows = (xs: number[]) => `<tr><th>${show(xs)}</th><td>${show(ordered(xs,false).result)}</td><td>${show(ordered(xs,true).result)}</td></tr>`
export default page("Where does JavaScript put the largest number?",`<p>Run <code>[10, 9, 1].sort()</code> and the largest number ends up <strong>in the middle</strong>. JavaScript compares the numbers as strings unless you give it a comparison function.</p>
<figure><code>${show(input)}</code><br>↓ compare as <code>${JSON.stringify(ordered(input,false).keys)}</code><br>↓ return the numbers in that order<br><strong><code>${show(ordered(input,false).result)}</code></strong></figure>
<p>The strings “1” and “10” start alike. The first runs out of characters, so it comes first. Compare “10” with “9” and the first characters already decide it. “1” comes before “9”.</p>
<h2>Make the largest number come last</h2>
<pre>const a = ${show(input)}
a.sort((x, y) =&gt; x - y)
// ${show(ordered(input,true).result)}</pre>
<p>The comparator returns a positive number for 10 − 9. That tells sort to put 10 after 9. A negative result puts the first item earlier, and zero treats them as tied. Both calls sort the array in place.</p>
<h2>Which test catches the difference?</h2>
<p>Start with [4, 7, 9]. Would adding 8 or 10 tell you which rule a program uses? Predict where the largest value will land.</p>
<details><summary>Compare the outputs</summary>
<table style="font-size:.8em"><tr><th>Input</th><th>Default</th><th>Numeric</th></tr>${[[4,7,9,8],[4,7,9,10],[11,3]].map(rows).join('')}</table>
<p>Adding 8 leaves both rules in agreement. Adding 10 puts the largest number first under the default rule. The last row also rules out “shortest first”.</p></details>`)
