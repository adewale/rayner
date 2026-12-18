import { page } from '../page.ts'
import { birthdayStory, birthdayChance, evenOdds, pairCount } from '../../../scenes/explainers/birthday-paradox/model.ts'
// Evidence: birthday-paradox/model.test.ts checks exhaustive small rooms and fixtures/birthdays.json from CPython.
const room=birthdayStory(evenOdds('any'))
const pct=(p:number)=>(p*100).toFixed(1)+'%'
const [i,j]=room.matchedPairs[0]!
const small=evenOdds('any',100)
export default page("How many people make a shared birthday likely?",`<p><strong>${room.people} people</strong> give you a ${pct(room.chance)} chance that at least two share a birthday. The surprise is how many ways to match you get in one small room.</p>
<p>You can compare your birthday with 22 others. A friend can compare with 21 people you haven’t paired with that friend yet. Keep going and you get 22 + 21 + … + 1 = <strong>${room.pairs} pairs</strong>.</p>
<figure><table style="font-size:.85em"><tr><th>People</th><th>Pairs</th><th>Any pair matches</th><th>You match someone</th></tr>${[10,22,23,40].map(n=>`<tr><th>${n}</th><td>${pairCount(n)}</td><td>${pct(birthdayChance(n,'any'))}</td><td>${pct(birthdayChance(n,'one'))}</td></tr>`).join('')}</table>
<figcaption>In one simulated room, people ${i+1} and ${j+1} share ${room.dates[i]}. You’re person 1, born on ${room.dates[0]}. The percentages above come from counting possible birthdays.</figcaption></figure>
<h2>Count the ways everyone misses</h2>
<p>Assume each birthday is independent and all 365 dates are equally likely. Leave out leap day. The first person can have any date. The next must avoid one date. If they succeed, the third must avoid two. By person 23 there are 22 dates to avoid.</p>
<pre>All different
= 365/365 × 364/365 × 363/365
  × … × 343/365
≈ ${pct(room.noMatch)}

At least one match
≈ 100% − ${pct(room.noMatch)} = ${pct(room.chance)}</pre>
<p>Why not add 253 chances of 1 in 365? One room can have several matches. Adding counts it several times. And matches can force others. If Ann matches Ben and Ben matches Cal, Ann matches Cal too.</p>
<p>Matching <em>your</em> birthday always requires hitting one fixed date. Every newcomer misses it with probability 364/365. You need ${room.evenOthers} other people for even odds.</p>
<details><summary>What if a year lasted only 100 days?</summary><p>Use 100 as the denominator. At ${small-1} people the chance is ${pct(birthdayChance(small-1,'any',100))}. Multiply the no-match probability by ${101-small}/100 for the newcomer and the match chance reaches ${pct(birthdayChance(small,'any',100))}. Just ${small} people suffice.</p></details>`)
