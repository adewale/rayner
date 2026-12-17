import { page } from '../page.ts'
import { ADDR, REQUESTS, positions, TRUST_CODE, TRUST_KEYS, TRUST_LABEL, TABLE, type RequestKey } from '../../../scenes/explainers/trust-proxy/model.ts'
// Evidence: trust-proxy/model.test.ts compares both request properties with recorded Express 5.3.0 results, including alternate routes.
const walk=(key:RequestKey)=>positions(REQUESTS[key],2).filter(p=>p.verdict!=='unread').map(p=>`<li>${p.addr} · ${p.verdict==='answer'?'<strong>req.ip</strong>':'trusted by position'}</li>`).join('')
const label={sender:'Sender',proxy:'CDN',forged:'Supplied text'}
export default page("Which address should Express call the client?",`<p>Express starts with the socket peer and reads <code>X-Forwarded-For</code> from right to left. It stops at <strong>the first address it doesn’t trust</strong>. If it reaches the last address, that’s the answer. With the default trust setting off, it stops at the socket itself.</p>
<h2>Same sender, two routes</h2>
<p>Suppose only the load balancer and CDN are your proxies. Each appends the address it saw. The sender at ${ADDR.attacker} supplied ${ADDR.forged} in the incoming header. Your app uses <code>app.set('trust proxy', 2)</code>, so it skips two addresses by position.</p>
<figure><b>Via CDN and load balancer</b><ol>${walk('forged')}</ol>
<b>Via load balancer alone</b><ol>${walk('direct')}</ol>
<figcaption>These are the addresses in the order Express examines them. On the shorter route the sender occupies the position previously held by the CDN. Express skips the sender and accepts unverified text.</figcaption></figure>
<h2>Which settings work on both routes?</h2>
<table style="font-size:.82em"><tr><th>Trust</th><th>Via CDN</th><th>Short route</th></tr>${TRUST_KEYS.map(k=>`<tr><th>${TRUST_LABEL[k]}</th><td>${label[TABLE[k].forged.outcome]}</td><td>${label[TABLE[k].direct.outcome]}</td></tr>`).join('')}</table>
<p>Trusting every address gives a consistent answer here, but it’s consistently the unverified one. A list checks which machines you know instead of how many positions they occupy.</p>
<pre>app.set('trust proxy',
  ${TRUST_CODE.list})</pre>
<p>These are illustrative ranges. Use only addresses under your control that actually belong to trusted proxies. In this example the list stops at ${TABLE.list.direct.ip} on both routes and reports ${TABLE.list.client.ip} for an ordinary client arriving through the CDN.</p>
<p>Check every reachable route before relying on <code>req.ip</code> for rate limits. A proxy that replaces the incoming header or a network rule that requires the CDN changes this calculation.</p>`)
