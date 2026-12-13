# What is inside the seal?

- **Reader:** a developer who knows OAuth and wants to see what a shop can infer from a signed Session header.
- **Answer:** Three links: the agent's URL publishes its keys, one vouches for a short-lived key, and that key seals each request
- **Changed condition:** whether the Company remembers what it has verified (the jti of each header, and the User ID each delegated key signed for), which the draft allows and does not require. Remembering, an exact copy sent ten seconds later is refused as a copy, and a leaked delegated key used for another User is refused; not remembering, the copy gets 200 and the leaked key's request is accepted as that User, signed out, and gets 401. Every other tamper is refused either way, by the same check.
- **Reader's own work:** predict the answer to a quick replay. Switch the memory policy. Try changing the URL, signer, audience or token. Compare arrival times in the late-copy detail.
- **Checked against:** the Personal Agent Protocol draft 1.0 (in progress; as published on 2026-11-13), read and not run: `model.test.ts` holds the model to the rules and examples of its sections 4.1, 5.1, 5.2 (including Delegated keys), 5.3, 10.4 and 10.7, each test naming its section; once a header is verified, chapter 1's model decides what the account allows. There is no reference implementation to run against, and no real cryptography: a signature in the model is the name of the key that made it. It is also held to what the protocol itself publishes, copied on 2026-11-13 into `fixtures/poppy-official.json`: its delegations and Session JWTs have the claims and typ values of the Company kit's JSON Schemas and none the delegation schema forbids, and the values of spec.md's 5.2 examples; only the shortened keys, IDs and stand-in hashes fail the schemas' formats.
- **Grounding:** read: the Personal Agent Protocol draft 1.0, as published on 2026-11-13
- **Leaves out:** real signatures (ES256, PS384, JWK thumbprints), fetching documents over HTTP and section 3's address checks, operator signatures (Web Bot Auth) beyond a sentence, blind signing (10.7), which keeps the agent's own systems from learning which Companies a User uses, DPoP, Session lookup and ended Sessions, website pages, Agent IDs beyond a sentence, caching delegations and rotating published keys.

## Check yourself

1. A thief copies your whole exchange request, Session header and access token together, and sends it to GET /orders/ord_7Hk2 to read the order instead. What does example.com answer, and which claim stops it?
   400 invalid_session at htm and htu: the header was signed for POST /orders/ord_7Hk2/exchanges, and this is GET /orders/ord_7Hk2. A Session JWT covers one request, and only that one.
2. shoes.example's own documents named example.com's cart URL, so the agent signed a header for that URL and sent it to shoes.example, which replays it at example.com. Every signature in it is genuine. What happens?
   400 invalid_session at aud: the header is addressed to https://shoes.example, and this is https://auth.example.com. The agent names the Company it verified in aud, so a header one Company collects is refused by every other.
3. Your delegated key leaks while its delegation still has hours to run. What can whoever holds it do at example.com, and until when?
   Sign headers as any User ID it knows, signed out only: the exchange gets 401, naming orders:write. A Company that remembers which User ID each key signed for refuses it for anyone but usr_Q7c1vK: key 9E421cSq has already signed for usr_Q7c1vK. At 07:00 that key fails because the delegation expired at 06:00:00, and it is 07:00:00.
4. An exact copy of the agent's request arrives ten seconds after it, and another two minutes after it. What happens to each?
   Where the Company remembers jtis, the copy ten seconds later gets 400 invalid_session (jti e1j3Vb has been seen already, so this is a copy); where it does not, 200. The copy two minutes later gets 400 invalid_session either way: the header was signed at 00:13:20, 120 s before 00:15:20, outside the 60 s window (section 5.3).
5. Why does the agent sign your requests at example.com (usr_Q7c1vK) and at shoes.example (usr_m4Tz9P) with different delegated keys?
   With one key, the two Companies could match you by its thumbprint or its delegation’s jti. With 9E421cSq at one and Lp0wF2Ux at the other they have nothing in common, and a leaked key exposes you at one Company only.

## Why this explainer

One fresh signature per request still permits a brief replay if the shop skips its optional memory check. Compare a copy after ten seconds with the same copy after two minutes. Then reverse who uses a leaked key first. This distinguishes checking a signature, remembering a request and knowing who holds the key.
