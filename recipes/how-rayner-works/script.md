# How does Rayner keep two pictures in agreement?

- **Reader:** Someone about to make a first interactive explanation.
- **Answer:** Rayner draws both pictures from the same state and animates the differences
- **Changed condition:** First move Ada between two seats. Then have Bo leave the row.
- **Reader's own work:** Predict the sign, then find two arrangements with the same sign.
- **Checked against:** The four arrangements and every allowed and refused action in model.test.ts.
- **Grounding:** none
- **Leaves out:** A real cinema has more seats. Ada stays in A or B and Bo can only use C.

## Check yourself

1. Ada is in B and Bo is out. Can you restore the opening sign without restoring the opening row?
   Bring Bo back to C. The sign reads one seat free, but A is empty instead of B.
2. Now suppose Ada can leave too. Could the same two facts still describe every row?
   No. A choice between A and B has no way to say Ada is away. Give her an away option and count everyone still here when drawing the sign.
3. A shopping basket shows a total price and a list of items. What would you keep to reconstruct both?
   Keep each item, quantity and price. Swapping one book for another of the same price changes the list but leaves the total alone.

## Why this explainer

Two arrangements can give the same count. Moving Ada makes the information the sign discards visible. Bo's departure tests whether the two pictures still agree.
