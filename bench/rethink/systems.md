# Thirteen small arguments about systems

These drafts precede the scene edits. The reader knows the public operation in each example and wants to explain one surprising result. Each pair of sketches offers two ways to make the deciding fact visible. The source links identify the rules behind the examples. The evidence notes refer to the existing tests in each example’s folder. The [Lantern and browser experiments](../three-ways/README.md) informed the choices. These are design judgments without reader observations.

## A deleted Python key

Delete 0 and look up the pear under key 8. The pear is still in the dictionary, but the first slot in the search belonged to 0. If it now says “never used”, the search concludes that 8 would have been put there. It stops before reaching the pear. A deleted marker keeps that earlier collision on record.

* Draw two routes above the same pear. One ends at slot 0. The other reads D there and reaches slot 1.
* Trace a miss as a receipt of actual reads. For 24, cross off 0, 1 and 6, then circle 7. Leave unused slot 2 untouched.

Keep both the surviving entry and the miss. They explain why “keep looking” has a limit. [CPython’s index and probe rules](https://github.com/python/cpython/blob/v3.12.14/Objects/dictobject.c) and the captured memory image support the marker case. Erasing the marker is a thought experiment.

## A name that nobody took

Only cat and dog have accounts. In sixteen bits they have already left every mark that wolf would make. Nobody can tell from those marks whether wolf signed up. In thirty-two bits one necessary mark is missing, until eel signs up and supplies it.

* Put three windows over wolf’s positions and reveal each contributor under its window. Cover the names to recover what the filter remembers.
* Draw a queue at a database. Let owl leave early, then give cat and wolf different receipts after the same “maybe”.

Use the windows to explain the database bill. Clearing a shared bit can invalidate a real account. [Bloom’s trade-off](https://doi.org/10.1145/362686.362692) motivates the bill. Independent Python hashes check these positions. The sample frequencies describe this workload.

## Two merges with the same files

Feature turned blue to green in B. Main either stayed at A or recorded C without changing a byte. In both cases a checkout of B looks perfect. Trace B’s parent and only A comes back. To keep C in main’s history too, Git needs a tip that leads down both paths.

* Hand the reader two indistinguishable file lists. Turn them over to show B → A and M → {C, B}.
* Try moving the main label in a graph where C added Home. Leave C in view when Home disappears.

Use the visible loss first, then remove the edit while keeping the commit. [Git merge](https://git-scm.com/docs/git-merge/2.52.0) allows an explicit override. Real Git checks parents and tree identity under the default fast-forward policy.

## Four bytes that buy no rows

A 24-byte prefix and four data bytes end at 28. This server allocates 32 bytes. Put eight data bytes there and the allocation still ends at 32. Add twelve bytes of short text representation to both and the endpoints become 40 and 44. Only the latter needs another eight-byte unit.

* Mark fences at 24, 32, 40 and 48. Replace padding in cells 28–31 with integer bytes, then try moving text through those cells.
* Hand out 8,168 bytes in packets of 36. After 226 rows, the remainder can pay for a tuple or its pointer, but cannot pay for both.

Use the fence to explain the tie and the final bill to explain capacity. [Page layout](https://www.postgresql.org/docs/18/storage-page-layout.html) distinguishes line pointers from tuples. Recorded PostgreSQL 18.6 pageinspect values check both on this build.

## A moved pointer with two owners

A worker can take a Cell by value. The caller then loses its way to write it. Move a clone of an Arc instead and the caller still has a way in. Both owners could call set on the same Cell. Protecting the count of owners leaves that write exposed.

* Sketch caller → Cell ← worker. Insert one shared Mutex between the two arrows and the Cell.
* Write “carry x” and “carry &x” over separate columns. Compare Cell, Arc<Cell> and Arc<Mutex<Cell>> in that order.

Use access paths to explain each compiler verdict, then keep the two columns for other types. [Arc’s trait bounds](https://doc.rust-lang.org/std/sync/struct.Arc.html#thread-safety) and the rustc probes separate owning a pointer from synchronising its contents.

## Space on an empty ext4 disk

A user gets a full-disk error while an administrator can still write. Shrink the root reserve on otherwise identical fresh filesystems. The ordinary allowance rises block for block. No inode table has shrunk. Some of the missing space was free all along.

* Slide a divider inside one strip labelled users plus root. Keep the occupied blocks outside it.
* Compare three whole disks at the same reserve percentage. Label the journal cap and the changing inode density.

Use the sum to explain the symptom before changing the denominator. [Linux statfs accounting](https://github.com/torvalds/linux/blob/v6.8/fs/ext4/super.c) and mounted counts distinguish available blocks from free blocks. The kernel also holds space back.

## A refusal that leaves credit

Five simultaneous requests spend five tokens. A sixth gets no time to earn another. At one token per second, half a second earns half a token. R7 fails, yet R8 can spend a whole token at one second because the refusal consumed nothing.

* Place found, cost and left beside R7, R8 and R9. Give the last two one timestamp.
* Draw a line rising to a five-token ceiling. Slide the final arrival along the flat segment to see why waiting longer stops helping.

Use the paired balances to explain why even simultaneous arrivals can both pass at a faster rate. The ceiling bounds the next burst. [Go’s limiter](https://pkg.go.dev/golang.org/x/time@v0.15.0/rate) supplies a recorded reference schedule. An integer ledger checks varied waits.

## Two ties round the same way

Both 0.1 + 0.2 and 0.1 + 0.3 land exactly halfway between stored numbers when we add their stored inputs on paper. Both ties round up. The typed targets took different routes. The first target rounded down, the second up. Only the second comparison passes.

* Draw two gaps with the sum at the centre of each. Put the typed targets at one fifth and three fifths of the gap.
* Remove the final rounding in a ledger. Compare the passing tenths with one half plus one quarter.

Keep the target fixed through the addition. Use quarters to distinguish equality from exactness. [Python’s account of binary fractions](https://docs.python.org/3.12/tutorial/floatingpoint.html) and live Fraction and nextafter probes make the gaps measurable.

## A patch in the wrong section

Two lines at the top move the edit without spoiling its three-line match. Change just the port and the edit fails even with workers in the right place. Duplicate all three lines elsewhere and a successful edit can hit the wrong service. The patch needs a clue to which service was meant.

* Slide a three-line frame until port, workers and timeout match together. Then change the port under that frame.
* Put matching sections side by side. Extend the frame to include the section heading and compare again.

Use the first failure to explain the later false success. [Git’s search](https://github.com/git/git/blob/v2.43.0/apply.c) and real git apply runs check placement, refusal and final contents under the illustrated options.

## Yesterday’s reply to today’s query

Type ca, cat, ca. The first ca found two hits and the last found eight. Both replies spell the current query correctly. Give each request its number as it starts and compare that number at publication. Only the third has permission to update the page.

* Draw two lifelines for ca and cat with arrows to the same page. Swap arrival order while holding launch order fixed.
* Keep a log with one row per reply. Read the text and ticket columns from the top, then cover all but their last cells.

Keep the log. A stale flash can disappear before the final check. [Promise handlers](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/then) run against controlled completions in the tests. These timings are chosen examples.

## Git snapshots that share a file

Rename hello.txt without editing it. No byte of the stored contents mentions the name. The directory entry changes, so the tree gets a different id and the next commit names that tree. The file contents can keep their old id.

* Open a blob and a tree side by side. Underline the first object containing hello.txt.
* Start each second commit from the same tree. Draw arrows to old blobs and tally new blobs, trees and commits separately.

Use the bytes to explain the tally. Add and edit both cost three objects here, yet only one keeps hello’s id in the new tree. [Git objects](https://git-scm.com/book/en/v2/Git-Internals-Git-Objects) and temporary Git repositories check all four changes, including a copy.

## A queue whose ends meet

After five pushes, both markers point to slot 0 exactly as they did before the first push. The writer has made a lap. Pop twice, refill twice and both markers meet at slot 2. Drain the queue and they meet there again. Length records the difference.

* Cover the cells in two rings. Uncover the counts before uncovering the values.
* Print slots 6 7 3 4 5 above queue order 3 4 5 6 7. Connect the two threes and leave that slot fixed.

Use the count for permission and head for order. Generated traces compare against a queue. The [array shift specification](https://tc39.es/ecma262/2025/#sec-array.prototype.shift) describes logical moves and supplies no timing claim.

## Which end of the cache should go?

After A B C, both caches contain C B A in newest-first order. D forces one to drop A and the other to drop C. The score is still tied. An A next rewards keeping older items. A C next rewards keeping recent ones. Repetition can turn that single eviction into a run of misses.

* Fork D into two single requests, A and C. Circle the surviving copy before moving it.
* Print the victim under each miss. Compare each victim with the next request one column to its right.

Name the first winner and show why the loser keeps making the same mistake. [Chou and DeWitt on repeated scans](https://www.vldb.org/conf/1985/P127.PDF) motivate the loop. Independent ordered Maps check both policies on generated streams.
