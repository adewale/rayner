// Seconds relative to the preceding, on-time bus at each stop. Riders join
// at 15, 30, ... and board the first bus to arrive at or after that time.
// The queue closes on arrival. The preceding bus boards its usual 20.
export const scheduled = 300;
export function route(seconds: number, delay = 60) {
  if (![1, 2, 3].includes(seconds) || !Number.isInteger(delay) || delay < 0 || delay > 60)
    throw new RangeError('Use 1–3 seconds per rider and 0–60 whole seconds of delay');
  let a = scheduled + delay, b = 2 * scheduled;
  return Array.from({ length: 6 }, (_, i) => {
    const first = Math.floor(a / 15), second = Math.floor(b / 15) - first;
    const stop = { stop: i + 1, ahead: a, behind: b - a, first, second,
      dwellA: first * seconds, dwellB: second * seconds };
    // Identical road time cancels. Stop at the sixth arrival, before the
    // following bus might need to wait for the berth.
    if (i < 5) {
      a += stop.dwellA - 20 * seconds;
      b += stop.dwellB - 20 * seconds;
    }
    return stop;
  });
}
export type Stop = ReturnType<typeof route>[number];
