# How do you give your agent a key without giving it your password?

- **Reader:** a developer familiar with OAuth who wants to authorise an agent without sharing a password.
- **Answer:** Your password stays on the Company's own page; the agent gets a key cut to what you approved, revocable on its own
- **Changed condition:** the sign-in type. With Direct Sign-In the one-time code comes back through your browser, only to the agent's registered address, and a response swapped in from another Company's sign-in fails the agent's iss check. With Device Sign-In you approve on another device while the agent polls, and the agent refuses to show you a link whose host is not the Company's. And, by pressing, what you approve: approve only orders:read and the key has one tooth, and getting the second means asking again for both.
- **Reader's own work:** approve less, then approve both permissions. Predict which tag still works. Switch between Direct and Device Sign-In and test their different checks. Disconnect in settings, undo that choice and sign out from the same starting point. Who revoked the tag each time?
- **Checked against:** the Personal Agent Protocol draft 1.0 (in progress; as published on 2026-11-13), read and not run: `model.test.ts` holds the model to the rules and examples of its sections 4.1 to 4.7, 5.4, 5.5, 10.5 and 10.8, including 1.0's prompt=consent, consent page and Pushed Authorization Requests, each test naming its section, and checks the draft's PKCE challenge against RFC 7636's verifier with real SHA-256, using the RFC's Appendix B values in `fixtures/rfc7636-appendix-b.json`. There is no reference implementation here to run the model against. It is also held to what the protocol itself publishes, copied on 2026-11-13 into `fixtures/poppy-official.json`: the client metadata, device authorization response and auth pass the Company kit's JSON Schemas, and they and the issuer metadata give the values of spec.md's examples.
- **Grounding:** read: the Personal Agent Protocol draft 1.0, as published on 2026-11-13
- **Leaves out:** real signatures (who signed is a field of the model, and S256 is a stand-in apart from the one pair the test checks), time (code, token and device-request lifetimes, the poll interval and slow_down), DPoP and tokens for one service (4.5), and with them 1.0's rule that a refresh uses the DPoP key the refresh token was issued with (4.4), a request_uri's expiry, refreshing for fewer scopes, Mediated Sign-In, a Company refusing an agent by client_id, what the key then opens (chapter 1), and the moment the agent learns it was disconnected: its next refresh is folded into the disconnect.

## Check yourself

1. The agent asks for orders:read and orders:write, and you approve only orders:read. What does the token response say, and how does the agent get orders:write for the exchange?
   The response’s scope says orders:read, so the agent sees orders:write is missing. You sign in again and it asks for orders:read orders:write, everything it still needs; the new refresh token pat_3Fz9 replaces pat_8Hk2.
2. During Direct Sign-In, a response from shoes.example's sign-in, with a code in it, reaches the agent's redirect. What stops it?
   The agent rejects it: its iss names https://auth.shoes.example, and the agent started sign-in with https://auth.example.com.
3. During Device Sign-In, the link the agent is given to show you is https://auth.shoes.example/device. What does the agent do?
   It does not show the link: its host auth.shoes.example is neither auth.example.com nor example.com, nor a subdomain of either. A link it shows has Example Company and example.com beside it.
4. A thief copies the agent's refresh token and sends it to the token endpoint with a client assertion of its own. What comes back?
   invalid_grant: the refresh token was issued to https://agent.example/agent.json. The thief can sign an assertion only as itself.
5. Suppose your agent signed in by typing your password into the website instead. What can the Company do if the agent misbehaves?
   It sees you, not agent.example, so it can limit nothing and can only block it entirely. Through sign-in it could revoke agent.example’s refresh tokens without affecting you.

## Why this explainer

Compare the requested, approved and held scopes. The decisive moment comes after you tick both boxes but before the agent collects the new tokens. The old key still works. Watch it change on receipt, then compare replacing a tag with revoking access entirely.
