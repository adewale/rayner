import { page } from '../page.ts'
import { genuine, attempt, receive, remember, FORGETFUL, TIME, WINDOW, clock, type Tamper } from '../../../scenes/explainers/poppy-sessions/model.ts'
// Evidence: poppy-sessions/model.test.ts verifies draft §§4.1, 5.1–5.3 and optional memory, plus the official kit fixture.
const original=genuine(), seal=original.session!, delegation=seal.poppy_dlg!
const mem=remember(FORGETFUL,original,receive(original,TIME.signed,'remembers'))
const row=(what:string,id:Tamper)=>{
  const {request,now}=attempt(id)
  return `<tr><td>${what}</td><td>${receive(request,now,'required').answer.status}</td><td>${receive(request,now,'remembers',mem).answer.status}</td></tr>`
}
export default page("What is inside the seal?",`
<p>A shop receiving a Poppy Session header can trace the request back to an agent’s published key. It can check <strong>who signed for which visit and which request</strong>. Account authority still comes from OAuth. And a valid signature alone can’t tell the shop whether it’s seen this message before.</p>
<h2>Follow a jacket exchange back to its signer</h2>
<figure>
<b>1 · Agent document</b><p><code>${seal.iss}</code> identifies the client. The shop checks that the document names itself and points to keys on the same domain.</p>
<b>2 · Delegation</b><p>Published key <code>${delegation.kid}</code> signs a delegation for key <code>${seal.kid}</code>, valid from ${clock(delegation.iat)} to ${clock(delegation.exp)}. This delegation names neither a user nor a Company.</p>
<b>3 · Request</b><p>The delegated key signs a fresh <code>${seal.typ}</code> at ${clock(seal.iat)}. Its header carries the delegation in <code>poppy_dlg</code>.</p>
<figcaption>The shop checks both signatures. The abbreviated keys here stand in for cryptography.</figcaption></figure>
<table>
<tr><th>Claim</th><th>What the shop checks or learns</th></tr>
<tr><td>aud</td><td>${seal.aud} is the intended Company.</td></tr>
<tr><td>sub, sid</td><td>Visitor ${seal.sub} is using Session ${seal.sid}.</td></tr>
<tr><td>htm, htu</td><td><code>${seal.htm} ${seal.htu}</code></td></tr>
<tr><td>ath</td><td>The hash matches the accompanying access token, which must belong to this client.</td></tr>
<tr><td>iat, jti</td><td>Time of issue and unique header ID <code>${seal.jti}</code>.</td></tr></table>
<h2>What if the same message arrives again?</h2>
<p>Assume the shop just accepted this exchange. Compare two shops applying the required checks. Only the second also remembers header IDs and associates each delegated key with the first visitor ID it saw.</p>
<table><tr><th>Next request</th><th>Required only</th><th>With memory</th></tr>
${row('Exact copy after 10 s','replay')}
${row('Exact copy after 120 s','late')}
${row('Used to read an order instead','url')}
${row('Same key, different visitor, no token','other-user')}</table>
<p>The early copy is within the ${WINDOW}-second window. One shop accepts it (200), the other recognizes its ID and rejects the header (400). Two minutes later the time check alone catches it. Changing the method or URL breaks the request match immediately.</p>
<p>In the last row someone holding the delegated key signs a fresh header. The first shop accepts that header but still needs account access (401). The second refuses the change of visitor (400).</p>
<aside>Memory records first use. If the other visitor appeared first, that ID would be the one remembered. The signature proves use of the key, without establishing who physically held it.</aside>
<small>Poppy 1.0 draft, November 13, 2026. The outcomes model verification and account checks. They don’t establish whether a repeated exchange would be processed twice.</small>`)
