# What is the difference between LRU and MRU?

- **Reader:** a developer choosing a replacement policy who assumes recently used data is always worth keeping.
- **Answer:** LRU evicts the item used longest ago
- **Changed condition:** the last four of eight requests through three slots. After A B C D, repeating A B C D gives LRU 0 hits and MRU 3; changing them to C D C D gives LRU 4 and MRU 0. The first four requests, and so the first eviction, are the same in both.
- **Reader's own work:** Predict which item each policy evicts for D. Predict which policy wins when you change only the last four requests. Switch the sequence to check. Choose a ninth request that narrows the gap.
- **Checked against:** the four-slot eviction sequences in Wikipedia’s worked examples, tested in `model.test.ts`. The three-slot hit counts come from this model.
- **Grounding:** read: Wikipedia “Cache replacement policies” (1376205644) and its MRU diagram with the C hit omitted in the prose
- **Leaves out:** the cost of tracking recency, latency, and random access. The comparison covers eight requests through three slots and one follow-up request.

## Check yourself

1. A full cache misses. Which item does each policy evict?
   LRU evicts the item used longest ago; MRU evicts the item used most recently.
2. Why does LRU miss all four requests on the second pass through A B C D?
   Each miss evicts the oldest item, which is exactly the item the loop asks for next.
3. Which policy should manage a buffer for a file scanned over and over that does not fit in memory?
   MRU keeps some items across passes, while LRU evicts each item before it is needed again. Try this with three slots and four items.
4. Immediately repeat the ninth request. Does the gap shrink again?
   No. Both caches now hold that item. Each gets one hit, so the difference stays the same.
5. Four MRU slots receive A B C D E D. A diagram shows the final D evicting C. Which hit is missing from this list, and where?
   Insert C between E and D. Without it, D evicts E, the newest item. The C hit moves C to the front, so D evicts C instead.

6. Insert a second B before D in A B C D. Which photo does MRU drop now?
   The hit on B makes the order B, C, A. MRU now drops B, even though C was downloaded most recently.

## Why this explainer

The first miss costs a different item under each policy. The next requests determine which loss hurts. A ninth request lets you use the contents of the two caches to change the score.
