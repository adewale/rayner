import { page } from '../page.ts'
import { oddsAfter, threeDoorCells, type Opener } from '../../../scenes/explainers/monty-hall/model.ts'
// Evidence: monty-hall/model.test.ts independently enumerates all car/opened-door outcomes for each host rule.
const panel=(host:Opener)=>{
  const cells=threeDoorCells(0,host)
  const odds=oddsAfter(0,host,'B')
  return `<figure><table><tr><th>Car</th><th>First coin face</th><th>Second face</th></tr>
  ${['A','B','C'].map(p=>`<tr><th>${p}</th>${cells.filter(c=>c.prize===p).map(c=>`<td colspan="${c.sixths}" style="text-align:center;background:${c.opened==='B'&&c.shows==='goat'?'#ffd8bb':'transparent'}">${c.opened} · ${c.shows}</td>`).join('')}</tr>`).join('')}</table>
  <p><b>Switch wins ${odds.swapSixths} of ${odds.sixths}</b> matching chances.</p>
  <figcaption>Each half-row is one chance in six. A full-width cell counts twice. Orange marks the observation we actually saw.</figcaption></figure>`
}
export default page("What are the odds of winning if you switch after the host shows a goat?",`
<p>You pick A. The host opens B, revealing a goat. Do you want C? <strong>Yes, with a host who always shows a goat and flips a fair coin when either goat will do.</strong> Switching wins two times in three. Change how the host chooses and that number can change.</p>
<h2>Count the ways B could show a goat</h2>
<p>The car is equally likely behind A, B or C. Give each location two chances, one for each face of a fair coin. The host ignores the coin if only one goat door is available. Each cell below shows which door opens and what’s behind it.</p>
${panel('informed')}
<p>With the car behind A the host has a choice. Only one coin face opens B. With the car behind B, the host must open C. With the car behind C, <b>both coin faces lead to B</b>. That last row contributes twice as many matching chances as the first. Switching wins exactly those two.</p>
<h2>What if the host opens a random door?</h2>
<p>Now the host flips for B or C every time. Opening the car ends the round. You still see a goat behind B.</p>
${panel('random')}
<p>The second chance in the C row now opens the car. After filtering for the goat behind B, one chance favors A and one favors C. Switching is a tie.</p>
<aside>Even the tie-break matters. If a knowledgeable host always opens B when either goat will do, both A chances now count. You’d win by switching in ${oddsAfter(0,'leftmost','B').swapSixths} of ${oddsAfter(0,'leftmost','B').sixths} cases after this particular reveal.</aside>`)
