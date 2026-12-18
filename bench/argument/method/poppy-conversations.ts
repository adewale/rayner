import { page } from '../page.ts'
import { LINES, roleOf, authorOf, authorFor, NEW_CONVERSATION, askForPerson, personJoins, ERRORS, type Speaker } from '../../../scenes/explainers/poppy-conversations/model.ts'

// Evidence: poppy-conversations/model.test.ts ``8.4, 8.8–10 and fixtures/poppy-official.json. Draft protocol model, no live server.
const speakers: [Speaker,string][] = [['agent','Your AI'],['you','You'],['company agent','Shop AI'],['person','Alex']]
const waiting = askForPerson(NEW_CONVERSATION)
const joined = personJoins(waiting)

export default page('When two agents talk, who is a person and who is an AI?',`
<p>Read two fields on each message. <code>role</code> tells you which side sent it. <strong><code>author.type</code> tells you who wrote the words.</strong> Your Personal Agent can transmit your own words under the same signature it uses for its own messages.</p>
<figure><p>“${LINES.cold}” could come from either of the first two writers. “${LINES.size}” could come from either of the last two.</p>
<table><tr><th>Writer</th><th>role</th><th>author.type</th></tr>
${speakers.map(([s,label])=>`<tr><td>${label}</td><td>${roleOf(s)}</td><td><b>${authorOf(s)}</b></td></tr>`).join('')}</table>
<figcaption>The shop sets the role when it records the message. A change of writer needn’t change the side.</figcaption></figure>
<h2>You ask for someone at the shop</h2>
<p>While the shop looks for a person, <code>handoff</code> becomes <code>${waiting.handoff}</code>. The responder is still <code>${waiting.responder}</code>. When Alex joins, the responder becomes <code>${joined.responder}</code> and handoff returns to <code>${joined.handoff}</code>. Earlier chatbot replies keep their original labels.</p>
<h2>The shop asks for you</h2>
<p>The shop sends a <code>user_requested</code> event. This invitation alone changes no conversation state. Your agent can decline with “${LINES.decline}” or, with your agreement, open a linked Direct Conversation. Only your agent can open it.</p>
<p>While you’re there, a new message to the original thread gets <code>${ERRORS.direct_conversation_open} direct_conversation_open</code>. Close the Direct Conversation and the first thread can take messages again.</p>
<details><summary>Your agent translates “${LINES.medium}” for Alex. Who wrote the translation?</summary>
<p>The translation carries <code>${authorFor('translation')}</code>. Forward your exact words and it carries <code>${authorFor('user’s own words')}</code>. Both are on the user side.</p></details>
<p><small>Based on the Personal Agent Protocol 1.0 draft, section 8.</small></p>
`)
