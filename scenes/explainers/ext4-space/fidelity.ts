import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import { DEFAULT_RESERVE, SIZES, metadataPie, space, wholePie } from './model.ts';
import type { Size } from './model.ts';

/** Every scenario's step state equals the model's layout for its size and reserve. */
export function check(trace: Trace, values: Record<string, string>): void {
  const size = values.size as Size,
    m = Number(values.reserve);
  const sp = space(SIZES[size].bytes, DEFAULT_RESERVE),
    chosen = space(SIZES[size].bytes, m),
    l = sp.layout;
  // The opening: what statfs says users can write, and the rest; the opening pie is those two numbers.
  // All three measured disks open at mkfs defaults, even when the reader chose a later change.
  assert.equal(trace.steps.find(s => s.step === 'df')!.meta.predict?.answer, 'Mostly free but reserved');
  assertStepState(trace, 'df', {
    // The cards say which disk and reserve they are about.
    disk: { size, label: SIZES[size].label, reserve: m },
    df: {
      blocks: l.blocks,
      users: sp.users,
      gone: l.blocks - sp.users,
      pie: [
        { label: 'Not available', value: l.blocks - sp.users },
        { label: 'Users can write', value: sp.users },
      ],
    },
  });
  // The answer: the not-available blocks split into metadata and the two reserves (the free-blocks pie
  // of the old opening and the separate users step are folded in here).
  assertStepState(trace, 'reserve', {
    reserve: { root: sp.root, kernel: sp.kernel, metadata: l.metadata, free: l.free, users: sp.users, pie: wholePie(sp, 'users') },
  });
  assert.equal(l.free - sp.root - sp.kernel, sp.users);
  assertStepState(trace, 'inodes', {
    inodes: { type: l.type, inodeRatio: l.inodeRatio, inodes: l.inodes, inodeTables: l.inodeTables, pie: metadataPie(l) },
  });
  assertStepState(trace, 'journal', { journal: { journal: l.journal } });
  assertStepState(trace, 'other', {
    other: {
      groups: l.groups,
      superGroups: l.superGroups,
      superCopies: l.superCopies,
      reservedGdt: l.reservedGdt,
      bitmaps: l.bitmaps,
      files: l.filesTotal,
      other: l.other,
    },
    // The other-metadata card adds each copy's descriptor blocks.
    descBlocks: l.descBlocks,
  });
  // The chosen reserve has its own step only when it is not the default.
  const hasChosen = trace.steps.some((s) => s.step === 'chosen');
  assert.equal(hasChosen, m !== DEFAULT_RESERVE);
  if (hasChosen) {
    assertStepState(trace, 'chosen', {
      chosen: { percent: m, root: chosen.root, users: chosen.users, gained: chosen.users - sp.users, pie: wholePie(chosen, 'users') },
      // The chosen reserve's card states the kernel's reserve beside the root's.
      chosenKernel: chosen.kernel,
    });
    const words = pictureWordsAt(trace, 'chosen').full;
    // Read whole block counts in groups of three, independent of the scene formatter and host locale.
    const display = (n: number) => String(n).match(/\d{1,3}(?=(?:\d{3})*$)/g)!.join(',');
    assert.ok(words.includes(`Users at 5%: ${display(sp.users)}; Users at ${m}%: ${display(chosen.users)}`), words);
    assert.ok(words.includes(`Metadata unchanged: ${display(l.metadata)}`), words);
    assert.equal(chosen.layout.metadata, l.metadata);
    assert.equal(chosen.users - sp.users, sp.root - chosen.root);
    assert.equal(words.includes('Root reserve:'), m > 0, 'only nonzero root reserves have a slice');
    const pct = (100 * chosen.users / l.blocks).toFixed(1);
    assert.ok(words.includes(`Users can write: ${pct}% (changed)`), words);
    assert.equal(trace.steps.find(s => s.step === 'chosen')!.meta.title, `With -m ${m}, users can write ${pct}%`);
  }
  assertStepState(trace, 'sizes', {
    sizes: Object.fromEntries(
      (Object.keys(SIZES) as Size[]).map((k) => {
        const x = space(SIZES[k].bytes, m);
        return [k, { metadata: x.layout.metadata, root: x.root, kernel: x.kernel, users: x.users }];
      }),
    ),
    // The sizes card states each share of its own disk's blocks.
    sizeBlocks: Object.fromEntries((Object.keys(SIZES) as Size[]).map((k) => [k, space(SIZES[k].bytes, m).layout.blocks])),
  });
}
