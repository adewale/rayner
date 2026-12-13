# How few moves can carry a tower to another peg?

- **Reader:** knows how to move a disk and wants to find the shortest route.
- **Answer:** the smaller tower moves twice and the largest disk once.
- **Changed condition:** add one disk. The smaller tower must reach B first, so the opening move switches pegs. The minimum doubles and increases by one.
- **Reader's own work:** predict the minimum, then predict the first move for a tower one disk taller. Try a different route from A and see if it beats the guided one.
- **Checked against:** nothing external. In `model.test.ts`, a search of every arrangement from two through six disks checks the shortest solution for each size.
- **Grounding:** none
- **Leaves out:** extra pegs and other puzzle rules. The drawing is for two through five disks. The question about one more disk can reach six.

## Check yourself

1. Suppose the tower must end on B instead. Where must disks 1 and 2 be when disk 3 moves?
   On C: disk 3 needs B empty to land there, so the smaller tower waits on the other peg.
2. How few moves carry five disks, and where does disk 1 go first?
   31: the four-disk tower moves twice, 15 moves each time, and disk 5 once. Disk 1 goes first to C, as it does for three disks.

## Why this explainer

The largest disk cannot move until the smaller tower is out of the way. To go directly from A to C it needs C empty too. The smaller tower must therefore reach B. After the largest disk lands, moving that same tower from B to C costs just as much. Going by way of B would require yet another transfer.

Adding a disk turns the whole solution into the first part of the next one. Its destination changes from C to B. Ask where disk 1 goes before explaining why switching the two pegs switches the first move.

The guided solution ends on C. The reader can start over from A, try a different first move and see why an illegal move is refused.
