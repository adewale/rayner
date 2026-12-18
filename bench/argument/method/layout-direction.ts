import { page } from '../page.ts'
// Evidence: test/layout-direction.test.ts, “RTL swaps field edges”; explain/panels.ts Card uses options.direction ?? context.direction.
// There is no standalone model. Panel placement uses the actual helper, column order illustrates the tested Card rule.
import { physicalAt, type LayoutDirection } from '../../../explain/layout-direction.ts'
function example(direction:LayoutDirection) {
  const cards = (['start','end'] as const).map(at=>{
    const left=physicalAt(at,direction)==='left'
    const own=at==='end'?'ltr':undefined
    const columns=own??direction
    return `<div style="grid-area:1 / ${left?1:2};background:white;padding:.55em;border:1px solid #98b7ae">
      <b>${at==='start'?'Start':'End'}</b>
      <div style="display:flex;justify-content:space-between;flex-direction:${columns==='rtl'?'row-reverse':'row'}"><span>Field</span><span>123</span></div>
    </div>`
  })
  return `<p>Stage · ${direction.toUpperCase()}</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:.5em">${cards.join('')}</div>`
}
export default page('How does RTL change panels and field columns?',`
<p>Rayner makes two decisions. The stage decides <b>where the card goes</b>. The card decides <b>where its field names go</b>, using the stage direction unless you set its own.</p>
<pre>await s.card([['Field', '123']], {
  title: 'Start', at: 'start'
})
await s.card([['Field', '123']], {
  title: 'End', at: 'end', direction: 'ltr'
})</pre>
<figure style="font-size:.91em">
${example('ltr')}${example('rtl')}
<figcaption>Read each pair as the physical left and right halves of a stage. Track Start first, then look inside End.</figcaption>
</figure>
<p>On an RTL stage, Start moves to the ${physicalAt('start','rtl')}. It inherits RTL, so Field sits to the right of 123. End moves to the ${physicalAt('end','rtl')}, yet its explicit LTR keeps Field on the left. On an LTR stage that override makes no visible difference.</p>
<p>Digits stay in order. This example swaps columns. Text shaping inside a field is a separate question.</p>
<aside>Need a map compass to stay on the left? Use <code>at: 'left'</code>. It resolves to ${physicalAt('left','rtl')} even on an RTL stage. Use <code>start</code> when the card should follow reading direction.</aside>`)
