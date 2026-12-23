# Which value reaches the agent when the app starts?

- **Reader:** a developer who lets a coding agent run commands and wants it to start an app that needs an API key, without pasting the key into the conversation; knows what an environment variable is, not how 1Password's `op` CLI resolves references.
- **Answer:** The agent handles only an op:// reference, and op puts the value into the app’s environment
- **Changed condition:** rotate the fictional Cloud API key, then launch the app again. Only the app’s API_KEY changes. The reference, search answers and launch command stay fixed.
- **Reader's own work:** Predict where rotation shows up. Compare the reply to the agent, the command and both environments, then decide whether a copied command identifies yesterday’s key. Read the spelling detour in the details separately.
- **Checked against:** kitlangton/2password at e011177. `model.test.ts` compares the in-memory port in `model.ts` with the expected results of upstream’s find tests. It also checks that rotating the key changes only the value the app receives and that the service token stays out of the app’s environment. `answers.ts` computes the answers to questions 1 and 3 from the model. Question 2 draws on 1Password’s op run documentation, linked in `scene.ts`. Neither desktop approvals nor terminal masking were observed live.
- **Grounding:** read: kitlangton/2password’s code at commit e011177, ported, and the answers its tests assert
- **Leaves out:** real credentials, service-account mode on screen, terminal output and the app’s subsequent behaviour. The wrapper handles item details even though the agent receives references.

## Check yourself

1. The agent searches for “cloud key”, hoping to find the API key. What does find return, and why?
   Nothing. No title contains “key”, so nothing matches, and no title is spelled close enough to be suggested (the closest scores 0.500 against a cut-off of 0.6). find compares the query with titles only; it cannot know that Cloud API holds a key, and it makes 1 op call, the item list, without fetching any item.
2. The app prints API_KEY. Does the agent necessarily see that value in the terminal? Is it safe to launch an untrusted app?
   No to both. According to 1Password, op run masks secrets on stdout and stderr by default. The app itself still receives the value and must be trusted.
3. The agent’s transcript, containing op://Personal/Cloud API/credential, is pasted into a team chat. What does the team learn, and can they read the key?
   They learn names: a vault called Personal, an item titled Cloud API and a field called credential. Reading the value still needs an op session with access to that vault; the reference carries no permission. The names themselves can still be sensitive, since they say which vaults and items exist.

## Why this explainer

The reader sees both sides of a launch. Rotating a fake key under a fixed reference isolates where the value appears. Search is a second question about choosing the reference. A close spelling can reveal a title without revealing its field value.
