// Evidence: fork/fidelity.ts compares listed rates and unlisted 0.1. Uses token-bucket/example.ts directly, with link behavior from fork/script.md.
import { page } from '../page.ts';
import { RATES, TIMES, runAt } from '../../../scenes/explainers/fork/../token-bucket/example.ts';
const rows = [...RATES,0.1].map(rate=>{
  const call = runAt(rate)[9]!;
  return `<tr><td>${rate}</td><td>${RATES.includes(rate)?'Yes':'No'}</td><td>${call.found}</td><td>${call.ok?'200':'<b>429</b>'}</td></tr>`;
});
export default page("Why build the page before readers open it?", `
<p>Rayner builds every offered combination of settings in advance. An author can open each case, follow what happens and check that the caption still holds. That makes one small word especially important.</p>
<blockquote>“R10 is accepted at every rate <b>shown</b>.”</blockquote>
<p>On the token bucket page, one request spends one token. The bucket starts with five. Send ten requests at these times in seconds, keeping the schedule fixed as we change the refill rate.</p>
<figure><code>${TIMES.join(' · ')}</code>
<table><tr><th>Tokens/s</th><th>Listed?</th><th>Tokens at R10</th><th>Reply</th></tr>${rows.join('')}</table>
<figcaption>200 admits the tenth request. 429 refuses it. We ran the last row separately to test the claim without “shown.”</figcaption></figure>
<p>At 0.1 tokens per second the opening burst drains the bucket. Five seconds later just half a token has returned. Dropping “shown” would turn a true caption into a false one.</p>
<h2>What if someone edits the link?</h2>
<p>Even offline, <code>?rate=4</code> selects a built case. <code>?rate=0.1</code> has no matching option. The reader gets a notice and the default of 2 tokens per second. Changing the link can’t run the missing case.</p>
<aside>To offer 0.1, add it to the settings, revise the caption to say which rates accept R10, then rebuild and check all four cases. Building makes exhaustive review possible. Someone still has to do it.</aside>
`, 'en');
