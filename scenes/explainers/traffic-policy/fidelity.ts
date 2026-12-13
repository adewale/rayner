import assert from 'node:assert/strict';
import type { FidelityRun } from '../../../test/lib/fidelity.ts';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState } from '../../../explain/testing.ts';
import {
  CLIENT_IP,
  PLACEMENTS,
  endpointsOn,
  flows,
  nodeShares,
  passes,
  ruleShares,
  rules,
  secondHop,
  seenSource,
  shares,
} from './model.ts';
import type { PlacementKey, Policy } from './model.ts';

/** Every scenario's step state equals the model's answers for its policy and placement. */
export function check(trace: Trace, values: Record<string, string>, { walks }: FidelityRun): void {
  const policy = values.policy as Policy,
    counts = PLACEMENTS[values.pods as PlacementKey];
  const answer = policy === 'local' && values.pods === '3-1-0' ? 'No' : 'Yes';
  assert.equal(trace.steps.find(s => s.step === 'topology')!.meta.predict?.answer, answer);
  assert.ok(trace.steps.find(s => s.step === 'shares')!.meta.title?.startsWith(answer + '.'));
  const node = policy === 'cluster' ? 'k3' : 'k1';
  const pod = policy === 'local' ? 'a' : values.pods === '1-1-1' ? 'b' : 'd';
  const visits = policy === 'cluster' ? ['second-hop', 'snat'] : ['local-path'];
  assert.deepEqual(walks, visits.flatMap(step => [
    { step, from: 'lb', to: node, edge: `edge:lb->${node}#0` },
    { step, from: node, to: pod, edge: `edge:${node}->${pod}#0` },
  ]));
  // The setup card is a view of the policy, the placement and the client's address the step records.
  assertStepState(trace, 'topology', { placement: [...counts], policy, client: CLIENT_IP });
  // The chain shown is Node 1's: every pod under Cluster, Node 1's own under Local.
  const chain = endpointsOn(counts, policy, 0).map((p) => p.id);
  assertStepState(trace, 'rules', {
    chain: rules(chain),
    chainShares: ruleShares(chain.length),
  });
  if (policy === 'cluster') {
    assertStepState(trace, 'second-hop', { secondHop: secondHop(counts, 'cluster') });
    assertStepState(trace, 'snat', { seen: seenSource('cluster', 2) });
  } else {
    assertStepState(trace, 'health', { passes: counts.map((_, j) => passes(counts, 'local', j)) });
    assertStepState(trace, 'local-path', { seen: seenSource('local', 0) });
  }
  assertStepState(trace, 'shares', { shares: shares(counts, policy) });
  // The flow picture: each policy's node shares and every band, node to pod, as wide as its share.
  const flow = (p: Policy) => ({
    nodes: nodeShares(counts, p),
    bands: flows(counts, p),
    shares: shares(counts, p),
  });
  const both = { cluster: flow('cluster'), local: flow('local') };
  assertStepState(trace, 'flow', { flow: both });
  // Each policy's card is a view of its shares and of its second hop, which the step records beside them.
  assertStepState(trace, 'compare', {
    flow: both,
    hops: { cluster: secondHop(counts, 'cluster'), local: secondHop(counts, 'local') },
  });
}
