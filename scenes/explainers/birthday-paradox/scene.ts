import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage, answerOf } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { birthdayStory, birthdayChance, pairCount } from './model.ts';
import { drawDays, drawEstimate, pairGrid, room } from './picture.ts';
import { grouped, listed, numberWord, percent } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';

const pct2 = (p: number) => percent(p, { digits: 2 });

export default class BirthdayParadox extends Scene {
  static meta = {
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
        'what would it take for nobody to match',
        'ask each to miss every date taken so far',
      ),
      { says: 'Your own birthday: only', shown: true as const },
      { says: 'Every pair drawn', shown: true as const },
      { says: 'one square for every card before it', shown: true as const },
    ],
  } satisfies ExplainerMeta;
  static settings = [setting('people', 'People in the room', ['10', '23', '40'], '23')] as const;
  override async construct() {
    const m = birthdayStory(Number(settingsOf(this, BirthdayParadox).people));
    const { people, chance, pairs, others, one, even, evenPairs, evenOthers, matchedPairs, dates, factors, noMatch, shortcut } = m;
    const alternatives = BirthdayParadox.settings[0].options.filter(o => Number(o.value) !== people);
    const { first: days, ...sample } = m.sample;
    const shared = m.shared.map((d) => d.date);
    const doubling = m.growth.filter(r => r.people === 5 || r.people === 10);
    const [five, ten] = doubling;
    if (!five || !ten) throw new Error('The comparison needs both rooms');
    await stage(this, { style: 'github-light', headingSize: 0.6 }).steps([
      {
        id: 'room',
        title: 'Do two of these people share a birthday?',
        line: `Imagine many rooms of ${people}. What fraction have a match?`,
        caption: `Each card is a person. The dates show one draw. Predict how often any two cards would match if you dealt fresh birthdays. Assume independent birthdays and give every day of a 365-day year the same chance. Leave out 29 February.`,
        state: { people, sample: days, dates },
        // The model's exact chance, by band; the next step gives it.
        predict: { options: ['Under 20%', '20% to under 40%', '40% to under 60%', '60% or more'], answer: [0.2, 0.4, 0.6, Infinity].findIndex((top) => chance < top) },
        draw: (st, s) => room(s, st.sample, st.dates, [], `${st.people} people, ${st.people} random birthdays`),
      },
      {
        id: 'chance',
        title: shared.length
          ? `This room of ${people} already has ${numberWord(shared.length)} shared birthdays`
          : `No shared birthday in this room of ${people}`,
        line: `Is that typical for ${people} people? Try ${alternatives.at(-1)!.label} and compare the odds.`,
        caption: `${
          shared.length
            ? m.shared.every((d) => d.people === m.shared[0]!.people)
              ? `The outlined cards repeat ${listed(shared)}, each on ${numberWord(m.shared[0]!.people)} cards. `
              : `The outlined cards repeat dates: ${listed(m.shared.map((d) => `${d.date} is on ${numberWord(d.people)} cards`))}. `
            : ''
        }${chance < 0.4 ? `Most rooms of ${people} have no match` : chance < 0.6 ? `About half of all rooms of ${people} have a match` : `Most rooms of ${people} have a match`}: of ${grouped(sample.trials)} random rooms, ${sample.matched} had a shared birthday, and the exact chance is ${percent(chance)}. How much of that chance comes from your own birthday?`,
        // `days` and `dates`: the room's cards, as the room step recorded them.
        state: { people, shared: m.shared, chance, sample, days, dates },
        draw: (st, s) => {
          const dates = st.shared.map((d) => d.date);
          return room(s, st.days, st.dates, st.shared.map((d) => d.day), `${dates.length ? `Shared: ${listed(dates)}` : 'No shared date'}. Chance: ${percent(st.chance)}`);
        },
        opening: ['birthday-people', 'birthday-footer'],
      },
      {
        id: 'you',
        title: `Your own birthday: only ${others} chances to match`,
        line: 'Predict: how many comparisons does the whole room make?',
        caption: `You’re the first card. Cover every pair that leaves you out. The column now has just ${others} comparisons. The chance that someone shares your birthday is only ${percent(one)}. Across the whole room, the chance of at least one match was ${percent(chance)}. Count the faint squares too. How many pairs does that make in all?`,
        state: { people, others, one, evenOthers },
        predict: { options: [others, people, pairs, people * people].map(String), answer: String(pairs) },
        draw: (st, s) =>
          pairGrid(s, { you: true, reserve: true, people: st.people, count: st.others, chance: st.one, matched: [], footer: `Your ${st.others} comparisons, one square each` }),
        opening: ['birthday-you-lines', 'birthday-comparisons', 'birthday-chance'],
      },
      {
        id: 'pairs',
        title: `Every pair drawn: ${people} people make ${pairs} pairs`,
        line: `Your column has ${others} squares. Matching you with an even chance would take ${evenOthers}.`,
        caption: `${answerOf(this)}. Each square links two cards. ${people} × ${others} counts each pair twice, so halve it. Doubling from ${five.people} to ${ten.people} people turns ${five.pairs} pairs into ${ten.pairs}. ${
          matchedPairs.length
            ? `Red squares mark matches on ${listed(shared)}.`
            : `No dates match here.`
        } Sketch the next row. How many squares touch your column?`,
        predict: {
          prompt: `How many pairs does person ${people + 1} add to the whole triangle?`,
          options: [1, others, people, people + 1].map(String),
          answer: String(pairCount(people + 1) - pairs),
        },
        state: { people, pairs, others, chance, one, even, evenPairs, evenOthers, matchedPairs, sharedDates: shared, doubling },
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
      },
      {
        id: 'arrival',
        title: `One extra card adds ${people} pairs`,
        line: `Pairs rise from ${pairs} to ${pairCount(people + 1)}. The chance rises from ${percent(chance)} to ${percent(birthdayChance(people + 1, 'any'))}.`,
        caption: `The dark row gives the newcomer one square for every card before it. Only the first pairs them with you. The new birthday is unknown, so only earlier matches are marked. If all earlier dates differ, the newcomer can miss them on ${365 - people} days out of 365. A repeated date leaves more days free, but that room already has a match. Which rooms can still finish without one?`,
        state: { people: people + 1, pairs: pairCount(people + 1), chance: birthdayChance(people + 1, 'any'), matchedPairs },
        draw: (st, s) => pairGrid(s, {
          you: false, newcomer: true, people: st.people, count: st.pairs, chance: st.chance,
          matched: st.matchedPairs, footer: `${pairs} old pairs + ${people} new pairs = ${st.pairs}`,
        }),
        opening: ['birthday-pair-lines', 'birthday-pairs', 'birthday-chance'],
      },
      {
        id: 'exact',
        kind: 'detail',
        title: `Counting exactly: person ${people} must miss ${others} dates already taken`,
        line: `If we treat all ${pairs} pairs as independent, will we get the exact answer?`,
        caption: `Back in the room of ${people}, what would it take for nobody to match? Add people one at a time and ask each to miss every date taken so far. Provided earlier people have all missed, each new arrival has one fewer free date. Multiply those chances to get ${pct2(noMatch)} for no match, then subtract from 1: ${pct2(chance)} for a match. The picture shows the free dates facing person ${people}.`,
        state: { people, factors, noMatch, chance, occupied: others, allowed: 365 - others },
        predict: { options: ['Yes, the same', 'Close, but not the same'], answer: Math.abs(shortcut - chance) < 1e-12 ? 0 : 1 },
        draw: (st, s) => drawDays(s, st.people, st.occupied, st.allowed),
      },
      {
        id: 'estimate',
        kind: 'detail',
        title: `${pairs} pairs at 1 in 365 each: about ${percent(shortcut)}`,
        line: `Compare the shortcut with the exact ${pct2(chance)}. Which is lower?`,
        caption: `Treating the ${pairs} pairs as independent gives the nearby shortcut shown. It is the chance you would have of sharing your own birthday with one of ${pairs} other people. The room’s pairs are not jointly independent: if Ann matches Ben and Ben matches Cal, Ann must match Cal. The person-by-person calculation avoids that dependence. Comparisons with your one birthday do involve independent arrivals, so multiplying their miss chances gives the exact ${percent(one)} for a match with you.`,
        state: { people, pairs, shortcut, chance, one },
        draw: (st, s) => drawEstimate(s, st.pairs, st.shortcut, st.chance),
      },
    ]);
  }
}
