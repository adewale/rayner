# How does Poppy work?

- **Reader:** a developer who has used "Sign in with…" and has heard that AI agents will shop and file returns for people, but has not read the Personal Agent Protocol (Poppy) and does not want to read eleven sections to learn its shape.
- **Answer:** Your agent signs each Session request to say who is asking, and you approve separately what it may do with your account
- **Changed condition:** what you approve at sign-in. This shop accepts an exchange with orders:write. Approve only orders:read and the agent gets 403 insufficient_scope. After sign-out both routes need a fresh token.
- **Reader's own work:** Predict the exchange result, then which of the cart and order survives sign-out as something the agent can see. Switch “You approve” and compare the four status codes.
- **Checked against:** the Personal Agent Protocol draft 1.0 (in progress; as published on 2026-11-13), read and not run: `model.test.ts` holds the model to the rules and examples of its sections 3, 4.7, 5.1 to 5.5, 6, 7 and 8, each test naming its section. There is no reference implementation here to run the model against. It is also held to what the protocol itself publishes, copied on 2026-11-13 into `fixtures/poppy-official.json`: the JSON Schemas of its Company implementation kit and the example documents of its spec.md. POPPY_JSON and ISSUER_METADATA give the examples' values, `discover` accepts the example documents, and a Session JWT's claims meet the kit's schema except the shortened sid and the stand-in ath (`fixtures/json-schema.ts` is the schema checker these tests share).
- **Grounding:** read: the Personal Agent Protocol draft 1.0, as published on 2026-11-13
- **Leaves out:** approval of exact terms in the Operations extension (here the shop checks only the required account scope), real signatures and delegated keys (who holds a key is a field of the model), time (token lifetimes, the window in which a copied request still works), Device Sign-In, the steps inside browser join and the messages inside a conversation (each is one request here), handoff to a person, and what a Company tells an agent about the tasks it covers.

## Check yourself

1. You approved only orders:read. What does the Company answer when the agent tries the exchange, and when it asks to see the order?
   The exchange gets 403 insufficient_scope, naming orders:write; the order gets 200. One token covers both requests. Each has its own Session header because the method and URL differ. The token permits the read and lacks write access.
2. A thief copies a whole request, Session header and access token together, and sends both to the exchange URL instead. Why does that fail?
   400 invalid_session: the header was signed for another method or URL. A Session header is signed for one request, so it cannot be moved to another.
3. After sign-out the agent asks to see the order again. What comes back, and what does the Company still know?
   401, naming orders:read. The Company still knows agent.example, User ID usr_Q7c1vK and Session Yx2b7Q with its cart: sign-out ended account access, not the Session.
4. You use the same agent at shoes.example. Can the two Companies identify you by matching their User IDs?
   Comparing User IDs will not identify you. Here example.com sees usr_Q7c1vK and shoes.example sees usr_m4Tz9P, two unrelated pseudonyms. This says nothing about other identifying data you may share.

## Why this explainer

The seal identifies the agent. The Session ID connects requests to the cart. Keep those fixed and inspect the order twice, with and without the account key. Then restrict the key to reading. This separates recognising the same visitor from letting that visitor change an order.

Compare the earlier answer with what the agent could do now. Sign-out brings both routes to the same place despite different exchange histories. This is a model of access checks, not an order ledger. The Session and cart remain visible on a phone.
