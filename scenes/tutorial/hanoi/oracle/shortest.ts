import assert from 'node:assert/strict';

// Search by assigning a peg to each disk, smallest first. The leftmost
// occurrence of a peg is its top disk. No solver or transition code is shared.
export function shortest(n: number, viaB = false) {
  const paths = new Map<string, string[]>([['A'.repeat(n), []]]);
  for (const [board, path] of paths) {
    for (const from of 'ABC') for (const to of 'ABC') {
      const disk = board.indexOf(from), top = board.indexOf(to);
      if (disk < 0 || (top >= 0 && top <= disk)) continue;
      // With the detour required, the largest disk may advance only A→B→C.
      if (viaB && disk === n - 1 && from + to !== 'AB' && from + to !== 'BC') continue;
      const next = board.slice(0, disk) + to + board.slice(disk + 1);
      if (!paths.has(next)) paths.set(next, [...path, `${from}→${to}`]);
    }
  }
  assert.equal(paths.size, 3 ** n);
  return paths.get('C'.repeat(n))!;
}
