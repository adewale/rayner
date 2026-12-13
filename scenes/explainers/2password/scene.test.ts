import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Code, Rectangle } from '../../../src/index.ts';
import { loadProject } from '../../../explain/testing.ts';
import PasswordExplainer from './scene.ts';

test('both settings highlight only fetched titles and show the resolved key in the app', async () => {
  const checked: string[] = [];
  const { scenarios } = await loadProject(PasswordExplainer, import.meta.dirname, { atRest(scene, step, values) {
    if (step.name === 'run') {
      const panels = scene.familyMembers().filter(m => m.key === 'app-env:code');
      assert.equal(panels.length, 1);
      const [app] = panels;
      assert.ok(app instanceof Code);
      // The launch model independently checks the selected value. Require the picture to show it.
      const key = scene.state.childEnv?.API_KEY;
      assert.ok(key);
      assert.deepEqual(app.lines.map(line => line.text), ['PATH:', '  /usr/bin', 'API_KEY:', '  ' + key]);
    } else if (step.name === 'match') {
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
    } else return;
    checked.push(values.credential + ':' + step.name);
  } });
  assert.equal(scenarios.length, 2);
  assert.deepEqual(checked.sort(), scenarios.flatMap(({ values }) =>
    [values.credential + ':match', values.credential + ':run']).sort());
});
