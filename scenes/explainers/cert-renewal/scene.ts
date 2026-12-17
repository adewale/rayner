import type { View } from '../lib/production.ts';
import type { Group } from '../../../src/index.ts';
import { Text, FadeOut, Create } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { studio } from '../lib/production.ts';
import { regionBox } from '../../../explain/index.ts';
import { callout } from '../../../explain/drawing.ts';
import type { Diagram, DiagramPicture } from '../../../explain/index.ts';
import {
  BACKDATE,
  BR_PHASES,
  EMISSION,
  LE_DATES,
  LIFETIMES,
  LIMIT,
  FIXED_INTERVAL,
  ariSummary,
  defaultRenewalOffset,
  dueOffset,
  summarize,
  windowFor,
} from './model.ts';
import type { AriSummary, LifetimeKey, Rule, ScenarioSummary } from './model.ts';
import { days, drawAxis, drawMargin, drawStrip, marginWords, named, ofLife, pct, stamp } from './picture.ts';
import type { MarginRow, YearRun } from './picture.ts';
import { listed, upperFirst } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';

const STYLE = 'excalidraw';
const RULES: Record<Rule, { name: string; short: string }> = {
  fraction: { name: 'Certbot 4.1+ default', short: 'the default rule' },
  fixed30: { name: '30 days before expiry', short: 'the 30-day rule' },
};

// Baseline Requirements 2.3.1 §6.3.2, docs/BR.md:2183–2199 (cabforum/servercert 3574ae8).
const BR_SOURCE = [
  'timeline',
  '  title Longest a public TLS certificate may last',
  `  Before ${BR_PHASES[1].from} : ${BR_PHASES[0].days} days`,
  ...BR_PHASES.slice(1).map((p) => `  ${p.from} : ${p.days} days`),
].join('\n');
// Let's Encrypt, "Decreasing Certificate Lifetimes to 45 Days", lines 23–25; the last period stays the BR's.
const LE_TITLE = 'Let’s Encrypt’s certificate lifetimes';
const finalPhase = BR_PHASES.at(-1)!;
const events = [
  ...LE_DATES.map(d => ({ date: d.date, text: `${d.profile} profile, ${d.days} days` })),
  { date: finalPhase.from!, text: `every public CA, ${finalPhase.days} days at most` },
];
const LE_SOURCE = ['timeline', `  title ${LE_TITLE}`, ...events.map(e => `  ${e.date} : ${e.text}`)].join('\n');
const LE_OPS = [
  { kind: 'set_title', title: LE_TITLE },
  ...events.flatMap(({ date, text }, periodIndex) => [
    ...(date === BR_PHASES[periodIndex]?.from ? [] : [{ kind: 'set_period_label', sectionIndex: 0, periodIndex, label: date }]),
    { kind: 'set_event_text', sectionIndex: 0, periodIndex, eventIndex: 0, text },
  ]),
];

// certbot v3.3.0, certbot/certbot/_internal/storage.py:1005–1013, logging left out;
// constants.py:154–156 holds the default.
const OLD_CODE = [
  '# certbot 3.3.0, storage.py:1005–1013, should_autorenew',
  '# constants.py: RENEWER_DEFAULTS = {"renew_before_expiry": "30 days"}',
  'default_interval = constants.RENEWER_DEFAULTS["renew_before_expiry"]',
  'interval = self.configuration.get("renew_before_expiry", default_interval)',
  'expiry = crypto_util.notAfter(self.version(',
  '    "cert", self.latest_common_version()))',
  'now = datetime.datetime.now(pytz.UTC)',
  'if expiry < add_time_interval(now, interval):',
  '    return True',
];
// certbot v5.8.0, certbot/src/certbot/_internal/renewal.py:474–487 (should_autorenew, logging and the notAfter lookup left out) with
// _default_renewal_time (425–429) written in place of its call; the same since 4.1.0.
const NEW_CODE = [
  '# certbot 5.8.0, renewal.py:474–487, _default_renewal_time inlined',
  'config_interval = lineage.configuration.get("renew_before_expiry")',
  'if config_interval is not None:',
  '    if notAfter < storage.add_time_interval(now, config_interval):',
  '        return True',
  'elif renewal_time is None:  # no ARI answer',
  '    if lifetime.total_seconds() < 10 * 86400:',
  '        default_rt = not_before + lifetime / 2',
  '    else:',
  '        default_rt = not_before + lifetime * 2 / 3',
  '    if now > default_rt:',
  '        return True',
];
// certbot v5.8.0: acme/src/acme/client.py:363–368 (ClientV2.renewal_time, which
// _ari_renewal_time calls at renewal.py:392) and renewal.py:462–482 (should_autorenew,
// logging, the OCSP check and the notAfter lookup left out).
const ARI_CODE = [
  '# certbot 5.8.0, acme client.py:363–368, each time it asks',
  'start = renewal_info.suggested_window.start',
  'end = renewal_info.suggested_window.end',
  'delta_seconds = (end - start).total_seconds()',
  'random_seconds = random.uniform(0, delta_seconds)',
  'random_time = start + datetime.timedelta(seconds=random_seconds)',
  '# renewal.py:462–482, should_autorenew',
  'renewal_time = _ari_renewal_time(lineage, cert_pem, ari_clients)',
  'if renewal_time and now > renewal_time:',
  '    return True',
  'if config_interval is not None:',
  '    if notAfter < storage.add_time_interval(now, config_interval):',
  '        return True',
];
// letsencrypt/boulder 4e1779d, wfe2/wfe.go:2290–2297 (validateReplacementOrder) and
// 2487–2489 (NewOrder); comments shortened, expressions wrapped for the phone.
const EXEMPT_CODE = [
  '// boulder wfe2/wfe.go:2290–2297',
  '// validateReplacementOrder',
  '// exemption: replacement in its ARI window',
  'renewalInfo, err := wfe.determineARIWindow(',
  '    ctx, replaces)',
  'return replaces,',
  '    renewalInfo.SuggestedWindow.',
  '        IsWithin(wfe.clk.Now()), nil',
];
// The same Boulder revision, wfe2/wfe.go:2487–2489 (NewOrder).
const ORDER_LIMIT_CODE = [
  '// wfe2/wfe.go:2487–2489, NewOrder',
  'if !isARIRenewal {',
  '    refundLimits, err =',
  '        wfe.checkNewOrderLimits(',
  '            ctx, acct.ID, idents, isRenewal)',
];

