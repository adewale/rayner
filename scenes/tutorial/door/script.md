# What happens when you unlock a door?

- **Reader:** Someone learning how a machine can accept or refuse an action.
- **Answer:** A locked door must unlock before it opens
- **Changed condition:** Try open with the bolt in place and again after unlock.
- **Reader's own work:** Predict what the key moves. Try open, unlock and open. Compare the two attempts.
- **Checked against:** Nothing external. `model.test.ts` checks all 12 state and event pairs, every refusal reason and reachability from the locked door.
- **Grounding:** none
- **Leaves out:** Real keys and handles. This door has three states and four events.

## Check yourself

1. The door is open. Which events, in order, leave it locked?
   Close, then lock. An open door cannot lock.
2. You switch a document from viewing to editing. What should stay the same? How could you test what changed?
   The text stays the same. Try typing one letter before and after enabling editing. The first attempt leaves the text alone. The second inserts a letter.

## Why this explainer

A shut panel looks the same before and after unlock. Trying the same action twice exposes what changed.
