# Why does the largest disk have just one bridge?

Start with a full tower on A and an empty destination C. A disk can travel only from the top of a stack to an empty peg or onto a larger disk. To carry the bottom disk directly from A to C, **two places must be clear at once**. Nothing can sit above it, and even the smallest disk would obstruct its landing. With three pegs there is exactly one place for every smaller disk. They must all wait on B.

Draw a dot for every possible board. Connect two dots when a legal move takes one to the other. Group the dots according to where the largest disk is. While that disk stays put, the smaller disks can use all three pegs, even the peg holding the largest disk. Each group is therefore another copy of the smaller puzzle. Only one link directly joins the A and C groups. Its ends are the two boards just before and just after the largest disk crosses. The smaller tower stays together on B.

Follow the lower edge of the [map](../../scenes/tutorial/hanoi/map.ts) from left to right. The journey across the first small triangle builds the tower on B. Crossing the bridge takes one move. The journey across the second small triangle takes that same tower from B to C. Now the spare is A. The two smaller trips solve the same problem with different names on the pegs.

## Why seven is the minimum

Before the largest disk first moves, the smaller disks must form a complete tower on one other peg. After the largest disk last moves onto C, another entire smaller transfer remains. A detour still incurs both costs and moves the largest disk more than once. Taking the direct bridge attains the lower bound. Starting with zero moves for zero disks, the minimum for a full transfer on three pegs is therefore twice the previous minimum plus one, or **2ⁿ − 1**. The proof depends on the endpoints. Between arbitrary boards, moving the largest differing disk twice can be optimal.

## Which picture earns its place?

| Representation | What it makes visible | What it hides |
| --- | --- | --- |
| Physical stacks | What blocks a move. Moving disk 1 from B to C at the bridge leaves disk 3 exposed but prevents its landing. | The number of possibilities and the repeated subproblem. |
| Peg word, largest disk first | ABB → CBB changes just one letter. The two smaller disks stayed on B. Stack order follows from size. | A one-letter change can still be illegal. AAA → CAA would lift the bottom disk through two others. |
| Triangular graph | A single bridge joins each pair of largest-disk groups. The shortest complete transfer follows an outside edge. | The individual disks at each vertex. Keep the board beside the graph. |
| Move strip and recursive split | A→C, A→B, C→B / A→C / B→A, B→C, A→C. The same three-move problem flanks one crossing. | Long lists overwhelm the inference. Keep exact moves apart from the main sentences. |
| Binary reflected Gray code | Consecutive words 000, 001, 011, 010, 110, 111, 101, 100 change bit 1, 2, 1, 3, 1, 2, 1, numbering from the right. These are the disks moved on the direct solution. | The bit alone does not name the destination peg. Eight words cover a particular path through 27 boards. |

The [narrative](../../scenes/tutorial/hanoi/scene.ts) uses the first and third pictures with a move strip. All three drawings receive the same board. A ring follows the graph while a numbered disk lifts over the pegs. The ring surrounds the dot so it remains visible. The [scene tests](../../scenes/tutorial/hanoi/scene.test.ts) independently enumerate peg words, identify each rendered position by the ring and check every edge against the top-disk rule. The [model tests](../../scenes/tutorial/hanoi/model.test.ts) check a separate search through six disks. These checks establish specific properties within this puzzle.

## Add disks or add pegs?

| Disks | Three pegs, boards | Three pegs, minimum moves | Four pegs, boards | Four pegs, minimum moves | Direct A to C bridges with four pegs |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 3 | 27 | 7 | 64 | 5 | 4 |
| 4 | 81 | 15 | 256 | 9 | 8 |
| 6 | 729 | 63 | 4,096 | 17 | 32 |
| 10 | 59,049 | 1,023 | 1,048,576 | 49 | 512 |

**More disks make the same reasoning harder to see.** Every disk independently has a peg, with its place in the stack fixed by size. This gives pⁿ boards for n disks on p pegs. The full three-peg map triples with each new disk. By ten disks an overview should fold each smaller puzzle into one region and let the reader expand the crossing of interest. The tutorial deliberately draws only three and four disks.

