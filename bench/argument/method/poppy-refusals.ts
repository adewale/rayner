import { page } from '../page.ts'
// Evidence: poppy-refusals/model.test.ts, draft 1.0 `7 and fixtures/poppy-official.json.
import { pursue, agentAfter, opFor, sayReply, type Trouble } from '../../../scenes/explainers/poppy-refusals/model.ts'
const run=(t:Trouble)=>pursue(opFor(t),agentAfter(t))
const choices=(['expire','read-only','delegation','end','old-copy','too-fast','mcp'] as const).map(t=>{
 const sent=run(t), {move,reply,sid}=sent[0]!
 const step={
  'expire':'Refresh the expired access token.',
  'read-only':'Ask for sign-in with read and write permission.',
  delegation:'Repair the expired delegation first.',
  end:'Start a new Session and resend once.',
  'old-copy':'Fetch poppy.json uncached. Here a different version works.',
  'too-fast':`Wait at least ${reply.retryAfter} seconds.`,
  mcp:'For sizing, get a token for the MCP service named through its resource metadata.'
 }[t]
 return `<tr><th><code>${sayReply(reply)}${reply.needs?' '+reply.needs:''}</code></th><td>${step}<br><small>${move.kind} · ${sent.at(-1)!.sid===sid?'same':'new'} Session</small></td></tr>`
})
const missing=pursue('exchange',{token:false})[0]!
export default page('What does your agent do when the Company says no?',`
<p>To exchange your jacket, the agent reads the status, the error name and any permission the Company requests. Then it checks what it already holds. <strong>Two refusals with the same status can demand opposite actions.</strong></p>
<h2>Can the agent fix it without you?</h2>
<p>With no access token, the exchange gets ${sayReply(missing.reply)} asking for <code>${missing.reply.needs}</code>. A refresh token covering that scope lets the agent obtain a new key silently. A read-only grant can’t create write permission. That takes your approval. After sign-out the agent stays signed out.</p>
<figure><table style="table-layout:fixed"><tr><th>Company reply</th><th>Agent’s next move</th></tr>${choices.join('')}</table>
<figcaption>Separate runs, each with one problem. The sign-in example assumes approval.</figcaption></figure>
<h2>Which 400 risks the cart?</h2>
<p>With <code>invalid_session</code>, changing the Session ID would leave the broken seal in place. Fix the delegation and keep the cart. With <code>session_ended</code>, the old Session is finished. Its cart does not follow in this example. If the new Session also ends, stop.</p>
<details><summary>What about an unsupported version or extension?</summary><p>After fetching fresh discovery data, switch versions only if a different compatible choice exists, then send once more in a new Session. The draft gives no explicit repair for <code>extension_required</code>. This model tries a mutually supported extension in a new Session once, or stops. Unknown error names fall back to status handling.</p></details>
<aside>Based on the Poppy 1.0 draft of 13 November 2026. These are modelled exchanges. The example sizing service and its permission requirement are illustrative.</aside>`)
