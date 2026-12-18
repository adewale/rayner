# Which letter should we keep?

- **Reader:** Someone deciding what a small cache can afford to forget.
- **Answer:** The next request decides which eviction was costly.
- **Changed condition:** Replay A B C D with three slots and change the fifth request from A to C.
- **Reader's own work:** Look back at both caches after D. Name the letters that either one can supply.
- **Checked against:** Hand-traced contents before and after the fifth request, with the shared cache model checked independently in the LRU tutorial.
- **Grounding:** none
- **Leaves out:** Real lookup costs, approximate recency tracking and longer workloads.

## Check yourself

1. After D, which letters can either policy supply?
   B and D. Both appear in both rows.
2. If D returns immediately, does the choice matter?
   No. It was just put in both caches.
