import { page } from '../page.ts'
// Evidence: seasons/model.test.ts checks solstice daylight, orbital extrema and London noonPatch.
import { sunlight, noonPatch, sunDistance } from '../../../scenes/explainers/seasons/model.ts'
const sites=[['Tromsø',69.65],['London',51.5],['Equator',0],['Sydney',-33.87]] as const
const rows=sites.map(([name,lat])=>`<tr><th>${name}</th>${[23.44,-23.44].map(angle=>{
 const h=sunlight(lat,angle).daylight
 return `<td>${h.toFixed(1)} h<div style="background:#385366"><div style="width:${h/24*100}%;height:.8em;background:#f6b543"></div></div></td>`
}).join('')}</tr>`)
const dist=(sunDistance(184.5)/sunDistance(2)-1)*100
export default page('Why does the north have summer when Earth is farthest from the Sun?',`
<p>On a June day, London gets summer light while Sydney gets winter light. Both cities share the same planet and practically the same distance from the Sun. What changes between them is <strong>how directly and how long sunlight strikes the ground</strong>.</p>
<h2>One spin through the light</h2>
<p>Earth’s spin axis leans about 23½° and keeps pointing roughly the same way as Earth travels around the Sun. In June the north leans toward the Sun. London spends more of each daily spin on the lit side. In December the south gets the longer days.</p>
<figure><table><tr><th>Place</th><th>June</th><th>December</th></tr>${rows.join('')}</table>
<figcaption>Gold shows hours of daylight out of 24 at each solstice. The calculation uses a flat horizon and the Sun’s centre, ignoring atmospheric bending.</figcaption></figure>
<h2>More hours and a smaller patch</h2>
<p>In June the noon Sun is also higher. Picture a beam of light one metre across. In London it lands on ${noonPatch(51.5,23.44)!.toFixed(2)} metres of level ground in June. December’s lower angle stretches it over ${noonPatch(51.5,-23.44)!.toFixed(2)} metres. Each square metre gets a much smaller share.</p>
<p>Earth really is about ${dist.toFixed(1)}% farther away in early July than in early January. That slightly weakens sunlight everywhere at once. The tilt gives the hemispheres their opposite seasons.</p>
<details><summary>What if the axis had no tilt?</summary><p>London would have about ${sunlight(51.5,0).daylight} hours of daylight throughout the year, with the same noon angle each day. The change in distance would still affect both halves of Earth together.</p></details>`)
