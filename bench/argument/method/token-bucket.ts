import { page } from '../page.ts'
// Evidence: token-bucket/model.test.ts and fixtures/token-bucket-xtime.json, the five-second replay.
import { replay, RATES } from '../../../scenes/explainers/token-bucket/example.ts'
import { CAPACITY } from '../../../scenes/explainers/token-bucket/model.ts'
const rows=RATES.map(rate=>{
 const {calls}=replay(rate)
 return `<tr><th>${rate}/s</th>${[5,6,9].map(i=>{
  const c=calls[i]!
  return `<td>${c.found} → ${c.after}<br>${c.ok?'200':'<b>429</b>'}</td>`
 }).join('')}</tr>`
})
const normal=replay(2)
export default page('How does a token bucket let a burst through but refuse a flood?',`
<p>A token is permission to make one request. Save up to ${CAPACITY} permissions during a quiet spell and you can spend all five at once. After that, <strong>only time</strong> earns you more.</p>
<figure>
<figcaption>Six requests arrive at the same instant. Start full and spend one token for each accepted request.</figcaption>
${normal.calls.slice(0,6).map((call,i)=>`<div style="display:flex;justify-content:space-between;margin-top:.5em">R${i+1}<span style="letter-spacing:.18em;color:#086459">${'●'.repeat(call.found)}${'○'.repeat(5-call.found)}</span>${call.ok?'200 ✓':'<b>429 ✕</b>'}</div>`).join('')}
<small>Filled circles count tokens before each decision.</small></figure>
<h2>Would a faster refill save R6?</h2>
<p>No time passes in the burst. Even four tokens a second earns zero new tokens. But wait half a second and try R7. At one token per second the bucket has only half a token. The request gets 429 and keeps that half. At two per second there’s exactly one to spend.</p>
<figure><table><tr><th>Refill</th><th>R6<br>0 s</th><th>R7<br>½ s</th><th>R10<br>5 s</th></tr>${rows.join('')}</table>
<figcaption>Balances before → after each call. Two more requests, R8 and R9, arrive together at one second. Then four seconds pass in silence.</figcaption></figure>
<p>At two per second, R8 spends the new token and R9 finds none. The long pause earns eight, but the bucket can hold only five. R10 spends one and leaves four.</p>
<aside>Capacity limits the burst. Refill limits what can continue. In any ten seconds at two per second, even a full bucket can admit at most 5 + 20 = 25 requests. This example rejects excess requests immediately, with no queue.</aside>`)
