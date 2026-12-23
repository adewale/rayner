# Why stealing an authorization code is not enough

- **Reader:** a developer who knows the OAuth redirect and wonders what protects a public client when another app intercepts it.
- **Answer:** Redeeming the code also needs the verifier, which never passes through the redirect
- **Changed condition:** whether the theft is replayed against PKCE. With it, the malicious app catches the redirect and its token request with a guess gets invalid_grant, and a detail step replays the whole race on one picture; without it, the explainer follows the legitimate exchange only, which still carries the challenge check. Either way the comparison it makes is the theft before PKCE (the code alone buys a token) against the same theft after the code is bound to a challenge.
- **Reader's own work:** Predict what the server returns when the bound code is redeemed. Compare two first attempts on a bound code, the thief’s guess and the client’s verifier. Set Replay the theft against PKCE to No and follow the legitimate exchange alone. Explain the role of keeping the verifier secret.
- **Checked against:** RFC 7636’s appendix B example (that verifier’s S256 challenge) and node’s own SHA-256 (`node:crypto`), including padding boundaries, non-ASCII text and random strings, in `model.test.ts`, which also holds the token endpoint’s comparison and which channel carries each parameter to RFC 7636 §4 and RFC 6749 §4.1, and plays every order of the sign-in’s messages. No real authorization server is run.
- **Grounding:** read: RFC 7636 and RFC 6749, with real SHA-256; no authorization server is run
- **Leaves out:** the code, client ID and redirect URI checks (assumed valid), ordinary token-request fields, a bound code presented with no verifier at all (RFC 7636 requires the parameter without naming the error), the plain method’s flow, a compromised client that leaks its verifier, other OAuth protections, and the malicious app’s own messages on the closing channel map.

## Check yourself

1. Why does the app not embed one fixed client secret in its program and send that with the token request instead?
   Every installed copy carries the same secret, so anyone can extract it from the program, including the author of the malicious app, and the server could not tell the copies apart. The verifier is made fresh for each sign-in and stays on the device until the client’s own TLS request.
2. Suppose the malicious app can also read the authorization request, so it holds the challenge E9Melh… as well as the code. Can it now redeem the code?
   No. The server wants a verifier whose S256 equals the challenge. Knowing the challenge does not produce such a verifier: finding one for a verifier made from 32 random bytes is computationally infeasible, so whatever the app sends still gets invalid_grant.
3. RFC 7636 also defines a plain method, in which the challenge is the verifier itself. Against the app in the previous question, what changes?
   It succeeds. The challenge it read is the verifier, so it can present the code with that verifier and get a token. Plain protects only when the authorization request itself cannot be read, which is why RFC 7636 requires clients that can use S256 to use it (§4.2, §7.2).

## Why this explainer

Replay the same theft with one change at the token endpoint. Putting the code and verifier on separate channels explains why even the first request to redeem the code can fail. Keep the same public client throughout.
