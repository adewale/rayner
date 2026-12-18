export const input = [10, 9, 1];

export function ordered(values: readonly number[], numeric: boolean) {
  const key = (n: number) => numeric ? n : String(n);
  const result: number[] = [];
  for (const value of values) {
    const at = result.findIndex(other => key(value) < key(other));
    result.splice(at < 0 ? result.length : at, 0, value);
  }
  return { keys: values.map(key), result };
}
