# How does an agent know a poppy.json speaks for the shop?

- **Reader:** a developer who has seen chapter 1, or knows roughly that a Personal Agent reads a shop's poppy.json before it does anything there, and who now asks the next question: anyone can write a JSON file, so why should the agent believe this one?
- **Answer:** The domain names its issuer and the issuer lists the domain back, and each check stops one way to impersonate the shop
- **Changed condition:** who serves the document. The real shop's file passes all four checks; a copy on a lookalike domain stops at the domain check; a domain that names example.com's issuer stops at the issuer's listing; an uploaded file reached by a redirect stops at the path check; a small shop with no issuer passes with signed-out Sessions only; the real shop on a day its metadata times out stops at the issuer check.
- **Reader's own work:** Compare two sites and a repeat visit during an outage. Predict what a missing entry and a missing response mean. Identify what evidence could change each verdict, then compare the UK shop with evil.example.
- **Checked against:** the Personal Agent Protocol draft 1.0 (snapshot of 2026-11-13), read and not run: `model.test.ts` holds the model to the rules and examples of its section 3 (discovery, HTTPS and redirects), 3.1 (fields), 3.2 (OAuth server), 3.3 (extensions, in outline), 3.4 (versions) and 10.3, each test naming its section. There is no reference implementation here to run the model against; the web is a table of answers in `model.ts`. It is also held to what the protocol itself publishes, copied on 2026-11-13 into `fixtures/poppy-official.json`: every metadata document in that web passes the Company kit's JSON Schemas, its documents give the values of spec.md's examples, and `discover` accepts the example documents themselves.
- **Grounding:** read: the Personal Agent Protocol draft 1.0, snapshot of 2026-11-13
- **Leaves out:** the network itself (TLS, timeouts as time, caching, the rule against private and loopback addresses), the issuer metadata's sign-in fields (token, revocation and grant types), scope descriptions and hints, auth.disabled beyond "no sign-in", the access hint beyond signed_in, what happens to User IDs and Sessions when a Company's identifier changes, and the inside of extensions.

## Check yourself

1. A lookalike domain, examp1e.com, serves an exact copy of example.com's poppy.json at its own well-known path. Which check refuses it, and why?
   The domain check: the document names example.com, and examp1e.com served it. A poppy.json speaks only for the host that served it.
2. evil.example serves its own poppy.json, honestly naming evil.example, and its protected resource metadata names https://auth.example.com as its issuer. What stops it, and what would it get without that check?
   The listing check: https://auth.example.com does not list https://evil.example. Without it, evil.example would be the same Company as example.com, and the agent would use User ID usr_Q7c1vK and example.com’s tokens there.
3. Someone uploads a poppy.json naming example.com to example.com/uploads/, and makes deals.example's well-known URL redirect to it. Why does only one check catch this?
   The last URL is on example.com, the uploaded file names example.com, and https://auth.example.com lists https://example.com, so the other three checks pass. Only the path check refuses it: the last URL, https://example.com/uploads/poppy.json, is not at /.well-known/poppy.json.
4. The agent has used example.com before. Today example.com's protected resource metadata times out. May the agent treat example.com as a Company with no issuer until it answers?
   No. The agent stops at the issuer check: the protected resource metadata timed out, and the agent does not fall back to the domain after an error. Falling back would make the Company https://example.com instead of https://auth.example.com, with new User IDs.
5. example.co.uk serves its own poppy.json, and its metadata names https://auth.example.com, which lists it. What User ID does the agent use there?
   usr_Q7c1vK, the same as at example.com: the two domains share the issuer https://auth.example.com, so they are one Company.

## Why this explainer

Each forgery isolates one check. The model tests omit that check and show the consequence. The final comparison holds the issuer fixed and varies whether it lists the domain. A copied logo can still deceive a reader even when the domain checks pass.

This chapter follows the draft. Its simulated network caps redirects at five and treats a 404 as insufficient to establish removal of a previously known issuer. Published 1.0 §3.4 also limits which fields and events the negotiated minor version permits. This story covers the identity check, not mixed-version traffic.
