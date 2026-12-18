# One microphone, no guest list

A radio host wants to play one message from tonight’s callers. The lines may close at any moment. There is room to keep only one recording. How can the very first caller have the same chance as the very last?

Keep the first message. When the second arrives, toss a fair coin to decide whether it replaces the first. If the lines close now, each caller has half a chance.

A third message arrives. Another coin toss sounds fair. But now the newcomer has half the chance of being played, leaving only a quarter for each earlier caller. The coin is fair. The selection is biased.

The first two callers already share the recording fairly. Give the newcomer a third of the chance. The other two thirds still belong equally to the first two callers. Half of two thirds is one third. We can forget which recordings we discarded because the one we kept already represents everyone who called.

Every arrival repeats that argument. For caller number i, draw a fresh uniform integer from 1 through i and replace the recording only on 1. Each earlier caller had chance 1/(i−1) and survives with chance (i−1)/i. Multiplying gives 1/i. The schedule never needs the closing time.

This statement is about each fixed prefix, or a closing time chosen independently of the draws. If the host listens to the selected voice and decides whether to stop, the conclusion can fail.

## Two alternative presentations before Rayner

- [Follow one tape](tape.html). Move through a recording of the random choices. The radio has a count and one saved message. Replaying the very same choices with a coin or a shrinking threshold can produce exactly the same final winner. This version exposes the memory bound but a single run cannot establish fairness.
- [Count the alternatives](paths.html). Cross the two possible first winners with the possible decisions at the third call. A coin creates four equally likely cells. A three-way draw creates six. Counting cells makes the bias visible. This version can obscure how little an actual recorder needs to remember.

Use the tape for the physical operation and the cells for the inference. Keep the same caller labels across both. Revisit the third call under a different rule, then introduce a fourth caller to transfer the argument. Separate the one-message proof from the claim about sets of messages. A procedure choosing only AB or CD with equal probability gives each caller a half chance but never chooses AC.

## Reading

- [Wikipedia, Reservoir sampling](https://en.wikipedia.org/wiki/Reservoir_sampling), Algorithm R. Gives the general streaming problem and the simple integer draw. Starting with several slots introduces replacement and uniformity over subsets at once. Start with one.
- [Vitter, Random Sampling with a Reservoir, 1985, §2](https://www.cs.umd.edu/~samir/498/vitter.pdf). The invariant applies after every processed record. Vitter attributes Algorithm R to Alan Waterman. Skip-based optimisations answer a different question about cost.
- [Florian Hartmann, Reservoir Sampling](https://florian.github.io/reservoir-sampling/). The one-item induction explains the survival factor. The one-record limit motivates the invariant without having to begin with probability notation.

These are design comparisons. No readers were recruited or timed.

## Why the same draw works for k slots

Fill the first k slots. For arrival i > k, draw an integer uniformly from 1 to i. If the number is a slot, replace that slot. Otherwise leave the sample alone. This needs k records and a counter. The [Rayner example](../../scenes/explainers/reservoir-sampling/scene.ts) shows all twelve cells at the fourth caller for k = 2. The grid is an observer's calculation.

Assume all size-k sets from the previous i − 1 records were equally likely. Pick one particular target set.

- **It excludes the new record.** We must already hold that exact set and draw one of the i − k numbers that leave it alone.
- **It includes the new record.** We must already hold its other k − 1 records plus one outsider. There are i − k possible outsiders. For each such previous set exactly one ticket replaces its outsider.

Both cases have probability (i − k) / [i × C(i − 1, k)] = 1 / C(i, k). The first full sample is the only possible set, which starts the induction. Index records by arrival, even if two messages sound identical.

The [model tests](../../scenes/explainers/reservoir-sampling/model.test.ts) count whole subsets. The [picture test](../../scenes/explainers/reservoir-sampling/scene.test.ts) reads the drawn selection independently of the model. Neither test establishes the quality of a random number generator. The demonstration's two fixed tapes are reproducible illustrations.
