import { page } from '../page.ts'
import { start, next, storyOf, SIGN_INS, ENDPOINT, AUTHORIZE_URL, BROWSER_SIGN_IN, PAGE_RESPONSE, SESSION_COOKIE, type SignIn, type World } from '../../../scenes/explainers/poppy-browser/model.ts'
// Evidence: poppy-browser/model.test.ts checks draft §§6 and 10.6, including expiry flags, wrong cookies, one-time consumption and scope fallback.
function run(sign:SignIn){
 let w:World=start(sign)
 const responses:number[]=[]
 for(const event of storyOf(sign)){
  const updated=next(w,event)
  if(!('browser' in updated))throw Error(event)
  w=updated
  if(w.last?.event==='authorize')responses.push(w.last.answer.status)
 }
 return {answers:responses.join(' → '),grant:w.browser.session!.grant}
}
const joined=run('signed in')
const cookie=PAGE_RESPONSE.cookie
export default page("How does the agent’s browser join the Session without ever carrying the key?",`<p>The agent authorizes a one-time code using <strong>its own HTTP client</strong>. The browser proves it’s the one that loaded the code by sending a matching cookie. The shop connects the two requests and issues a Session cookie. The access token stays with the agent throughout.</p>
<h2>Follow one code</h2>
<ol>
<li><b>Browser loads the form.</b> The agent opens <code>${ENDPOINT}</code> in a browser it controls. The shop returns a fresh code and sets a ${cookie.maxAge}-second <code>${cookie.name}</code> join cookie. The browser hasn’t joined yet.</li>
<li><b>Agent authorizes.</b> It takes the code only from that browser’s page and sends it to <code>${AUTHORIZE_URL}</code> with the signed Session header. For an account login it also sends an access token with <code>${BROWSER_SIGN_IN}</code>. The shop records the Session and approved access against the code.</li>
<li><b>Browser submits.</b> The form sends the code and the browser supplies its cookie. On a match the shop clears the join cookie, sets <code>${SESSION_COOKIE}</code> and redirects into the site. The first submission consumes the code even if it fails.</li>
<li><b>Browser visits the shop.</b> Its new cookie connects requests to the existing Session. On a site enforcing scopes, the other approved scopes determine which orders it can see or change.</li>
</ol>
<figure><b>Change only the agent’s token</b>
<table style="font-size:.82em"><tr><th>Access token</th><th>Authorize</th><th>Browser</th></tr>${SIGN_INS.map((s,i)=>{const r=run(s);return `<tr><td>${['None','Browser scope included','Browser scope missing'][i]}</td><td>${r.answers}</td><td>${r.grant.account?'Account '+r.grant.account:'Signed out'}</td></tr>`}).join('')}</table>
<figcaption>All three join Session ${joined.grant.sid}. A 204 means authorization succeeded. After a 403 <code>insufficient_scope</code> the agent retries the same code without the token. Joining can still succeed without an account login.</figcaption></figure>
<h2>Why require both pieces?</h2>
<p>Try the same authorized code in another browser first. It has no matching join cookie. Even a cross-site form post from the original browser lacks the cookie because it’s <code>SameSite=${cookie.sameSite}</code>. Both attempts fail.</p>
<p>Now start with a browser that has the cookie, but send its code to the agent in a message. The agent must refuse that source. The browser can submit the right cookie, but the shop has no authorization for the code.</p>
<small>Personal Agent Protocol draft 1.0, §§6 and 10.6. This example models the draft’s rules for a fresh agent-controlled browser. It assumes a site that enforces scopes and uses illustrative cookie names.</small>`)
