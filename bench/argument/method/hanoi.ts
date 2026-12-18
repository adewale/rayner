import { page } from '../page.ts'
// Evidence: hanoi/model.test.ts checks shortest routes by exhaustive search and validates every transition.
import { start, next, rules, type Tower } from '../../../scenes/tutorial/hanoi/model.ts'
import { plan, solve } from '../../../scenes/tutorial/hanoi/strategy.ts'
const MOVES = rules(3).events
const finished = (tower: Tower, n: number) => tower.pegs[2]!.length === n
const [part1,largest,part2]=plan(3)
// Enumerate the legal board positions so even an off-route move has a useful next hint.
const states:Tower[]=[start(3)]
const key=(s:Tower)=>JSON.stringify(s.pegs)
const edges: (number|string)[][]=[]
for (const s of states) edges.push(MOVES.map(m=>{
 const n=next(s,m)
 if(!('pegs' in n))return n.reason
 const found=states.findIndex(k=>key(k)===key(n))
 return found<0?states.push(n)-1:found
}))
const distance=states.map(t=>finished(t,3)?0:Infinity)
for(let i=0;i<states.length;i++)edges.forEach((row,k)=>row.forEach(t=>{
 if(typeof t==='number')distance[k]=Math.min(distance[k]!,1+distance[t]!)
}))
const diagrams=states.map(({pegs})=>pegs.map((stack,i)=>`<g transform="translate(${55+i*104},0)"><path d="M0 10v94M-46 104h92" stroke="#728f92" stroke-width="5"/>
<text y="128">${'ABC'[i]}</text>${stack.map((d,j)=>`<rect x="-${d*14}" y="${78-25*j}" width="${28*d}" height="23" rx="4" fill="${['','#14675e','#af4927','#284566'][d]}"/><text y="${95-25*j}" fill="white">${d}</text>`).join('')}</g>`).join(''))
export default page('How do you solve the Tower of Hanoi?',`
<p>Move the whole tower from A to C. Take only one disk at a time, always from the top. Land it on an empty peg or on a larger disk.</p>
<p>Start by thinking about the biggest disk. To move it from A to C, A must have nothing above it and C must be empty. <strong>Where can the other two wait?</strong></p>
<figure style="text-align:center"><svg id="board" viewBox="0 0 318 138" style="font:bold 16px system-ui;text-anchor:middle" aria-label="Three disks, largest at bottom, on A" role="img">${diagrams[0]}</svg>
<div style="display:grid;gap:.3em;grid-template-columns:repeat(2,1fr)">${MOVES.map((m,i)=>`<button data-m="${i}">${m}</button>`).join('')}</div>
<p aria-live="polite" id="msg">Choose a move. Each arrow moves the top disk from the peg on its left to the peg on its right.</p>
<button id="hint">Hint</button> <button id="reset">Reset</button></figure>
<h2>The spare peg does the work</h2>
<p>First build a tower of two on B. Send the smallest disk to C temporarily, put the middle one on B, then put the smallest on top of it.</p>
<pre>Clear A     ${part1.join('  ')}
Move disk 3 ${largest}
Rebuild     ${part2.join('  ')}</pre>
<p>That’s three moves, one move, then three more. For four disks, the entire three-disk puzzle happens twice. The shortest solution grows from ${solve(3).length} moves to ${solve(4).length}.</p>
<script>
const diagrams=${JSON.stringify(diagrams)},edges=${JSON.stringify(edges)},dist=${JSON.stringify(distance)},labels=${JSON.stringify(MOVES)},states=${JSON.stringify(states)}
let state=0,count=0
const get=id=>document.getElementById(id)
function draw(){
 get('board').innerHTML=diagrams[state]
 get('board').setAttribute('aria-label',states[state].pegs.map((s,i)=>'ABC'[i]+' bottom to top '+(s.join(',')||'empty')).join('. '))
 get('msg').textContent=(dist[state]?'Moves so far · ':'Solved in ')+count+(dist[state]?'':' moves!')
}
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{
 const dest=edges[state][b.dataset.m]
 if(typeof dest==='string'){get('msg').textContent=dest;return}
 state=dest;count++;draw()})
get('reset').onclick=()=>{count=0;state=0;draw()}
get('hint').onclick=()=>{get('msg').textContent=dist[state]?'Try '+labels[edges[state].findIndex(k=>dist[k]===dist[state]-1)]:'Done! All three disks are on C.'}
</script>`)
