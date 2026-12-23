import type { Diagram, DrawContext, DiagramPicture, PictureNote } from '../../../explain/drawing.ts';
import type { Mobject } from '../../../src/index.ts';
import { Group, keyed } from '../../../src/index.ts';
import type { Box } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio, type View } from '../../../explain/testing.ts';
import { regionBox, mermaid, card } from '../../../explain/drawing.ts';
import { having } from '../../../explain/model.ts';
import type { Having } from '../../../explain/model.ts';
import {
  CLIENT_IP,
  PLACEMENTS,
  endpointsOn,
  flows,
  frac,
  nodeIp,
  nodeShares,
  passes,
  percent,
  podsOf,
  q,
  ruleShares,
  rules,
  secondHop,
  seenSource,
  shares,
  value,
} from './model.ts';
import type { PlacementKey, Policy, Q } from './model.ts';
import { NODES, POLICY, flowPanel } from './picture.ts';
import type { FlowState } from './picture.ts';
import { counted, listed, numberWord } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

// Sources: kubernetes/kubernetes at tag v1.37.1 and kubernetes/website at commit 0c2509f; the lines each
// claim rests on are quoted in model.ts and beside the steps below.
const K8S = 'https://github.com/kubernetes/kubernetes/blob/v1.37.1/';
const WEB = 'https://github.com/kubernetes/website/blob/0c2509f55f9de644acef9232e4ec1ab6cbd01dcc/content/en/docs/';

// excalidraw was tried first: its hatched fills, recoloured and thickened by a mark, hid the marked labels.
const STYLE = 'github-light';

/**
 * The cluster as an architecture diagram: the load balancer under three node groups, each node's address
 * at the bottom of its group and its pods in a row over it. Every edge names its ports, and the align
 * lines hold the addresses in one row and each node's pods in a row, so the nodes keep their order and
 * shape in all three placements (captured and compared for each). With the load balancer above, its
 * edges crossed the group headers. Under Cluster one more edge draws a second hop, from Node 3 to the
 * last pod on Node 2.
 */
function cluster(counts: readonly number[], policy: Policy): string {
  const pods = podsOf(counts);
  const lines = [
    mermaid.frontMatter({ architecture: { fontSize: 24, iconSize: 60 } }),
    'architecture-beta',
    '  service lb(internet)[Load balancer]',
  ];
  counts.forEach((_, j) => {
    // The group's own title would sit in its header, where a pod's box can cover it; the node's name
    // goes in its address's label instead.
    lines.push(`  group n${j + 1}[ ]`, `  service k${j + 1}(server)[${NODES[j]} · ${nodeIp(j)}] in n${j + 1}`);
    for (const p of pods) if (p.node === j) lines.push(`  service ${p.id}(disk)[Pod ${p.id}] in n${j + 1}`);
  });
  lines.push('  lb:L --> B:k1', '  lb:T --> B:k2', '  lb:R --> B:k3');
  for (const p of pods) lines.push(`  k${p.node + 1}:T --> B:${p.id}`);
  if (policy === 'cluster') lines.push(`  k3:L --> R:${hopTarget(counts)}`);
  lines.push('  align row k1 k2 k3');
  counts.forEach((_, j) => {
    const own = pods.filter((p) => p.node === j);
    if (own.length > 1) lines.push(`  align row ${own.map((p) => p.id).join(' ')}`);
  });
  return lines.join('\n');
}
/** The pod the drawn second hop reaches: the last pod on Node 2, which every placement has. */
const hopTarget = (counts: readonly number[]) =>
  podsOf(counts)
    .filter((p) => p.node === 1)
    .at(-1)!.id;

const podList = (ids: readonly string[]) => (ids.length === 1 ? `Pod ${ids[0]}` : `Pods ${listed(ids)}`);
const nodeList = (nodes: readonly number[]) => listed(nodes.map((j) => NODES[j]!));
/** "Node 1 runs 3 pods, Node 2 runs 1 and Node 3 runs none." */
const placementWords = (counts: readonly number[]) =>
  listed(counts.map((n, j) => `${NODES[j]} runs ${n === 0 ? 'none' : j === 0 ? counted(n, 'pod') : n}`));
