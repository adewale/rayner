# What are the odds of winning if you switch after the host shows a goat?

- **Reader:** has met the Monty Hall puzzle, or can follow it in a sentence, and either distrusts the 2-in-3 answer or knows it as a slogan without knowing why it depends on the host.
- **Answer:** Switching wins 2 in 3 if the host knows where the car is and picks at random between two goats, but 1 in 2 if he opened a random door and showed a goat
- **Changed condition:** the host's rule. With the host who knows, the car behind C forces him to open B, so the cells that open B to a goat give switching two sixths against staying's one: 2 in 3. With the random host, the car behind C opens B only half the time (the other half shows the car and ends the round), so each choice keeps one sixth: 1 in 2.
- **Reader's own work:** Watch the round. After door B reveals a goat, keep only the cells that open B to a goat and compare their widths. In the last step only the tie-break changes: find the extra sixth that now counts for staying.
- **Checked against:** Nothing external: `model.test.ts` checks the model against an independent enumeration of every (car, opened door) round in integer twelfths for each first pick and four host rules (and of every physical world for 3 to 25 doors), including the check answers' 50%, 60% and 42.9%, which `answers.ts` computes from the model, and checks that every state the playable round reaches is a cell of the strip; `fidelity.ts` holds each step's state to the model.
- **Grounding:** none
- **Leaves out:** more doors, uneven priors and other host rules as drawn scenarios (the model tests them; the page draws three doors, an equally likely car and a first pick of A); first picks other than A, which only relabel the doors.

## Check yourself

1. This host knows where the car is. When your first pick is right, he opens one of the two goats at random. When it is wrong, he tosses a coin: heads, he opens the car and the round ends; tails, he opens the other goat. You pick A and he opens B to a goat. How often does switching win, and which strip in the random host comparison is his?
   50.0%. His strip is the random host’s, cell for cell: with the car behind B or C, he opens each unchosen door half the time, so one of the two sixths in each wrong-pick third shows the car. He knows where the car is, but his rule gives each round the random host’s chance, and those chances set the odds.
2. The producers hide the car behind A 40% of the time and behind B or C 30% each. You pick A and the host opens B to a goat. How often does switching win with the host who knows, and with the random host?
   With the host who knows, 60.0%: the car-behind-A rounds now fill 40% of the strip and he opens B in half of them, 20%, while all of the car-behind-C rounds, 30%, open B. With the random host, 42.9%: he opens B in only half of the car-behind-C rounds, 15%, against the same 20%.

3. Both hosts must show a goat. One breaks ties in favour of B, the other in favour of C. You pick A and see C open. What does each rule tell you?
   Under the first rule, C was forced. The car must be behind B, so switch. Under the second rule, the host opens C in both remaining cases, car behind A and car behind B. Those two possibilities are equally likely, so switching wins half the time.

4. You pick A. An informed host shows a goat and opens B on three out of four ties. You see B. Is switching still a two-in-three bet?
   Given B, switching wins four times in seven. Give each car position four equally likely cases. A contributes three openings of B, B contributes none and C contributes four. Across all twelve games, switching still wins eight.

## Why this explainer

Knowing where the car is does not settle the odds. A host who favours B in a tie shows it just as often when you picked correctly as when the car is behind C. When the car is behind A, an informed host’s coin toss gives the B reveal one sixth. Behind C, B is forced. The width of the cell is its probability. Split the forced third into two sixths for the random host and watch one leave the comparison.

The opening round records the reader’s knowledge. The car stays unknown until a door reveals it. The check questions vary the host’s policy and the prior.
