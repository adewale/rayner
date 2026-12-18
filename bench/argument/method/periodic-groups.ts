import { page } from '../page.ts'
// Evidence: scenes/explainers/periodic-groups/model.test.ts checks all positions and NIST data in fixtures/nist-ground.json.
import { POSITIONS, CAPACITY, periodLength, position, listed, predicted, shorthand } from '../../../scenes/explainers/periodic-groups/model.ts'
const color={s:'#14645c',p:'#9e391d',d:'#345584',f:'#925d00'}
const cells=POSITIONS.map(({period,block,symbol,fColumn,group})=>{
  const x=(group??(fColumn!+2))*18-11
  const y=period*18+(fColumn?42:0)-12
  return `<rect x="${x}" y="${y}" width="16" height="16" rx="2" fill="${color[block]}"/>${['Cl','He','Na'].includes(symbol)?`<text x="${x+8}" y="${y+11}" font-size="11" text-anchor="middle" fill="white">${symbol}</text>`:''}`
}).join('')
const chlorine=position(17), copper=position(29)
export default page('Why does the periodic table have this shape?',`
<p>Read across a row and each step adds one proton. A neutral atom gains an electron too. Where those electrons fit explains why a row can have ${periodLength(3)} places, then the next has ${periodLength(4)}.</p>
<p>Electrons occupy shells. Within a shell, sets of available places are called <b>subshells</b>. The four kinds we need here have different capacities.</p>
<figure>
<div style="display:flex;justify-content:space-around">${(['s','d','p','f'] as const).map(k=>`<strong style="color:${color[k]}">${k} · ${CAPACITY[k]}</strong>`).join('')}</div>
<svg viewBox="0 0 338 181" role="img" aria-label="The first two columns form the s block. Ten d columns enter in row four, six p columns sit on the right and two f rows sit underneath.">${cells}</svg>
<figcaption>Each square stands for an element. Each colour shows a run in the simple filling order.</figcaption>
</figure>
<h2>Why the gap above the middle?</h2>
<p>Start row 3 at sodium (Na). Fill two s places, then six p places. Row 4 fits ten d places in between. Line up the p runs so elements with similar outer electrons sit together and row 3 has to skip ten columns.</p>
<p>Chlorine (Cl) is ${chlorine.count} places into row 3. It lands in column <b>${chlorine.group}</b> because of that gap. Helium (He) is a special case. Its two electrons fill its entire first shell, so it joins the other noble gases on the far right.</p>
<aside>Rows 6 and 7 have another ${CAPACITY.f} places each between s and d. Showing those runs below keeps a ${periodLength(6)}-column table just 18 columns wide. They still belong to their original rows.</aside>
<details><summary>Does every electron follow that order?</summary>
<p>Copper shows a limit of the rule. It predicts ${shorthand(predicted(29),29)}, but NIST lists ${shorthand(listed(29),29)}. After the argon core [Ar], either arrangement adds ${copper.count} electrons. Copper keeps column ${copper.group}.</p>
<p>This layout puts Lu and Lr in group 3. Other tables choose a different boundary. The diagram uses filling order, with measured configurations checked only through element 108.</p></details>`)
