import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import { Code, Text } from '../../../src/index.ts';
import UnifiedDiff from './scene.ts';
import { ORIGINAL as BEFORE, AFTER, EXPECTED_HUNK as HUNK } from './fixtures/files.ts';
import { COPIES, LOOKALIKE, PATCH, apply, newSide, oldSide } from './model.ts';
import type { CopyId } from './model.ts';
import { PITCH } from './picture.ts';

const close = (a: number, b: number) => Math.abs(a - b) < 0.02;

test('unified-diff: the file on stage is the model’s at every step, and the frame and the brace sit on the lines the model names', async () => {
  const wrong = apply(LOOKALIKE, [HUNK]);
  assert.ok(wrong.ok);
  const steps = ['patch', 'header', 'apply', 'yours', 'search', 'result', 'wrong', 'guard', 'interior'];
  const seen: Record<string, string[]> = {};
  const project = await loadProject(UnifiedDiff, import.meta.dirname, {
    atRest(scene, { name: step }, values) {
      const copy = COPIES[values.copy as CopyId];
      const part = (key: string) => {
        const found = scene.familyMembers().find((p) => p.key === key);
        assert.ok(found, `${values.copy} ${step}: no part keyed ${key}`);
        return found;
      };
      const lines = (key: string) => { const c = part(key); assert.ok(c instanceof Code); return c.lines.map((l) => l.text); };
      /** The y of line `n` of a block, read from the block itself. */
      const rowOf = (key: string, n: number) => (part(key) as Code).lines[n - 1]!.anchorPoint()[1];
      /** Whether the part's box runs from just above line `from` of the block to just below line `to`, and no further. */
      const spans = (key: string, block: string, from: number, to: number) => {
        const [, y0, , y1] = part(key).box()!, top = rowOf(block, from), bottom = rowOf(block, to);
        assert.ok(y1 > top + 0.15 && y1 < top + PITCH * 0.8, `${key} starts at line ${from}: its top is ${(y1 - top).toFixed(2)} above that line`);
        assert.ok(y0 < bottom - 0.15 && y0 > bottom - PITCH * 0.8, `${key} ends at line ${to}: its bottom is ${(bottom - y0).toFixed(2)} below that line`);
      };
      (seen[values.copy!] ??= []).push(step);
      if (step === 'interior') {
        for (const [key, expected] of [['0', '[admin]'], ['1', '[web]']]) {
          const section = part(`headings:${key}:Edited`);
          assert.ok(section instanceof Text && section.text === expected);
          const annotation = part(`headings:${key}:After @@`);
          assert.ok(annotation instanceof Text && annotation.text === '[web]');
        }
        return;
      }
      const file = ['patch', 'header', 'apply'].includes(step) ? 'file' : 'copy';
      const numbers = scene.familyMembers().filter(p => p.key?.startsWith(`${file}:n`));
      assert.equal(numbers.length, lines(file).length);
      for (let n = 1; n <= numbers.length; n++) {
        const number = part(`${file}:n${n}`);
        assert.ok(number instanceof Text && number.text === String(n));
        assert.ok(close(number.center()[1], rowOf(file, n)), `gutter number ${n} is level with its row`);
      }
      if (['patch', 'header', 'apply'].includes(step)) assert.deepEqual(lines('patch'), PATCH.trimEnd().split('\n'));
      if (step === 'patch' || step === 'header') assert.deepEqual(lines('file'), BEFORE);
      if (step === 'header') spans('brace', 'file', HUNK.oldStart, HUNK.oldStart + HUNK.oldLines - 1);
      if (step === 'apply') {
        assert.deepEqual(lines('file'), AFTER);
        spans('brace', 'file', HUNK.newStart, HUNK.newStart + HUNK.newLines - 1);
      }
      if (step === 'yours' || step === 'search') {
        assert.deepEqual(lines('copy'), copy);
        assert.deepEqual(lines('card'), oldSide(HUNK));
      }
      if (step === 'yours') assert.ok(close(rowOf('card', 1), rowOf('copy', HUNK.oldStart)), 'the hunk’s lines are level with the line its header names');
      if (step === 'search' || step === 'result') {
        const yours = apply(copy, [HUNK]);
        if (step === 'result') {
          assert.deepEqual(lines('copy'), yours.ok ? yours.file : copy);
          if (!yours.ok) {
            spans('differ:0', 'copy', 2, 2);
            spans('differ:1', 'card', 1, 1);
          }
          return;
        }
        // Found: the frame and the hunk rest on the lines where it fits. Refused: back on the line it started from.
        const at = yours.ok ? yours.placements[0]!.at : HUNK.oldStart;
        assert.ok(close(rowOf('card', 1), rowOf('copy', at)), `the hunk’s lines are level with line ${at}`);
        spans('frame', 'copy', at, at + oldSide(HUNK).length - 1);
      }
      if (step === 'guard') {
        assert.deepEqual(lines('copy'), LOOKALIKE);
        assert.deepEqual(lines('card'), BEFORE);
        spans('mismatch', 'copy', 1, 1);
        spans('mismatch', 'card', 1, 1);
      }
      if (step === 'wrong') {
        assert.deepEqual(lines('copy'), wrong.file);
        spans('landed', 'copy', wrong.placements[0]!.at, wrong.placements[0]!.at + newSide(HUNK).length - 1);
      }
    },
  });
  assert.equal(project.scenarios.length, 2);
  assert.deepEqual(seen, { moved: steps, edited: steps });
});
