import { page } from '../page.ts'
// Evidence: scenes/explainers/poppy-discovery/model.test.ts $$3–3.2 and fixtures/poppy-official.json. In-memory responses, no network.
import { discover, isStop, SERVERS, wellKnownUrl, AS_METADATA, GATE_NAME } from '../../../scenes/explainers/poppy-discovery/model.ts'
const check = (id:keyof typeof SERVERS)=>{
  const {start,web,known}=SERVERS[id]
  return discover(start,web,{known})
}
const shop=check('shop')
if (isStop(shop)) throw Error(shop.reason)
const rows=(['shop','uk','claim','copy','upload'] as const).map(id=>{
  const outcome=check(id)
  return `<tr><th>${SERVERS[id].start}</th><td>${isStop(outcome)?`<b>Stop at ${GATE_NAME[outcome.stopped]}</b><br>${outcome.reason}`:`${outcome.domain} verified with ${outcome.issuer}`}</td></tr>`
})
export default page('How does an agent know a poppy.json speaks for the shop?',`
<p>Anyone can name the shop’s sign-in server in a file. The decisive check runs in the other direction. <b>Does that server list this shop’s domain?</b></p>
<p>Start at <code>${wellKnownUrl(SERVERS.shop.start)}</code>. Follow HTTPS redirects. The final URL must still use the exact well-known path with no query. Here the last host is <code>${shop.domain}</code>, which must match the document’s <code>organization.domain</code>.</p>
<h2>Check both sides</h2>
<p>The domain’s OAuth protected resource metadata identifies its authorization server, called the issuer. Check the issuer’s own metadata too. Its identifier must match, and its <code>protected_resources</code> includes these two shop origins.</p>
<pre>${AS_METADATA.protected_resources.slice(0,2).join('\n')}</pre>
<figure><table><tr><th>Visit</th><th>Decision</th></tr>${rows.join('')}</table>
<figcaption>The UK shop shares the same Company identity. The false claimant can point to the real issuer but can’t add itself to that issuer’s list.</figcaption></figure>
<h2>What if no issuer comes back?</h2>
<p>A small shop like ${SERVERS.small.start} can operate without sign-in if discovery establishes there is no issuer and the file requests none. It uses signed-out Sessions only.</p>
<aside>A timeout at ${SERVERS.outage.start} proves nothing about removal. Stop discovery. Falling back to a new identity during an outage could split one Company into two.</aside>
<small>Worked examples from a simulation of the Personal Agent Protocol 1.0 draft. These checks establish which site speaks, not whether its proposals are safe.</small>`)
