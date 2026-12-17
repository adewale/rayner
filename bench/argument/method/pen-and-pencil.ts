// Evidence: model.test.ts checks seeded hand, freehand error accumulation and box bounds. This two-label layout uses the endpoints from WORLD.
import { page } from '../page.ts';
import { WORLD, timelineFacts, hand, HAND, freehand, FREEHAND, rng, fit, hershey, boxPolygon, type Pt } from '../../../scenes/explainers/pen-and-pencil/model.ts';
const facts=timelineFacts(WORLD);
const guides:Pt[][]=[];
const letters:Pt[][]=[];
for(const [x,label] of [[0,facts[0]!.period],[.64,facts.at(-1)!.period]] as const){
 const p=boxPolygon([x,0,x+.36,.19]);
 p.forEach((q,i)=>guides.push([q,p[(i+1)%4]!]));
 letters.push(...fit(hershey(label).strokes,[x+.04,.05,x+.32,.14]));
}
const rail:Pt[]=[[.36,.095],[.64,.095]];
const drift = freehand(rail[0]!,[[.28,0]],FREEHAND,(()=>{let calls=0;return ()=>calls++===0?1:.5})())[1]![1]-.095;
function path(line:Pt[]){return 'M'+line.map(([x,y])=>[Math.round(x*1000),Math.round(y*1000)].join(',')).join('L')}
function drawing(seed:number, shift=0){
 const random=rng(seed);
 const target=guides.map((g,i)=>g.map(([x,y]):Pt=>[x,y+(i>=4?shift:0)]));
 const ink=[...target,[[.36,.095],[.64,.095+shift]] as Pt[],...letters].map(g=>hand(g,HAND,random));
 return `<svg style="width:100%" viewBox="-20 -20 1040 240" role="img" aria-label="Dusk and Dawn linked by a rail, drawing ${seed}">
 <path fill="none" stroke="#083d43" stroke-width="6" stroke-linecap="round" d="${ink.map(path).join('')}"/>
 <path fill="none" stroke="#db5216" stroke-width="3" stroke-dasharray="9 9" d="${[...guides,rail].map(path).join('')}"/></svg>`;
}
export default page("Can hand-drawn strokes keep a diagram’s layout?", `
<p>Yes. Give each box and label its place before drawing a single stroke. Then a loose hand can trace those marks without deciding where the next box belongs.</p>
<figure><small>One tilted connecting line</small>
${drawing(1967,drift)}
<figcaption>Orange dashes mark the plan. In this two-label timeline the connecting line tilts by just ${FREEHAND.angle}°. Compare the lower edge of Dawn with its guide.</figcaption></figure>
<p>Imagine drawing from left to right. If the line between the boxes slopes down, the pen lands too low. Start the next box there and all four of its corners inherit that error. Even a perfectly steady hand would now trace the wrong box. The label, placed separately, loses some of its margin.</p>
<figure><small>Trace the plan · drawing 1</small>${drawing(1967)}
<small>Trace the same plan · drawing 2</small>${drawing(7)}
<figcaption>Different random seeds vary the dark ink. The orange guides and the boxes used to fit the letters stay fixed. Zoom in to compare the outlines.</figcaption></figure>
<p>Here each edge starts from a saved corner. A moving target follows the planned stroke with a slight tremor. The simulated pen follows as though attached by a spring, smoothing out the shakes and sometimes rounding a turn.</p>
<aside>Keep the plan separate from the ink. A stroke can wander a little, so leave padding around text. Redrawing that stroke can’t change the coordinates used for any later label.</aside>
<small>The angle and tremor are chosen for this illustration. They describe a simulated hand.</small>
`, 'en');
