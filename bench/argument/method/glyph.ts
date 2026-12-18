import { page } from '../page.ts'
import { shaperFor } from '../../../src/index.ts'
import { loadFonts } from '../../../explain/testing.ts'
// Evidence: glyph/model.test.ts uses these bundled shapers at size 0.9. This topic has no independent model.ts.
await loadFonts()
const phrase='Hello, outlines'
const shape=(font:'sans'|'mono',text=phrase)=>shaperFor(font)(text,.9)
const inter=shape('sans'), mono=shape('mono')
const strip=(run:typeof inter,label:string)=>`<p>${label} · ${run.width.toFixed(2)} units</p>
<svg viewBox="0 0 820 110" role="img" aria-label="${label} spelling Hello, outlines with advance widths marked">
${run.glyphs.map((g,i)=>`<g transform="translate(${5+100*g.x} 80)">
<rect y="-78" width="${g.ax*100}" height="100" fill="${'li'.includes(phrase[i]!)?'#fac6ab':i%2?'white':'#c0dcd6'}"/>
<path fill="#132f38" transform="scale(${run.s!*100} ${-run.s!*100})" d="${g.path.map(p=>{
  if(p.tag==='MoveTo')return 'M'+p.x+' '+p.y
  if(p.tag==='LineTo')return 'L'+p.x+' '+p.y
  if(p.tag==='QuadTo')return 'Q'+p.x1+' '+p.y1+' '+p.x+' '+p.y
  return 'Z'
}).join('')}"/></g>`).join('')}</svg>`
const diff=(group:string)=>inter.glyphs.reduce((n,g,i)=>n+(group.includes(phrase[i]!)?mono.glyphs[i]!.ax-g.ax:0),0).toFixed(2)
export default page("Why does the same text take different space?",`
<p>Watch where the pen starts the next letter. Each font supplies a shape to draw, called a glyph, and a distance to move forward, called its <strong>advance</strong>. Add up those distances to find the length of the line.</p>
<figure>${strip(inter,'Inter')}${strip(mono,'JetBrains Mono')}
<p>Each background cell spans one advance. The orange cells mark three l’s and one i. Both rows use the same size and start at the same place.</p>
<figcaption>These are the actual outlines and distances from the two bundled fonts. The units are the same throughout.</figcaption></figure>
<h2>Where do the extra ${(mono.width-inter.width).toFixed(2)} units come from?</h2>
<p>In Inter a lowercase l moves the pen ${inter.glyphs[2]!.ax.toFixed(3)} units. JetBrains Mono gives every character in this phrase ${mono.glyphs[2]!.ax.toFixed(3)} units. Multiply that extra distance by the four orange cells and you already have <b>${diff('li')} units</b> of the gap.</p>
<p>The comma, space and t add another ${diff(', t')}. The H gives back ${Math.abs(Number(diff('H')))}, since it has a larger advance in Inter. Small differences in the remaining letters make up the rest. Even the blank space advances the pen without drawing anything.</p>
<h2>Will a fixed width always make text longer?</h2>
<table><tr><th>Seven letters</th><th>Inter</th><th>Mono</th></tr>${['illicit','mammoth'].map(s=>`<tr><td>${s}</td><td>${shape('sans',s).width.toFixed(2)}</td><td>${shape('mono',s).width.toFixed(2)}</td></tr>`).join('')}</table>
<aside>Thin letters gain space in the fixed cells. Wide letters like m lose it. The same font change can stretch one word and shrink another.</aside>`)
