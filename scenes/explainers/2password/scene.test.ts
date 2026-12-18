import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Code, Rectangle } from '../../../src/index.ts';
import { loadProject } from '../../../explain/testing.ts';
import PasswordExplainer from './scene.ts';

test('both settings highlight only fetched titles and show the resolved key in the app', async () => {
  const checked: string[] = [];
  const { scenarios } = await loadProject(PasswordExplainer, import.meta.dirname, { atRest(scene, step, values) {
    if (step.name === 'run') {
      assert.ok(scene.familyMembers().some(m => 'text' in m && m.text === 'Launch only · later app output unmodeled'));
      const left = scene.find('op-env:code');
      assert.ok(left instanceof Code);
      assert.deepEqual(left.lines.map(line => line.text), ['PATH:', '  /usr/bin', 'API_KEY:', '  op://Personal/Cloud API/credential']);
      const panels = scene.familyMembers().filter(m => m.key === 'app-env:code');
      assert.equal(panels.length, 1);
      const [app] = panels;
      assert.ok(app instanceof Code);
      // The launch model independently checks the selected value. Require the picture to show it.
      const key = scene.state.childEnv?.API_KEY;
      assert.ok(key);
      assert.deepEqual(app.lines.map(line => line.text), ['PATH:', '  /usr/bin', 'API_KEY:', '  ' + key]);
      for (const [name, panel] of [['op-env', left], ['app-env', app]] as const) {
        const bar = scene.find(name + ':bar');
        assert.ok(bar instanceof Rectangle && bar.style.fillOpacity > 0);
        const [, bottom, , top] = bar.box()!;
        for (const [i, line] of panel.lines.entries()) {
          const [, lo, , hi] = line.box()!;
          if (i < 2) assert.ok(lo > top, name + ' also highlighted PATH');
          else assert.ok(bottom <= lo && hi <= top, name + ' missed the API key row');
        }
      }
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

test('rotation changes the app environment while the search reply and command remain identical', async () => {
  const { scenarios } = await loadProject(PasswordExplainer, import.meta.dirname);
  assert.equal(scenarios.length, 2);
  const runs = scenarios.map(({ trace }) => {
    const at = (step: string) => trace.steps.find(s => s.step === step)!;
    assert.equal(at('references').meta.predict?.answer, 'App only');
    assert.equal(at('match').meta.kind, 'detail');
    return at('run').after;
  });
  assert.ok(runs[0]!.found && runs[0]!.argv);
  assert.deepEqual(runs[0]!.found, runs[1]!.found);
  assert.deepEqual(runs[0]!.argv, runs[1]!.argv);
  assert.equal(runs[0]!.opEnv?.API_KEY, 'op://Personal/Cloud API/credential');
  assert.deepEqual(runs[0]!.opEnv, runs[1]!.opEnv);
  assert.notEqual(runs[0]!.childEnv?.API_KEY, runs[1]!.childEnv?.API_KEY);
});
