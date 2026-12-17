import { page } from '../page.ts'
import { VERIFIER, GUESS, pkceChallenge, redeem } from '../../../scenes/explainers/oauth-pkce/model.ts'

// Evidence: oauth-pkce/model.test.ts tests RFC 7636 Appendix B against node:crypto, and redemption in model only.
const challenge = pkceChallenge(VERIFIER)
const attempts = [
  ['No PKCE','Other app','Code alone',redeem(undefined,undefined)],
  ['S256','Other app','Code + guess',redeem(challenge,GUESS)],
  ['S256','Client','Code + verifier',redeem(challenge,VERIFIER)]
]

export default page('Why stealing an authorization code is not enough',`
<p>The redirect carries the authorization code. With PKCE, the client must also present a fresh secret called the <strong>verifier</strong>. It keeps that secret out of the redirect.</p>
<p>Imagine a phone app catches a redirect meant for your public client. Give it every advantage. It knows the client ID, can repeat the redirect URI and can contact the token endpoint first.</p>
<figure><table><tr><th>Binding</th><th>First caller</th><th>Proof sent</th><th>Result</th></tr>
${attempts.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</table>
<figcaption>Each row starts with a fresh, valid code. Even a single-use code needs protection against the wrong app getting there first.</figcaption></figure>
<h2>How can the server check a secret it hasn’t seen?</h2>
<ol>
<li>For this sign-in the client creates a random verifier. It sends its S256 challenge in the authorization request through the browser.</li>
<li>The server associates the challenge with the issued code. The redirect carries the code back.</li>
<li>The client sends the code and verifier directly to the token endpoint over TLS. The server hashes and encodes that verifier and checks for an exact match with the stored challenge.</li>
</ol>
<details><summary>What if the other app saw the challenge too?</summary>
<p>In the public RFC 7636 example, <code>base64url(SHA256(verifier))</code>, without padding, gives these values.</p>
<p>Verifier<br><code>${VERIFIER}</code></p>
<p>Challenge<br><code>${challenge}</code></p>
<p>Trying the challenge itself as a verifier returns <b>${redeem(challenge,challenge)}</b>. Finding a matching input for a fresh secret made from 32 random bytes is infeasible. With the older plain method the challenge itself would expose the secret.</p></details>
<p>A fixed secret embedded in every copy of the client can be extracted. Generate a new verifier each time and guard it until redemption. PKCE cannot rescue a client that leaks both values.</p>
`)
