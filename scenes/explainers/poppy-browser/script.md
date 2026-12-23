# How does the agent's browser join the Session without ever carrying the key?

- **Reader:** a developer who has read chapter 1, so knows the seal (the Session header: who is asking) and the key (the access token: what the account allows), knows OAuth roughly and what a cookie and a cross-site form post are, and now wonders how an agent that drives a real browser on a shop's website fits into the same Session.
- **Answer:** The agent authorizes its browser's one-time code in a request of its own; the code works only with the cookie set in that browser
- **Changed condition:** what the agent's key allows. Signed in with poppy:browser-sign-in, the browser joins signed in to the User's account; signed out, it joins the same Session signed out; signed in without that scope, the agent’s authorization request is refused with 403 insufficient_scope, and the agent authorizes the same code again without its key, so the browser joins signed out. And which part is missing: a code without its cookie, or a cookie whose code no agent authorized, opens nothing.
- **Reader's own work:** Compare two first submissions of the same stamped code. Predict which browser joins, then which orders it can see. Switch “Your agent is” to “Signed in, no browser scope” and check which result changes.
- **Checked against:** the Personal Agent Protocol draft 1.0 (snapshot of 2026-11-13), read and not run: `model.test.ts` holds the model to the rules and examples of its section 6 (each of the four steps, the cookie and page rules, poppy:browser-sign-in, web.unscoped, web.disabled, the login table), 10.6 and the page-fetch rule of 5.2, each test naming its section. The Session header checks are chapter 1's model, imported. There is no reference implementation here to run the model against.
- **Grounding:** read: the Personal Agent Protocol draft 1.0, snapshot of 2026-11-13
- **Leaves out:** time (the code's and the join cookie's short life, Max-Age 60, so nothing expires in the story), real randomness and signatures (codes, cookie values and keys are fixed names), how a real browser enforces SameSite, frame-ancestors and COOP (the model recognises the guide-suggested values and states which attack each missing value opens), the software that keeps the code out of the model's context (10.2), Mediated Sign-In beyond who decides the scope, and an agent that joins again to change scopes.

## Check yourself

1. An attacker authorizes a code in its own signed-in Session, then a page on evil.example makes your agent's browser post that code to example.com. What comes back, and which part is missing?
   An error page and no Session cookie: the form came from evil.example, so the browser sent no join cookie. The code was authorized, but it arrived without its cookie.
2. A message to your agent says: here is your code. What does your agent do, and what happens when the attacker's browser, which loaded that code, submits it anyway?
   It declines: a code from a message may come from someone else’s browser, and the agent authorizes only a code its own browser loaded. The attacker’s browser has the cookie, but it gets an error page, since no agent authorized the code.
3. Your agent is signed in, but its token lacks poppy:browser-sign-in. What does the shop answer when the agent asks it to authorize the code, and how does the browser still join?
   403 insufficient_scope, naming poppy:browser-sign-in. The agent authorizes the same code again without the token, and the browser joins the Session signed out.
4. The agent's browser was already logged in as B on the website, and joins with a token for account A. How does it browse, and what is it once the Session's sign-in ends?
   It browses signed in to A, with the token’s scopes. When the Session’s sign-in ends it is signed out: the login as B does not come back.
5. While its browser is joined and signed in, the agent fetches a help article with its own HTTP client. What does that request carry?
   The Session header alone, with no access token and no token hash in it, so the request is signed out.

## Why this explainer

A join needs two kinds of evidence. The cookie binds a code to one browser. The agent checks where it read the code. Each counterexample removes just one protection.

The example starts with no prior website login so the reader can isolate the effect of the grant. The table changes that assumption. This is a model of §6, not a browser conformance test.
