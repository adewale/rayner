import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Code, Text } from '../../../src/index.ts';
import { loadFonts, loadProject } from '../../../explain/testing.ts';
import CertificateRenewal from './scene.ts';

await loadFonts();

test('Certbot excerpts preserve logical highlights and both Go functions fit complete 12 px phone views for every certificate setting', async () => {
  const checked: Record<string, string>[] = [];
  const excerpts: string[] = [];
  const project = await loadProject(CertificateRenewal, import.meta.dirname, {
    atRest(scene, step, values) {
      const code = scene.familyMembers().filter((m): m is Code => m instanceof Code);
      if (['old-rule', 'margin', 'new-rule', 'ari'].includes(step.name)) {
        assert.equal(code.length, 2);
        const source: string[] = [], highlighted: number[] = [];
        for (const panel of code) {
          const bar = panel.parent!.children.find(c => c.key?.endsWith(':bar'))!;
          const box = bar.box()!;
          for (const row of panel.lines) {
            assert.ok(row.width() * 12 / row.textSize() <= 288, row.text);
            const y = row.anchorPoint()[1], lit = !!bar.style.opacity && box[1] <= y && y <= box[3];
            if (row.text.startsWith('↪ ')) {
              assert.equal(lit, highlighted.includes(source.length - 1), 'highlight the entire wrapped line');
              source[source.length - 1] += row.text.slice(2);
            } else {
              if (lit) highlighted.push(source.length);
              source.push(row.text);
            }
          }
        }
        if (step.name === 'ari') {
          if (values.lifetime === '160h') {
            const labels = scene.familyMembers().filter((m): m is Text => m instanceof Text).map(t => t.text);
            assert.ok(labels.includes('Window after issue'));
            assert.ok(labels.includes('hour 77.9 to hour 81.1'));
          }
          assert.equal(source[4], 'random_seconds = random.uniform(0, delta_seconds)');
          assert.equal(source[8], 'if renewal_time and now > renewal_time:');
          const settingFirst = values.rule === 'fixed30' && values.lifetime !== '90d';
          assert.deepEqual(highlighted, settingFirst ? [10, 11, 12] : [4, 5, 6, 7, 8, 9]);
        } else if (step.name === 'new-rule') {
          if (values.lifetime === '160h') {
            const marks = ['early', 'threshold', 'renew'].map(id => scene.find('poll:' + id)!);
            assert.deepEqual(marks.map(m => m.children[2]).map(m => m && 'text' in m && m.text), ['72 h', '79.025 h', '84 h']);
            assert.ok(marks[0]!.box()![2] < marks[1]!.box()![0] && marks[1]!.box()![2] < marks[2]!.box()![0]);
          }
          assert.equal(source[6], '    if lifetime.total_seconds() < 10 * 86400:');
          assert.deepEqual(highlighted, [6, 7, 8, 9]);
        } else {
          assert.equal(source[1], '# constants.py: RENEWER_DEFAULTS = {"renew_before_expiry": "30 days"}');
          assert.equal(source[3], 'interval = self.configuration.get("renew_before_expiry", default_interval)');
          assert.equal(source[7], 'if expiry < add_time_interval(now, interval):');
          assert.deepEqual(highlighted, step.name === 'margin' ? [7, 8] : [2, 3]);
        }
        excerpts.push(step.name);
      }
      if (step.name === 'other-rule') {
        const dates = scene.familyMembers().filter((m): m is Text => m instanceof Text && /^(Issue|Day [0-9]+)$/.test(m.text));
        assert.deepEqual(dates.map(t => t.text), values.lifetime === '160h'
          ? ['Issue', 'Day 7', 'Day 14'] : ['Issue', 'Day 90', 'Day 180', 'Day 270', 'Day 365']);
        const start = dates[0]!.center()[0], end = dates.at(-1)!.center()[0];
        for (const rule of ['fixed30', 'fraction']) {
          const strip = scene.find('strip:' + rule)!;
          const base = strip.children[0]!.box()!;
          assert.ok(Math.abs(start - base[0]) < 0.01 && Math.abs(end - base[2]) < 0.01);
        }
      }
      if (step.name !== 'replaces') return;
      const boxes = code.map(c => c.parent!.box()!);
      for (const [i, c] of code.entries()) {
        const size = Math.min(...c.lines.map(t => t.textSize())), b = boxes[i]!;
        assert.ok((b[2] - b[0]) * 12 / size <= 358, 'the whole source panel fits at 12 px');
        assert.ok((b[3] - b[1]) * 12 / size <= 358 * 9 / 16, 'the complete function fits the shortest phone stage');
        assert.ok(b[0] >= -8 && b[1] >= -4.5 && b[2] <= 8 && b[3] <= 4.5);
      }
      assert.equal(code.length, 2, 'both functions have their own complete reading region');
      assert.deepEqual(code.map(c => c.lines.length), [8, 5]);
      const source = code.flatMap(c => c.lines.map(t => t.text)).join('').replace(/\s/g, '');
      assert.ok(source.includes('returnreplaces,renewalInfo.SuggestedWindow.IsWithin(wfe.clk.Now()),nil'));
      assert.ok(source.includes('wfe.checkNewOrderLimits(ctx,acct.ID,idents,isRenewal)'));
      assert.ok(boxes[0]![2] < boxes[1]![0] - 0.5, 'separate the two source regions');
      checked.push(values);
    },
  });
  assert.deepEqual(excerpts, project.scenarios.flatMap(() => ['old-rule', 'margin', 'new-rule', 'ari']));
  assert.equal(checked.length, 8);
  assert.deepEqual(checked, project.scenarios.map(s => s.values));
});
