import { page } from '../page.ts'
import lettering from '../../../scenes/explainers/font-metrics/scene.lettering.json' with { type: 'json' }

// Evidence: No model.ts. scene.lettering.json runs, with independent HarfBuzz checks and 0.54 Mono cells in font-metrics/fidelity.ts.
const words = 'Ink on paper'
function stops(face:string) {
  const key = JSON.stringify([face,words,false])
  const runs: Record<string,{glyphs:{ax:number}[]}> = lettering.runs
  let x = 0
  return runs[key]!.glyphs.map(g => x += g.ax * .9)
}
const regular = stops('sans'), bold = stops('sans/bold').at(-1)!
const width = regular.at(-1)!, mono = words.length * .54
const f = (x:number) => x.toFixed(2)
function ruler(label:string, ends:number[], y:number) {
  return `<text x="8" y="${y}" font-size="14">${label} · ${f(ends.at(-1)!)}</text>
  <path d="M8 ${y+20} h${width*44}" stroke="#136562" stroke-width="9"/>
  ${ends.map(stop=>`<path d="M${8+stop*44} ${y+9}v22" stroke="#142f38"/>`).join('')}
  <path d="M${8+(ends.at(-1)!+.5)*44} ${y+6}v28" stroke="#922f19" stroke-width="4"/>`
}

export default page('Why must font measurement match the drawn face?',`
<p>“Ink on paper” has no single width. Each font tells the pen how far to move after each glyph. Add those movements, called advances, and you get the starting point for the next item.</p>
<figure><svg viewBox="0 0 332 132" role="img" aria-label="Both lines span the same drawn width. Mono’s wider pen stops push its marker too far right.">
${ruler('Measure JetBrains Mono',regular.map((_,i)=>(i+1)*.54),21)}
${ruler('Measure EB Garamond',regular,88)}</svg>
<figcaption>Both green bars show the same EB Garamond Regular phrase at size 0.9. Each tick is a measured pen stop. Place the red marker 0.5 units beyond the last tick.</figcaption></figure>
<p>Mono budgets 12 equal cells of 0.54. Every glyph here advances less in Garamond, so the discrepancy grows at each tick. The top marker ends up <b>${f(mono-width)} units too far right</b> even though the renderer drew exactly what we asked.</p>
<h2>Matching the family is only a start</h2>
<p>Draw Bold instead and the phrase advances ${f(bold)}. A marker placed using Regular has only ${f(width+.5-bold)} units of gap left. Even adding an invisible trailing space changes the advance.</p>
<p>Measure the actual text with the face, cut, size and shaping settings you’ll draw. A single correction factor fails even for two short labels. In a diagram sized with Inter estimates, fitting Garamond stretches “Ink” by ×1.135 but “Paper” by ×1.399.</p>
<details><summary>Measure Garamond and draw Mono. Where is the marker?</summary>
<p>At ${f(width+.5)}, inside the text by ${f(mono-width-.5)} units.</p></details>
`)
