import { page } from '../page.ts'
import { TASKS, giveUps, quitters, struggled, PARTICIPANTS, gaveUp } from '../../../scenes/explainers/gnome-files/model.ts'
// Evidence: gnome-files/model.test.ts compares the transcription with Udo Ijibike's 2024 report, pp. 7, 9–40.
const stopped=TASKS.filter(t=>quitters(t.n).length)
const people=PARTICIPANTS.filter(p=>gaveUp(p).length)
const rank=TASKS.filter(t=>struggled(t.n).length>=4)
export default page("Did menus make people give up in GNOME Files?",`<p>Participant 1 couldn’t find Undo and gave up trying to reverse a move. Three people gave up on that task. Across all eleven tasks, <strong>every one of the ${people.length} participants gave up at least once</strong>. All ${giveUps().length} of those attempts involved menu commands.</p>
<figure><table><tr><th>Command</th><th>Who gave up</th></tr>${stopped.map(t=>`<tr><td>${t.name}</td><td>${quitters(t.n).join(', ')}</td></tr>`).join('')}</table>
<figcaption>Each P label identifies one participant. No one gave up on the other ${TASKS.length-stopped.length} tasks. P6 used an approach outside the study’s scope for Select All, so that attempt counts as neither success nor failure.</figcaption></figure>
<h2>Was it just a few people struggling?</h2>
<p>Read across the two rows for Select All and Undo. P1 completed Select All easily but abandoned Undo. P5 did the reverse. That makes it difficult to blame a few people who struggled with everything. Familiarity with individual commands could still matter.</p>
<p>Counting only abandoned attempts also misses hard tasks people finished. Count everyone who faced at least moderate difficulty, including those who stopped, and the two hardest tasks become ${rank.map(t=>t.name+' ('+struggled(t.n).length+' people)').join(' and ')}. This is one way to rank the report’s observations.</p>
<h2>Would a visible Undo button help?</h2>
<p>That’s a promising test. The study included nine menu tasks and just two other tasks, with no direct comparison against another placement. Even the menu commands varied. Everyone changed the sort order easily.</p>
<p>Randomly assign new users to two versions differing only in whether Undo has a visible button. Give both groups the same training and move to reverse. Compare the fraction who give up. Training only the button group would leave two possible reasons for an improvement.</p>
<small>Source — Udo Ijibike, <a href="https://blogs.gnome.org/udoijiibike/files/2024/11/Detailed-Report-for-Files-Usability-Test-.pdf">2024 Files usability report</a>, especially pages 7, 20 and 25. Six first-time GNOME users tried two Files 47 development builds. These results describe those sessions.</small>`)