// Keep the excerpts and highlights in source lines. A hooked arrow continues
// the previous line in a phone-width column, including comments.
const columns = ['left', 'right'] as const;
function listing(source: string[], split: number, side: typeof columns[number], focus: [number, number], as?: string) {
  const lines: string[] = [];
  let first = -1, last = -1;
  for (const [i, line] of source.entries()) {
    if ((i < split) !== (side === 'left')) continue;
    const start = lines.length;
    let rest = line;
    while (rest.length > 39) {
      const cut = rest.match(/^.{2,38}[ (\[](?=.{7})/)?.[0] ?? rest.slice(0, 39);
      lines.push(cut);
      rest = '↪ ' + rest.slice(cut.length);
    }
    lines.push(rest);
    if (focus[0] <= i && i <= focus[1]) {
      if (first < 0) first = start;
      last = lines.length - 1;
    }
  }
  const lit = first < 0 ? null : { lines: [first, last] as const, as };
  return { lines, lit, fitHeight: true, align: 'top' as const, size: 0.22 };
}

interface Bar {
  label: string;
  id: string;
  start: number;
  hours: number;
}
const gantt = (name: string, bars: Bar[]) => [
  'gantt',
  '  dateFormat YYYY-MM-DD HH:mm',
  '  axisFormat %d %b',
  `  section One ${name} certificate`,
  ...bars.map(t => `    ${t.label} :${t.id}, ${stamp(t.start)}, ${t.hours}h`),
].join('\n');
/** "day 30.5", or "hour 84" for certificates shorter than ten days. */
const at = (hours: number, short: boolean) => (short ? `hour ${Math.round(hours)}` : `day ${days(hours)}`);
const length = (hours: number, short: boolean) => (short ? `${Math.round(hours)} hours` : `${days(hours)} days`);

/** When a certificate falls due under a rule, and the run that replaces it. */
type Due = { due: number; renewsAt: number };
/** What the steps establish, each part from the step that establishes it. */
type CertState = {
  limits?: number[];
  letsEncrypt?: (string | number)[][];
  oldRule?: Due;
  margin?: { rows: MarginRow[]; renewsAt: number };
  newRule?: { lifetime: LifetimeKey; fixed30: Due; fraction: Due };
  year?: YearRun & { renewalsPerYear: number };
  otherRule?: Omit<YearRun, 'lifetime' | 'window'> & { renewalsPerYear: number };
  slack?: { fraction: number; fixed30: number; retries: number; firstRefused: ScenarioSummary['firstRefused']; refused: ScenarioSummary['refusedPerYear'] };
  replaces?: { replacesSent: boolean; burst: number; emissionHours: number };
  ari?: AriSummary & { lifetime: LifetimeKey; withoutAnswer: number };
};
type CertShown = {
  diagram?: DiagramPicture;
  code?: { version: 'old' | 'new'; focus: [number, number]; titles?: Record<'left' | 'right', string> };
  settingFirst?: boolean;
};

export default explain({
  meta: {
    sources: [
      'https://github.com/cabforum/servercert/blob/3574ae809e5f909b58ee4c26b7bac4a3b9e78421/docs/BR.md#632-certificate-operational-periods-and-key-pair-usage-periods',
      'https://letsencrypt.org/2025/12/02/from-90-to-45/',
      'https://letsencrypt.org/docs/profiles/',
      'https://letsencrypt.org/docs/rate-limits/',
      'https://github.com/letsencrypt/website/blob/e336493f1d4110a0cc7c539097c455a6efcaff29/content/en/docs/rate-limits.md',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/issuance/cert.go#L125-L136',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/test/config/ca.json#L58',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/ratelimits/gcra.go#L9-L60',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/ratelimits/limit.go#L93-L97',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/ratelimits/transaction.go#L628-L701',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/ratelimits/limiter.go#L263-L360',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/ra/ra.go#L1251-L1279',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/wfe2/wfe.go#L2197-L2298',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/wfe2/wfe.go#L2446-L2500',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/wfe2/wfe.go#L2801-L2847',
      'https://github.com/letsencrypt/boulder/blob/4e1779d21f9a2b504f8a4e5f1865e8c631777922/core/objects.go#L430-L468',
      'https://www.rfc-editor.org/rfc/rfc9773.html#section-4.2',
      'https://github.com/certbot/certbot/blob/v3.3.0/certbot/certbot/_internal/storage.py#L1005-L1013',
      'https://github.com/certbot/certbot/blob/v5.8.0/certbot/src/certbot/_internal/renewal.py#L413-L489',
      'https://github.com/certbot/certbot/blob/v5.8.0/certbot/src/certbot/_internal/tests/renewal_test.py#L272-L280',
      'https://github.com/certbot/certbot/commit/3cbe1288c90e856e32e719e410147d12b7de1545',
      'https://github.com/certbot/certbot/blob/v5.8.0/certbot/CHANGELOG.md',
      'https://github.com/certbot/certbot/blob/v5.8.0/certbot/docs/using.rst',
      'https://eff-certbot.readthedocs.io/en/stable/using.html',
      'https://github.com/certbot/certbot/blob/v5.8.0/acme/src/acme/client.py#L115-L135',
      'https://github.com/certbot/certbot/blob/v5.8.0/acme/src/acme/client.py#L307-L371',
    ],
    // Sentences that reach past the strips on screen, and the test that holds each against the model.
    claims: [
      ...checkedBy(
        'model.test.ts: the 160-hour, 30-day case',
        'every run renews until',
        'renewing at every run',
        'renews at every run until',
        'every run tries to renew',
      ),
      ...checkedBy(
        'model.test.ts: the exact-set limit',
        'allows 5 certificates for the same names in 7 days',
        '5 per 7 days',
        'check only for an order that names the certificate it replaces',
      ),
    ],
  },
  settings: [
    {
      id: 'lifetime',
      label: 'Certificate lifetime',
      default: '160h',
      options: (Object.keys(LIFETIMES) as LifetimeKey[]).map((k) => ({ value: k, label: LIFETIMES[k].label })),
    },
    {
      id: 'rule',
      label: 'Renewal rule',
      default: 'fixed30',
      options: (Object.keys(RULES) as Rule[]).map((k) => ({ value: k, label: RULES[k].name })),
    },
  ] as const,
  style: STYLE, headingSize: 0.6,
  model: (): CertState => ({}),
  shown: {} as CertShown,
  narrative(say, options) {
    const answer = this.answer;
    const values = options,
      key = values.lifetime,
      rule = values.rule,
      other: Rule = rule === 'fraction' ? 'fixed30' : 'fraction',
      life = LIFETIMES[key],
      short = key === '160h';
    const f30 = summarize('fixed30', key), frac = summarize('fraction', key);
    const byRule = { fixed30: f30, fraction: frac }, mine = byRule[rule], theirs = byRule[other];
    const window = windowFor(key),
      span = short ? 'two weeks' : 'a year',
      run = mine.run, alternative = theirs.run;
    const adjective = life.label.replace(/ (day|hour)s$/, '-$1');
    // --------------------------------------------------------------- old-rule
    const ninety = key === '90d' ? f30 : summarize('fixed30', '90d');
    say('old-rule', {
      render: paintOldRule,
      title: `When does a ${adjective} certificate first qualify for renewal?`,
      line: 'Under Certbot 3.3’s 30-day rule, how far into its life is it first due?',
      // Measure eligibility independently of the next scheduled job.
      predict: {
        options: ['After issue but before halfway', '50% to under 75%', '75% or later', 'At issue'],
        answer: f30.due === 0 ? 3 : [0.5, 0.75, Infinity].findIndex((top) => f30.due / life.hours < top),
      },
      caption: `A certificate lasts 90 days. Certbot 3.3 begins trying to replace it when fewer than 30 days remain. Backdating by ${+(BACKDATE * 60).toFixed(1)} minutes puts the run on day ${days(ninety.renewsAt)} just inside that margin. The first check is at hour 12, then every 12 hours. ${short ? 'A 160-hour certificate begins its life inside that 720-hour margin.' : 'Shortening the lifetime leaves the margin unchanged.'}` });
    // ----------------------------------------------------------------- margin
    // The cause behind old-rule's answer: a 90-day certificate and this scenario's, drawn to one time scale and lined up
    // at expiry, each with the 30-day rule's due point counted back from its expiry. Where that point lies left of a
    // bar, the certificate is due from issue.
    const rows = [...new Set<LifetimeKey>(['90d', key])].map((k) => ({
      lifetime: k,
      hours: LIFETIMES[k].hours,
      due: dueOffset('fixed30', LIFETIMES[k].hours),
      share: FIXED_INTERVAL / LIFETIMES[k].hours,
    }));
    const fixedHere = rows.at(-1)!,
      renewsHere = f30.renewsAt;
    const lifeLeft = (share: number) =>
      Math.abs(share - 1 / 3) < 1e-9 ? 'a third' : Math.abs(share - 2 / 3) < 1e-9 ? 'two thirds' : pct(share);
    say('margin', {
      render: paintMargin,
      ...(short ? { predict: {
        prompt: 'If renewal becomes due at hour 80 and checks run every 12 hours, which run tries first?',
        options: ['Hour 72', 'Hour 80', 'Hour 84'],
        answer: `Hour ${frac.renewsAt}`,
      } } : {}),
      title:
        fixedHere.due < 0
          ? `Answer: 30 days before expiry is ${days(-fixedHere.due)} days before issue`
          : `Answer: 30 days before expiry is day ${days(fixedHere.due)}, ${pct(1 - fixedHere.share)} of the way through`,
      line:
        fixedHere.due < 0
          ? `So it is due from issue, and the first run, at hour ${renewsHere}, renews it.`
          : `The rule counts 30 days back from expiry: ${pct(fixedHere.share)} of a ${adjective} life.`,
      caption: `Each bar is one certificate, issue to expiry, lined up at expiry on one time scale. The highlighted line is the 30-day test: renew when under 30 days remain. Each bracket’s tick marks where it starts to pass. On a 90-day certificate that is day ${days(rows[0]!.due)}, with ${lifeLeft(rows[0]!.share)} of its life left. ${
        key === '90d'
          ? 'A ninety-day lifetime is what the 30-day margin was written for.'
          : fixedHere.due < 0
            ? `For a ${named(key)}, the threshold falls ${Math.round(-fixedHere.due)} hours before issue. The certificate qualifies at once. When the job runs at hour ${renewsHere}, its replacement already qualifies too.`
            : `A ${named(key)} falls due at day ${days(fixedHere.due)}, with ${lifeLeft(fixedHere.share)} of its life left.`
      }` });
    // --------------------------------------------------------------- new-rule
    const payoff =
      f30.due === 0
        ? `With a fixed margin every run tries to renew, starting at ${at(f30.renewsAt, short)}. Half life falls between checks at ${at(frac.due, short)}. Renewal waits until ${at(frac.renewsAt, short)}.`
        : f30.due === frac.due
          ? `On a ${adjective} certificate both fall due at ${at(frac.due, short)}.`
          : `Compare the replacement starts. The fixed margin renews at ${at(f30.renewsAt, short)} and the default at ${at(frac.renewsAt, short)}.`;
    // The scenario's own lifetime, with the replacement each rule makes: the answer to the old-rule step's prediction.
    const share = short ? 'half' : 'two thirds',
      both = f30.renewsAt === frac.renewsAt,
      // The default's due time, and the run that renews when that run comes noticeably later.
      byRun =
        frac.renewsAt + BACKDATE - frac.due >= 1
          ? `, renewed by the run at ${at(frac.renewsAt, short)}`
          : '';
    // Exact notAfter − notBefore spans. issue() shortens a nominal lifetime by one second.
    const thresholds = [239, 240, 241].map(hours => {
      const minutes = Math.round(defaultRenewalOffset(hours) * 60);
      return `${hours}h → ${Math.floor(minutes / 60)}h${minutes % 60 ? `${minutes % 60}m` : ''}`;
    });
    say('new-rule', {
      render: paintNewRule,
      title: `Certbot 4.1 renews ${short ? 'half way' : 'two thirds of the way'} through a ${adjective} certificate`,
      line: both
        ? `${upperFirst(share)} of ${life.label} is ${at(frac.due, short)}, where the 30-day rule renews too.`
        : `${upperFirst(share)} of ${life.label} is ${at(frac.due, short)}${byRun}; the 30-day rule renews at ${at(f30.renewsAt, short)}.`,
      caption: `Certbot 4.1 changed the rule to ${answer}. ${payoff} Without renew_before_expiry or ARI, Certbot 5.8.0 uses half below ten days and two thirds otherwise. ${listed(thresholds)}. The guide we checked included ten days, implying 120h at 240h.` });
    // ------------------------------------------------------------------- year
    // A strip per rule: a tick at each certificate's issue, a red mark at each refused run.
    // (A gantt of overlapping certificates piles their labels into the label column.)
    const count = run.issued.length - 1, altCount = alternative.issued.length - 1;
    const dueWords = (r: Rule) => {
      const c = byRule[r];
      if (r === 'fixed30' && c.due === 0) return 'due from issue, since 30 days is longer than its life';
      return r === 'fraction'
        ? `due at ${at(c.due, short)}, ${short ? 'half' : 'two thirds'} of ${life.label}`
        : `due at ${at(c.due, short)}, 30 days before expiry`;
    };
    // The run that renews, said by its distance from the moment the certificate fell due.
    const replacedBy = (r: Rule) => {
      const c = byRule[r],
        gap = c.renewsAt + BACKDATE - c.due;
      return r === 'fixed30' && c.due === 0
        ? 'the next twice-daily run'
        : gap < 1
          ? 'the next twice-daily run, under an hour later,'
          : `the next twice-daily run, at ${at(c.renewsAt, short)},`;
    };
    const limitedGaps = (() => {
      const after = run.issued.filter((t) => run.refused.length && t > run.refused[0]!);
      const lengths = after.slice(1).map((t, i) => t - after[i]!);
      return lengths.length ? [Math.min(...lengths), Math.max(...lengths)] : null;
    })();
    say('year', {
      render: paintYear,
      predict: {
        prompt: `Switch to ${RULES[other].short} for the same ${span}. How many successful renewals compared with this rule?`,
        options: ['More', 'Fewer', 'The same'],
        answer: count === altCount ? 'The same' : altCount > count ? 'More' : 'Fewer',
      },
      title: `${life.label} under ${RULES[rule].short}: ${count} renewals in ${span}`,
      line:
        limitedGaps && mine.firstRefused != null
          ? `Every run renews until hour ${mine.firstRefused}; then most are refused.`
          : `Each certificate is ${dueWords(rule)}.`,
      caption: `Each tick after the first is a renewal, counted at the right, over ${span} from a first certificate on 1 March 2028. Under ${RULES[rule].short} a certificate is ${dueWords(rule)}, ${
        limitedGaps && mine.firstRefused != null
          ? `so even a fresh replacement is due. Every run renews until, at hour ${mine.firstRefused}, Let’s Encrypt starts refusing most runs (the short marks under the strip, counted as refused). Later ticks are ${limitedGaps[0]} to ${limitedGaps[1]} hours apart.`
          : `and ${replacedBy(rule)} replaces it.`
      }` });
    // ------------------------------------------------------------- other-rule
    const ratio = f30.renewalsPerYear / frac.renewalsPerYear;
    const same = f30.renewalsPerYear === frac.renewalsPerYear,
      compare = ratio === 2 ? 'twice as often' : `${ratio.toFixed(1)} times as often`;
    const otherOutcome =
      theirs.firstRefused != null
        ? `every run renews until, at hour ${theirs.firstRefused}, Let’s Encrypt starts refusing most runs (the short marks under the strip, counted as refused)`
        : `each certificate is ${dueWords(other)} and ${replacedBy(other)} replaces it`;
    say('other-rule', {
      render: paintOtherRule,
      title: same
        ? `${RULES[other].name}: the same ${altCount} renewals`
        : `${RULES[other].name}: ${altCount} renewals instead`,
      line: same
        ? `Over 365 days both rules renew ${f30.renewalsPerYear} times.`
        : `In 365 days: ${f30.renewalsPerYear} under ${RULES.fixed30.short}, ${frac.renewalsPerYear} under ${RULES.fraction.short}.`,
      caption: `Over ${span}, compare ${count} renewals above with ${altCount} below. Under ${RULES[other].short}, ${otherOutcome}. ${
        same
          ? `Over 365 days both rules renew ${f30.renewalsPerYear} times.`
          : `Over 365 days ${RULES.fixed30.short} renews ${f30.renewalsPerYear} times and ${RULES.fraction.short} ${frac.renewalsPerYear}: ${compare}.`
      }` });
    // ------------------------------------------------------------------ slack
    const limited = rule === 'fixed30' && mine.firstRefused != null;
    say('slack', {
      render: paintSlack,
      title: limited
        ? `Renewing at every run, Let’s Encrypt refuses at hour ${mine.firstRefused}`
        : `A failed renewal leaves ${length(mine.slack, short)} to retry`,
      line: limited
        ? `${LIMIT.burst} per 7 days, one back every ${EMISSION} h; ${mine.refusedPerYear} refused in 365 days.`
        : `Room for ${mine.retries} twice-daily runs; ${RULES[other].short} leaves ${length(theirs.slack, short)}.`,
      caption: limited
        ? `Let’s Encrypt allows ${LIMIT.burst} certificates for the same names in 7 days and gives one back every ${EMISSION} hours. After ${run.issued.filter((t) => t < mine.firstRefused!).length - 1} renewals the run at hour ${mine.firstRefused} is refused; in 365 days ${mine.refusedPerYear} runs are refused and ${mine.renewalsPerYear} renew.`
        : `When a renewal falls due the certificate still has ${length(mine.slack, short)} to run, time for ${mine.retries} twice-daily runs to try again if the CA or the challenge fails. ${upperFirst(RULES[other].short)} leaves ${length(theirs.slack, short)}${theirs.firstRefused != null ? `, but renews at every run until Let’s Encrypt refuses it at hour ${theirs.firstRefused}` : ''}.` });
    say('replaces', {
      render: paintReplaces,
      kind: 'detail' as const,
      title: 'Certbot’s renewals still count against the limit',
      line: 'Certbot’s order names no predecessor, so the limit check runs.',
      caption: `Boulder skips the ${LIMIT.burst}-in-7-days check only for an order that names the certificate it replaces and arrives inside that certificate’s ARI window. Certbot 5.8’s order carries identifiers and a profile and names no predecessor, so its renewals are checked. The renewal window and this exemption are different: following the window does not itself name the replaced certificate. A refused order costs nothing; an issued certificate takes a token.` });
    // -------------------------------------------------------------------- ari
    // The window and the runs come from Boulder's RenewalInfoSimple and Certbot's draw (lib/cert-renewal.ts).
    const ari = ariSummary(rule, key),
      when = (h: number, isShort = short) => (isShort ? `hour ${h.toFixed(1)}` : `day ${days(h)}`),
      chance = (p: number) => (p < 0.005 ? 'under 1%' : pct(p)),
      runList = ari.runs.map((r) => `${at(r.at, short)} (${chance(r.p)})`),
      runs = listed(runList, { or: true });
    // Under the 30-day rule a set renew_before_expiry can fire before the window opens.
    const settingFirst = rule === 'fixed30' && ari.runs.length === 1 && ari.runs[0]!.at + BACKDATE < ari.start;
    const afterWindow = ari.runs.length === 1 && ari.runs[0]!.at + BACKDATE >= ari.end;
    const firstRun = at(ari.runs[0]!.at, short);
    const yearly = ([low, high]: [number, number]) => low === high ? `${low}` : `${low} ${high - low === 1 ? 'or' : 'to'} ${high}`;
    say('ari', {
      render: paintAri,
      kind: 'detail' as const,
      title: `Let’s Encrypt’s ARI window: ${when(ari.start)} to ${when(ari.end)}`,
      line: settingFirst
        ? `The 30-day setting renews at ${firstRun}, before the window opens.`
        : afterWindow
          ? `No run falls inside it; the next run, at ${firstRun}, renews.`
          : `Each run draws a random time in it; ${yearly(ari.perYear)} renewals in 365 days.`,
      caption: `Certbot 4.1 and later ask Let’s Encrypt when to renew; its ARI answer is a window 1% of the life either side of ${short ? 'half way' : 'two thirds'}. ${
        settingFirst
          ? `The 30-day setting still renews on its own, at ${firstRun}, before the window opens, so the answer changes nothing until the setting is removed.`
          : afterWindow
            ? `No run falls inside it, so the first run after it, at ${firstRun}, renews.`
            : `Each run draws a random time in it and renews once that time has passed: ${runs}.`
      }` });
    say('limit', {
      render: paintLimit,
      kind: 'detail' as const,
      title: 'Public certificates shrink from 398 days to 47',
      line: `${BR_PHASES[0].days} days, then ${BR_PHASES[1].days} from ${BR_PHASES[1].from.slice(0, 4)}, ${BR_PHASES[2].days} from ${BR_PHASES[2].from.slice(0, 4)} and ${BR_PHASES[3].days} from ${BR_PHASES[3].from.slice(0, 4)}.`,
      caption: `Shorter certificates make the choice of margin matter more. The CA/Browser Forum is lowering the maximum lifetime for public TLS certificates. ${BR_PHASES[0].days} days until 15 March 2026, ${BR_PHASES[1].days} from then, ${BR_PHASES[2].days} from March 2027 and ${BR_PHASES[3].days} from March 2029. These are upper limits. An issuer can offer a shorter lifetime.` });
    say('letsencrypt', {
      render: paintLetsencrypt,
      kind: 'detail' as const,
      title: 'Let’s Encrypt’s default reaches 45 days in 2028',
      line: `The classic profile: 90 days, then ${LE_DATES[1].days} from ${LE_DATES[1].date.slice(0, 4)} and ${LE_DATES[2].days} from ${LE_DATES[2].date.slice(0, 4)}.`,
      caption:
        'The same timeline, edited to Let’s Encrypt’s schedule. The opt-in tlsserver profile has issued 45-day certificates since May 2026; the default classic profile moves from 90 days to 64 in February 2027 and to 45 in February 2028. Its opt-in shortlived profile issues 160-hour certificates.' });

    const { scene: canvas, stage: s } = studio(this);
    const colours = s.look;
    // One diagram at a time. Each annotation is the complete picture at rest.
    const annotate = (d: Diagram, picture: DiagramPicture) => {
      canvas.shown.diagram = {};
      s.diagramView(d, (_, shown) => field(shown, 'diagram'));
      return s.action({ shown: { ...canvas.shown, diagram: picture } });
    };
    const chosenRule = { marks: { [`task:${rule}`]: { color: colours.emphasis, as: 'the chosen rule' } } };
    const oneRenewal = gantt('90-day', [
      { label: 'First', id: 'c1', start: 0, hours: ninety.lifetime },
      { label: 'Replacement', id: 'c2', start: ninety.renewsAt, hours: ninety.lifetime },
    ]);
    let chart: Diagram;
    let marginView: View<Group, CertState, CertShown>;
    let replacements: string;
    let words: (run: YearRun) => string;
    let yearRun: (st: CertState) => YearRun & { renewalsPerYear: number; };
    let otherRun: (st: CertState) => { rule: Rule; issued: number[]; refused: number[]; renewalsPerYear: number; lifetime: LifetimeKey; window: number; };
    let windows: string;
    let line: Diagram;

    async function paintOldRule() {
      chart = await s.show({ source: oneRenewal }, { box: regionBox('top', { bottom: -0.25 }) });
      canvas.shown.code = { version: 'old' as const, focus: [2, 3] };
      for (const side of columns) {
        await s.code((_, shown) => {
          const { version, focus, titles } = field(shown, 'code');
          const panel = version === 'old' ? listing(OLD_CODE, 4, side, focus) : listing(NEW_CODE, 5, side, focus);
          const title = titles?.[side];
          return { ...panel, title, at: regionBox(side, { top: -0.35 }), width: 6, key: 'code:' + side };
        });
      }
      await annotate(chart, { notes: [{ id: 'task:c2', text: `replaced at day ${days(ninety.renewsAt)}`, side: 'right' }] });
      canvas.state.oldRule = { due: ninety.due, renewsAt: ninety.renewsAt };
    }

    async function paintMargin() {
      // The chart's view fades out, its note with it.
      await chart.hide();
      delete canvas.shown.diagram;
      await s.action({ shown: { ...canvas.shown, code: { version: 'old' as const, focus: [7, 8] as [number, number], titles: { left: 'The 30-day default', right: 'The expiry test' } } } });
      // The rows' state first: the picture is a view of it.
      canvas.state.margin = { rows, renewsAt: renewsHere };
      const marginState = (st: CertState) => field(st, 'margin');
      marginView = await s.action({ add: (st) => drawMargin(marginState(st).rows, colours),
        describe: () => {
          const marginRows = marginState(canvas.state).rows;
          return `${marginRows.length === 1 ? 'One certificate' : 'Two certificates'} drawn to one time scale and lined up at expiry, each with a red 30-day bracket counted back from its right-hand end: ${marginRows
            .map((r) => `a ${named(r.lifetime)}, ${marginWords(r)}, 30 days being ${ofLife(r.share, r.lifetime)}`)
            .join('; ')}.`;
        },
      });
      s.opening(...marginState(canvas.state).rows.map((r) => `margin:${r.lifetime}`));
      replacements = gantt(adjective, [
        { label: 'First', id: 'c1', start: 0, hours: life.hours },
        { label: `30-day rule, ${at(f30.renewsAt, short)}`, id: 'fixed30', start: f30.renewsAt, hours: life.hours },
        { label: `Default, ${at(frac.renewsAt, short)}`, id: 'fraction', start: frac.renewsAt, hours: life.hours },
      ]);
    }

    async function paintNewRule() {
      // The margin picture gives way to the replacements each rule makes, in the chart's place above the code.
      await canvas.play(new FadeOut(marginView, { runTime: 0.3 }));
      const replaced = await s.show({ source: replacements }, { box: regionBox('top', { bottom: -0.25 }) });
      await s.action({ shown: { ...canvas.shown, code: { version: 'new' as const, focus: [6, 9] as [number, number] } } });
      // Each replacement's row names its rule and when it starts; the chosen rule's row is marked.
      await annotate(replaced, chosenRule);
      canvas.state.newRule = {
        lifetime: key,
        fixed30: { due: f30.due, renewsAt: f30.renewsAt },
        fraction: { due: frac.due, renewsAt: frac.renewsAt },
      };
      // The strips are views of the year's runs: each step's state holds the run its strip draws, and the
      // lifetime and window the axis is drawn to.
      words = (run: YearRun) => {
        const renewals = run.issued.slice(1),
          isShort = run.lifetime === '160h';
        return `${RULES[run.rule].name}: a first certificate on 1 March, then ${renewals.length} renewals in ${isShort ? 'two weeks' : 'a year'}, at ${renewals
          .slice(0, 3)
          .map((t) => at(t, isShort))
          .join(', ')}${renewals.length > 3 ? ' and so on' : ''}${
          run.refused.length ? `; ${run.refused.length} runs refused, the first at hour ${run.refused[0]}` : ''
        }`;
      };
      yearRun = (st: CertState) => field(st, 'year');
      otherRun = (st: CertState) => ({ ...yearRun(st), ...field(st, 'otherRule') });
    }

    async function paintYear() {
      canvas.shown = {};
      canvas.state.year = {
        rule,
        ...run,
        renewalsPerYear: mine.renewalsPerYear,
        lifetime: key,
        window,
      };
      await s.action({ draw: [
        (st: CertState) => drawAxis(yearRun(st), colours),
        (st: CertState) => drawStrip(yearRun(st), 1.2, RULES[yearRun(st).rule].name, colours),
      ],
        describe: () =>
          `A ${yearRun(canvas.state).lifetime === '160h' ? 'two weeks' : 'a year'} axis from 1 March 2028 with one strip of ticks. ${words(yearRun(canvas.state))}`,
      });
    }

    async function paintOtherRule() {
      canvas.state.otherRule = {
        rule: other,
        ...alternative,
        renewalsPerYear: theirs.renewalsPerYear,
      };
      // The lower strip is drawn to the year's axis: the lifetime and window come from the year step's run.
      await s.action({ add: (st) => drawStrip(otherRun(st), -0.55, RULES[otherRun(st).rule].name, colours), describe: () => `A second strip. ${words(otherRun(canvas.state))}` });
      // The step compares the two rules, so a phone's tour reads both strips, not only the new one.
      s.opening('strip:' + rule, 'strip:' + otherRun(canvas.state).rule);
      windows = gantt(adjective, [
        { label: 'Valid', id: 'life', start: 0, hours: life.hours },
        ...(['fraction', 'fixed30'] as const).map(r => {
          const start = Math.round(byRule[r].due);
          return { label: `Retry window, ${RULES[r].short}`, id: r, start, hours: life.hours - start };
        }),
      ]);
    }

    async function paintSlack() {
      const margin = await s.action({ draw: s.show({ source: windows }, { box: 'full' }) });
      await annotate(margin, chosenRule);
      // Each retry window says what it leaves, just left of its bar, in the row it belongs to.
      // A task's first shape is its bar; its row label travels with it.
      const bar = (r: Rule) => margin.shapes(`task:${r}`)[0]!.box()!;
      const chartLeft = margin.shapes('task:life')[0]!.box()![0];
      // Left of the bar when the row has room for the words, otherwise under the chart.
      const say = (r: Rule, text: string) => {
        const b = bar(r),
          room = b[0] - chartLeft > new Text(text, { fontSize: 0.22 }).width() + 0.4;
        const note = callout(
          s.drawing,
          b,
          text,
          room
            ? { side: 'left', gap: 0.2, color: s.look.emphasis, size: 0.22 }
            : { side: 'below', gap: 0.8, color: s.look.emphasis, size: 0.22 },
        );
        return canvas.play(new Create(s.keep(note), { runTime: 0.6, lagRatio: 0.15 }));
      };
      // Renewing at every run, the 30-day rule's window is the whole life, so its words go under the chart.
      if (limited) {
        // The callout points at the hour of the first refusal on the 30-day rule's bar.
        const b = bar(rule),
          from = Math.round(byRule[rule].due),
          x = b[0] + ((mine.firstRefused! - from) / (life.hours - from)) * (b[2] - b[0]);
        const refused = callout(
          s.drawing,
          [x, b[1]],
          `refused at hour ${mine.firstRefused}; ${mine.refusedPerYear} refused, ${mine.renewalsPerYear} renewed in 365 days`,
          {
            side: 'below',
            gap: 0.8,
            color: s.look.emphasis,
            size: 0.22,
          },
        );
        await canvas.play(new Create(s.keep(refused), { runTime: 0.6, lagRatio: 0.15 }));
      } else
        for (const [r, m] of [
          [rule, mine],
          [other, theirs],
        ] as const)
          await say(r, `${length(m.slack, short)} to retry, ${m.retries} runs`);
      canvas.state.slack = {
        fraction: frac.slack,
        fixed30: f30.slack,
        retries: mine.retries,
        firstRefused: mine.firstRefused,
        refused: mine.refusedPerYear,
      };
    }

    async function paintReplaces() {
      await s.action({ draw: s.code(EXEMPT_CODE, { at: [-7.55, -0.65, -0.1, 3.25], size: 0.22 }) });
      await s.code(ORDER_LIMIT_CODE, { at: [0.1, -0.65, 7.55, 3.25], size: 0.22 });
      canvas.state.replaces = { replacesSent: false, burst: LIMIT.burst, emissionHours: EMISSION };
      canvas.shown = {};
      await s.card(state => ({
        at: regionBox('full', { top: -1.5 }), width: 11,
        rows: [
          ['Names its predecessor, inside the window', 'no limit check'],
          ['Anything else, Certbot 5.8 included', `${field(state, 'replaces').burst} per 7 days`],
          ['Refused order', 'costs no token'],
          ['Issued certificate', 'takes a token if one is left'],
        ],
      }));
    }

    async function paintAri() {
      canvas.shown.settingFirst = settingFirst;
      for (const side of columns) {
        const column = s.code((_, shown) => {
          const panel = field(shown, 'settingFirst')
            ? listing(ARI_CODE, 6, side, [10, 12], 'the setting first')
            : listing(ARI_CODE, 6, side, [4, 9], 'a fresh draw');
          return { ...panel, at: regionBox(side, { bottom: -1 }), key: 'ari:' + side };
        });
        if (side === columns[0]) await s.action({ draw: column });
        else await column;
      }
      canvas.state.ari = { ...ari, lifetime: key, withoutAnswer: mine.renewalsPerYear };
      await s.card(state => {
        const a = field(state, 'ari'), isShort = a.lifetime === '160h';
        return { at: regionBox('full', { top: -1.25 }), width: 11, rows: [
          ['Window', `${when(a.start, isShort)} to ${when(a.end, isShort)}`],
          ['Runs that renew', a.runs.map((r, i) =>
            `${i ? '' : isShort ? 'hour ' : 'day '}${isShort ? Math.round(r.at) : days(r.at)} (${r.p < 0.005 ? '<1%' : pct(r.p)})`).join(', ')],
          ['Renewals in 365 days', `${yearly(a.perYear)} (${a.withoutAnswer} with no answer)`],
        ] };
      });
    }

    async function paintLimit() {
      line = await s.action({ draw: s.show({ source: BR_SOURCE }, { box: regionBox('full', { top: 3.1 }) }) });
      canvas.state.limits = BR_PHASES.map((p) => p.days);
    }

    async function paintLetsencrypt() {
      await line.morph({ source: LE_SOURCE }, { ops: LE_OPS });
      await annotate(line, { dim: [`period:period-${LE_DATES.length - 1}`] });
      canvas.state.letsEncrypt = LE_DATES.map((d) => [d.date, d.profile, d.days]);
    }
  },
});