/** "1 in 4" for a fraction. */
const inN = (x: Q) => (x[0] === 0 ? 'none' : x[0] === x[1] ? 'all' : `${x[0]} in ${x[1]}`);
/** Pods grouped by share, largest share first: [[share, ids], ...]. */
function byShare(s: Record<string, Q>): [Q, string[]][] {
  const groups = new Map<string, [Q, string[]]>();
  for (const [id, share] of Object.entries(s)) {
    const key = frac(share);
    if (!groups.has(key)) groups.set(key, [share, []]);
    groups.get(key)![1].push(id);
  }
  return [...groups.values()].sort((a, b) => value(b[0]) - value(a[0]));
}
/** A card line for each share: "pods a, b, c" → "1/6 each (16.7%)". */
const shareRows = (s: Record<string, Q>) =>
  byShare(s).map(
    ([share, ids]) =>
      [podList(ids), `${frac(share)}${ids.length > 1 ? ' each' : ''} (${percent(share)})`] as const,
  );

// The widest Cluster topology needs the full stage width to keep every
// imported service label above the completed-view readability floor.
const DIAGRAM: Box = [-8, -1.25, 8, 3.2];
/** What the steps record, accumulated: the fields the views below draw from. The setup is recorded first; each other part from the step that records it. */
interface TrafficState {
  policy: Policy;
  placement: number[];
  client: string;
  flow?: Record<Policy, FlowState>;
  hops?: Record<Policy, Q>;
  chain?: ReturnType<typeof rules>;
  chainShares?: Q[];
  secondHop?: Q;
  passes?: boolean[];
  shares?: Record<string, Q>;
  seen?: string;
}
const BELOW: Box = [-7.55, -4.25, 7.55, -1.45];
const SIZE = 0.24;

