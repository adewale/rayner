import { setting, explain } from '../../../explain/index.ts';
import { birthdayStory, birthdayChance, pairCount } from './model.ts';
import { drawDays, drawEstimate, pairGrid, room } from './picture.ts';
import { grouped, listed, numberWord, percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

const pct2 = (p: number) => percent(p, { digits: 2 });

const roomSize = setting('people', 'People in the room', ['10', '23', '40'], '23');

export default explain({
  meta: {
    sources: ['https://pudding.cool/2018/04/birthday-paradox/', 'https://mathworld.wolfram.com/BirthdayProblem.html'],
    // Sentences that reach past the rooms on screen, and the tests that hold them; the rest speak of their own step's squares.
    claims: [
      {
        says: 'every day of a 365-day year the same chance',
        test: 'model.test.ts: birthday formulas match exhaustive small calendars',
      },
      {
        says: 'an even chance would take',
        test: 'scene.test.ts: the birthday story: thresholds, pairs',
      },
      ...checkedBy(
        'model.test.ts: birthday formulas match exhaustive small calendars',
        'how many cakes stay whole',
        'each new card must miss every earlier date',
      ),
      { says: 'Your own birthday: only', shown: true as const },
      { says: 'Every pair drawn', shown: true as const },
      { says: 'one square for every card before it', shown: true as const },
    ],
  },
  settings: [roomSize],
  style: 'github-light', headingSize: 0.6,
  narrative(say, options) {
    const m = birthdayStory(Number(options.people));
    const { people, chance, pairs, others, one, even, evenPairs, evenOthers, matchedPairs, dates, factors, noMatch, shortcut } = m;
    const alternatives = roomSize.options.filter(o => Number(o.value) !== people);
    const { first: days, ...sample } = m.sample;
    const shared = m.shared.map((d) => d.date);
    const doubling = m.growth.filter(r => r.people === 5 || r.people === 10);
    const [five, ten] = doubling;
    if (!five || !ten) throw new Error('The comparison needs both rooms');
    say('room', {
      title: 'Will you get to cut the cake?',
      line: `Imagine many rooms of ${people}. What fraction have a match?`,
      caption: `There’s one cake for a party of ${people}. You get to cut it if any two guests share a birthday. You go around the room asking, “Anyone born on the same day of the year as me?” A friend quietly starts writing everyone’s birthday on a card.\n\nHow often will you serve cake? Imagine drawing the birthdays independently, giving every day of a 365-day year the same chance.`,
      example: { people, sample: days, dates },
      // The model's exact chance, by band; the next step gives it.
      predict: { options: ['Under 20%', '20% to under 40%', '40% to under 60%', '60% or more'], answer: [0.2, 0.4, 0.6, Infinity].findIndex((top) => chance < top) },
      draw: (st, s) => room(s, st.sample, st.dates, [], `${st.people} people, ${st.people} random birthdays`),
    });
    say('chance', {
      title: shared.length
        ? `This room of ${people} already has ${numberWord(shared.length)} shared birthdays`
        : `No shared birthday in this room of ${people}`,
      line: `Is that typical for ${people} people? Try ${alternatives.at(-1)!.label} and compare the odds.`,
      caption: `${shared.length ? `Your friend finds ${listed(shared)} more than once. ` : `Your friend checks the whole pile and finds no repeated date. `}One party settles tonight’s question. To plan the next one, try ${grouped(sample.trials)} random rooms of the same size. In ${sample.matched} of them someone got to cut the cake. For this model the exact chance is ${percent(chance)}. Why might your own question give such a different impression?`,
      // `days` and `dates`: the room's cards, as the room step recorded them.
      example: { people, shared: m.shared, chance, sample, days, dates },
      draw: (st, s) => {
        const dates = st.shared.map((d) => d.date);
        return room(s, st.days, st.dates, st.shared.map((d) => d.day), `${dates.length ? `Shared: ${listed(dates)}` : 'No shared date'}. Chance: ${percent(st.chance)}`);
      },
      opening: ['birthday-people', 'birthday-footer'],
    });
    say('you', {
      title: `Your own birthday: only ${others} chances to match`,
      line: 'Predict: how many comparisons does the whole room make?',
      caption: `Keep your birthday fixed on card 1. Each of the other ${others} cards has 364 ways in 365 to miss it. Multiply ${others} copies of that fraction, then subtract the result from one. The chance that someone shares your birthday is only ${percent(one)}.\n\nSuppose two people both say no to you. They might still say yes to each other.`,
      example: { people, others, one, evenOthers },
      predict: { options: [others, people, pairs, people * people].map(String), answer: String(pairs) },
      draw: (st, s) =>
        pairGrid(s, { you: true, reserve: true, people: st.people, count: st.others, chance: st.one, matched: [], footer: `Your ${st.others} comparisons, one square each` }),
      opening: ['birthday-you-lines', 'birthday-comparisons', 'birthday-chance'],
    });
    say('pairs', {
      title: `Every pair drawn: ${people} people make ${pairs} pairs`,
      line: `Your column has ${others} squares. Matching you with an even chance would take ${evenOthers}.`,
      caption: `Your friend compares each card with ${others} others. That counts each pair twice, so divide ${people} × ${others} by two. Doubling the crowd from ${five.people} to ${ten.people} takes you from ${five.pairs} pairs to ${ten.pairs}.\n\nCan we just add the chances for all ${pairs} pairs? A room with two matching pairs still gets only one cake. To count each party just once, ask how many cakes stay whole.`,
      example: { people, pairs, others, chance, one, even, evenPairs, evenOthers, matchedPairs, sharedDates: shared, doubling },
      draw: (st, s) =>
        pairGrid(s, {
          you: false, reserve: true,
          people: st.people,
          count: st.pairs,
          chance: st.chance,
          matched: st.matchedPairs,
          footer: st.matchedPairs.length
            ? `One square per pair: ${st.pairs}. Red: ${listed(st.sharedDates)}`
            : `One square per pair: ${st.people} × ${st.people - 1} / 2 = ${st.pairs}`,
        }),
      opening: ['birthday-pair-lines', 'birthday-pairs', 'birthday-chance'],
    });
    say('exact', {
      title: `How often does the cake stay whole for ${people} people?`,
      line: `Card ${people} has ${365 - others} safe dates if the first ${others} are all different.`,
      caption: `For the cake to stay whole, each new card must miss every earlier date. The first card is safe. The second has 364 choices out of 365. If those two differ, the third has 363.\n\nMultiply 364/365 × 363/365 and keep going down to ${365 - others}/365. That leaves ${pct2(noMatch)} of cakes whole. You cut the other ${pct2(chance)}.\n\n${this.answer}.`,
      example: { people, factors, noMatch, chance, occupied: others, allowed: 365 - others },
      predict: {
        prompt: `How many pairs does person ${people + 1} add to the whole triangle?`,
        options: [1, others, people, people + 1].map(String),
        answer: String(pairCount(people + 1) - pairs),
      },
      draw: (st, s) => drawDays(s, st.people, st.occupied, st.allowed, st.noMatch),
    });
    say('arrival', {
      title: `Fresh room, no matches yet. Card ${people + 1} adds ${people} pairs`,
      line: `Pairs rise from ${pairs} to ${pairCount(people + 1)}. The chance rises from ${percent(chance)} to ${percent(birthdayChance(people + 1, 'any'))}.`,
      caption: `Card ${people + 1} adds one square for every card before it. ${matchedPairs.length ? `Our first party used only ${new Set(days).size} dates, but we’ve already cut that cake. ` : ''}Among parties with a whole cake, the first ${people} birthdays are all different. The newcomer must avoid ${people} dates.\n\nMultiply ${pct2(noMatch)} by ${365 - people}/365 to find the share still whole. Subtract from one. Now you cut the cake at ${percent(birthdayChance(people + 1, 'any'))} of parties.`,
      example: { people: people + 1, pairs: pairCount(people + 1), chance: birthdayChance(people + 1, 'any'), matchedPairs: [], free: 365 - people },
      draw: (st, s) => pairGrid(s, {
        you: false, newcomer: true, people: st.people, count: st.pairs, chance: st.chance,
        matched: st.matchedPairs, footer: `${people} dates blocked · ${st.free} free for card ${st.people}`,
      }),
      opening: ['birthday-pair-lines', 'birthday-pairs', 'birthday-chance'],
    });
    say('estimate', {
      kind: 'detail',
      title: `${pairs} pairs at 1 in 365 each: about ${percent(shortcut)}`,
      line: `Compare the shortcut with the exact ${pct2(chance)}. Which is lower?`,
      caption: `It’s tempting to multiply 364/365 once for each of the ${pairs} pairs, then subtract from one. That works for your own column of comparisons. Across the room it gives ${percent(shortcut)} instead of ${pct2(chance)}.\n\nIf card 1 matches 2 and 2 matches 3, the third comparison is settled before you make it. Independent birthdays can still give you linked answers. That’s why your friend counts the parties that keep their cake whole.`,
      example: { people, pairs, shortcut, chance, one },
      draw: (st, s) => drawEstimate(s, st.pairs, st.shortcut, st.chance),
    });
  },
});
