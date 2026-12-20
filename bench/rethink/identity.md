# What evidence would change this result?

These are drafts for a developer who can follow a request and reply. Each short story has two possible pictures. The [three-way experiments](../three-ways/README.md) suggested what to hold fixed. As with [the radio recording](../reservoir/README.md), one convincing outcome can fit two explanations. The last sentence of each entry gives the choice for the scene.

The Poppy chapters use the [Personal Agent Protocol draft 1.0](https://personalagentprotocol.org/docs/1.0/spec) as captured in the repository. Section numbers below refer to that draft. Links point to published examples preserved with their provenance or to checks of a rule where there is no recorded exchange. The jacket incidents are worked examples. No live agent, vault or certificate service was used for these drafts.

## oauth-pkce

A phone hands the sign-in code to the wrong app. The server has never seen this code used. How could it still say no? Before opening the browser the client kept a random string and sent its hash. The server saved that hash with the code. It can now hash the string in the token request and compare.

- **Race ticket** · thief first, unbound → token. Thief first, bound → mismatch. Client first, bound → token, then thief → spent.
- **Server ledger** · code | expected hash | hash of guess | unused. Replace the guess with the original string and compare again.

Use the ledger to explain the refusal, then the race to distinguish two identical errors. [RFC 7636 §§4.4–4.6](https://www.rfc-editor.org/rfc/rfc7636#section-4.4) specifies the comparison. [Appendix B](https://www.rfc-editor.org/rfc/rfc7636#appendix-B) supplies the checkable pair. Code status after a mismatch follows this model.

## poppy

A jacket sits in a visitor’s cart. Another jacket already belongs to an order. At sign-out the shop loses permission to show the order to the agent. It can still find the cart by Session ID. Those two jackets explain why recognising a visitor and granting access to an account need separate proofs.

- **Two receipts** · cart → Session ID. Exchange → signed request plus a token covering orders:write.
- **Repeat the order** · read and exchange under read alone → 200 and 403. Remove the token → 401 and 401. Leave the cart visible throughout.

Keep the cart as a reference while comparing the same requests. [§§5 and 7, scope descriptions and Session fields](../../scenes/explainers/poppy/fixtures/poppy-official.json) distinguish the two jobs.

## poppy-discovery

Two sites name the same sign-in service. One is the shop’s UK branch. The other wrote the service’s address in its own file. Both can produce the outward arrow. Only the issuer controls the list that supplies the return arrow.

- **Directory** · UK ↔ issuer ← impostor. Cover the list and both sites look alike.
- **Redirect trace** · final host matches, issuer agrees, but /uploads/poppy.json fails. Then compare a real 404 with silence.

Use the second sketch to show the limits of the first. Close by comparing the two outward arrows again. [§3.2, paired metadata](../../scenes/explainers/poppy-discovery/fixtures/poppy-official.json) shows who can supply each fact.

## poppy-sessions

A captured exchange request still bears a valid signature. Ten seconds later a shop can detect a repeat if it kept the request identifier. Two minutes later it can reject the same request from its timestamp alone. A fresh request hours later can have a third problem. The temporary signing key’s authority has expired.

- **Two clocks** · request signed 00:13:20, copy at 00:15:20, delegation ends 06:00.
- **Two shops** · at ten seconds compare remembered and forgotten IDs. At two minutes compare both again.

Use both. A refusal in the second row proves nothing about memory. [§5.2, delegation and request payloads](../../scenes/explainers/poppy-sessions/fixtures/poppy-official.json) give distinct issue times, expiry and request ID.

## poppy-sign-in

You approve a change to yesterday’s read access. The agent still holds yesterday’s key. Between approval and delivery the shop has your answer, but the agent has no new proof to show the orders API. The first exchange can go through once the new token arrives.

- **Two columns** · approved read + write | held read. After delivery the columns agree.
- **Two deliveries** · browser code → redemption → key. Device code → successful poll → key.

Keep the visible teeth on the old key while the boxes change. The same pause should make sense on either route. [§§4.2–4.7 and device response](../../scenes/explainers/poppy-sign-in/fixtures/poppy-official.json) and [RFC 8628 §3.5](https://www.rfc-editor.org/rfc/rfc8628#section-3.5) separate consent from token delivery.

## poppy-browser

Copy the code from the join page to a second browser. The shop has the agent’s approval for that code. Which browser loaded the page? The shop set a matching cookie there. It checks both pieces on submission and spends the code even on failure.

- **Separate first tries** · stamped code with cookie → 303. Start again, same code without cookie → 400.
- **One timeline** · wrong browser first → failure. Original browser second → failure too. Now the code is spent.

Use the independent trials and explain why the timeline gives a misleading comparison. Then remove the stamp instead. [§6 step checks](../../scenes/explainers/poppy-browser/model.test.ts) cover consumption and the distinction between joining a Session and signing in to an account.

## poppy-refusals

A retry log says 400, then 200. Did the cart survive? A broken signature can be repaired in place. An ended Session takes the cart with it. The error name tells us what needs replacing and the cart tells us what the successful retry cost.

- **Twin receipts** · invalid_session → fresh seal → old cart. session_ended → new Session → empty cart.
- **Wrong remedy** · refresh an account token for an expired delegation. The token changes and the temporary key still lacks authority.

Compare survivors across repairs. End with a refusal where the only thing that needs to change is time. [§§5.3 and 7 checks](../../scenes/explainers/poppy-refusals/model.test.ts) and [draft version error](../../scenes/explainers/poppy-refusals/fixtures/poppy-official.json) show why status alone is ambiguous.

## poppy-conversations

“Medium, please.” A person can type those words and an agent can quote them exactly. Both messages come from the customer’s side. The writer field distinguishes them. When the specialist answers, the two humans now sit on opposite sides.

- **Four seats** · user and company across the top, human and agent down the side. Move one square at a time.
- **Conversation transcript** · keep the same question before and after handoff. Look for the first answer written by the customer.

Keep the seats and finish on the quoted line. [§8.3 example 4](../../scenes/explainers/poppy-conversations/fixtures/poppy-official.json) actually attributes “Medium, please.” to an agent. That is a useful counterexample to guessing from tone.

## poppy-coverage

The API, website and chat all fail to close an account. The shop already lists that gap. The same three routes fail at gift-card payment, which is missing from the list. Six failed attempts give one report. The reply can suggest a payment method. It cannot turn the payment into a request to exchange the jacket.

- **Funnel** · three routes → close account → listed → zero. Three routes → pay by gift card → unlisted → one.
- **Sort the reply** · keep applyGiftCard, set aside unrelated instructions. Bring back an exchange guide when the customer asks for an exchange.

Show the closure first, then change just the task. End on who changed the goal. [§9 examples](../../scenes/explainers/poppy-coverage/fixtures/poppy-official.json) include the exclusion, operation and report.

## 2password

Yesterday’s launch command still works after the key rotates. The transcript names the vault, item and field. At each launch op resolves that address. Replaying the command today therefore cannot establish which value yesterday’s app received.

- **Two launches** · same command and reference on the left, secret-cloud-api then secret-cloud-new on the right.
- **Two replies** · op → wrapper carries details. Wrapper → agent carries a reference. The app receives the value later.

Use the second sketch to locate who handles the secret, then the first to explain the limits of an audit from the transcript. [Upstream find](https://github.com/kitlangton/2password/blob/e011177d3e35f97a580b8903df6fff7e02593d16/src/discover.ts) and [op run](https://developer.1password.com/docs/cli/reference/commands/run/) describe different operations.

## cert-renewal

A 30-day margin worked on a 90-day certificate. On a 45-day certificate the same subtraction leaves about 15 days of use. On a 160-hour certificate the margin extends before issue. Every replacement already qualifies. The job can ask again at its next scheduled check.

- **Align expiries** · hold the last 30 days still, slide the issue edge past the line.
- **Follow replacements** · issue at hour 0, replace at 12, inspect the new certificate at 24. Contrast the half-life rule’s first run at 84.

Carry the first picture into the second. Distinguish eligibility, polling and the issuer’s limit. [Certbot default test vectors](https://github.com/certbot/certbot/blob/v5.8.0/certbot/src/certbot/_internal/tests/renewal_test.py#L272-L280) and [the recorded comparisons](../../scenes/explainers/cert-renewal/model.test.ts) cover the rule. The schedule is simulated.

## trust-proxy

An attacker writes 1.2.3.4 in the header. Through two proxies Express can skip two positions and stop on the attacker’s actual address. Bypass one proxy and the second skip now passes the attacker. The next address is the attacker’s invention.

- **Read from the socket** · balancer → CDN → sender → claim. Remove the CDN and repeat both skips.
- **Hold the output fixed** · trusting everything gives 1.2.3.4 twice. Trusting the example proxy ranges gives 198.51.100.9 twice.

Use the two walks and end with those equally stable outputs. Check against the known sender, and keep the assumption that the ranges contain only proxies. [Recorded Express requests](https://github.com/adewale/rayner/blob/31dd1da2b429168218daaa5be3d42ea631638443/scenes/explainers/trust-proxy/model.test.ts) (the lesson is retired; this is its last version) and [proxy-addr’s walk](https://github.com/jshttp/proxy-addr/blob/v2.0.8/index.js) give the inputs and stopping rule.
