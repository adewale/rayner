import { page } from '../page.ts'
// Evidence: scenes/explainers/cert-renewal/model.test.ts checks Certbot vectors and eight simulated schedules.
import { DAY, LIFETIMES, RUN_EVERY, summarize } from '../../../scenes/explainers/cert-renewal/model.ts'
const keys=['90d','64d','45d','160h'] as const
const schedules=keys.map(key=>({
  key, fixed:summarize('fixed30',key), fraction:summarize('fraction',key)
}))
const {fixed,fraction}=schedules.at(-1)!
export default page('When should a short-lived certificate renew?',`
<p>A 30-day margin works neatly on a 90-day certificate. Wait 60 days, then renew with a third of its life left. Now try the same subtraction on a certificate valid for just 160 hours.</p>
<figure><b>When the first scheduled renewal runs</b>
<table><tr><th>Lifetime</th><th>30 days left</th><th>Fraction rule</th></tr>
${schedules.map(({key,fixed,fraction})=>{
  const time=(h:number)=>key==='160h'?'Hour '+h:'Day '+h/DAY
  return `<tr><th>${LIFETIMES[key].label}</th><td>${time(fixed.renewsAt)}</td><td>${time(fraction.renewsAt)}</td></tr>`
}).join('')}</table>
<figcaption>Simulated checks every ${RUN_EVERY} hours after issue. The fraction rule is Certbot 4.1’s default without a stored override or renewal advice from the certificate authority.</figcaption></figure>
<p>At 45 days the fixed margin means replacing the certificate every 15 days, twice as often as waiting 30. A 160-hour certificate starts with less than 30 days left. So does every replacement.</p>
<h2>Due and running are different</h2>
<p>With the fixed margin the certificate qualifies immediately. The job acts at hour ${fixed.renewsAt}, then again every ${RUN_EVERY} hours until the simulated Let’s Encrypt limit for the same names refuses an order at hour ${fixed.firstRefused}.</p>
<p>The default waits two thirds of the lifetime, or <b>half for lifetimes under ten days</b>. Here that’s about ${fraction.due} hours. Hour 72 is too early. At hour ${fraction.renewsAt}, renewal can start with about 75 hours left to recover if something fails.</p>
<aside>Check the saved <code>renew_before_expiry</code> setting. An explicit 30-day interval overrides the fraction rule even after an upgrade.</aside>
<small>The model backdates validity by 58½ minutes. Real timers, authority advice and rate limits can change these results.</small>`)
