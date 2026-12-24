# Your first explainer

Write a small explainer of your own from a blank folder: a rule as a function, a test that compares the function with a real system, three steps and one setting. It takes about half an hour. The example answers one question, was 1900 a leap year? Use it as written, or put your own question in its place as you go. `npx rayner init leap-year` writes the finished result, if you want to see it first.

You need Node 24 or later and Rayner installed in a project ([quick start](../README.md#quick-start)). In a checkout, write `npm run rayner --` wherever this guide writes `npx rayner`.

## 1. Start from a blank explainer

```sh
npx rayner init --blank leap-year --question "Was 1900 a leap year?"
npx rayner check leap-year
```

`init --blank` writes four files, each with `TODO:` where you have something to write. `check` lists what is left, in the order to do it:

<!-- check: blank leap-year -->
```text
rayner: This explainer still has placeholders, each marked TODO:. To do, in order:
1. script.md: fill in the intent header: write Reader, Answer and Leaves out in place of each TODO
2. script.md: write Checked against and Grounding: the real system model.test.ts compares the model with, and how (live, recorded, read or none, then the system and its version)
3. model.test.ts fails: the model agrees with the real system (TODO: replace this placeholder with the expected state from an independent source: a live reference implementation, published test vectors or a recorded run)
4. scene.ts: step "start" still says TODO in its title and caption: draw the model's state and say what the picture shows
```

Run `check` again whenever you want to know what is left.

## 2. Write the rule as a function

The model is the system you are explaining, written as ordinary functions. It draws nothing. Replace `leap-year/model.ts` with the rule:

<!-- leap-year/model.ts -->
```ts
// The Gregorian rule for leap years, as the three questions it asks of a year. It draws nothing
// and reads no clock, so model.test.ts can compare it with JavaScript's own calendar.

/** What the three questions say about `year`, and whether it is a leap year. */
export function leap(year: number) {
  const by4 = year % 4 === 0, by100 = year % 100 === 0, by400 = year % 400 === 0;
  return { year, by4, by100, by400, leap: by4 && (!by100 || by400) };
}
```

Return the facts a reader will want to see, not only the verdict. The steps below show `by4`, `by100` and `by400` one at a time.

## 3. Compare it with a real system

A model you wrote can be wrong in the same way you are. So the test asks something you did not write. Here that is JavaScript's own calendar: a year has a 29 February when `new Date` leaves that date in February. Replace `leap-year/model.test.ts`:

<!-- leap-year/model.test.ts -->
```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { leap } from './model.ts';

/** JavaScript's own calendar: a year has a 29 February when that date is still in February. */
const has29February = (year: number) => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;

test('the rule agrees with JavaScript’s calendar for every year from 1600 to 2400', () => {
  for (let year = 1600; year <= 2400; year++) assert.equal(leap(year).leap, has29February(year), String(year));
});

test('the shortcut, any year four divides, is wrong for six of those years, first in 1700', () => {
  const wrong: number[] = [];
  for (let year = 1600; year <= 2400; year++) if ((year % 4 === 0) !== has29February(year)) wrong.push(year);
  assert.deepEqual(wrong, [1700, 1800, 1900, 2100, 2200, 2300]);
});
```

Run it:

```sh
node --test leap-year/model.test.ts
```

Now see it catch a mistake. In `model.ts`, change the last line of the function so that it uses the shortcut most people remember:

```ts
  return { year, by4, by100, by400, leap: by4 };
```

Run the test again. The first test fails at 1700, the first century year that 400 does not divide. Put the line back. A test you have never seen fail has not told you much.

The second test records where the shortcut goes wrong. That list is what the explainer is about.

## 4. Say what you checked

`script.md` holds the intent: who the reader is, the one sentence they should remember, and what the model was compared with. Rayner prints the last of these on the page, so readers can see how far to trust it. Replace `leap-year/script.md`:

<!-- leap-year/script.md -->
```md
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
```

`Grounding` starts with one of four words. `live` means the test runs the real system, as this one runs `Date`. `recorded` means it compares with saved results, `read` means the model follows a specification the test does not run, and `none` means nothing outside your own code. [Choosing the oracle](WRITING.md#4-choose-the-oracle) says how to pick.

## 5. Tell the story in steps

`scene.ts` is the story. Each `say` is one step: a name for links, a title, a caption and the values the reader needs. Give a step an `example` and Rayner draws its rows as a card and describes them in words. Replace `leap-year/scene.ts`:

<!-- leap-year/scene.ts -->
```ts
import { explain, setting } from 'rayner/explain';
import { leap } from './model.ts';

const yes = (flag: boolean) => (flag ? 'yes' : 'no');

export default explain({
  meta: { sources: ['https://en.wikipedia.org/wiki/Leap_year#Gregorian_calendar'] },
  settings: [setting('year', 'Year', ['1900', '2000', '2024', '2023'])],
  narrative(say, options) {
    const { year, by4, by100, by400, leap: isLeap } = leap(Number(options.year));
    const days = isLeap ? '29 days' : '28 days';

    say('four', {
      title: `Does February ${year} have a 29th?`,
      caption: `You need to know how long February ${year} is. The rule most people remember asks one question: does four divide the year? For ${year} the answer is ${yes(by4)}.\n\nIs one question enough?`,
      predict: { options: ['29 days', '28 days'], answer: days },
      example: { Year: year, 'Four divides it': yes(by4) },
    });

    say('century', {
      title: 'The calendar asks two more questions',
      caption: `Does 100 divide the year? If it does, does 400? For ${year}: ${by100 ? (by400 ? '100 divides it, and so does 400' : '100 divides it, and 400 does not') : '100 does not divide it, so the last question never comes up'}.`,
      example: { Year: year, 'Four divides it': yes(by4), '100 divides it': yes(by100), '400 divides it': yes(by400) },
    });

    say('answer', {
      title: `February ${year} has ${days}`,
      caption: `${this.answer}. ${by100 ? `${year} is a century year, and 400 ${by400 ? 'divides it, so it keeps its extra day' : 'does not divide it, so it loses its extra day'}.` : by4 ? `${year} is not a century year, and four divides it, so it has its extra day.` : `Four does not divide ${year}, so it never had an extra day.`}\n\nSwitch Year to compare 1900 with 2000.`,
      example: { Year: year, 'Four divides it': yes(by4), '100 divides it': yes(by100), '400 divides it': yes(by400), 'February has': days },
    });
  },
});
```

Four things to notice:

- **Every number comes from the model.** The captions read `by4`, `by100` and `by400`. Nothing is typed by hand, so the words cannot disagree with the rule.
- **The first step asks before it tells.** `predict` offers the reader two answers and marks the right one, which the model supplies.
- **`this.answer` is the Answer line of `script.md`.** The step that reveals the answer should say it.
- **`setting` gives the reader another case.** Each option is a scenario: Rayner runs the whole story for 1900, 2000, 2024 and 2023, and checks all four.

## 6. Check it, then look at it

```sh
npx rayner check leap-year
npx rayner contact-sheet leap-year
npx rayner preview leap-year --watch
```

`check` type-checks the scene, runs the model's tests and checks every step of every scenario. It should end with `Check passed` and `0 problems`. It cannot read your captions for you: a false sentence beside a correct picture passes. So look at the contact sheet, which shows every step as one image, and read each caption against its rows. `preview --watch` serves the page and reloads it as you edit.

Change something and watch the checks respond:

- Add `'2100'` to the setting's years. The story for 2100 appears, with its own answer.
- Type a year into a caption in place of `${year}`. Switch the year in the preview and the caption is wrong for three of the four. That is why the numbers come from the model.

## 7. Publish it

```sh
npx rayner review leap-year --out public/leap-year.html
```

`review` runs `check`, builds the page and opens every step in Chromium at phone and desktop widths ([finding Chromium](REFERENCE.md#finding-chromium)). `public/leap-year.html` is the whole explainer in one file. Open it from disk, or [embed it](PUBLISHING.md#embed-a-page) in a page of your own.

## Next

- **A picture of your own.** [Writing your own explainer](WRITING.md) builds a second explainer from a blank folder, one decision at a time, this time with a drawn picture and motion.
- **A diagram.** `npx rayner init --diagram breaker` writes an explainer whose picture is a Mermaid state diagram ([diagrams in a step](REFERENCE.md#a-diagram-in-a-step)).
- **Rules and events.** `npx rayner init --machine door` writes a model that accepts or refuses events ([machines](MACHINES.md)).
- **With a coding agent.** Give it the [authoring Skill](../skills/rayner-explainers/SKILL.md) and ask for an explainer by its question.
