/** Keep one evidence link for the phrases supported by the same test, in reading order. */
export function checkedBy(test: `${string}.test.ts: ${string}`, ...phrases: [string, string, ...string[]]) {
  return phrases.map(says => ({ says, test }));
}
