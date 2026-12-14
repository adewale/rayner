# How do you solve the Tower of Hanoi?

- **Reader:** has never played the puzzle.
- **Answer:** the smaller tower moves twice and the largest disk once.
- **Changed condition:** add a disk. The whole old puzzle now has to be solved twice, once on each side of the new largest disk’s move.
- **Reader's own work:** choose where the smaller disks must wait, then solve the puzzle from A.
- **Checked against:** nothing external. In `model.test.ts`, a search of every arrangement from two through six disks checks the shortest solution for each size.
- **Grounding:** none
- **Leaves out:** extra pegs and other rules.

## Check yourself

1. Suppose the tower must end on B instead. Where must disks 1 and 2 be when disk 3 moves directly from A to B?
   On C. Disk 3 needs B empty to land there.
2. If three disks take seven moves, how many do four need?
   Fifteen. Move the top three to B in seven moves, move disk 4 to C, then bring the three across in seven more.

## Why this explainer

Start with the bottom disk. The smaller disks have to form a tower on the spare peg before the bottom disk can move. After it lands, the smaller tower still has to travel to the goal. Taking the bottom disk on a detour adds a move and forces another transfer of the smaller tower.
