# How many people make a shared birthday likely?

- **Reader:** has heard of the birthday paradox, or guesses that a shared birthday needs a crowd of a hundred or more; can multiply chances but has not counted pairs.
- **Answer:** The chance of a shared birthday rises from 47.6% with 22 people to 50.7% with 23
- **Changed condition:** the size of the room. Ten people make 45 pairs and share a birthday 11.7% of the time, and the sampled room of ten has no shared date; twenty-three make 253 pairs, just over an even chance; forty make 780, 89.1%. A marked person's own chance stays far lower at every size.
- **Reader's own work:** Compare your column with the whole triangle. Predict how many pairs one new card adds. If all the earlier dates are different, how many dates can the newcomer choose without a match?
- **Checked against:** Nothing external: the probabilities are arithmetic, and the counts and scripts that check them are ours. `model.test.ts` compares the model with an exhaustive enumeration of every birthday assignment for calendars of 1 to 5 days and rooms of 1 to 5 people, and with the exact fractions and seeded samples of a separate CPython 3.12 script (`oracle/birthdays.py`, stored in `fixtures/birthdays.json`) for every selectable room and four fixed reference sizes (10, 23, 40 and 50); `scene.test.ts` also holds the answer's and check answers' numbers to the model.
- **Grounding:** none
- **Leaves out:** leap day, twins and seasonal birth patterns: birthdays are independent and equally likely over 365 days. A sampled room shows matches but not their probability.

## Check yourself

1. Two separate rooms each hold 23 people. When everyone joins one room, how many new pairs become possible, and why can’t you just add the two rooms’ match probabilities?
   529 new pairs: each of the 23 people in one room can now match each of the 23 in the other. The combined room has 1,035 pairs, compared with 506 within the two separate rooms. Adding the old probabilities misses the cross-room pairs and counts overlapping match events twice.
2. On a planet with 100 equally likely birthdays, would 23 people still be needed for a better than even chance of a shared birthday? Use the person-by-person calculation to find the smallest room.
   No: 13 people suffice. Multiply the chances of avoiding earlier birthdays, 100/100 × 99/100 × … × 88/100, and subtract from 1: about 55.7%. With 12 people it is about 49.7%. A smaller calendar makes each new pair more likely to match.

## Why this explainer

The same number, 253, counts pairs among 23 people and the other people needed for even odds of matching your own birthday. Show the same sample both ways. A seeded room illustrates a match. The probability comes from the model.

Count rooms without a match on the main path. Show where the chance crosses one half. Keep the comparison with the independent-pair shortcut in the details. If Ann matches Ben and Ben matches Cal, the third match is forced.
