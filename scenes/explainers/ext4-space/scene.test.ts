import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagramOf, loadProject, loadSnapshots } from '../../../explain/testing.ts';
import type { DiagramSnapshot } from '../../../explain/drawing.ts';
import type { View } from '../../../explain/testing.ts';
import Ext4Space from './scene.ts';
import { DEFAULT_RESERVE, SIZES, TiB, percent, space } from './model.ts';
import { Text } from '../../../src/index.ts';

const store = await loadSnapshots('scenes/explainers/ext4-space');

test('the metadata strip expands the exact occupied fraction and reports both denominators', async () => {
  let checked = 0;
  await loadProject(Ext4Space, import.meta.dirname, {
    atRest(scene, step) {
      const index = ['inodes', 'journal', 'other'].indexOf(step.name);
      if (index < 0) {
        assert.ok(!scene.find('metadata-scale'));
        return;
      }
      const { layout } = space(SIZES[scene.state.disk.size].bytes, DEFAULT_RESERVE);
      const occupied = scene.find('disk:metadata')!, free = scene.find('disk:free')!;
      const width = occupied.width() + free.width();
      // The rendered shapes store their coordinates as 32-bit floats.
      assert.ok(Math.abs(occupied.width() / width - layout.metadata / layout.blocks) < 1e-6);
      assert.ok(Math.abs(scene.find('disk:expansion')!.width() - width) < 1e-6);
      const names = ['Inode tables', 'Journal', 'Other metadata'];
      assert.equal(scene.shown.component, names[index]);
      for (const [i, value] of [layout.inodeTables, layout.journal, layout.other].entries()) {
        const key = `metadata:${names[i]}`;
        assert.ok(Math.abs(scene.find(key)!.width() / width - value / layout.metadata) < 1e-6);
        const cells = scene.find(key + ':row')!.family().filter((m): m is Text => m instanceof Text);
        assert.deepEqual(cells.slice(1).map(m => m.text), [percent(value, layout.metadata), percent(value, layout.blocks)]);
        for (let j = 1; j < cells.length; j++)
          assert.ok(cells[j]!.box()![0] - cells[j - 1]!.box()![2] > 0.14, `${key} needs space between its columns`);
      }
      checked++;
    },
  });
  assert.equal(checked, 27);
});

test('the opening counts both reserves and the animated pie follows its recorded source in every scenario', async () => {
  let checked = 0;
  await loadProject(Ext4Space, import.meta.dirname, {
    atRest(scene, step) {
      if (step.name === 'sizes') {
        const rows = Object.values(scene.state.sizes!);
        assert.equal(rows.length, 3);
        for (const row of rows) assert.equal(row.kernel, 4096);
        assert.ok(scene.familyMembers().some(m => 'text' in m && String(m.text).includes('kernel 1.6%')));
      }
      if (step.name !== 'df' && step.name !== 'reserve') return;
      // Recorded statfs f_bfree − f_bavail at the opening default (model.test.ts).
      // At 1 GiB root alone covers just 13,107 of the 30,222 unavailable blocks.
      if (step.name === 'df') assert.equal(step.meta.predict?.answer, 'Mostly free but reserved');
      else {
        // The caption gives the recorded blocks in the opening question's unit: MiB on the 1 GiB disk, GiB above it.
        const small = scene.state.disk.size === '1g';
        const held = { '1g': 17203, '1t': 13425868, '20t': 268439552 }[scene.state.disk.size];
        const said = `${((held * 4096) / 2 ** (small ? 20 : 30)).toFixed(1)} ${small ? 'MiB' : 'GiB'}`;
        assert.ok(step.meta.caption?.includes(`${said} is still free`), `${said}: ${step.meta.caption}`);
      }
      const pies = scene.mobjects.filter((m): m is View =>
        'draw' in m && typeof m.draw === 'function' && m.family().some(p => p.key === 'slice:Users can write'));
      assert.equal(pies.length, 1);
      const pie = pies[0]!;
      const words = (picture: ReturnType<View['draw']>) => picture.family().flatMap(m => 'text' in m && typeof m.text === 'string' ? [m.text] : []);
      const landed = words(pie.current);
      assert.ok(landed.length > 0, 'the captured labels are present');
      assert.deepEqual(landed, words(pie.draw(scene.state, scene.shown)));
      assert.ok(pie.family().some(p => p.key === (step.name === 'df' ? 'slice:Not available' : 'slice:Root reserve')));
      if (step.name === 'reserve') {
        const staleState = { ...scene.state, reserve: undefined };
        assert.notDeepEqual(landed, words(pie.draw(staleState, {})), 'the old source must disagree with the landed answer');
      }
      checked++;
    },
  });
  assert.equal(checked, 18);
});

async function described(text: string) {
  const s = Object.values(store).find((x): x is DiagramSnapshot => x.family === 'pie' && x.spec.source.includes(text));
  assert.ok(s, `no pinned pie with ${text}`);
  return (await diagramOf(s)).describe();
}

// ---------------------------------------------------------------- the captured pies

test('the captured 1 TiB pie says what users can write, as the model does', async () => {
  const sp = space(TiB, 5);
  // The answer's pie, not the opening's two-slice one, which also names what users can write.
  const seen = await described(`"Users can write" : ${sp.users}\n  "Root reserve" : ${sp.root}\n`);
  assert.equal(seen.what, 'Pie chart “Every 4 KiB block of 1 TiB”: 3 slices');
  assert.deepEqual(
    seen.parts.map((p) => p.name),
    ['Metadata: 1.7%', 'Users can write: 93.3%', 'Root reserve: 5.0%'],
  );
});

test('the captured 1 TiB opening pie says only what users can write and what they cannot', async () => {
  const sp = space(TiB, 5);
  const seen = await described(`"Not available" : ${sp.layout.blocks - sp.users}\n`);
  assert.equal(seen.what, 'Pie chart “Every 4 KiB block of 1 TiB”: 2 slices');
  assert.deepEqual(
    seen.parts.map((p) => p.name),
    ['Not available: 6.7%', 'Users can write: 93.3%'],
  );
});