**Another peg changes the reasoning.** Give the three-disk puzzle a fourth peg D. Put disk 1 on D and disk 2 on B. Move disk 3 to C, then 2 to C and 1 to C. Five moves suffice. Each smaller disk has to get off A and onto C, so five is also a lower bound. The smaller disks no longer need to wait together. Even though the number of boards has grown, the shortest route has shrunk.

For the largest disk to go directly from A to C, each other disk can be on any of the remaining p − 2 pegs. That gives **(p − 2)ⁿ⁻¹** distinct crossings between those two groups. Some crossings lie off the shortest route. The four-peg counts above use Bousch’s minimum for a full tower. For each k from 0 through n − 1, take the greatest integer r with r(r + 1)/2 ≤ k and add 2ʳ. Do not extrapolate the three-peg proof to more pegs. A useful next picture would hold the two forbidden places fixed and show the choices for distributing the smaller disks.

## Reading behind the design

- [Zhang and Norman, *Representations in Distributed Cognitive Tasks* (1994)](https://doi.org/10.1207/s15516709cog1801_3) analyse the puzzle in terms of what lies in the environment and what the solver must keep in mind. Their abstract describes four experiments. The choice to show both constraints at the bridge is our design inference.
- [Romik, *Shortest paths in the Tower of Hanoi graph and finite automata*](https://arxiv.org/pdf/math/0310109), introduction and section 2. Configurations as words, shortest paths and the distinction between perfect and arbitrary endpoints.
- [MathWorld, *Hanoi Graph*](https://mathworld.wolfram.com/HanoiGraph.html) and [*Tower of Hanoi*](https://mathworld.wolfram.com/TowerofHanoi.html) cover graph structure, the disk sequence, Gray codes and the Frame–Stewart split. Word order varies by source. Here the largest disk comes first.
- [Bousch, *La quatrième tour de Hanoï* (2014)](https://doi.org/10.36045/bbms/1420071861), abstract. The exact four-peg minimum supplies the comparison above.

The changes in state count, route length and crossings are mathematical results. The effects of the two pictures on a newcomer’s understanding remain a hypothesis. Try a fresh destination, then a fourth peg. Ask for a reason in each case and compare with the same narrative and pegs alone.

## Which part of the solution repeats?

[Open the folded solution](../../bench/hanoi/recursion.html). Choose ten disks. There are 1,023 moves. Open the first half and the task is to take nine disks from A to B. Open the second half instead and the same nine go from B to C. On each descent a different peg is free. At one disk the instruction finally describes a move you can make directly.

| One task | First smaller task | One crossing | Second smaller task |
| --- | --- | --- | --- |
| 4 from A to C | 3 from A to B | 4 goes A → C | 3 from B to C |
| 3 from A to B | 2 from A to C | 3 goes A → B | 2 from C to B |
| 3 from B to C | 2 from B to A | 3 goes B → C | 2 from A to C |

The [move strip](../../scenes/tutorial/hanoi/rhythm.ts) erases peg names. For three disks the heights read **1 2 1 · 3 · 1 2 1**. For four, insert a 4 between two copies of that whole line. Disk *d* moves at the odd multiples of 2<sup>d − 1</sup>. Read this as a check on which disk moves. The peg names still matter for the direction.

The strip follows the direct route only. If the reader takes a detour the map and board continue to show the true position. The strip loses its cursor until the board is back on the route. The folded solution answers a different question about decomposition. It computes the selected branch and exact move numbers with integer arithmetic, so 64 disks need at most 64 levels and no trillion-frame animation.

- [Lehman, Leighton and Meyer, *Mathematics for Computer Science*, §16.4.2, figures 16.2–16.3](https://courses.csail.mit.edu/6.042/spring18/mcs.pdf). The seven-move sequence and the schematic transfer answer different questions. Shading the largest disk lets the reader treat the rest as one object.
- [Runestone, *Tower of Hanoi*](https://runestone.academy/ns/books/published/pythonds3/Recursion/TowerofHanoi.html). The source, destination and temporary pole are roles in one recursive call. The explorer keeps those roles visible at each depth and gives each call its own link.

The model accepts a disk count and a peg count independently. It knows nothing about a goal or recursion. Use `start(3, 4)` for the board, `rules(4)` for the twelve directed attempts, and `next(board, 'A→D')` for one attempt. The direct strategy, map and folded view deliberately explain three pegs.
