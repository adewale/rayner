# When two agents talk, who is a person and who is an AI?

- **Reader:** a developer who has read how a Personal Agent signs its requests (chapter 1) and now wonders what happens when it talks with a shop's own chatbot: who is on the line, when a human takes over, and whether the User ever gets a say.
- **Answer:** Every message says whether a person or an AI wrote it, on both sides, and only your own agent can bring you in
- **Changed condition:** who is speaking. The same reply reads differently when the Company Agent wrote it and when Alex, a person at the Company, did; the same opening words "Return jacket 1042." are marked human when you type them and agent when your agent writes them.
- **Reader's own work:** Compare two openings with “Return jacket 1042.” Predict which field distinguishes the writers, then check it on the shop’s side. Predict what an invitation changes. At “Read the two marks”, press “Company asks for you”, then “Agent writes” to decline. Undo and open the Direct Conversation.
- **Checked against:** the Personal Agent Protocol draft 1.0 (snapshot of 2026-11-13), section 8, read and not run: `model.test.ts` holds the model to the rules and examples of 8.1 to 8.13, each test naming its section, and `answers.ts` computes the answers below from the model. There is no reference implementation here to run the model against. It is also held to what the protocol itself publishes, copied on 2026-11-13 into `fixtures/poppy-official.json`: the model accepts every example message and ID of spec.md's section 8, rejects every message the Company kit's message schema rejects, and writes state and authorization events that pass its event schema.
- **Grounding:** read: the Personal Agent Protocol draft 1.0, snapshot of 2026-11-13
- **Leaves out:** cursors, event IDs, has_more and wait in the table the reader drives (a read takes everything; the wire layer of the model holds the cursor rules), streaming, data, context and extensions, the as_of hints, versions, the Company handing off or closing on its own, and a second Direct Conversation. Nobody being available, cancelling a request for a person, and sign-in during a conversation are told in words and tested in the model, not driven.

## Check yourself

1. Your agent tells Alex in its own words that you want a medium. Then you type "Medium, please." yourself. What author.type does each message carry, and what role?
   The agent’s summary is agent and your own words are human. Both have role user: role says which side, author.type says person or AI.
2. While the Direct Conversation is open, your agent sends a message of its own to the first conversation. What comes back, and when will that conversation take it?
   409 direct_conversation_open: the first conversation waits while the Direct Conversation is open, and takes messages again once it closes.
3. The Company wants to talk with you, not your agent. What can it do, and who opens the Direct Conversation?
   It adds a user_requested event, which changes no state field. Only your agent opens a Direct Conversation, after asking you, so you decide when you are brought in.
4. The conversation has used your account A. What does the Company answer if your agent sends a message signed out, if another User ID uses the same Conversation ID, and if your agent signed in to account B tries?
   Signed out: 401 with a challenge to sign in again. Another User ID: 404 conversation_not_found. Account B: 404 conversation_not_found, the same answer as for an ID that does not exist.
5. Your agent has sent a message and working is still true. Why should it read before it closes the conversation?
   A close does not wait its turn, so the Company may drop the message it has not acted on yet. Reading until working is false makes sure it was handled first.

## Why this explainer

A seat identifies a side. The mark on each message identifies its author. Change the speaker while holding the text fixed, then ask which of the two parties can bring the User into a Direct Conversation.

The table compresses each read into a single action. Waiting for a settled conversation before joining is a model choice. The 13 November draft underlies the model. Published 1.0 §8.7 narrows working to replies and §8.11 clarifies unknown authorisation errors. A refund can still be pending after a reply is complete.
