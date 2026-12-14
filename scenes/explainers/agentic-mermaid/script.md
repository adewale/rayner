# What does a Mermaid verifier check?

- **Reader:** a developer evaluating an agent’s claim that its edited diagram passed verification.
- **Answer:** Verify fails a diagram that Agentic Mermaid’s renderer cannot draw, warns about structural gaps such as an unlabelled branch out of a decision, and leaves what the labels mean unchecked
- **Changed condition:** the agent's first edit. With the branch labels left out, verify keeps ok true and warns once per unlabelled exit of the decision; with yes sent to Database, or to Reply, it reports ok true with no warnings either way, although only one sends a cache hit to Reply. Cutting the end off the last edge fails verify in every scenario.
- **Reader's own work:** predict the verifier’s report, choose a test for a reversed label, follow the hit path in each diagram and try to break the miss path without failing that test.
- **Checked against:** the pinned verifier, agentic-mermaid 0.5.1: every report shown is its verify result, captured with the diagram's snapshot; `scene.test.ts` runs verifyMermaid on each scenario's broken source, which cannot be captured, and requires the report the scene writes for it, and on each check question's diagram and requires the answer given here.
- **Grounding:** live: agentic-mermaid 0.5.1’s verifier
- **Leaves out:** what Mermaid implementations in general accept; general task verification (the separate hit test checks only where yes leads in these two snapshots); diagrams beyond three-node flowcharts and the verifier's other warnings.

## Check yourself

1. The agent writes the second edge as A -->|no| D, and D appears nowhere else in the source. What does verify(flow) report?
   ok: true and no warnings. Mermaid creates D where it is first used, as a rectangle labelled D, so the diagram draws and both exits of the decision carry labels. That the agent meant Database is the kind of thing verify leaves unchecked.
2. Starting from the right diagram, the agent adds a second, unlabelled edge from Cached to Database: A --> C. Which edge does the warning name?
   A->C#1. It is the second edge from A to C, so its count is 1, while the labelled edge to Database keeps A->C#0. One DECISION_BRANCH_UNLABELED warning, and ok stays true.
3. Draw Cached as a rectangle, A[Cached], and leave both edges unlabelled. Does the verifier warn?
   No: ok: true with no warnings. DECISION_BRANCH_UNLABELED is about the exits of a decision diamond, and a rectangle is not a decision, so there is nothing for it to flag.
4. The agent deletes the whole line for the edge to Database and leaves the edge to Reply unlabelled: A{Cached} --> B[Reply]. How many warnings?
   None: ok: true with no warnings. The warning is for a decision with two or more exits, and Cached now has one, so its one unlabelled exit is not flagged.
5. A ticket machine prints when payment succeeds and refunds when payment fails. A test checks that success reaches Print. Would that catch a machine that always prints? What would you add?
   Both machines pass that test. Follow the failure path too. It must reach Refund without printing a ticket.

## Why this explainer

In the default edit the verifier accepts a diagram that gets a hit wrong. The reader chooses a rule and follows the two yes arrows before deciding what the rule leaves open. The broken arrow, warning, repair and history are separate details.
