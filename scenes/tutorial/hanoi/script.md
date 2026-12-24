# How do you solve the Tower of Hanoi?

- **Reader:** has never played the puzzle.
- **Answer:** the smaller tower moves twice and the largest disk once.
- **Changed condition:** add a disk. The whole old puzzle now has to be solved twice, once on each side of the new largest disk’s move.
- **Reader's own work:** predict where the smaller disks must wait, follow the largest disk’s one move, then count the moves that finish from its landing.
- **Checked against:** nothing external. In `model.test.ts`, a search of every arrangement from two through six disks checks the shortest solution for each size.
- **Grounding:** none
- **Leaves out:** the tutorial uses three pegs. The rules support more. With four, smaller disks can split between two spare pegs and the three-peg argument no longer applies.

## Check yourself

1. Change the goal from C to B. Why would parking the smaller disks on B now be a mistake?
   They would block the largest disk. A must be clear above it and B must be empty, so the smaller tower must wait on C.

2. Disks 1 and 2 are on C. Disk 3 is on B. Where must both small disks go before disk 3 can move directly to C?
   On A. Disk 3 must be uncovered on B and C must be empty to receive it. Only A can hold the smaller disks.
3. If three disks take seven moves, how many do four need?
   Fifteen. Move the top three to B in seven moves, move disk 4 to C, then bring the three across in seven more.
4. Cover the map. Disk 3 goes from A to B and then B to C with no other moves of disk 3. Could nine moves in all suffice? Where must the small disks wait at each crossing?
   Eleven moves are necessary. For the first crossing the small tower must go from A to C. For the second it must go from C to A. Then it must go from A to C again. Each trip takes at least three moves. Add two crossings.

## Why this explainer

Start with the bottom disk. The smaller disks have to form a tower on the spare peg before the bottom disk can move. After it lands, the smaller tower still has to travel to the goal. Taking the bottom disk on a detour adds a move and forces another transfer of the smaller tower.
