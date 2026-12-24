import { explain, setting } from '../../../explain/index.ts';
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
