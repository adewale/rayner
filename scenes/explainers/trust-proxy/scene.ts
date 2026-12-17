import type { Diagram, Look } from '../../../explain/index.ts';
import type { DrawContext } from '../../../explain/index.ts';
import { Text, Group, keyed } from '../../../src/index.ts';
import type { Box } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { studio } from '../lib/production.ts';
import { regionBox, having } from '../../../explain/index.ts';
import type { DiagramPicture } from '../../../explain/index.ts';
import { card, code, legend } from '../../../explain/drawing.ts';
import {
  ADDR,
  MACHINES,
  REQUESTS,
  REQUEST_KEYS,
  TABLE,
  TRUSTED_RANGES,
  TRUSTS,
  TRUST_CODE,
  TRUST_KEYS,
  TRUST_LABEL,
  arrivals,
  atExpress,
  inRange,
  positions,
  readAddresses,
} from './model.ts';
import type { Outcome, Position, Reading, RequestKey, TrustKey, Arrival } from './model.ts';
import { listed, numberWord } from '../lib/format.ts';
import { ROUTES, WHO_BOX, answerOf, drawAnswerTable, drawRoutesPanel, wrap } from './picture.ts';
import type { Route } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';

// Sources, each fetched at the pinned tag or commit; the lines each claim rests on are quoted in
// model.ts and beside the steps below. model.test.ts holds real Express
// 5.3.0's answers for every scenario.
const EXPRESS = 'https://github.com/expressjs/express/blob/v5.3.0/lib/';
const PROXY_ADDR = 'https://github.com/jshttp/proxy-addr/blob/v2.0.8/index.js';
const FORWARDED = 'https://github.com/jshttp/forwarded/blob/v0.2.0/index.js';
const GUIDE =
  'https://github.com/expressjs/expressjs.com/blob/4ca3fa8701629a4eb27c76a69aa6d6e294290b40/src/content/docs/en/5x/guide/behind-proxies.mdx';

const STYLE = 'pen-and-ink';

/**
 * The two ways in. Link descriptions name each end by its label ("Attacker → Load balancer"). Labels stay short and addresses stay in cards, so the labels reach 14 px
 * at a 1280 px stage; every link runs left to right except the attacker's two.
 */
const NETWORK = [
  'architecture-beta',
  '  group internet(internet)[Internet]',
  '  service client(internet)[Client] in internet',
  '  service attacker(internet)[Attacker] in internet',
  '  group cdn(cloud)[CDN]',
  '  service edge(server)[CDN edge] in cdn',
  '  group yours(cloud)[Your network]',
  '  service balancer(server)[Load balancer] in yours',
  '  service express(server)[Express] in yours',
  '  client:R --> L:edge',
  '  attacker:R --> B:edge',
  '  edge:R --> L:balancer',
  '  attacker:B --> B:balancer',
  '  balancer:R --> L:express',
].join('\n');
const DIAGRAM: Box = regionBox('full', { bottom: -1.2 });
const BELOW: Box = [-7.55, -4.25, 7.55, -1.4];
const FULL: Box = regionBox('full');
const SIZE = 0.26;
const BIG = 0.32;

const REQUEST_LABEL: Record<RequestKey, string> = {
  client: 'Client via the CDN',
  forged: 'Attacker via the CDN',
  direct: 'Attacker, skipping the CDN',
};
const setting = (t: TrustKey) => (t === 'list' ? 'an address list' : TRUST_LABEL[t]);
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const lowerFirst = (s: string) => s[0]!.toLowerCase() + s.slice(1);
/** "one address", "two addresses". */
const count = (n: number, noun: string) => `${numberWord(n, { zero: 'none' })} ${n === 1 ? noun : `${noun}es`}`;
const OUTCOME = { sender: 'the real sender', proxy: 'the CDN edge', forged: 'written by the attacker' } as const;
/** The request, as the opening question puts it. */
const ASKED: Record<RequestKey, string> = {
  client: 'a client comes through the CDN',
  forged: 'an attacker comes through the CDN',
  direct: 'an attacker skips the CDN',
};
/** The setting's branch of compileTrust (express 5.3.0 lib/utils.js:197-213), as the code step shows it. */
const COMPILE: Record<'true' | 'number' | 'list', string[]> = {
  true: ['if (val === true) {', '  // Support plain true/false', '  return function(){ return true };', '}'],
  number: ["if (typeof val === 'number') {", '  // Support trusting hop count', '  return function(a, i){ return i < val };', '}'],
  list: [
    "if (typeof val === 'string') {",
    '  // Support comma-separated values',
    "  val = val.split(',')",
    '    .map(function (v) { return v.trim() })',
    '}',
    'return proxyaddr.compile(val || []);',
  ],
};

