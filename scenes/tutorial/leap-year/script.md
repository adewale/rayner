# Was 1900 a leap year?

- **Reader:** A developer who checks for a leap year with `year % 4 === 0`.
- **Answer:** A century year is a leap year only when 400 divides it
- **Changed condition:** Switch the year to 2000, a century year that 400 divides, or to 2024 and 2023.
- **Reader's own work:** Predict how long February is before the century questions appear. Then switch the year and compare.
- **Checked against:** JavaScript’s own calendar. `model.test.ts` asks `Date` whether 29 February exists in every year from 1600 to 2400.
- **Grounding:** live: JavaScript’s Date in the Node that runs the tests (Node 24 when written)
- **Leaves out:** Years before a country adopted the Gregorian calendar, and leap seconds.

## Check yourself

1. Is 2100 a leap year?
   No. Four divides it and so does 100, but 400 does not.
2. A program tests `year % 4 === 0`. In which year after 2024 does it first give the wrong answer?
   In 2100. Every year from 2025 to 2099 that four divides is a leap year.
