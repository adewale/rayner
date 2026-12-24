// The Gregorian rule for leap years, as the three questions it asks of a year. It draws nothing
// and reads no clock, so model.test.ts can compare it with JavaScript's own calendar.

/** What the three questions say about `year`, and whether it is a leap year. */
export function leap(year: number) {
  const by4 = year % 4 === 0, by100 = year % 100 === 0, by400 = year % 400 === 0;
  return { year, by4, by100, by400, leap: by4 && (!by100 || by400) };
}
