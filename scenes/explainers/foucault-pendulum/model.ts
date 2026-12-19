// Small-amplitude Foucault model in the room, viewed from above. A positive
// bearing is clockwise from the top chalk mark. Ignore second-order terms
// in Earth's spin. Sidereal day rounded to the nearest second.
export const day = 86164;
export const period = 10;
export function reading(latitude: number, seconds: number) {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(seconds) || seconds < 0 || seconds > day)
    throw new RangeError('Use latitude −90° to 90° and a time within one sidereal day');
  const fraction = Math.sin(latitude * Math.PI / 180);
  const spin = seconds * 360 / day;
  return { latitude, seconds, fraction, spin, bearing: spin * fraction || 0,
    distance: Math.cos(2 * Math.PI * (seconds % period) / period) };
}
export type Reading = ReturnType<typeof reading>;