/** Who an address in the header belongs to, in this story. */
function owner(addr: string, index: number): string {
  if (index === 0) return 'socket, load balancer';
  const m = Object.values(MACHINES).find((h) => h.addr === addr);
  return m ? m.name : 'written by the attacker';
}
const WHO_NAME: Record<Position['who'], string> = {
  client: 'the client',
  attacker: 'the attacker',
  edge: 'the CDN edge',
  balancer: 'the load balancer',
  express: 'Express',
  forged: `${ADDR.forged}, the entry the attacker made up`,
};
/** req.ip, said of whoever it belongs to. */
const WHO_ANSWER: Record<Position['who'], string> = {
  ...WHO_NAME,
  attacker: 'the attacker’s real address',
  forged: `${ADDR.forged}, the entry the attacker made up`,
};
const VERDICT_WORD = { trusted: 'trusted', answer: 'req.ip', unread: 'skipped' } as const;
/** The addresses as Express reads them: "1. socket, load balancer" → "10.0.0.5  trusted". */
const readingRows = (rs: readonly Reading[]) =>
  rs.map((r) => [`${r.index + 1}. ${owner(r.addr, r.index)}`, `${r.addr}  ${r.verdict === 'answer' ? 'stop' : VERDICT_WORD[r.verdict]}`] as const);
const answerLabel = (rs: readonly Reading[]) => {
  const r = rs.find((x) => x.verdict === 'answer')!;
  return `${r.index + 1}. ${owner(r.addr, r.index)}`;
};
/** Right or wrong, in words under a result: who req.ip belongs to. */
const outcomeWords = (outcome: Outcome, sender: string) =>
  outcome === 'sender' ? `Right: the ${sender}’s own address.` : `Wrong: ${outcome === 'proxy' ? 'the CDN edge’s address' : 'an address the attacker wrote'}.`;

/** One value per key, in the keys' order: a record a step's state holds. */
const recordOf = <K extends string, V>(keys: readonly K[], value: (key: K) => V) =>
  Object.fromEntries(keys.map((k) => [k, value(k)])) as Record<K, V>;
/** What the steps record: the addresses and the scenario first, then each part from the step that records it. */
type TrustState = {
  addresses: typeof ADDR;
  setting: { trust: TrustKey; request: RequestKey };
  arrivals?: Arrival[];
  read?: Reading[];
  ip?: string;
  sender?: { name: string; addr: string };
  outcome?: Outcome;
  routes?: { count: TrustKey; byCount: Record<Route, Position[]>; byList: Record<Route, Position[]> };
  trust?: string;
  readings?: Record<RequestKey, Reading[]>;
  why?: TrustKey;
  /** The chosen row, then the two compared rows, then every setting. */
  table: Partial<typeof TABLE>;
};
type TrustShown = { network?: DiagramPicture; columnsMarked?: number };

