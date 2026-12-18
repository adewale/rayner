import { page } from '../page.ts'
import { start, next, sorted } from '../../../scenes/tutorial/sort-as-text/model.ts'

// Evidence: tutorial/sort-as-text/model.test.ts compares every reachable array with Node Array.prototype.sort.
const input = start('none')
const longer = next(input, 'add 100')
const more = next(next(longer, 'add 25'), 'add 2')
function orders(values: number[]) {
  return (['none','numbers'] as const).map(rule => `<tr><td><code>${rule === 'none' ? 'sort()' : 'sort((a,b) =&gt; a-b)'}</code></td>
    <td><code>[${sorted(values,rule).join(', ')}]</code></td></tr>`).join('')
}

export default page('How does sort() order [10, 9, 1]?',`
<p><strong>10 goes in the middle.</strong> Without a compare function JavaScript compares the text versions of these numbers. It keeps the numbers themselves in the array.</p>
<figure><table><tr><th>Call</th><th>Result</th></tr>${orders(input.values)}</table>
<figcaption>Start with [${input.values.join(', ')}] each time. Both calls rearrange the input array in place.</figcaption></figure>
<h2>Two comparisons explain the surprise</h2>
<p>Compare “1” and “10” from the left. Their first characters match, then “1” ends. A prefix comes first. Compare “10” and “9” and the very first characters settle it. In UTF-16 the code unit for “1” comes before “9”.</p>
<p>With subtraction, <code>10 − 9</code> is positive, so 10 goes after 9. A negative result would put it before.</p>
<details><summary>Add 100, 25 and 2. Does the shortest number always come first?</summary>
<p>100 goes just after 10 in the default order. Now compare 9 and 25. The first character of “25” beats “9”, despite the extra digit. Only the numeric order puts 9 first in that pair.</p>
<table><tr><th>Call</th><th>Result</th></tr>${orders(more.values)}</table></details>
`)
