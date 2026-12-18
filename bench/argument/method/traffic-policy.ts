import { page } from '../page.ts'
import {story,seenSource,type PlacementKey,type Policy} from '../../../scenes/explainers/traffic-policy/model.ts'
// Evidence: traffic-policy/model.test.ts checks kube-proxy v1.37.1 probability strings and a two-endpoint chain. The shares are model predictions.
const plot=(key:PlacementKey,policy:Policy)=>{
  const s=story(key,policy)
  return `<figure><b>${policy==='local'?'Local':'Cluster'} · ${s.counts.join(' / ')} pods</b>
  <p>Incoming shares by node &nbsp; ${s.nodeShares.join(' · ')}</p>
  ${s.pods.map(p=>{
    const share=s.shares[p]!, [n,d]=share.split('/').map(Number)
    return `<div style="display:flex;align-items:center;gap:8px"><code>${p}</code><span style="width:${130*n!/(d||1)}%;height:14px;background:#17665f"></span>${share}</div>`
  }).join('')}
  <p>Cross-node share &nbsp; ${s.secondHop}</p>
  <figcaption>For traffic entering through node 1, pods see ${seenSource(policy,0)}.</figcaption></figure>`
}
export default page("How does traffic policy divide requests among pods?",`
<p>A cloud load balancer sends equal shares to healthy <strong>nodes</strong>. Each node then selects a pod. Kubernetes’ <code>externalTrafficPolicy</code> changes who can receive traffic at both steps. An even split at the first step can turn into a threefold difference at the second.</p>
<h2>Local keeps the traffic on its entry node</h2>
<p>Node 1 runs a, b and c. Node 2 runs d. Node 3 has no local pod, so it fails the load balancer’s health check. The first two nodes each get half.</p>
${plot('3-1-0','local')}
<p>Each pod on node 1 gets a third of a half, or 1/6. Pod d keeps its node’s whole half. Imagine 600 independent connections. Expect about 100 per pod on node 1 and 300 for d.</p>
<details><summary>How does an iptables chain make thirds?</summary><p>The first rule takes 1/3. The second takes half of the 2/3 remaining, another 1/3. The last gets all that’s left, also 1/3. Later rules see fewer connections.</p></details>
<h2>Cluster lets every node choose any pod</h2>
${plot('3-1-0','cluster')}
<p>All three nodes receive traffic. Each splits its third four ways, so each pod gets 1/12 from each node, totaling 1/4. Only one of the three entry nodes hosts any given destination. Two thirds of traffic crosses nodes. On this path source NAT also replaces the client address with the entry node’s address.</p>
<h2>Can Local give even shares too?</h2>
<p>Move c to node 2 and keep the total number of pods fixed.</p>
${plot('2-2-0','local')}
<aside>Now each half splits in two. Equal shares alone can’t identify the policy. These are long-run averages for kube-proxy iptables mode with equal node weights, independent connections and no affinity. Reusing a connection can send many requests to one pod.</aside>`)
