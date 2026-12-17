import { page } from '../page.ts'
import { CHARS,TWO,predicates,asciiFor,intOf,COUNTS } from '../../../scenes/explainers/isdigit/model.ts'
// Evidence: isdigit/model.test.ts checks frozen CPython 3.15.1 results, Unicode 17 fields and the complete set of extra digits.
const examples=[TWO,CHARS.super,CHARS.arabic,CHARS.half,CHARS.roman,CHARS.han].map(c=>{
  const p=predicates(c),result=intOf(c)
  return `<tr><th>${c.char}</th>${[p.isdecimal,p.isdigit,p.isnumeric].map(ok=>`<td>${ok?'yes':'—'}</td>`).join('')}<td>${'value' in result?result.value:'ValueError'}</td></tr>`
}).join('')
export default page("Does isdigit guarantee int can parse it?",`
<p><strong>No.</strong> Superscript two passes the digit test. Try converting it and Python raises <code>ValueError</code>.</p>
<pre>&gt;&gt;&gt; '2'.isdigit(), '²'.isdigit()
(True, True)
&gt;&gt;&gt; int('2')
2
&gt;&gt;&gt; int('²')
ValueError: invalid literal for int() with base 10: '²'</pre>
<h2>Which meaning of “digit”?</h2>
<p>Unicode gives both characters a digit value of two. Only ordinary 2 also has a <b>decimal</b> value. That’s what the base-ten parser needs in each digit position.</p>
<style>td,th{padding:.32em .14em;font-size:clamp(12px,3.4vw,16px)}tr th:first-child{font-size:20px}</style>
<table><tr><th></th><th>Decimal</th><th>Digit</th><th>Numeric</th><th>int()</th></tr>${examples}</table>
<small>Columns show isdecimal(), isdigit(), isnumeric() and conversion for one character. A dash means False.</small>
<p>Arabic-Indic ٣ has a decimal value. CPython converts it to ASCII <code>${asciiFor(CHARS.arabic)}</code> before parsing. Superscript ² has no decimal value and becomes an invalid placeholder. Switching to <code>isnumeric()</code> widens the gap further by letting in fractions and Roman numerals too.</p>
<p>In Unicode 17, <code>isdigit()</code> accepts ${COUNTS.isdigit-COUNTS.isdecimal} more single characters than <code>isdecimal()</code>. Counts can change with Python’s Unicode version.</p>
<h2>What about a whole string?</h2>
<p><code>'-7'.isdigit()</code> is False, yet <code>int('-7')</code> returns −7. Signs, surrounding spaces and valid underscores belong to the parser’s grammar. Even a long string of decimal digits may exceed the conversion limit.</p>
<pre>try:
    number = int(text)
except ValueError:
    print("Enter an integer")</pre>
<aside>Use <code>isdecimal()</code> for a nonempty string of decimal digits. If you want exactly what <code>int()</code> accepts from text, let it parse the string and handle failure.</aside>`)
