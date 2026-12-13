import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Code, Rectangle } from '../../../src/index.ts';
import { loadProject } from '../../../explain/testing.ts';
import PasswordExplainer from './scene.ts';

test('the search result highlights only the two fetched titles in both key settings', async () => {
  const { scenarios } = await loadProject(PasswordExplainer, import.meta.dirname);
  assert.equal(scenarios.length, 2);
  for (const { Scene } of scenarios) {
    let checked = 0;
    await new Scene({
      skipUntil: Infinity,
      async frame() {},
      async stepEnd(scene, step) {
        if (step.name !== 'match') return;
        const code = scene.find('listing:code'), bar = scene.find('listing:bar');
        assert.ok(code instanceof Code);
        assert.ok(bar instanceof Rectangle);
        assert.ok(bar.style.opacity > 0 && bar.style.fillOpacity > 0);
        const [left, bottom, right, top] = bar.box()!;
        assert.equal(code.lines.length, 4);
        for (const title of ['Cloud API', 'Cloud Login', 'Database']) {
          const row = code.lines.find(line => line.text.startsWith(title))!;
          const [x0, y0, x1, y1] = row.box()!;
          if (title === 'Cloud Login') assert.ok(y1 < bottom || y0 > top, 'unfetched Cloud Login is inside the focus bar');
          else assert.ok(left <= x0 && x1 <= right && bottom <= y0 && y1 <= top, title);
        }
        checked++;
      },
    }).run();
    assert.equal(checked, 1);
  }
});
