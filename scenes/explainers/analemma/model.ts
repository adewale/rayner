// A fixed camera on the Greenwich meridian at 12:00 GMT. One model year
// runs from 1 January to the next. Angles outside the trig are in degrees.
export const TILT = 23.44;
export const ECCENTRICITY = 0.0167;
export const YEAR = 365;
const rad = Math.PI / 180;
export type Orbit = { tilt: number; eccentricity: number };
export const earth: Orbit = { tilt: TILT, eccentricity: ECCENTRICITY };
export const circle: Orbit = { ...earth, eccentricity: 0 };
export const upright: Orbit = { ...circle, tilt: 0 };

// Approximate solar longitude at perihelion, reached around 3 January.
// For a circle keep the orientation of the mean Sun as a common clock.
const perihelion = 283;
export function noon(day: number, { tilt, eccentricity: e }: Orbit = earth) {
  const mean = 2 * Math.PI * (day - 2) / YEAR;
  let u = mean;
  for (let i = 0; i < 4; i++) u -= (u - e * Math.sin(u) - mean) / (1 - e * Math.cos(u));
  const anomaly = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(u), Math.cos(u) - e);
  const longitude = anomaly + perihelion * rad;
  // The clock follows a fictitious Sun moving uniformly on the equator.
  // Project the actual direction onto that plane to read off solar time.
  const ra = Math.atan2(Math.sin(longitude) * Math.cos(tilt * rad), Math.cos(longitude));
  const difference = mean + perihelion * rad - ra;
  const hour = Math.atan2(Math.sin(difference), Math.cos(difference));
  const dec = Math.asin(Math.sin(tilt * rad) * Math.sin(longitude));
  // Pinhole camera pointing south at the celestial equator. West is right.
  return { day, minutes: 4 * hour / rad, declination: dec / rad,
    x: Math.tan(hour), y: Math.tan(dec) / Math.cos(hour) };
}
export type Observation = ReturnType<typeof noon>;
export function date(day: number) {
  const d = new Date(Date.UTC(2026, 0, 1 + Math.round(day)));
  return d.getUTCDate() + ' ' + 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getUTCMonth()];
}
export function sundial(minutes: number) {
  const m = 720 + Math.round(minutes);
  return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
}

// A strip of exposures. The cursor can move over a completed year as well
// as make a new exposure. Revisiting a day needs no record of playback.
export type State = Orbit & { day: number; through: number };
export function observations(s: Omit<State, 'day'>) {
  // Keep a fixed number of points for interpolation. The unexposed points
  // all occupy the tip, so calculate that position once.
  const tip = noon(s.through, s);
  return Array.from({ length: 74 }, (_, i) => i * 5 < s.through ? noon(i * 5, s) : tip);
}
