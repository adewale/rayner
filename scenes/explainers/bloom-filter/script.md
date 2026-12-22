# Why does a Bloom filter answer “maybe”?

- **Reader:** a programmer who has heard that a Bloom filter "can give false positives but never false negatives" and wants to see why; knows what a hash function and a bit are.
- **Answer:** A set bit says some name set it, not which
- **Changed condition:** the filter's memory. At 16 bits the untaken wolf finds all three of its bits set by cat and dog and gets maybe, a false positive; at 32 bits it finds a 0 and is ruled out. Over 10,000 untaken sample names, 268 pass the 16-bit row and 65 the 32-bit row; the 16-bit row fills after 12 names, the 32-bit row after 45.
- **Reader's own work:** Predict how adding eel affects wolf at both sizes. Weigh an extra read against offering the same name twice. Introduce eel, inspect which names account for wolf’s three 1s, then clear dog and try to make an existing account disappear.
- **Checked against:** Go 1.24.7's standard library: `oracle/fnv.go` ran its FNV-1a on seven strings, and on each of six names for their three positions at 16 and 32 bits, and stored the answers in `fixtures/fnv.json`; `model.test.ts` requires the model's hashes, positions and bit owners to equal them, and checks by property tests that an inserted name always passes, that a name passes only when its three bits are set, and that a full row passes every name; `answers.ts` computes the check answers from the model. The sample pass rates are the model's own measurement, compared with nothing external.
- **Grounding:** recorded: the FNV-1a hash in Go 1.24.7's standard library; the filter is a teaching model, not a production one
- **Leaves out:** deletion and counting filters (the live row's Clear dog’s bits shows why clearing a name's bits is not deletion); other numbers of hash functions; sizing a row for a target false-positive rate; Jason Davies's double-hash implementation and production filters. The pass rates and fill counts hold for these hashes, this sample and this insertion order, not for every workload.

## Check yourself

1. In the 32-bit filter, someone also takes eel, whose hashes are 23, 20 and 1. What does the filter now say about wolf, and about owl?
   wolf gets maybe, a false positive: bit 23 now comes from eel, 22 from cat and 1 from dog and eel. owl still gets definitely not: eel set bit 20, but bits 27 and 13 are still 0.
2. dog closes its account, and to keep the filter tidy someone sets dog’s three bits back to 0. Then cat, still taken, tries to sign in. What does the filter say about cat at 16 bits, and at 32?
   At 16 bits, definitely not: bit 1 was shared, so clearing dog’s bits cleared one of cat’s, and the filter turns away a taken name, which a Bloom filter must never do. At 32 bits it still says maybe, but only because dog’s bits there happen to miss cat’s. The row cannot tell which names set a bit, so clearing a departing name’s bits can erase evidence of another name.

## Why this explainer

A “maybe” costs a database read. Give the reader a way to cause one with a free name. Eel fills the missing bit for wolf at 32 bits. A destructive clear can then make a taken name look free. The fills and owner labels are a teaching overlay. The filter only stores bits.

Measure the pass rate on the fixed sample. The usual cubed fill fraction assumes independent uniform positions, which these hashes need not give.
