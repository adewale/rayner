import { page } from '../page.ts'
import { next,start,SCOPES,SID,USER_IDS,AGENT,agentRequest,answer,type World,type PoppyEvent,type Scope } from '../../../scenes/explainers/poppy/model.ts'
// Evidence: poppy/model.test.ts checks draft §§3–8, including read-only scope and sign-out, plus fixtures/poppy-official.json.
function advance(w:World,event:PoppyEvent):World {
  const result=next(w,event)
  if(!('found' in result))throw Error(event)
  return result
}
function states(scopes:readonly Scope[]){
  const cart=advance(advance(start(scopes),'discover'),'cart')
  const approved=advance(cart,'sign-in')
  const linked=advance(approved,'exchange')
  return [cart,linked,advance(linked,'sign-out')] as const
}
const [before,read,beyond]=states(['orders:read'])
const [,both,after]=states(SCOPES)
const row=(label:string,w:World)=>`<tr><td>${label}</td>${(['order','exchange'] as const).map(op=>`<td>${answer(agentRequest(w,op)).status}</td>`).join('')}</tr>`
export default page("How does Poppy work?",`
<p>You ask your agent to exchange a jacket for a medium. Poppy, the Personal Agent Protocol, gives the shop two separate things to check. <strong>A signed Session header identifies the agent and the visit. An OAuth access token says what you’ve allowed it to do with your account.</strong></p>
<figure><b>One visit to example.com</b><p>Agent &nbsp; <code>${AGENT.name}</code><br>Visitor &nbsp; <code>${USER_IDS['example.com']}</code><br>Session &nbsp; <code>${SID}</code></p>
<figcaption>The same visit can include a cart, a browser page and a chat, all before you sign in.</figcaption></figure>
<h2>First, find the shop and establish a visit</h2>
<p>The agent reads the shop’s <code>poppy.json</code>, checks the domain and issuer, and learns how to reach its services. It signs a request to add the medium to the cart. That first verified request starts the Session. A one-time code can join a browser to it without passing an access token through the browser.</p>
<p>The visitor ID is a pseudonym specific to this Company. At shoes.example the same user is <code>${USER_IDS['shoes.example']}</code>. The shops can’t match these IDs alone.</p>
<h2>Now ask to change a past order</h2>
<p>The shop asks for <code>orders:write</code>. You can approve access through OAuth. Compare the same two requests with different grants. Each request gets a fresh signature covering its method and URL, plus a token hash when a token travels with it.</p>
<table><tr><th>Account access</th><th>Read order</th><th>Exchange</th></tr>
${row('Before sign-in',before)}${row('Read only',read)}${row('Read and write',both)}${row('After sign-out',after)}</table>
<p><b>401</b> means the account needs authorization here. <b>403</b> means the agent presented a valid token but lacks the write scope. <b>200</b> means the shop accepts the operation. Even a token with write permission must be paired with a header signed by the agent it was issued to.</p>
<aside>Sign-out revokes the refresh token. Both approval paths end with ${beyond.cart&&after.cart?'the medium still in the Session cart':'an empty cart'} and no account access. Recognizing a returning visitor and authorizing an exchange are separate decisions.</aside>
<small>This example models the Poppy 1.0 draft dated November 13, 2026. It checks access rules, without performing real signatures, approving transaction terms or keeping an order ledger.</small>`)
