export const input = [10, 9, 1];

export const key = (n: number, numeric: boolean) => numeric ? n : String(n);

export function ordered(values: number[], numeric: boolean) {
  const result: number[] = [];
  for (const value of values) {
    const at = result.findIndex(other => key(value, numeric) < key(other, numeric));
    result.splice(at < 0 ? result.length : at, 0, value);
  }
  return result;
}
