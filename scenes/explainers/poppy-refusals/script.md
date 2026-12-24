# What does your agent do when the Company says no?

- **Reader:** a developer who has followed the jacket exchange through chapter 1 (the seal says who is asking, the key says what your account allows) and now wants to know what a Poppy agent does when a request comes back refused, without reading section 7's error table and the six sections it points to.
- **Answer:** The agent chooses a remedy using the HTTP status, any error code or requested scope, and the credentials it holds
- **Changed condition:** what went wrong and which credentials the agent holds. A missing token gets 401 naming orders:write. An expired token gets 401 invalid_token. A read-only token gets 403 insufficient_scope naming orders:write. The status, any code and the requested scope tell the agent what to check before it uses its refresh token or asks for permission. The story goes on to an expired delegation and an ended Session. Its details add an old copy of poppy.json, a request sent too soon and a token for another service.
- **Reader's own work:** Predict a repair for an expired key. Compare two 400s with different error names and predict the repair for the second. Compare which repairs keep the cart.
- **Checked against:** the Personal Agent Protocol draft 1.0 (snapshot of 2026-11-13), read and not run: `model.test.ts` holds the model to section 7's error table and the rules of sections 3.3, 3.4, 4.4, 4.5, 4.7, 5.3, 5.5 and 5.6, and 1.0's rule in 8.13 that an error code the agent does not recognize is handled by its status, each test naming its section, and `answers.ts` computes the answers below from the model. There is no reference implementation here to run the model against. It is also held to what the protocol itself publishes, copied on 2026-11-13 into `fixtures/poppy-official.json`: every error the model sends in a JSON body passes the Company kit's error schema, and its extension_required and version_unsupported bodies are spec.md's examples.
- **Grounding:** read: the Personal Agent Protocol draft 1.0, snapshot of 2026-11-13
- **Leaves out:** time (token lifetimes, the clock behind Retry-After, how long a Company remembers an ended Session), real signatures and delegations, DPoP, session_ended for an account change in a Session (5.4), conversations carrying over to a new Session (8.11), fetching a website page again without the header (5.2), the order in which a Company checks one request against several faults (the draft does not give one), any remedy for extension_required beyond the model's own reading (the draft names none), and a real MCP tool: the sizing call that reads past orders, and its need for orders:read, are the model's assumption (the draft's example MCP server does "product search and sizing" and names no tool).

## Check yourself

1. Your agent's exchange comes back 400 invalid_session because its delegation has expired. What does it do, and why not start a new Session?
   It stops sending the exchange and fixes the cause: a new delegation, in the same Session, so the cart is kept. A new Session would carry the same broken header and get 400 invalid_session again.
2. Why are Session errors 400 rather than 401? What would go wrong if session_ended were a 401?
   The example OAuth library treats a 401 as a bad access token, so it would throw away a valid token, and the agent would refresh or ask you again for nothing. With 400 the library keeps the token.
3. After session_ended, the agent starts a new Session and sends the exchange again, and that also gets session_ended. What now, and what did the new Session cost?
   It stops sending the exchange: the new Session got session_ended too, and the agent sends again only once. The first Session’s cart did not carry over.
4. The agent calls the MCP server with its everyday token and gets 401 invalid_token with a resource_metadata URL. What does it do?
   It reads the metadata, refreshes for a token with resource https://mcp.example.com/mcp, and uses that token only at the MCP server. Its everyday token keeps working at the API.
5. You signed out of example.com yesterday. Today the agent's exchange gets a 401 with no error code, naming orders:write. Does it ask you to sign in?
   No. A 401 with no code is handled as insufficient_scope, and after you sign out the agent continues signed out: it asks you to sign in again only if you ask it to.

## Why this explainer

Hold the HTTP status constant. An expired delegation calls for a new seal, an ended Session for a fresh Session and a version mismatch for a fresh document. Only the first preserves the cart in all three examples as drawn.

The MCP detail keeps the token valid elsewhere. Published 1.0 §4.5 distinguishes a grant covering all services from a token intended for a particular resource. The scenario assumes the grant covers the MCP service. The example library’s response to a 401 is an assumption.
