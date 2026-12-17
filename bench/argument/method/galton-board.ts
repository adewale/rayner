import { page } from '../page.ts'
// Evidence: scenes/explainers/galton-board/model.test.ts checks counts against math.comb and weighted probabilities against fractions.
import { boardStory, routesTo, chance } from '../../../scenes/explainers/galton-board/model.ts'
const board = boardStory(6)
const routes = routesTo(3,1)
const bent = board.counts.map((_,i)=>chance(board.rows,i,.75))
const peak = bent.indexOf(Math.max(...bent))
const percent = (p:number)=>(100*p).toFixed(1)+'%'
export default page('Why do balls dropped through pegs pile up in a bell shape?',`
<p>A ball can reach the far left only by turning left every time. To reach the middle it can zigzag, or go left for a while and then right. Each new order of the turns gives the middle another chance.</p>
<h2>Move just one right turn</h2>
<p>Try three rows. Read each route from top to bottom as the ball falls. Every right turn moves the landing bin one place over from the all-left route.</p>
<figure>
<table><tr>${routes.map((_,i)=>`<th>Route ${i+1}</th>`).join('')}</tr>
${[0,1,2].map(row=>`<tr>${routes.map(route=>`<td>${route[row]==='R'?'<b>↘ Right</b>':'↙ Left'}</td>`).join('')}</tr>`).join('')}</table>
<figcaption>All three end one bin from the left. The order changes the path, but the number of right turns fixes the destination.</figcaption>
</figure>
<h2>Now count six rows</h2>
<p>Each turn doubles the choices. Six independent fair turns give ${board.total} equally likely routes. Send one ball down each route and count where they land.</p>
<figure><svg viewBox="0 0 336 186" role="img" aria-label="Route counts from left to right: ${board.counts.join(', ')}">
${board.counts.map((n,i)=>`<g transform="translate(${24+i*48} 0)" font-size="15" text-anchor="middle"><rect x="-19" y="${145-6*n}" width="38" height="${6*n}" fill="${i===board.most?'#922f19':'#146460'}"/><text y="${139-6*n}">${n}</text><text y="165">${i}</text></g>`).join('')}
</svg><figcaption>Numbers below the bars count right turns. Above them are route counts. The middle gets ${board.counts[board.most]} routes. Each edge gets ${board.counts[0]}.</figcaption></figure>
<p>Many random drops tend toward these proportions. With more rows, the outline of the bars gets closer to a smooth bell curve.</p>
<aside>What if a peg sends the ball right three times in four? The same routes exist, but right-heavy routes are likelier. Bin ${peak} now wins with ${percent(bent[peak]!)} against ${percent(bent[board.most]!)} in the middle.</aside>
<p><small>This assumes independent turns. Real balls can spin and collide.</small></p>`)
