# An explanation you can check with a finger

These are the prose drafts and two small design trials per story, for the readers in each scene’s script. The [three-way comparisons](../three-ways/README.md) suggest what to hold fixed. Like the [one-message experiment](../reservoir/README.md), the drawings can tell different parts of a story. The links identify background sources. The local tests and fixtures supply the numerical checks. This is editorial work without a reader study.

## [Seasons](../three-ways/seasons.mjs)

On 15 January one town has no sunrise and its southern twin has no sunset in our model. Move the whole Earth closer. That could brighten both towns’ sunlight, but how could it put one town into shadow for a whole turn? A tilted axis can do that. It also changes how thinly a noon beam spreads.

- Cut two 24-hour strips at sunrise and sunset. Flip one strip. The yellow length on one fits the night on the other, even at 0 and 24.
- Aim a metre-wide beam at a pavement. Tip the pavement. The patch stretches while the beam keeps its width. This picture alone says nothing about hours.
- **Lesson.** Return to the paired readings after distinguishing power from duration. Use [NASA’s axis diagram](https://spaceplace.nasa.gov/seasons/en/) with the [sunrise model checks](../../scenes/explainers/seasons/model.test.ts). A flat geometric horizon matters at Tromsø.

## [Manhattanhenge](../three-ways/henge.mjs)

A photographer wants the Sun centred between buildings with half the disc showing. Wait until the Sun is centred and it may still be too high. Wait for half a disc and it has drifted right. Another evening can bring the two moments together.

- Draw a sloping pencil track across a plus sign. The vertical stroke stands for the street, the horizontal stroke for the skyline. Mark where the pencil crosses each.
- Pin the sunset curve to a calendar. Raise a horizontal street line from west to 29° north of west, then above the peak. Mark evenings with dots. A smooth touch can fall between dots.
- **Lesson.** Start with the two moments, then ask on which dates they coincide closely enough. Compare [Hayden Planetarium](https://www.amnh.org/research/hayden-planetarium/manhattanhenge) with the [Skyfield reference calculation](../../scenes/explainers/henge/oracle/sun.py) before treating a flat horizon as a forecast.

## [Analemma](../three-ways/analemma.mjs)

The camera clicks at twelve. In February the sundial still has fourteen minutes to go. In November solar noon has already passed. Two photographs can put the Sun equally high yet on opposite sides of south. Even at constant orbital speed a tilted path can do this.

- Pin two transparencies to the same roofline. Keep the first dot visible when the second arrives. One photo explains the height, two show the width.
- Draw the Sun’s daily stride on a tilted track. At the equinox part of the stride goes north or south. Compare the eastward advance with the clock’s even pace. Small daily differences accumulate.
- **Lesson.** Carry an earlier observation into the comparison. The [USNO account](https://aa.usno.navy.mil/faq/eqtime) separates speed from tilt. The [circular orbit test](../../scenes/explainers/analemma/model.test.ts) isolates tilt.

## [Great circle](../three-ways/great-circle.mjs)

On the flight map a turn toward Greenland looks expensive. A kilometre takes up much more paper there than at the equator. To settle the distance, stretch a string on a globe. Looking along its plane makes the same route appear straight without moving either pin.

- Lay a 1 cm finger-width across equal-distance bars at the equator and over Greenland. Reverse the reading from centimetres per kilometre to kilometres per centimetre.
- Slice an orange through both pins and its centre. A slice at Madrid’s latitude would miss the centre. A slice along the equator goes through it.
- **Lesson.** The changing scale explains the illusion. The plane explains the path. Use [USGS on projections](https://pubs.usgs.gov/publication/pp1395) and the [separate spherical and ellipsoidal solutions](../../scenes/explainers/great-circle/oracle/great-circle.py) to keep the scope clear.

## [Galton board](../three-ways/galton-board.mjs)

Cover the first two rows of the board. A single left hop into the second bin could finish LRL or RLL. One other path, LLR, enters from the opposite side. Counting incoming hops gives two. Counting histories gives three.

- Pencil a 2 and a 1 over the incoming branches. Add them where they meet. The two histories arriving together still occupy separate lines of the route list.
- Choose the positions of three right turns among six. There are 6 × 5 × 4 ways to pick their positions in order. Each set was picked 3 × 2 × 1 ways. That leaves 20 routes.
- **Lesson.** Show where the 20 comes from before smoothing the counts. Compare [Python’s combinations](https://docs.python.org/3.12/library/math.html#math.comb) and [the independent fractions and curve oracle](../../scenes/explainers/galton-board/oracle/galton.py). Counting alone requires equally likely routes.

## [Monty Hall](../three-ways/monty-hall.mjs)

You picked A. The host opened B to a goat. If the prize is at C, a host protecting the prize had to open B. A host guessing between B and C could just as easily have spoiled the game. The sight of the goat tells us different things about the same prize.

- Deal six tickets, two coin faces for each prize position. Keep both faces when a host has no choice. Cross out every ticket that fails either part of the clue.
- Stack strips under one another. In the C row, cut the random host’s surviving strip in half. In the A row, make B win ties and watch an extra sixth survive.
- **Lesson.** State which prize row changes with each rule and why. Use [the original probability problem](https://doi.org/10.1080/00031305.1975.10479121) alongside [the enumeration of physical worlds](../../scenes/explainers/monty-hall/model.test.ts).

## [Birthday paradox](../three-ways/birthday-paradox.mjs)

You check 22 birthdays against yours. A friend checks the whole room and finds a match you missed. Each arrival makes one comparison with you and a growing row of comparisons with everybody. To count rooms with a match, first count rooms that escape all those rows.

- Put cards 1, 2 and 3 in a triangle. If 1 matches 2 and 2 matches 3, the last side is forced. This rules out independent bets on all the sides.
- Give the next person a 365-square calendar. Only among rooms still free of repeats can we cross off exactly one square per earlier person. Chain the surviving fractions.
- **Lesson.** Rewind from the extra card to the original room before multiplying. Compare [MathWorld’s product](https://mathworld.wolfram.com/BirthdayProblem.html) with the [enumerated tiny calendars](../../scenes/explainers/birthday-paradox/model.test.ts).

## [Melody and rhythm](../three-ways/melody-rhythm.mjs)

Count “four and ONE”. G enters on “and”. On ONE you still hear G, but there is no fresh attack. Shorten G and let E take the freed half beat. The next D can still arrive on time.

- Clap only the starts while another hand taps the pulse. Replace all pitches with C. A missing clap is easier to distinguish from a silent beat.
- Stack two versions against one bar line. Hold the left edge of G and the next D fixed. Slide only the boundary between G and E.
- **Lesson.** Link a sound to an edge even in silent playback. [Open Music Theory](https://openmusictheory.github.io/syncopation.html) supplies the term syncopation. [The score tests](../../scenes/explainers/melody-rhythm/model.test.ts) check both tempos and the unshifted control.

## [Periodic groups](../three-ways/periodic-groups.mjs)

Why is there a hole between magnesium and aluminium? Put the eight cards of period 3 over the eighteen of period 4. Match the first two, then the last six. The ten unmatched places belong to the longer row’s d run. Nothing is missing from the shorter row.

- Cut the strips as Mg | Al and Zn | Ga. Align Al over Ga and Ar over Kr. A ruler from left to right shows why column 13 follows column 2.
- Put helium over beryllium by counting to two. Ask which shell has room left. Move helium over neon to show the second criterion, shell closure.
- **Lesson.** Explain the empty positions before introducing the filling rule. Check [NIST configurations](https://physics.nist.gov/PhysRefData/ASD/ionEnergy.html) separately from the [chosen table layout](../../scenes/explainers/periodic-groups/model.test.ts). Copper tests the difference between a prediction and an observed configuration.

## [Tailwind gamut](../three-ways/tailwind-gamut.mjs)

Two colours overflow an sRGB screen. Which asks for more extra chroma, and which stretches its allowance further? At shade 500 lime wins the first comparison and cyan the second. Swapping the display can remove the overflow without changing the stylesheet.

- Put a tick at the limit on each chroma ruler. Compare the lengths past the ticks. Stretch each ruler until its tick reaches 100%. The order can change while the ticks still separate colours that fit from those that overflow.
- Hatch the unavailable colour beside a mapped hex swatch. Repeat the calculation for Display P3. A swatch on the reader’s own screen cannot demonstrate an out-of-range colour.
- **Lesson.** Use actual limits for the selected shade and distinguish the mathematical fit from a mapping algorithm. Compare [CSS Color 4](https://www.w3.org/TR/css-color-4/#gamut-mapping) with [the recorded Color.js comparisons](../../scenes/explainers/tailwind-gamut/model.test.ts).