export default explain({
  meta: {
    sources: [
      GUIDE + '#L26-L31',
      GUIDE + '#L53',
      GUIDE + '#L60-L63',
      EXPRESS + 'utils.js#L194-L214',
      EXPRESS + 'request.js#L340-L343',
      EXPRESS + 'application.js#L370-L371',
      PROXY_ADDR + '#L55-L75',
      PROXY_ADDR + '#L222-L235',
      FORWARDED + '#L24-L36',
    ],
    // Sentences that reach past one step's picture, and the test that holds each.
    claims: [
      { says: 'every connection Express sees comes from the load balancer', test: 'model.test.ts: the proxies’ appends give the headers the Express run received' },
      { says: 'Express sees only X-Forwarded-For', test: 'model.test.ts: forwarded reads the socket, then the header right to left' },
      ...checkedBy(
        'model.test.ts: true answers the left-most entry',
        'trust every proxy in front of it',
        'trusts every address',
        'trusts every position',
        'trusts everything',
        'the loop never stops early',
      ),
      { says: 'tests every address but the last', test: 'model.test.ts: req.ip and req.ips equal real Express 5.3.0 for every setting and request' },
      ...checkedBy(
        'model.test.ts: a hop count n answers the address at position n, or the last one',
        'never looks at the address a',
        'Only position counts',
      ),
      { says: 'The trust check stops before', test: 'model.test.ts: req.ip and req.ips equal real Express 5.3.0 for every setting and request' },
      { says: 'cannot affect req.ip', test: 'model.test.ts: an address list answers the nearest untrusted address' },
      ...checkedBy(
        'model.test.ts: the scene’s table is the twelve Express answers',
        'of three requests',
        'only the address list gets all three',
        'every request through the CDN reports the CDN edge',
      ),
      { says: 'the attacker picks req.ip only by skipping the CDN', test: 'model.test.ts: with 2, an attacker straight at the load balancer chooses req.ip' },
      { says: 'the real sender on every path', test: 'model.test.ts: the scene’s table is the twelve Express answers' },
      { says: 'assumes every path has the same length', test: 'model.test.ts: with 2, an attacker straight at the load balancer chooses req.ip' },
      { says: 'the short path has only one', shown: true as const },
    ],
  },
  settings: [
    {
      id: 'trust',
      label: 'trust proxy',
      default: '2',
      options: TRUST_KEYS.map((t) => ({ value: t, label: TRUST_LABEL[t] })),
    },
    {
      id: 'request',
      label: 'Request',
      default: 'direct',
      options: REQUEST_KEYS.map((q) => ({ value: q, label: REQUEST_LABEL[q] })),
    },
  ] as const,
  style: STYLE, headingSize: 0.6,
  model: (options): TrustState => ({ table: {}, addresses: { ...ADDR }, setting: { ...options } }),
  shown: {} as TrustShown,
  narrative(say) {
    const scriptAnswer = this.answer;
    const values = this.state.setting,
      trustKey = values.trust,
      reqKey = values.request;
    const req = REQUESTS[reqKey],
      hops = arrivals(req),
      got = hops.at(-1)!,
      trust = TRUSTS[trustKey],
      reading = readAddresses(got.socket, got.xff, trust),
      mine = TABLE[trustKey][reqKey];
    // ------------------------------------------------------------------ paths
    // behind-proxies.mdx:31 (true), :53 (addresses), :60-63 (a number counts hops from Express).
    const meaning =
      trustKey === 'true'
        ? 'Setting trust proxy to true tells Express to trust every proxy in front of it.'
        : trustKey === 'list'
          ? `Set to the address list ${TRUST_CODE.list}, trust proxy tells Express to trust the load balancer’s network and the CDN edge’s range.`
          : `Setting trust proxy to ${trustKey} tells Express that ${trustKey === '1' ? 'one proxy stands' : 'two proxies stand'} in front of it; the path through the CDN has two.`;
    say('paths', {
      render: paintPaths,
      title: trustKey === 'list' ? 'With trust proxy set to an address list, what is req.ip?' : `With trust proxy ${trustKey}, what is req.ip?`,
      line: `Predict: ${ASKED[reqKey]}. Whose address does Express report?`,
      // Whose address req.ip names, from the model Express 5.3.0 is held to; the read step says it.
      predict: { options: [`The ${req.sender.name}’s real address`, 'A proxy’s address', 'An address the sender invented'], answer: (['sender', 'proxy', 'forged'] as Outcome[]).indexOf(mine.outcome), reveal: 'read' },
      caption: `Here every connection Express sees comes from the load balancer, ${ADDR.balancer}. Some requests arrive there through the CDN. Others take a shortcut. ${meaning} For this request the ${req.sender.name}’s real address is ${req.sender.addr}. Express has to work backwards from a different address to identify that sender.` });
    say('follow', {
      render: paintFollow,
      title: 'The address trail runs backwards',
      line: `Beyond its own connection, Express sees only X-Forwarded-For: ${got.xff}.`,
      caption: `The socket tells Express who connected to it directly. To look one step further back, read the rightmost entry of X-Forwarded-For. Each proxy here appends the address it saw, so moving left takes you further from Express. The sender can supply the first entries. With trust proxy set to ${TRUST_CODE[trustKey]}, stop at the first untrusted address or the end of the list.`,
      predict: { prompt: 'Which address will become req.ip?', options: reading.map(r => r.addr), answer: mine.ip, reveal: 'read' } });
    // ------------------------------------------------------------------ read
    // proxy-addr index.js:68-72: the loop tests every address but the last, so the last one, if reached,
    // is req.ip untested.
    const forgedUnread = reading.some((r) => r.verdict === 'unread' && r.addr === ADDR.forged);
    const trusted = reading.filter((r) => r.verdict === 'trusted'),
      last = reading.at(-1)!.verdict === 'answer';
    const why =
      trustKey === 'true'
        ? `true trusts every address, so Express reads to the end of the list.`
        : trustKey === 'list'
          ? `${listed(trusted.map((r) => `${r.addr} is in ${TRUSTED_RANGES.find((g) => inRange(r.addr, g))}`))}, so ${trusted.length === 1 ? 'it is' : 'both are'} trusted.`
          : `Express trusts the first ${trustKey === '1' ? 'address' : `${trustKey} addresses`}, ${listed(trusted.map((r) => r.addr))}, for ${trusted.length === 1 ? 'its' : 'their'} position alone.`;
    const stop = last
      ? `The list ends at ${mine.ip}, so that is req.ip.`
      : trustKey === 'list'
        ? `${mine.ip} is in neither range, so Express stops there: req.ip is ${mine.ip}.`
        : `The count runs out before ${mine.ip}, so req.ip is ${mine.ip}.`;
    const verdict =
      mine.outcome === 'sender'
        ? `That is the ${req.sender.name}’s real address.`
        : mine.outcome === 'proxy'
          ? `That is the CDN edge, so the ${req.sender.name}’s address is lost.`
          : `The attacker wrote that address; Express trusted its real one, ${ADDR.attacker}, as a proxy.`;
    say('stop', {
      render: paintStop,
      title: 'Trace the walk from the socket',
      line: last
        ? `Express trusts ${count(trusted.length, 'address')} and reaches the end of the list.`
        : `Express trusts ${count(trusted.length, 'address')}, then stops at the next.`,
      caption: `${why} The walk ends where the chain of trust ends. The address at that stop becomes req.ip, even when it belongs to a proxy.` });
    say('read', {
      render: paintRead,
      title:
        trustKey === 'true'
          ? `req.ip is ${mine.ip}, because true trusts every address before it`
          : trustKey === 'list'
            ? `req.ip is ${mine.ip}, the nearest address outside the trusted ranges`
            : `req.ip is ${mine.ip}, because ${trustKey} trusts the first ${trustKey === '1' ? 'address' : `${numberWord(Number(trustKey), { zero: 'none' })} addresses`} by position`,
      line: verdict,
      predict: {
        prompt: 'Keep this setting. The same sender supplies a made-up address on both routes. Does skipping the CDN change req.ip?',
        options: ['Same address', 'Different address'],
        answer: TABLE[trustKey].forged.ip === TABLE[trustKey].direct.ip ? 0 : 1,
      },
      caption: `Compare the stop on row ${trusted.length + 1} with Sent by (${req.sender.addr}). ${stop} ${scriptAnswer}.${forgedUnread ? ` The trust check stops before ${ADDR.forged}.` : ''}` });
    // ------------------------------------------------------------------ routes
    // The same attacker on both routes, each address tied to its source by the route (positions() in the
    // model). utils.js:205 trusts index i while i < n; the list tests the address against its ranges.
    const counted: TrustKey = trustKey === 'list' ? '2' : trustKey;
    const routesOf = (t: TrustKey) =>
      recordOf(ROUTES, (q) => positions(REQUESTS[q], TRUSTS[t]));
    const byCount = routesOf(counted),
      byList = routesOf('list');
    const countSays =
      counted === 'true'
        ? `trust proxy true trusts every position but the last, and Express takes the last without a test, so on both routes req.ip is ${WHO_ANSWER[answerOf(byCount.forged).who]}.`
        : `trust proxy ${counted} trusts the first ${counted === '1' ? 'position' : `${numberWord(Number(counted), { zero: 'none' })} positions`}, whatever stands there: through the CDN req.ip is ${WHO_ANSWER[answerOf(byCount.forged).who]}; skipping the CDN, ${WHO_ANSWER[answerOf(byCount.direct).who]}.`;
    const listSays = `The address list trusts ${TRUSTED_RANGES.join(' and ')}, not the attacker’s address, so on both routes req.ip is ${WHO_ANSWER.attacker}.`;
    say('routes', {
      render: paintRoutes,
      title:
        trustKey === 'list'
          ? 'By address, the list stops at the attacker on both routes; 2 does not'
          : counted === 'true'
          ? 'true trusts every position, so both routes end at the made-up entry'
          : counted === '1'
            ? 'Position 1 is the load balancer on both routes; what comes next differs'
            : 'Position 2 is the CDN edge on one route and the attacker on the other',
      line: `Left: trust proxy ${counted} ${counted === 'true' ? 'trusts every position' : 'counts positions from Express'}. Right: the address list checks each address.`,
      caption: `With ${setting(trustKey)}, removing the CDN ${TABLE[trustKey].forged.ip === TABLE[trustKey].direct.ip ? "keeps req.ip at " + TABLE[trustKey].direct.ip : "changes req.ip from " + TABLE[trustKey].forged.ip + " to " + TABLE[trustKey].direct.ip}. Start at the socket on both routes. In the second position, the sender takes the CDN’s place. Does the rule still trust whoever sits there? ${countSays} ${listSays}` });
    say('code', {
      render: paintCode,
      title:
        trustKey === 'true'
          ? 'In the source, true becomes a function that trusts every address'
          : trustKey === 'list'
            ? 'In the source, the list becomes a test of each address against its ranges'
            : `In the source, ${trustKey} becomes i < ${trustKey}: a position, not an address`,
      line:
        trustKey === 'true'
          ? 'Every address passes the check, so the loop never stops early.'
          : trustKey === 'list'
            ? 'The loop stops at the first address outside the ranges.'
            : `Only position counts: the loop trusts index i while i < ${trustKey}.`,
      caption:
        `The question is whether this address belongs to a trusted proxy, or merely occupies a trusted position. Express turns the setting into a trust function, called with each address and its index. ` +
        (trustKey === 'true'
          ? 'true returns a function that trusts everything. '
          : trustKey === 'list'
            ? 'A string is split on commas and compiled into ranges; an address is trusted when it falls in one. '
            : 'A number returns function(a, i){ return i < val }, which never looks at the address a, only at its index. ') +
        'proxy-addr’s loop tests every address but the last and cuts the list after the first one the function rejects; req.ip is the last address left.' });
    // ------------------------------------------------------------------ requests
    const row = TABLE[trustKey];
    const wrong = REQUEST_KEYS.filter((q) => row[q].outcome !== 'sender');
    say('requests', {
      render: paintRequests,
      title:
        wrong.length === 0
          ? `With ${setting(trustKey)}, req.ip is the real sender on every path`
          : trustKey === '1'
            ? 'With 1, every request through the CDN reports the CDN edge'
            : wrong.length === 1
              ? `With ${setting(trustKey)}, the attacker picks req.ip only by skipping the CDN`
              : `With ${setting(trustKey)}, the attacker picks req.ip on both paths`,
      line:
        wrong.length === 0
          ? 'All three requests get the real sender’s address.'
          : wrong.length === 3
            ? 'None of the three requests gets the real sender’s address.'
            : `Only ${numberWord(3 - wrong.length, { zero: 'none' })} of three requests ${wrong.length === 2 ? 'gets' : 'get'} the real sender’s address.`,
      caption:
        `Keep the trust setting fixed and change the route into the app. ${
          trustKey === 'list' ? 'A shorter route puts different machines at each position, and the list judges each by its address.' : 'A shorter route puts a different machine in the same trusted position.'
        } ` +
        REQUEST_KEYS.map((q) => `${REQUEST_LABEL[q]}: ${row[q].ip}, ${OUTCOME[row[q].outcome]}`).join('. ') +
        '.' });
    say('why', {
      render: paintWhy,
      title:
        trustKey === 'true'
          ? 'true trusts whatever the sender wrote first'
          : trustKey === 'list'
            ? 'An address list trusts a machine, not a position'
            : 'A hop count assumes every path has the same length',
      line:
        trustKey === 'true'
          ? 'No proxy here removes the header the sender started.'
          : trustKey === 'list'
            ? `${ADDR.attacker} is in neither range, so the read stops there.`
            : trustKey === '1'
              ? 'The CDN path has two proxies; the setting trusts one.'
              : 'The CDN path has two proxies; the short path has only one.',
      caption:
        trustKey === 'true'
          ? 'Both proxies here append and neither removes the header, so the left-most entry is whatever the first sender wrote. Express’s guide warns that with true the last trusted proxy must remove or overwrite X-Forwarded-For.'
          : trustKey === 'list'
            ? `The attacker’s address, ${ADDR.attacker}, is in neither range, so Express stops there on both paths, and whatever the attacker wrote further left cannot affect req.ip. Express’s guide gives the rule, quoted below.`
            : trustKey === '1'
              ? `The path through the CDN has two proxies and the setting trusts one, so the answer is the CDN edge. The path that skips the CDN has one, so it gives the attacker’s real address. Express’s guide warns about paths of different lengths.`
              : `The path through the CDN has two proxies; the path that skips it has one. Counting two trusted addresses on the short path trusts the attacker’s own address, and the next address is the one the attacker wrote. Express’s guide warns about this, quoted below.` });
    say('ranges', {
      render: paintRanges,
      title:
        trustKey === 'list'
          ? 'Counting two hops instead gives the attacker the short path'
          : 'Trusting the proxies’ address ranges finds the real sender on every path',
      line:
        trustKey === 'list'
          ? `With 2, skipping the CDN gives ${TABLE['2'].direct.ip}, which the attacker wrote.`
          : `The list gets all three right; ${setting(trustKey)} gets ${numberWord(wrong.length, { zero: 'none' })} wrong.`,
      caption:
        `app.set('trust proxy', ${TRUST_CODE.list}) trusts the load balancer’s network and the CDN edge’s range, and nothing else. ` +
        (trustKey === 'list'
          ? `With 2 instead, the request that skips the CDN gives ${TABLE['2'].direct.ip}, an address the attacker wrote. The list is safe as long as each trusted range holds your proxies and no other machine.`
          : `It gives the real sender for all three requests, where ${setting(trustKey)} gets ${numberWord(wrong.length)} wrong. The list is safe as long as each trusted range holds your proxies and no other machine.`) });
    // ------------------------------------------------------------------ table
    const rights = TRUST_KEYS.map((t) => REQUEST_KEYS.filter((q) => TABLE[t][q].outcome === 'sender').length);
    const allRight = TRUST_KEYS.filter((_, i) => rights[i] === REQUEST_KEYS.length).map((t) =>
      t === 'list' ? 'the address list' : `trust proxy ${t}`,
    );
    say('table', {
      render: paintTable,
      title: 'Twelve answers from real Express 5.3.0',
      line: `Green: the real sender; ${allRight.length ? `only ${allRight.join(' and ')} ${allRight.length === 1 ? 'gets' : 'get'} all three` : 'no setting gets all three'}.`,
      caption: `Each row is a setting and each column a request; green marks the real sender’s address. Out of three requests, true gets ${rights[0]} right, 1 gets ${rights[1]}, 2 gets ${rights[2]} and the address list gets ${rights[3]}. This scenario, ${TRUST_LABEL[trustKey]} with ${lowerFirst(REQUEST_LABEL[reqKey])}, is outlined.` });

    const { scene: canvas, stage: s } = studio(this);
    const ink = s.look.ink;
    let d: Diagram;
    let drawNet: (_st: TrustState, sh: TrustShown) => DiagramPicture;
    let path: [string, string][];
    let colours: Look;
    let QUOTE: Record<TrustKey, string>;
    let proxies: { 'service:edge': { color: string; as: string; }; 'service:balancer': { color: string; as: string; }; };
    let other: TrustKey;

    async function paintPaths() {
      d = await s.show({ source: NETWORK }, { box: DIAGRAM });
      drawNet = (_st: TrustState, sh: TrustShown) => sh.network ?? {};
      await canvas.play(
        s.card(({ addresses: a }) => ({
          rows: [
            ['Client', a.client],
            ['Attacker', a.attacker],
            ['CDN edge', a.edge],
            ['Load balancer', a.balancer],
          ],
          at: regionBox(BELOW, { right: -0.15 }), align: 'top', size: SIZE, title: 'Addresses',
        })),
        s.card(({ setting }) => ({
          rows: [
            ['trust proxy setting', TRUST_CODE[setting.trust]],
            ['Request followed', REQUEST_LABEL[setting.request]],
          ],
          at: regionBox(BELOW, { left: 0.15 }), align: 'top', size: SIZE, title: 'This scenario',
        })),
      );

      // ------------------------------------------------------------------ follow
      path = hops.map(({ at }, i): [string, string] => [i ? hops[i - 1]!.at.id : req.sender.id, at.id]);
    }

    async function paintFollow() {
      await s.action({ draw: d });
      await d.walk(path);
      s.diagramView(d, drawNet);
      await s.action({ shown: { ...canvas.shown, network: { marks: d.trail(path) } } });
      canvas.state.arrivals = hops;
      // Each machine on the path with the header it receives; the last is Express, whose socket address closes the card.
      await s.card(st => {
        const arrived = field(st, 'arrivals');
        return {
          rows: [
            ...arrived.map(({ at, xff }) => [`${capital(at.name)} receives`, xff ?? 'none'] as const),
            ['Express’s socket address', arrived.at(-1)!.socket],
          ],
          at: BELOW, size: SIZE, title: 'X-Forwarded-For at each machine', width: 11,
        };
      });
    }

    async function paintStop() {
      await d.hide();
      delete canvas.shown.network;
      canvas.state.read = reading;
      await s.action({ draw: s.card(st => {
        const read = field(st, 'read');
        return {
          rows: readingRows(read),
          at: regionBox(FULL, { right: 1.2, top: 2.6 }),
          align: 'top',
          size: BIG,
          title: 'Addresses in order from the socket',
          lit: { row: answerLabel(read), as: 'stop' },
        };
      }) });
    }

    async function paintRead() {
      canvas.state.ip = mine.ip;
      canvas.state.sender = { name: req.sender.name, addr: req.sender.addr };
      canvas.state.outcome = mine.outcome;
      await s.action({ add: (st, drawing) => {
          const { sender, outcome } = having(st, 'sender', 'outcome');
          const drawn = card(
            drawing,
            [
              ['Sent by', `${sender.addr} (${sender.name})`],
              ['req.ip', String(st.ip)],
            ],
            {
              at: regionBox(FULL, { left: 1.6, top: 2.6 }), align: 'top', size: BIG, title: 'Result',
              lit: { row: 'req.ip', as: outcome === 'sender' ? 'right' : 'wrong' },
            },
          );
          const b = drawn.box()!;
          return new Group(drawn, ...wrap(outcomeWords(outcome, sender.name), [b[0] + 0.1, b[1] - 0.2], b[2] - b[0] - 0.2, BIG, outcome === 'sender' ? drawing.look.good : drawing.look.bad));
        }, describe: () => outcomeWords(field(canvas.state, 'outcome'), field(canvas.state, 'sender').name) });
      if (answerOf(byList.forged).who !== 'attacker' || answerOf(byList.direct).who !== 'attacker')
        throw new Error('The address list must stop at the attacker on both routes');
    }

    async function paintRoutes() {
      /** The colours the routes panels and the table are drawn in. */
      colours = s.look;
      canvas.state.routes = { count: counted, byCount, byList };
      const tell = (t: TrustKey, routes: Record<Route, Position[]>) =>
        ROUTES.map(
          (q) =>
            `${q === 'forged' ? 'through the CDN' : 'skipping the CDN'}, ${routes[q].map((p) => `${p.index + 1} ${WHO_BOX[p.who]} ${VERDICT_WORD[p.verdict]}`).join(', ')}`,
        ).join('; ') + ` (${t === 'list' ? 'the address list' : `trust proxy ${t}`})`;
      await s.action({ draw: [(st) => {
        const r = field(st, 'routes');
        return drawRoutesPanel(r.count, r.byCount, -7.55, 'routes-positions', colours).panel;
      }, (st) => drawRoutesPanel('list', field(st, 'routes').byList, 0.15, 'routes-addresses', colours).panel],
        describe: () => {
          const r = field(canvas.state, 'routes');
          return `Two panels of the addresses Express reads, counted from Express, for the attacker through the CDN and skipping it. Left, trust proxy ${r.count}: ${tell(r.count, r.byCount)}. Right, the address list: ${tell('list', r.byList)}.`;
        },
      });
      // The key to the boxes, which the caption reads: trusted, req.ip, skipped, and the band a count trusts.
      const key = legend(
        s.drawing,
        [
          { label: 'trusted', fill: s.look.good },
          { label: 'req.ip: thick outline', fill: 'none', stroke: s.look.ink },
          { label: 'skipped', fill: 'none', stroke: s.look.soft, dashed: true },
          { label: 'trusted by position', fill: 'none', stroke: s.look.emphasis, dashed: true },
        ],
        { at: [-7.4, -3.72], size: 0.26, stack: 'row', gap: 0.5, key: 'routes-legend' },
      );
      await s.action({ add: key, runTime: 0.4 });
      s.opening('routes-positions');
    }

    async function paintCode() {
      const left = regionBox(FULL, { right: -0.1 }),
        right = regionBox(FULL, { left: 0.1 });
      await s.action({ draw: [(st, drawing) =>
          code(drawing, COMPILE[trustKey === 'true' || trustKey === 'list' ? trustKey : 'number'], {
            at: left,
            align: 'top',
            size: 0.3,
            title: 'express 5.3.0, lib/utils.js, compileTrust',
            lit: st.trust ? { lines: trustKey === 'list' ? [0, 5] : 2, as: 'this setting' } : null,
            key: 'compile',
          }), (st, drawing) =>
          code(
            drawing,
            [
              '// alladdrs',
              'var addrs = forwarded(req)',
              'for (var i = 0; i < addrs.length - 1; i++) {',
              '  if (trust(addrs[i], i)) continue',
              '  addrs.length = i + 1',
              '}',
              'return addrs',
              '// proxyaddr',
              'var addrs = alladdrs(req, trust)',
              'var addr = addrs[addrs.length - 1]',
            ],
            {
              at: right,
              align: 'top',
              size: 0.3,
              title: 'proxy-addr 2.0.8, index.js',
              lit: st.trust ? { lines: [2, 5], as: 'stops at the first untrusted address' } : null,
              key: 'loop',
            },
          )] });
      await s.action({ state: { ...canvas.state, trust: TRUST_CODE[trustKey] } });
    }

    async function paintRequests() {
      // One row of the final table supplies all three verdicts under this setting.
      canvas.state.table = { [trustKey]: row };
      canvas.state.readings = recordOf(REQUEST_KEYS, (q) => {
        const r = atExpress(REQUESTS[q]);
        return readAddresses(r.socket, r.xff, trust);
      });
      const third = 15.1 / 3;
      const requestsOf = (st: TrustState) =>
        REQUEST_KEYS.map((q) => ({
          q,
          readings: field(st, 'readings')[q],
          outcome: field(st.table, st.setting.trust)[q].outcome,
        }));
      /** A card per request, each with whether its req.ip is right under it. */
      await s.action({ draw: (st, drawing, shown) => {
          const all = requestsOf(st);
          const columns = all.map(
            ({ q, readings }, k) =>
              card(drawing, readings.map((x) => [`${x.index + 1}.`, `${x.addr}  ${VERDICT_WORD[x.verdict]}`] as const), {
                at: [-7.55 + k * third + 0.08, -4.25, -7.55 + (k + 1) * third - 0.08, 2.6] as Box,
                align: 'top',
                size: BIG,
                title: REQUEST_LABEL[q],
                // `columnsMarked`: how many columns, from the left, have their req.ip lit.
                ...(k < (shown.columnsMarked ?? 0) ? { lit: { row: `${readings.find((x) => x.verdict === 'answer')!.index + 1}.`, as: 'req.ip' } } : {}),
              }),
          );
          const verdicts = all.flatMap(({ q, outcome }, k) =>
            wrap(outcomeWords(outcome, REQUESTS[q].sender.name), [-7.55 + k * third + 0.2, columns[k]!.box()![1] - 0.15], third - 0.5, BIG, outcome === 'sender' ? drawing.look.good : drawing.look.bad),
          );
          return new Group(...columns, ...verdicts);
        }, describe: () =>
        requestsOf(canvas.state).map(({ q, outcome }) => outcomeWords(outcome, REQUESTS[q].sender.name)).join('. '),
      });
      for (const k of REQUEST_KEYS.keys()) {
        await s.action({ shown: { ...canvas.shown, columnsMarked: k + 1 }, match: 'text', staged: false, runTime: 0.4 });
      }

      // ------------------------------------------------------------------ why
      // behind-proxies.mdx:31 (true), :60-63 (a number), :53 (addresses).
      QUOTE = {
        true: '“When setting to true, it is important to ensure that the last reverse proxy trusted is removing/overwriting all of the following HTTP headers: X-Forwarded-For, X-Forwarded-Host, and X-Forwarded-Proto, otherwise it may be possible for the client to provide any value.”',
        1: '“ensure there are not multiple, different-length paths to the Express application such that the client can be less than the configured number of hops away, otherwise it may be possible for the client to provide any value.”',
        2: '“ensure there are not multiple, different-length paths to the Express application such that the client can be less than the configured number of hops away, otherwise it may be possible for the client to provide any value.”',
        list: '“the untrusted IP address nearest to the application server is determined as the client’s IP address.”',
      };
    }

    async function paintWhy() {
      // Hidden since the read step, the diagram is detached: the reveal brings its live parts back.
      await s.action({ draw: d.reveal('rest') });
      s.diagramView(d, drawNet);
      const listedProxy = { color: s.look.good, as: 'trusted by address' };
      proxies = { 'service:edge': listedProxy, 'service:balancer': listedProxy };
      const bad = s.look.bad;
      const network: DiagramPicture = trustKey === 'list'
        ? { marks: { ...proxies, 'service:attacker': { color: bad, as: 'not trusted' } } }
        : trustKey === 'true'
          ? { marks: { 'service:attacker': { color: bad, as: 'writes the left-most entry' } } }
          : trustKey === '1'
            ? { marks: { 'service:edge': { color: bad, as: 'req.ip for every request through the CDN' } } }
            : { dim: ['attacker', 'balancer', 'express'], marks: { 'edge:attacker->balancer#0': { color: bad, as: 'one proxy fewer' } } };
      await s.action({ shown: { ...canvas.shown, network } });
      const quote = wrap(QUOTE[trustKey], [BELOW[0] + 0.3, BELOW[3] - 0.1], BELOW[2] - BELOW[0] - 0.6, 0.28, ink);
      const cite = new Text(
        `Express guide, “Express behind proxies”, the ${trustKey === 'true' ? 'Boolean' : trustKey === 'list' ? 'IP addresses' : 'Number'} setting`,
        { fontSize: 0.2, color: s.look.soft, anchor: 'start' },
      ).moveTo([BELOW[0] + 0.3, quote.at(-1)!.box()![1] - 0.3], [-1, 0]);
      await s.action({ add: [...quote, cite] });
      canvas.state.why = trustKey;

      // ------------------------------------------------------------------ ranges
      other = trustKey === 'list' ? '2' : 'list';
    }

    async function paintRanges() {
      await s.action({ draw: d });
      await s.action({ shown: { ...canvas.shown, network: { marks: proxies } } });
      canvas.state.table = { ...canvas.state.table, [other]: TABLE[other] };
      const side = (t: TrustKey, box: Box, key: string) =>
        (st: TrustState, drawing: DrawContext) => {
            const answers = field(st.table, t);
            return keyed(
              card(drawing, REQUEST_KEYS.map((q) => [REQUEST_LABEL[q], `${answers[q].ip}  ${answers[q].outcome === 'sender' ? 'right' : 'wrong'}`] as const),
                { at: box, align: 'top', size: SIZE, title: `trust proxy ${t === 'list' ? TRUST_CODE.list : TRUST_LABEL[t]}` },
              ),
              key,
            );
          };
      // The comparison's six answers are the ranges step's evidence. The
      // network panel behind the preceding quote is context when it is revealed.
      await s.action({ add: [
        side(trustKey, regionBox(BELOW, { right: -0.1 }), 'ranges-current'),
        side(other, regionBox(BELOW, { left: 0.1 }), 'ranges-alternative'),
      ] });
      // The network's view draws its parts under the diagram's keys.
      s.opening('ranges-current', 'ranges-alternative', 'service:edge', 'service:balancer');
    }

    async function paintTable() {
      await d.hide();
      delete canvas.shown.network;
      canvas.state.table = TABLE;
      await s.action({ draw: ({ table, setting }) => drawAnswerTable(table, setting, REQUEST_LABEL, { head: SIZE, body: BIG }, colours),
        describe: () => {
          const { table, setting } = canvas.state;
          return (
            'A table of req.ip for each setting and request. ' +
            TRUST_KEYS.map(
              (t) =>
                `trust proxy ${TRUST_LABEL[t]}: ` +
                REQUEST_KEYS.map((q) => {
                  const cell = field(table, t)[q];
                  return `${REQUEST_LABEL[q].toLowerCase()} ${cell.ip} (${cell.outcome === 'sender' ? 'real sender' : cell.whose})`;
                }).join(', '),
            ).join('. ') +
            `. This scenario, ${TRUST_LABEL[setting.trust]} with ${REQUEST_LABEL[setting.request].toLowerCase()}, is outlined.`
          );
        },
      });
    }
  },
});
