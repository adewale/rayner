import { page } from '../page.ts'
import { start, next, DEVICE, TASK, CLIENT, ISSUER, refreshTokenOf, type SignInEvent, type World } from '../../../scenes/explainers/poppy-sign-in/model.ts'
// Evidence: poppy-sign-in/model.test.ts checks draft §§4–5, 10, fixtures/poppy-official.json and RFC 7636 Appendix B.
function move(w:World, ...events:SignInEvent[]){
 for (const event of events) {
  const updated=next(w,event)
  if(!('flow' in updated)) throw Error(event)
  w=updated
 }
 return w
}
const approved=move(start('direct'),'ask','approve-read')
const first=move(approved,'collect')
const pending=move(first,'ask','approve-all')
const full=move(pending,'collect')
const steps=[approved,first,pending,full]
const labels=['Approve read only','Collect tokens','Approve both on a new request','Collect new tokens']
const poll=move(start('device'),'ask','collect')
export default page("How do you give your agent a key without giving it your password?",`<p>In Poppy you sign in on the shop’s own page. The agent gets an access token for the permissions you approve and a refresh token to get fresh access. The shop can recognize the agent as a separate client and revoke its access independently.</p>
<h2>Ask for an exchange</h2>
<p>To find the order and arrange an exchange, the agent requests <code>${TASK.join(' ')}</code>. Suppose you approve reading alone. The token response explicitly names <code>${first.holds!.scopes.join(' ')}</code>. The agent can look up the order but can’t make the exchange yet.</p>
<figure><table style="font-size:.83em"><tr><th>What just happened</th><th>Can read?</th><th>Can exchange?</th></tr>${steps.map((w,i)=>`<tr><td>${labels[i]}</td>${TASK.map(scope=>`<td>${w.holds?.scopes.includes(scope)?'<b>Yes</b>':'No'}</td>`).join('')}</tr>`).join('')}</table>
<figcaption>Approval and delivery are separate. While the second sign-in is pending, the first refresh token <code>${refreshTokenOf(pending)!.value}</code> still works. On receipt the agent replaces it with <code>${refreshTokenOf(full)!.value}</code> and revokes the old one.</figcaption></figure>
<p>This is why the second request includes both scopes. The replacement needs everything the task still requires.</p>
<h2>How the tokens arrive</h2>
<p><b>Direct Sign-In.</b> Your browser brings a one-use code back to the agent’s registered callback at <code>${CLIENT.redirect_uris[0]}</code>. The agent checks state and verifies that <code>iss</code> matches <code>${ISSUER.issuer}</code>. It exchanges the code using its signed client assertion, the original redirect address and the PKCE verifier. A response from a different issuer fails even if it contains a code.</p>
<p><b>Device Sign-In.</b> You can approve on another device. The agent checks the verification host and shows Example Company and example.com alongside the link. You enter a code like <code>${DEVICE.user_code}</code> if needed. The agent polls with its device code and client assertion. Before approval the answer is <code>authorization_${poll.last!.kind}</code>. After approval a poll delivers the tokens.</p>
<h2>Turning it off</h2>
<p>Sign out through the agent or disconnect it in the shop’s account settings. Both revoke the agent’s refresh tokens. The Poppy Session can continue signed out. Sharing your password instead would make the agent look like you to the shop.</p>
<small>Based on the Personal Agent Protocol 1.0 draft, §§4–5 and 10. The examples model the rules and use illustrative token names. They don’t perform a live authorization.</small>`)