export default explain({
  meta: {
    sources: [
      K8S + 'pkg/proxy/iptables/proxier.go#L390-L392',
      K8S + 'pkg/proxy/iptables/proxier.go#L1454-L1472',
      K8S + 'pkg/proxy/iptables/proxier.go#L853-L866',
      K8S + 'pkg/proxy/iptables/proxier.go#L1099-L1151',
      K8S + 'pkg/proxy/iptables/proxier.go#L1198-L1213',
      K8S + 'pkg/proxy/iptables/proxier_test.go#L816',
      K8S + 'pkg/proxy/healthcheck/service_health.go#L241-L272',
      K8S + 'cmd/kube-proxy/app/server_linux.go#L49-L53',
      K8S + 'pkg/proxy/ipvs/proxier.go#L91-L92',
      WEB + 'tutorials/services/source-ip.md',
      WEB + 'tasks/access-application-cluster/create-external-load-balancer.md#preserving-the-client-source-ip',
    ],
    // The sentences that reach beyond the scenario on screen, and the tests that hold them.
    claims: [
      ...checkedBy(
        'model.test.ts: under Cluster every outside request',
        'every pod sees a node’s address',
        'kube-proxy marks every outside request for source NAT',
      ),
      ...checkedBy(
        'model.test.ts: the shares sum to 1',
        'hand every request to a pod',
        'only the pods on that node',
        'each node’s rules list only its own pods',
        'Node 1’s rules list only its own pods',
        'Node 1 lists only its',
        'every node lists all',
      ),
      { says: 'always matches', test: 'model.test.ts: then a rule that always matches' },
      { says: 'every pod gets the same', shown: true as const },
      { says: 'every pod bar collects', shown: true as const },
      { says: 'every pod ends at', shown: true as const },
      { says: 'every node passes the health check', shown: true as const },
    ],
  },
  settings: [
    setting('policy', 'externalTrafficPolicy', [['local', 'Local'], ['cluster', 'Cluster']]),
    {
      id: 'pods',
      label: 'Pods on nodes 1, 2, 3',
      default: '3-1-0',
      options: (Object.keys(PLACEMENTS) as PlacementKey[]).map((k) => ({ value: k, label: PLACEMENTS[k].join(', ') })),
    },
  ] as const,
  style: STYLE, headingSize: 0.6,
  model: (options): TrafficState => ({ policy: options.policy, placement: [...PLACEMENTS[options.pods]], client: CLIENT_IP }),
  shown: {} as DiagramPicture,
  narrative(say) {
    const answer = this.answer;
    const { policy, placement: counts } = this.state;
    const pods = podsOf(counts), n = pods.length;
    // ------------------------------------------------------------------ topology
    const localShare = shares(counts, 'local'), clusterShare = shares(counts, 'cluster');
    const share = policy === 'local' ? localShare : clusterShare;
    const ranked = byShare(share), even = ranked.length === 1;
    say('topology', {
      render: paintTopology,
      predict: {
        options: ['Yes', 'No'],
        answer: even ? 'Yes' : 'No',
        reveal: 'shares',
      },
      title: `Who gets the next 600 requests?`,
      line: `With externalTrafficPolicy ${POLICY[policy]}, will the pods get equal shares?`,
      caption: `Your Kubernetes Service runs ${n} identical pods. You expect 600 requests, each on a new connection. Can you budget for ${600 / n} per pod?\n\n${placementWords(counts)}. Here the load balancer picks healthy nodes with equal probability. Each node’s kube-proxy rules hand every request to a pod. Under externalTrafficPolicy Cluster, any pod of the Service is eligible. Under Local, only the pods on that node.` });
    // ------------------------------------------------------------------ rules
    // The chain shown: every pod under Cluster (the same on every node); Node 1's own pods under Local.
    const chainPods = endpointsOn(counts, policy, 0).map((p) => p.id);
    const chain = rules(chainPods),
      each = ruleShares(chainPods.length);
    const spelled = chain
      .map((r) => (r.probability ? `1/${Math.round(1 / Number(r.probability))}` : 'always'))
      .join(', ');
    say('rules', {
      render: paintRules,
      title:
        policy === 'cluster'
          ? `Each node’s rules pick one of all ${n} pods`
          : `Under Local, each node’s rules list only its own pods`,
      line:
        chainPods.length === 1
          ? 'Node 1’s single rule always matches, so its one pod gets it all.'
          : `Probabilities 1/(n−i) give each pod ${frac(each[0]!)} of the node’s requests.`,
      // proxier.go:1464-1471: rule i of n has --probability 1/(n-i); the last has none and always matches.
      caption:
        `A request reaches Node 1. In iptables mode kube-proxy tries one rule per eligible pod, in order. The last always matches, which sounds like an advantage.\n\nIt isn’t. With three pods the first rule takes a third, the second takes half of the remaining two thirds and the last takes the rest. A third each.\n\n${policy === "cluster" ? `Under Cluster every node lists all ${n} pods.` : `Under Local Node 1 lists only its ${counted(chainPods.length, "pod")}.`}${chainPods.length > 1 ? ` The panel shows ${spelled}.` : ""} How much reaches Node 1?` });
    const localNode = nodeShares(counts, 'local'), clusterNode = nodeShares(counts, 'cluster');
    const node = policy === 'local' ? localNode : clusterNode;
    const target = policy === 'cluster' ? hopTarget(counts) : 'a';
    const hop = secondHop(counts, 'cluster');
    const health = counts.map((_, j) => passes(counts, policy, j));
    const healthy = health.flatMap((ok, j) => ok ? [j] : []);
    const leave = counts.map((c) => q(n - c, n));
    if (policy === 'cluster') {
      say('second-hop', {
        render: paintSecondHop,
        title: `Under Cluster, ${inN(hop)} requests leave the node they reach`,
        line: `Node 3 can pick pod ${target} on Node 2 because both nodes list the same ${n} pods.`,
          // source-ip.md:204-209: the node that receives the packet sends it on to the node with the endpoint.
          caption: `All three nodes can reach the whole pool under Cluster, so each expects a third of the connections, or 200. A request enters Node 3. Its rules choose pod ${target} on Node 2. That costs another hop.\n\nThe chance of forwarding depends on how many eligible pods live elsewhere: ${counts.map((_, j) => `${inN(leave[j]!)} on ${NODES[j]}`).join(", ")}. Will the pods get equal shares?` });
    }
    const failing = health.flatMap((ok, j) => ok ? [] : [j]);
    if (!(policy === 'cluster')) {
      say('health', {
        render: paintHealth,
        title: failing.length
          ? `${nodeList(failing)} runs no pod, so it fails the health check`
          : 'Every node runs a pod, so every node passes the health check',
        line: `${nodeList(healthy)} answer 200 and each get ${frac(node[healthy[0]!]!)} of requests.`,
          // service_health.go:257-261: 200 when the node has local endpoints, 503 when it has none.
          // source-ip.md:362-363: nodes without endpoints fail the load balancer's health checks.
          caption: `The load balancer asks each node whether it can serve this Service. Under Local, kube-proxy answers 200 if the node has an eligible local pod, 503 if it has none. ${failing.length ? `${nodeList(failing)} drops out.` : "All three pass."}\n\n${nodeList(healthy)} each expect ${frac(node[healthy[0]!]!)} of the connections. That’s ${600 / healthy.length} apiece. A single pod is enough to earn a node its full share. Will the pods themselves get equal shares?` });
    }
    // ------------------------------------------------------------------ shares
    const top = ranked[0]!,
      low = ranked.at(-1)!;
    const ratio = value(top[0]) / value(low[0]);
    say('shares', {
      render: paintShares,
      title: even
        ? `Yes. Each pod gets ${frac(top[0])} of the requests`
        : `No. ${podList(top[1])} ${top[1].length > 1 ? 'get' : 'gets'} ${frac(top[0])} of the requests. ${podList(low[1])} ${low[1].length > 1 ? `get ${frac(low[0])} each` : `gets ${frac(low[0])}`}`,
      line:
        policy === 'cluster'
          ? `Each node splits its 1/3 among all ${n} pods.`
          : `Node 1 gets ${frac(node[0]!)}. Its ${counted(counts[0]!, 'pod')} ${counts[0] === 1 ? 'keeps it all' : `get ${frac(share.a!)} each`}.`,
      caption:
        `${answer}. ${policy === "cluster" ? `Each of the three nodes sends an expected 1/${n} of its 200 connections to each pod. Together those contributions add up to ${600 / n} per pod.` : `${nodeList(healthy)} each receive an expected ${600 / healthy.length}. ${counts[0] === 1 ? "Node 1 gives its whole share to its one pod." : `Node 1 splits its share among ${counted(counts[0]!, "pod")}.`} ${even ? `The other healthy nodes make the same split, so every pod gets the same expected ${600 / n} connections.` : `That gives pod ${low[1][0]} an expected ${600 * value(low[0])}. Pod ${top[1][0]} has its node to itself and expects ${600 * value(top[0])}. It expects ${ratio} times the traffic even though the load balancer divided its work evenly.`}`}\n\nThese are averages. A real batch of 600 can land differently.` });
    // ------------------------------------------------------------------ flow: both policies as bands
    const localRanked = byShare(localShare);
    const lUneven = localRanked.length > 1,
      lHigh = localRanked[0]!,
      lLowest = localRanked.at(-1)!;
    const fedBy = (id: string) => pods.find((p) => p.id === id)!.node;
    const localCuts = counts.flatMap((c, j) =>
      c === 0
        ? [`${NODES[j]} gets no band`]
        : c === 1
          ? [`${NODES[j]}’s whole ${frac(localNode[j]!)} goes to pod ${pods.find((p) => p.node === j)!.id}`]
          : [`${NODES[j]} cuts its ${frac(localNode[j]!)} into ${numberWord(c)} bands of ${frac(localShare[pods.find((p) => p.node === j)!.id]!)}`],
    );
    say('flow', {
      render: paintFlow,
      predict: {
        prompt: 'With two pods on each of two healthy nodes and none on the third, which policy gives each pod a quarter?',
        options: ['Cluster alone', 'Local alone', 'Both'],
        answer: 'Both',
        reveal: 'compare',
      },
      title: lUneven
        ? `Under Local, ${NODES[fedBy(lHigh[1][0]!)]}’s whole ${frac(localNode[fedBy(lHigh[1][0]!)]!)} flows into pod ${lHigh[1][0]}`
        : `Both policies give each pod ${frac(lHigh[0])}; only Cluster’s bands cross nodes`,
      line: 'Width shows expected share. Each coloured bar gives the node number and its fraction.',
      caption:
        `Here are both policies for the same pods. Each node’s connections are a band of its own colour. Under Cluster each node’s ${frac(clusterNode[0]!)} fans out to all ${n} pods, so every pod bar collects ${numberWord(counts.length)} colours and ends at ${frac(q(1, n))}.\n\nUnder Local each colour stays on its own node. ${lUneven ? `${localCuts[fedBy(lLowest[1][0]!)]}. That makes pod ${lHigh[1][0]}’s band ${value(lHigh[0]) / value(lLowest[0])} times as wide as pod ${lLowest[1][0]}’s.` : `Here every pod ends at ${frac(lHigh[0])} under either policy. Could the application tell the difference?`}` });
    if (policy === 'cluster') {
      say('snat', {
        render: paintAddress,
        title: 'The pod sees the node’s address, not the client’s',
        line: `Node 3 swaps ${CLIENT_IP} for its own address, ${nodeIp(2)}.`,
          // proxier.go:1104-1110: under Cluster every packet in the external chain is marked for masquerade,
          // "in case we cross nodes"; source-ip.md:205 "node2 replaces the source IP address (SNAT)".
        caption: `Under Cluster, kube-proxy marks every outside request for source NAT, in case it crosses nodes. Node 3 replaces the client’s address, ${CLIENT_IP}, with its own, ${nodeIp(2)}, and pod ${target} sees that. Requests that stay on their node are rewritten too.` });
    }
    if (!(policy === 'cluster')) {
      say('local-path', {
        render: paintAddress,
        title: 'The request stays on its node and keeps the client’s address',
        line: `Pod a sees ${CLIENT_IP}: no source NAT and no second hop.`,
          // proxier.go:1104-1146: under Local no masquerade rule applies to outside traffic, which goes to
          // the local chain; source-ip.md:219-222 "kube-proxy only proxies proxy requests to local endpoints".
        caption: `Node 1’s rules list only its own pods, so the request never leaves Node 1, and kube-proxy adds no source NAT for it. Pod a sees the client’s address, ${CLIENT_IP}. Under Local no outside request takes a second hop.` });
    }
    // Two pods on each of two nodes: the placement the flow step's prediction asks about.
    const pairNode = nodeShares(PLACEMENTS['2-2-0'], 'local'), pairShare = shares(PLACEMENTS['2-2-0'], 'local');
    say('compare', {
      render: paintCompare,
      title: `Can the access log tell the policies apart?`,
      line: `Cluster sends ${inN(hop)} requests to another node; Local sends none.`,
      caption:
        `${counts[2] ? "With one pod on each node, Local gives it the node’s third. Cluster gives it a third of each of three nodes’ shares." : `${counts[0] === counts[1] ? "Here each healthy node runs two pods. Local splits" : `Suppose one pod moved from Node 1 to Node 2. That is the ${PLACEMENTS["2-2-0"].join(", ")} setting. Local would split`} each node’s ${frac(pairNode[0]!)} in two, so all ${numberWord(podsOf(PLACEMENTS["2-2-0"]).length)} pods ${counts[0] === counts[1] ? "get" : "would get"} ${frac(pairShare.a!)}, as under Cluster.`}\n\nEqual shares alone cannot identify the policy. In this setup the address in the log can. Under Cluster every pod sees a node’s address. Under Local it sees the client’s.` });
    // The remedy weighs each node by its pods: with 3, 1, 0 that is 3/4 and 1/4 of the traffic.
    const uneven = PLACEMENTS['3-1-0'], unevenPods = podsOf(uneven).length;
    say('caveats', {
      render: paintCaveats,
      title: `Weighting nodes by pod count would even the shares`,
      line: 'Shares are iptables-mode averages; IPVS defaults to round robin.',
      // ipvs/proxier.go:91-92 defaultScheduler "rr"; service_health.go:255 the weight header;
      // create-external-load-balancer.md:161 "some cloud providers do not let you configure different weights".
      caption:
        `Suppose you need the client’s address with pods placed ${uneven.join(", ")}. If the load balancer sent ${percent(q(uneven[0]!, unevenPods))} of the traffic to Node 1 and ${percent(q(uneven[1]!, unevenPods))} to Node 2, all ${numberWord(unevenPods)} pods would expect ${600 / unevenPods} of our 600 connections. The health check reports pod counts, but some cloud load balancers cannot use them as weights.\n\nBefore budgeting for a pod, check how the load balancer chooses a node and which pods that node can reach.` });

    const { scene: canvas, stage: s } = studio(this);
    const groups = counts.map((_, j) => `group:n${j + 1}`);
    const ink = s.look.ink,
      paper = s.look.paper;
    /** Both policies' flows, from what the flow step records. */
    const flowPictures = (st: Having<TrafficState, 'flow'>) => ({
      cluster: flowPanel(st.placement, 'cluster', st.flow.cluster, -3.85, ink, paper, st.policy === 'cluster'),
      local: flowPanel(st.placement, 'local', st.flow.local, 3.85, ink, paper, st.policy === 'local'),
    });

    const above = (id: string, text: string): PictureNote => ({ id, text, side: 'above', size: SIZE }),
      below = (id: string, text: string): PictureNote => ({ id, text, side: 'below', size: SIZE });
    let d: Diagram;
    let clusterView: () => View<Mobject, TrafficState, DiagramPicture>;
    let showCluster: (picture: DiagramPicture) => PromiseLike<void>;
    let mark: (ids: string[], color: string, as: string) => PromiseLike<void>;
    let annotate: (notes: PictureNote[]) => PromiseLike<void>;
    let showNetwork: () => Promise<void>;
    let ingress: number;
    let followRequest: () => Promise<void>;

    async function paintTopology() {
      d = await s.show({ source: cluster(counts, policy) }, { box: DIAGRAM });
      clusterView = () => s.diagramView(d, (_, shown) => shown);
      clusterView();
      // A route replaces the previous marks. Its notes arrive afterwards, over those marks.
      showCluster = (picture: DiagramPicture) => {
        return s.action({ shown: picture });
      };
      mark = (ids: string[], color: string, as: string) =>
        showCluster({ marks: Object.fromEntries(ids.map(id => [id, { color, as }])) });
      annotate = (notes: PictureNote[]) => showCluster({ ...canvas.shown, notes });
      showNetwork = async () => {
        await s.action({ draw: d });
        await showCluster({});
      };
      await s.card(st => ({
        rows: [
          ['externalTrafficPolicy', POLICY[st.policy]],
          ['Pods on nodes 1, 2, 3', st.placement.join(', ')],
          ['Client address', st.client],
          ['kube-proxy mode', 'iptables, the Linux default'],
        ],
        at: BELOW, size: SIZE,
      }));
    }

    async function paintRules() {
      await s.action({ draw: d });
      // The whole cluster stays in view, so Node 2 and Node 3 are never cut off at the edge.
      const nodes = policy === 'cluster' ? ['k1', 'k2', 'k3'] : ['k1'];
      await mark(nodes, d.emphasis, 'chain shown');
      canvas.state.chain = chain;
      canvas.state.chainShares = each;
      // The real chain lists KUBE-SEP-<hash> targets; here each target is named by its pod. The panel is
      // a view of the chain the step records: each rule's probability and the pod it jumps to.
      await s.code(state => {
        const st = having(state, 'chain');
        return {
          lines: [
            `# ${st.policy === 'cluster' ? 'KUBE-SVC' : 'KUBE-SVL'} chain on ${st.policy === 'cluster' ? 'every node' : 'Node 1'}`,
            ...(st.chain.length > 1 ? ['# Prefix: -m statistic --mode random'] : []),
            ...st.chain.map(({ pod, probability }) =>
              probability ? `--probability ${probability} -j pod ${pod}` : `-j pod ${pod}  # always`,
            ),
          ],
          at: BELOW, size: 0.22, key: 'traffic-rules',
        };
      });
      // Each pod in the chain says its share of the node's requests.
      await annotate(chain.map(({ pod }, i) => above(pod, frac(each[i]!))));
      ingress = policy === 'cluster' ? 2 : 0;
      const via = `k${ingress + 1}`;
      const path: [string, string][] = [['lb', via], [via, target]];
      // Replay the same request when the question changes from routing to source address.
      followRequest = async () => {
        await d.walk(path);
        await showCluster({ marks: d.trail(path) });
      };
    }

    async function paintSecondHop() {
        await showNetwork();
        await followRequest();
        // Nodes 2 and 3 say how many of the requests they get they send on (Node 1's share is in the caption).
        canvas.state.secondHop = hop;
        await annotate([1, 2].map((j) => below(`k${j + 1}`, `${inN(leave[j]!)} leave`)));
    }

    async function paintHealth() {
        await showNetwork();
        canvas.state.passes = health;
        if (failing.length) {
          const failed = failing.flatMap((j) => [groups[j]!, `k${j + 1}`]);
          await mark(failed, s.look.bad, 'fails the health check');
        }
        await annotate(counts.map((c, j) => below(`k${j + 1}`, `${health[j] ? '200' : '503'}, ${counted(c, 'local pod')}`)));
    }

    async function paintShares() {
      await showNetwork();
      canvas.state.shares = share;
      await annotate(Object.entries(share).map(([id, fraction]) => above(id, percent(fraction))));
    }

    async function paintFlow() {
      canvas.shown = {};
      canvas.state.flow = {
        cluster: { nodes: clusterNode, bands: flows(counts, 'cluster'), shares: clusterShare },
        local: { nodes: localNode, bands: flows(counts, 'local'), shares: localShare },
      };
      // Both panels are one view of the recorded flows.
      await s.action({ draw: (state) => {
        const both = flowPictures(having(state, 'flow'));
        return new Group(both.cluster.group, both.local.group);
      },
        describe: () => {
          const both = flowPictures(having(canvas.state, 'flow'));
          return `${both.cluster.words()} ${both.local.words()}`;
        },
      });
      // A phone opens on this scenario's own policy; the other panel is the next stop of the tour.
      s.opening('traffic-flow:' + policy);
    }

    async function paintAddress() {
      await s.action({ draw: d.reveal('rest') });
      clusterView();
      await followRequest();
      canvas.state.seen = seenSource(policy, ingress);
      await annotate([
        ...(policy === 'cluster' ? [below('lb', `from ${CLIENT_IP}`)] : []),
        above(target, `from ${canvas.state.seen}`),
      ]);
    }

    async function paintCompare() {
      await showNetwork();
      canvas.state.hops = { cluster: hop, local: secondHop(counts, 'local') };
      // Each policy's card is a view of its recorded shares and second hop.
      const half = (p: Policy, box: Box) =>
        (state: TrafficState, drawing: DrawContext) => {
          const { flow, hops } = having(state, 'flow', 'hops');
          const panel = card(drawing, [
            ...shareRows(flow[p].shares),
            ['Second hop', inN(hops[p])],
            ['Pod sees', p === 'local' ? 'client address' : 'node address'],
          ], { at: box, align: 'top', size: SIZE, title: POLICY[p], key: `traffic-compare:${p}` });
          // Review the same labelled shares even when a different placement changes row counts.
          keyed(panel.values.get('Second hop')!, `${panel.key}:hop`);
          keyed(panel.values.get('Pod sees')!, `${panel.key}:source`);
          for (const [label, value] of panel.values)
            if (label !== 'Second hop' && label !== 'Pod sees') {
              keyed(panel.labels.get(label)!, `${panel.key}:pods:${label}`);
              keyed(value, `${panel.key}:share:${label}`);
            }
          return panel;
        };
      const left = half('cluster', regionBox(BELOW, { right: -0.15 })),
        right = half('local', regionBox(BELOW, { left: 0.15 }));
      await s.action({ add: [left, right] });
    }

    async function paintCaveats() {
      await s.action({ draw: d });
      await s.card(
        [
          ['Mode', 'iptables; IPVS uses round robin'],
          ['Load balancer', 'equal share per healthy node'],
          ['Health check header', 'X-Load-Balancing-Endpoint-Weight'],
          ['Topology-aware routing', 'not modelled'],
          ['Session affinity', 'not modelled'],
        ],
        { at: BELOW, size: SIZE },
      );
    }
  },
});
