import { page } from '../page.ts'
import { sumStory, SUMS, cut, type SumStory } from '../../../scenes/explainers/float-sum/model.ts'
// Evidence: float-sum/model.test.ts checks exact ratios, neighbours, shortest decimal and rounding with oracle/doubles.py and native JavaScript.
const first=sumStory(SUMS['0.1+0.2']), next=sumStory(SUMS['0.1+0.3'])
const line=(s:SumStory)=>`<figure>
<b>${s.a} + ${s.b} === ${s.expected} → ${s.equal}</b>
<svg viewBox="0 0 320 113" role="img" aria-label="The target decimal is ${100*s.expectedAt}% of the gap from the lower to the upper value. The sum is halfway.">
<path d="M30 44H290 M30 33V55 M290 33V55" stroke="#142f38" stroke-width="2"/>
<g text-anchor="middle" font-size="15" fill="#142f38">
<text x="30" y="77">Lower</text><text x="290" y="77">Upper</text>
<g transform="translate(${30+260*s.expectedAt})" fill="#006b63"><circle cy="44" r="5"/><text y="20">Typed ${s.expected}</text></g>
<g transform="translate(${30+260*s.sumAt})" fill="#922f19"><path d="M0 37L7 44L0 51L-7 44Z"/><text y="73">Exact sum</text><text y="92">of stored inputs</text></g></g></svg>
<figcaption>Typed ${s.expected} rounds to the ${s.expectedTick?'upper':'lower'} value. The sum rounds to the ${s.sumTick?'upper':'lower'} value and prints as <code>${s.prints}</code>.</figcaption></figure>`
export default page("Why is 0.1 + 0.2 not 0.3?",`<p>JavaScript rounds each decimal when it reads it, then rounds the sum again. Those steps land the sum <strong>one representable number above</strong> the value JavaScript stores for 0.3.</p>
<h2>What goes into the addition?</h2>
<p>A JavaScript number here is a double. Think of it as a fraction with a power of two underneath. You can write 0.5 as 1/2. But 1/10 has a factor of five in the denominator that no power of two can supply. So JavaScript picks the closest double.</p>
<pre>${first.stored.map(s=>s.typed+' → '+cut(s.digits,20)).join('\n')}
Sum → ${cut(first.total,20)}</pre>
<p>Both inputs are a little high. Add those stored fractions exactly and the result sits halfway between two doubles. Typing 0.3 puts you only a fifth of the way across that same gap.</p>
${line(first)}
<p>On a tie, JavaScript keeps the value whose last binary digit is zero. Here that’s the upper one. The printer then chooses a short decimal that reads back as that value. Printing “0.3” would bring you back to the lower one.</p>
<h2>Change only the second input</h2>
<p>Try 0.1 + 0.3. The sum of the stored inputs again falls halfway, with the same tie-break. This time the decimal you expect is already closer to the upper value.</p>
${line(next)}
<p>A passing equality test can hide rounding on both sides. For an exact contrast, 0.5 + 0.25 = 0.75 uses only halves and quarters. For sums of prices in whole cents, adding 10 + 20 avoids the issue within the safe integer range.</p>`)
