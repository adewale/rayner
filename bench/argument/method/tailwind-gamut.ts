import { page } from '../page.ts'
// Evidence: scenes/explainers/tailwind-gamut/model.test.ts checks Tailwind 4.3.3 theme.css against recorded Color.js 0.7.1 values.
import { summarize, SHADES } from '../../../scenes/explainers/tailwind-gamut/model.ts'
const sample=summarize('500')
const lime=sample.rows.find(x=>x.family==='lime')!
const cyan=sample.rows.find(x=>x.family==='cyan')!
const rows=[lime,cyan]
export default page('Will this Tailwind colour fit the display?',`
<p>Try <b>lime-500</b>. Tailwind 4.3.3 asks for <code>oklch(${lime.L} ${lime.C} ${lime.h})</code>. Those numbers set lightness, chroma and hue. Chroma tells you how far the colour sits from grey.</p>
<p>A display’s <b>gamut</b> is the set of colours it can show. Hold lightness and hue fixed, then increase chroma until you reach the edge. That limit depends on both the colour and the display.</p>
<figure>
<b>How much of the available chroma does each colour ask for?</b>
${rows.map(row=>`<p><span style="display:inline-block;width:1em;height:1em;vertical-align:middle;background:oklch(${row.L} ${row.C} ${row.h});border:1px solid #345"></span> ${row.family}-500 · chroma ${row.C}</p>
${(['srgb','p3'] as const).map(space=>{
  const pct=space==='srgb'?row.ofSrgb:row.ofP3
  return `<div style="font-size:.88em">${space==='srgb'?'sRGB':'Display P3'} · ${pct}%</div>
  <div style="height:14px;margin:.15em 0 .5em;background:#cedbd7;position:relative">
  <div style="width:${pct/1.25}%;height:100%;background:${pct>100?'#a73e1c':'#0f665c'}"></div>
  <div style="position:absolute;left:80%;top:-3px;height:20px;border-left:2px solid #111"></div></div>`
}).join('')}`).join('')}
<figcaption>The black tick is 100% of each limit. A bar past it means the requested colour falls outside that gamut. The swatches themselves depend on your screen.</figcaption></figure>
<p>Lime asks for ${lime.C} against an sRGB limit of about ${lime.srgb}. Cyan asks for ${cyan.C} against just ${cyan.srgb}. Lime exceeds its limit by more chroma, but cyan exceeds its own by a larger percentage.</p>
<aside>Keep both colours unchanged and switch to Display P3. The limits rise to ${lime.p3} and ${cyan.p3}. Both now fit.</aside>
<h2>What happens to the extra chroma?</h2>
<p>A browser maps the colour to one it can show. One CSS mapping method reduces lime’s chroma to about ${lime.shown} and shifts its hue by about ${lime.hueShift}°. That new hue has a slightly different limit.</p>
<table><tr><th>Shade</th><th>Outside sRGB</th><th>Outside P3</th></tr>
${SHADES.map(shade=>{const s=summarize(shade);return `<tr><th>${shade}</th><td>${s.outsideSrgb.length} of ${s.count}</td><td>${s.outsideP3.length} of ${s.count}</td></tr>`}).join('')}</table>
<p><small>These are calculated gamut checks for 17 coloured families. Browser mapping methods and physical screens vary.</small></p>`)
