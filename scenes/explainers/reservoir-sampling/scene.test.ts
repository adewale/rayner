import test from 'node:test';
import assert from 'node:assert/strict';
import { Rectangle, Text } from '../../../src/index.ts';
import { loadProject } from '../../../explain/testing.ts';
import { drawContext } from '../../../explain/drawing.ts';
import { odds, possibilities } from './picture.ts';
import { rounds, tossInstead } from './model.ts';
import Reservoir from './scene.ts';

test('the outlined cell and recorder agree on both tapes, including slot order', async () => {
  const { scenarios } = await loadProject(Reservoir, import.meta.dirname);
  assert.equal(scenarios.length, 2);
  for (const { Scene, values, trace } of scenarios) {
    const main = trace.steps.filter(s => s.meta.kind !== 'detail');
    const objection = main.find(s => s.step === 'tickets')!;
    assert.equal(objection.meta.title, values.tape === 'first' ? 'But Bob can’t win now.' : 'But Alice can’t win now.');
    assert.ok(objection.meta.caption?.includes(values.tape === 'first' ? 'row marked A' : 'row marked B'));
    assert.equal(main.at(-1)!.step, 'rule');
    assert.match(main.at(-1)!.meta.caption!, /After N calls, each caller has a 1\/N chance of being picked\.$/);
    const saved: string[] = [];
    await new Scene({ skipUntil: Infinity, async frame() {}, async stepEnd(s, step) {
      const letters = (key: string) => s.find(key)!.family().filter(m => m instanceof Text).map(m => m.text).join('');
      const read = (row: string, column: string) => letters('value:' + JSON.stringify([row, column]));
      if (step.name === 'replay') {
        for (const rule of ['coin','tickets']) {
          assert.equal(letters(rule + '-count'), rule === 'coin' ? 'C wins 6 of 12' : 'C wins 4 of 12');
          const frame = s.find(rule + '-change')!.box()!;
          for (const [r, earlier] of ['B','A'].entries()) {
            assert.equal(letters('prior-' + r), earlier);
            for (let i = 0; i < 6; i++) {
              const key = `${rule}-${r}-${i}`;
              assert.equal(letters(key), i < (rule === 'coin' ? 3 : 2) ? 'C' : earlier);
              assert.equal(letters(`${rule}-die-${i}`), String(i + 1));
              const [x,y] = s.find(key)!.center();
              assert.equal(x > frame[0] && x < frame[2] && y > frame[1] && y < frame[3], i === 2);
            }
          }
        }
        return;
      }
      if (step.name === 'compare') {
        assert.equal(s.find('chosen'), undefined);
        assert.deepEqual(['Coin','Tickets'].map(c => ['A','B','C'].map(r => read(r,c))),
          [['1 of 4','1 of 4','2 of 4'], ['2 of 6','2 of 6','2 of 6']]);
        assert.equal(read('Saved', 'Coin'), 'C');
        assert.equal(read('Saved', 'Tickets'), values.tape === 'first' ? 'A' : 'C');
        return;
      }
      if (step.name === 'together') {
        assert.deepEqual(['AB or CD','Reservoir'].map(c =>
          ['Includes A','A with B','A with C','A with D'].map(r => read(r,c))),
          [['6','6','0','0'], ['6','2','2','2']]);
        return;
      }
      if (step.name === 'rule') {
        assert.equal(letters('before'), 'Earlier pick1/31/(N − 1)');
        assert.equal(letters('keep'), 'Keep it3/4(N − 1)/N');
        assert.equal(letters('after'), 'Each chance1/41/N');
        return;
      }
      if (step.name === 'phone' || step.name === 'midnight') {
        const first = step.name === 'phone';
        assert.equal(letters('count'), first ? '1 request' : '4 requests');
        assert.equal(letters('clock'), first ? '23:55' : '00:00');
        assert.equal(letters('song'), 'Song ' + letters('recording'));
        if (first) saved.push(letters('recording'));
        else assert.equal(letters('recording'), saved.at(-1), 'midnight makes no new draw');
        return;
      }
      if (['two','coin','third','draw','fourth'].includes(step.name)) {
        const count = step.name === 'two' ? 2 : step.name === 'fourth' ? 4 : 3;
        assert.equal(letters('count'), count + ' requests');
        assert.equal(letters('After-A'), 'A 1/' + (step.name === 'coin' ? 4 : count));
        if (step.name === 'draw') {
          assert.equal(letters('Decision-Keep-action'), 'Keep');
          assert.equal(letters('Decision-Keep'), '2 or 3');
          assert.equal(letters('Decision-Swap-action'), 'Swap');
          assert.equal(letters('Decision-Swap'), '1');
          assert.equal(letters('recording'), saved.at(-1));
        } else saved.push(letters('recording'));
        return;
      }
      const [x, y] = s.find('chosen')!.center();
      const selected: string[] = [], cells: string[] = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
        const key = 'outcome-' + i + '-' + j, cell = s.find(key);
        if (cell) cells.push(letters(key));
        if (cell && Math.hypot(cell.center()[0] - x, cell.center()[1] - y) < 1e-5) selected.push(letters(key));
      }
      if (step.name === 'flips') assert.deepEqual(cells, ['C','B','C','A']);
      if (step.name === 'tickets') assert.deepEqual(cells, ['C','B','B','C','A','A']);
      if (step.name === 'pairs') assert.deepEqual(cells.map(x => [...x].sort().join('')).sort(),
        ['AB','AB','AC','AC','AD','AD','BC','BC','BD','BD','CD','CD']);
      if (step.name === 'pairs') saved.push(letters('recording'));
      else assert.equal(letters('recording'), saved[step.name === 'flips' ? 2 : 3]);
      assert.deepEqual(selected, [letters('recording')]);
    } }).run();
    assert.deepEqual(saved, values.tape === 'first' ? ['A','A','C','A','D','DC'] : ['A','B','C','C','C','CB']);
  }
});

test('the picture alone distinguishes two rules even when both choose C', () => {
  const draws = [0, 0.1, 0.16];
  const fair = rounds(1, draws, 3)[2]!;
  const observed = [tossInstead(fair, draws[2]!), fair].map(state => {
    const parts = possibilities.draw(state, drawContext());
    const cells = Object.entries(parts).filter(([name]) => name.startsWith('outcome-'));
    const letters = cells.flatMap(([, cell]) => cell.family().filter(m => m instanceof Text).map(m => m.text));
    return letters.sort().join('');
  });
  assert.deepEqual(observed, ['ABCC', 'AABBCC']);
});

test('the area for Keep splits between A and B and ends exactly where C begins', () => {
  const draws = [0, 0.1, 0.16];
  const third = rounds(1, draws, 3)[2]!;
  for (const [state, share] of [[tossInstead(third, draws[2]!), 1/2], [third, 1/3]] as const) {
    const parts = odds.draw(state, drawContext(), { tickets: false });
    function block(id: string) {
      const rect = parts[id + '-bar'];
      assert.ok(rect instanceof Rectangle);
      return rect;
    }
    const a = block('After-A'), b = block('After-B'), c = block('After-C');
    const keep = block('Decision-Keep'), swap = block('Decision-Swap');
    const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-5, x + ' vs ' + y);
    close(keep.box()![0], a.box()![0]);
    close(keep.box()![2], b.box()![2]);
    close(a.width(), b.width());
    close(swap.width(), c.width());
    close(swap.center()[0], c.center()[0]);
    // Adjacent rectangles have a fixed gutter. Count half on either side.
    const gutter = b.box()![0] - a.box()![2];
    close((c.width() + gutter) / (c.box()![2] - a.box()![0] + gutter), share);
  }
});
