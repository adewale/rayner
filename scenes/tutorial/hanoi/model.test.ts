import { exploreModel } from '../../../explain/testing.ts';
import test from 'node:test';
import { isRefusal } from '../../../explain/index.ts';
import assert from 'node:assert/strict';
import { MOVES, next, solve, start } from './model.ts';

/** Every arrangement reachable from the start, and the fewest moves to the finished tower on C. */
function search(n: number) {
  const routes = exploreModel({ start: start(n), events: MOVES, next, limit: 3 ** n });
  const goal = routes.find(r => r.state.pegs[2]!.length === n);
  return { arrangements: routes.length, fewest: goal?.path.length };
}

test('the shortest routes take 3, 7, 15, 31 and 63 moves for two through six disks', () => {
  assert.deepEqual(search(2), { arrangements: 9, fewest: 3 });
  assert.deepEqual(search(3), { arrangements: 27, fewest: 7 });
  assert.deepEqual(search(4), { arrangements: 81, fewest: 15 });
  assert.deepEqual(search(5), { arrangements: 243, fewest: 31 });
  assert.deepEqual(search(6), { arrangements: 729, fewest: 63 });
});

test('disk 1 moves first to C when the number of disks is odd, and to B when it is even', () => {
  assert.deepEqual([2, 3, 4, 5, 6].map((n) => solve(n)[0]), ['A→B', 'A→C', 'A→B', 'A→C', 'A→B']);
});

test('solve() keeps the rules, finishes on C, and takes the fewest moves', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    let tower = start(n);
    for (const m of solve(n)) {
      const after = next(tower, m);
      assert.ok(!isRefusal(after), `${n} disks: ${m} is refused`);
      tower = after;
    }
    assert.deepEqual(tower.pegs, [[], [], start(n).pegs[0]]);
    assert.equal(solve(n).length, search(n).fewest);
  }
});

test('a disk on a smaller disk, or a move from an empty peg, is refused with the rule', () => {
  const onSmaller = next({ pegs: [[2], [1], []] }, 'A→B'), fromEmpty = next({ pegs: [[], [1], []] }, 'A→C');
  assert.ok(isRefusal(onSmaller) && onSmaller.reason === 'disk 2 cannot sit on the smaller disk 1');
  assert.ok(isRefusal(fromEmpty) && fromEmpty.reason === 'peg A is empty');
});

test('when the largest disk moves, the smaller tower waits intact on the spare peg', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    for (const [target, spare] of [['C', 'B'], ['B', 'C']] as const) {
      const moves = solve(n, 'A', target, spare);
      let state = start(n);
      const half = 2 ** (n - 1) - 1;
      for (const move of moves.slice(0, half)) {
        const after = next(state, move);
        assert.ok(!isRefusal(after));
        state = after;
      }
      assert.deepEqual(state.pegs[0], [n]);
      assert.deepEqual(state.pegs['ABC'.indexOf(spare)], start(n - 1).pegs[0]);
      assert.deepEqual(state.pegs['ABC'.indexOf(target)], []);
      assert.equal(moves[half], `A→${target}`);
    }
  }
});
