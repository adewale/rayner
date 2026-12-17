import { page } from '../page.ts'
import { coffeeWithFrother, run, send, chartCounts, flatCounts, flatten, playerRun } from '../../../scenes/explainers/statecharts/model.ts'

// Evidence: statecharts/model.test.ts checks reachability, transitions and event runs against fixtures/statecharts-xstate.json.
const machine = coffeeWithFrother()
const path = run(machine,['POWER_ON','START','FROTH'])
const start = path.at(-1)!.config
const flat = flatCounts(flatten(machine)), chart = chartCounts(machine)

export default page('What is a statechart, and why use one instead of a state machine?',`
<p>A statechart is a state machine that lets one state contain others. Use nesting to share a rule, and parallel regions to describe things that can happen at the same time.</p>
<h2>Write the power rule once</h2>
<p>A coffee machine can be idle, grinding, brewing or ready. In a flat machine each needs a power-off arrow. Miss the one for brewing and the button stops working just when someone wants to cancel a brew.</p>
<p>Put all four states inside <b>on</b>. Give on one arrow to off. When a child has no power-off rule of its own, the parent handles the event and exits whatever is active inside.</p>
<figure><b>Inside on</b>
<p>Cycle &nbsp; idle → <b>grinding</b> → brewing → ready → idle<br>
Frother &nbsp; still ↔ <b>frothing</b></p>
<figcaption>After ${path.map(s=>s.event).join(' → ')}, one state in each region is active. Try each event below from that same pair.</figcaption>
<table><tr><th>Event</th><th>Handled by</th><th>Result</th></tr>
${['STOP','POWER_OFF'].map(e=>{
 const s = send(machine,start,e)
 return `<tr><td>${e}</td><td>${s.sources.join(', ')}</td><td>${s.config.join(' + ')}</td></tr>`
}).join('')}</table></figure>
<p>STOP acts locally. POWER_OFF leaves both regions. Switch on again and both start fresh at idle and still.</p>
<h2>Same possibilities, fewer repeated rules</h2>
<p>The flat machine needs four cycle states times two frother states, plus off. That makes ${flat.states} combinations and ${flat.transitions} arrows. The chart expresses the same behavior with ${chart.transitions} arrows.</p>
<details><summary>Check the same idea on a media player</summary>
<table><tr><th>Event</th><th>Flat state</th><th>Chart</th></tr>
${playerRun().rows.map(r=>`<tr><td>${r.event}</td><td>${r.flat.join('_')}</td><td>${r.chart.join(' + ')}</td></tr>`).join('')}</table>
<p>Muting preserves playback. Both representations reach the same combination after every event.</p></details>
`)
