import { page } from '../page.ts'
// Evidence: scenes/tutorial/door/model.test.ts checks all twelve transitions, including refusals.
import { doorStart, doorNext, DOOR_EVENTS } from '../../../scenes/tutorial/door/model.ts'
const states = [doorStart().door, 'closed', 'open'] as const
const rules = Object.fromEntries(states.map(door=>[door,Object.fromEntries(DOOR_EVENTS.map(event=>{
  const outcome = doorNext({door},event)
  return [event,'door' in outcome ? outcome : {door, reason:outcome.reason}]
}))]))
export default page('What happens when you unlock a door?',`
<p>You turn the key. The bolt slides back, but the door stays shut. What changed? Try the handle.</p>
<figure>
<svg viewBox="0 0 300 114" role="img" aria-label="A red bolt sticks into the frame when locked. Unlocking pulls it clear.">
<path fill="#466663" d="M32 8h24v76H32zM183 8h24v76h-24z"/>
<path fill="#c89564" d="M58 8h65v76H58zM209 8h65v76h-65z"/>
<path stroke="#932e18" stroke-width="12" d="M45 47h46M214 47h46"/>
<g text-anchor="middle" font-size="15"><text x="76" y="105">Locked</text><text x="228" y="105">Closed</text></g></svg>
<p>Try <b>open → unlock → open</b>.</p>
${DOOR_EVENTS.map(event=>`<button>${event}</button>`).join(' ')}
<p id="door" aria-live="polite">The door is ${doorStart().door}.</p></figure>
<p>The first <b>open</b> fails because the bolt catches in the frame. Unlocking puts the door in the state we call <b>closed</b>, meaning shut and free to move. Now the very same <b>open</b> works.</p>
<aside>A machine remembers its current state. Together, the state and the action decide what happens next. A refused action leaves this door as it was.</aside>
<details><summary>How do you lock it again from open?</summary>
<p>Close it, then lock it. Try locking first and see why that order matters.</p></details>
<script>
const rules=${JSON.stringify(rules)}
let state='${doorStart().door}'
document.querySelectorAll('button').forEach(button=>button.onclick=()=>{
  const action=button.textContent
  const result=rules[state][action]
  state=result.door
  document.getElementById('door').textContent=action+' — '+(result.reason || 'the door is now '+state)+'.'
})
</script>`)
