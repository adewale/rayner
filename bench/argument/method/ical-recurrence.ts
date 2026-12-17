import { page } from '../page.ts'
// Evidence: ical-recurrence/model.test.ts compares messages with fixtures/sabre.json and the stored Baïkal copies.
import { guestCopy, organiserCopy, lines, weeks } from '../../../scenes/explainers/ical-recurrence/model.ts'
const rows=(['none','move','skip'] as const).map((change,i)=>{
  const {copy,messages}=guestCopy(change)
  const alice=weeks(organiserCopy(change))
  return `<tr><th>${['Invite Bob','Move week 2','Skip week 3'][i]}</th><td>${alice[1]!.week} / ${alice[2]!.week}</td><td>${messages[i?1:0]?.method??'No message'}<br>${weeks(copy)[2]!.week}</td></tr>`
})
const relevant=(lines:string[])=>lines.filter(l=>/^(EXDATE|RRULE|RECURRENCE-ID|STATUS):/.test(l)).join('\n')
export default page('Why can a cancelled meeting remain in a guest’s calendar?',`
<p>A shared invitation can give each person a separate calendar record. When the organiser cancels, the guest’s server can mark its record <strong>cancelled</strong> and keep it. The meeting is off even if you still see it.</p>
<h2>Rebuild Bob’s calendar</h2>
<p>Alice schedules six Mondays, starting 2 November 2026 at 09:00 UTC. She invites Bob to week three alone. Her calendar has a weekly rule. Bob gets one message, called a REQUEST, for 16 November. His calendar has no rule to change.</p>
<figure><table><tr><th>Alice’s action</th><th>Alice’s weeks 2 / 3</th><th>Bob’s message and week 3</th></tr>${rows.join('')}</table>
<figcaption>The last two rows are separate changes to the original invitation.</figcaption></figure>
<p>Moving the second meeting to Tuesday leaves Bob’s 16 November slot unchanged. The server sends another REQUEST containing only his unchanged third meeting. Bob learns nothing about week two. Skip the third instead and Alice sends a CANCEL. On this server that changes the status on Bob’s existing event.</p>
<pre>Alice
${relevant(lines(organiserCopy('skip')))}

Bob
${relevant(lines(guestCopy('skip').copy))}</pre>
<p><code>EXDATE</code> takes one date out of Alice’s six. <code>RECURRENCE-ID</code> identifies the original slot in Bob’s event. Match the two dates above. Alice now has five meetings, Bob has one cancelled record and neither expects him to attend.</p>
<aside>These stored copies reflect Baïkal 0.10.1 and its scheduling software. Other servers may handle cancellation differently. Apps can hide a cancelled record even when the server keeps it.</aside>`)
