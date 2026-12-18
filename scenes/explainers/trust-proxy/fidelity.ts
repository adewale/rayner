import type { FidelityRun } from '../../../test/lib/fidelity.ts';
import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import {
  ADDR,
  REQUESTS,
  REQUEST_KEYS,
  TABLE,
  TRUSTS,
  TRUST_CODE,
  TRUST_KEYS,
  arrivals,
  atExpress,
  positions,
  readAddresses,
} from './model.ts';
import type { RequestKey, TrustKey } from './model.ts';

/** The scene's option labels for the requests, as its captions spell them. */
const REQUEST_LABEL_CHECK: Record<RequestKey, string> = {
  client: 'Client via the CDN',
  forged: 'Attacker via the CDN',
  direct: 'Attacker, skipping the CDN',
};

/** Every scenario's step state equals the req.ip model's answers for that setting and request. */
export function check(trace: Trace, values: Record<string, string>, { walks }: FidelityRun): void {
  const t = values.trust as TrustKey,
    q = values.request as RequestKey;
  assert.ok(TRUST_KEYS.includes(t), `unknown trust ${t}`);
  assert.ok(REQUEST_KEYS.includes(q), `unknown request ${q}`);
  const got = atExpress(REQUESTS[q]),
    reading = readAddresses(got.socket, got.xff, TRUSTS[t]);
  const ip = TABLE[t][q].ip;

  // The cards are views of the state, so it also names the scenario the second card shows.
  assertStepState(trace, 'paths', { addresses: { ...ADDR }, setting: { trust: t, request: q } });
  assertStepState(trace, 'follow', { arrivals: arrivals(REQUESTS[q]) });
  const path = [q === 'client' ? 'client' : 'attacker', ...(q === 'direct' ? [] : ['edge']), 'balancer', 'express'];
  assert.deepEqual(walks, path.slice(1).map((to, i) => ({
    step: 'follow', from: path[i], to, edge: `edge:${path[i]}->${to}#0`,
  })));
  const counted: TrustKey = t === 'list' ? '2' : t;
  const routes = (key: TrustKey) => ({
    forged: positions(REQUESTS.forged, TRUSTS[key]),
    direct: positions(REQUESTS.direct, TRUSTS[key]),
  });
  assertStepState(trace, 'routes', {
    routes: { count: counted, byCount: routes(counted), byList: routes('list') },
  });
  assertStepState(trace, 'code', { trust: TRUST_CODE[t] });
  // The result card is a view of the state: who sent the request, and whose address req.ip is.
  assertStepState(trace, 'read', {
    read: reading,
    ip,
    sender: { name: REQUESTS[q].sender.name, addr: REQUESTS[q].sender.addr },
    outcome: TABLE[t][q].outcome,
  });
  // Each request's column is drawn from how Express reads it under this setting, and whose address req.ip is.
  assertStepState(trace, 'requests', {
    table: { [t]: TABLE[t] },
    readings: Object.fromEntries(
      REQUEST_KEYS.map((k) => {
        const r = atExpress(REQUESTS[k]);
        return [k, readAddresses(r.socket, r.xff, TRUSTS[t])];
      }),
    ),
  });
  const other: TrustKey = t === 'list' ? '2' : 'list';
  assertStepState(trace, 'ranges', { table: { [t]: TABLE[t], [other]: TABLE[other] } });
  assertStepState(trace, 'table', { table: TABLE });

  // The read step's heading and caption say the model's req.ip, and the requests caption all three answers.
  const step = (name: string) => trace.steps.find((s) => s.step === name)!;
  const follow = step('follow').meta;
  assert.equal(follow.predict?.answer, ip);
  assert.deepEqual(follow.predict?.options, reading.map(r => r.addr));
  assert.ok(!String(follow.title).includes(ip) && !String(follow.caption).includes(ip), 'the walk asks before revealing req.ip');
  assert.equal(follow.predict?.reveal, 'read');
  assert.equal(trace.steps[trace.steps.indexOf(step('follow')) + 1]!.step, 'stop');
  assertStepState(trace, 'stop', { read: reading });
  assert.ok(!Object.hasOwn(step('stop').after!, 'ip'));
  const walk = pictureWordsAt(trace, 'stop').full;
  assert.ok(walk.includes(ip) && walk.includes('stop') && !walk.includes('req.ip'), walk);
  const readTitle = String(step('read').meta.title),
    readCaption = String(step('read').meta.caption);
  assert.ok(readTitle.startsWith(`req.ip is ${ip},`), readTitle);
  assert.ok(readCaption.includes(`req.ip is ${ip}.`) || readCaption.includes(`ends at ${ip}, so that is req.ip`), readCaption);
  for (const k of REQUEST_KEYS) assert.ok(String(step('requests').meta.caption).includes(`${REQUEST_LABEL_CHECK[k]}: ${TABLE[t][k].ip},`));
}
