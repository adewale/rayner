// Evidence: model.test.ts exercises both completion orders with controlled promises and repeated queries via createSearch.
import { page } from '../page.ts';
import { runSearch, repeatSearch, TYPED, SEARCH_CODE, type CompletionOrder, type Query } from '../../../scenes/explainers/latest-search/model.ts';
const display=(q:Query|null)=>q?TYPED[q]:'blank';
async function rows(order: CompletionOrder){
  const raw=(await runSearch(false,order)).snapshots, guarded=(await runSearch(true,order)).snapshots;
  return raw.slice(1).map((s,i)=>`<tr><th>${s.completed.at(-1)} lands</th><td>${s.shown==='A'?`<b>${display(s.shown)}</b>`:display(s.shown)}</td><td>${display(guarded[i+1]!.shown)}</td></tr>`).join('');
}
const repeat=(await repeatSearch()).at(-1)!;
const guardedCode=SEARCH_CODE.join('\n').replace('!guarded || ','');
export default page("Why can an older search replace the latest result?", `
<p>You type <code>${TYPED.A}</code> and start A. You add one letter and start B for <code>${TYPED.B}</code>. Both requests succeed. But the page follows the last <b>write</b>, and nothing guarantees that the last request you started will finish last.</p>
<figure><table><tr><th>Reply</th><th>Always write</th><th>Ticket check</th></tr>
${await rows('new-first')}
<tr><th colspan="3">Restart and reverse the replies</th></tr>${await rows('old-first')}</table>
<figcaption>Each row shows the screen after a real promise resolves. Both searches started before the first reply. The input stays “cat.”</figcaption></figure>
<p>In the first run, A wipes out a correct answer. In the second, both pages end correctly, yet one briefly shows “ca.” Testing only the final screen would miss that flash.</p>
<h2>Give each request a turn number</h2>
<pre>${guardedCode}</pre>
<p>Keep one counter per search box. A captures 1. B increments the counter to 2 immediately. When A finishes, its saved 1 can never match 2, even if B hasn’t finished yet.</p>
<aside>Try <code>ca → cat → ca</code>. Ticket 3 brings back 8 hits, then 2 lands, then 1. Comparing query text lets ticket 1 replace the page with ${repeat.byText} hits. The ticket check keeps ${repeat.byTicket}.</aside>
<p>The check controls publication. It doesn’t cancel the work or pick a fallback if B fails. Handle that failure separately.</p>
`, 'en');
