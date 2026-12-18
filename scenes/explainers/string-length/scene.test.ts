import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject, pictureWordsAt } from '../../../explain/testing.ts';
import { Cross, Text } from '../../../src/index.ts';
import type { Mobject } from '../../../src/index.ts';
import StringLength from './scene.ts';
import { WORDS, apart, byteHex, cutStory, lengths, word } from './model.ts';
import { CELL } from './picture.ts';

test('string-length: the cells, bytes and bars on stage are the model’s, and the regrouped cells are the same cells', async () => {
  const hi = apart(word('namaste').text), he = apart(word('shalom').text), seen: string[] = [];
  const project = await loadProject(StringLength, import.meta.dirname, {
    atRest(scene, step) {
      const all = () => scene.familyMembers();
      const part = (key: string): Mobject => {
        const found = all().find((p) => p.key === key);
        assert.ok(found, `${step.name}: no part keyed ${key}`);
        return found;
      };
      const said = (key: string) => { const t = part(key); assert.ok(t instanceof Text, `${key} is text`); return t.text; };
      const keyed = (prefix: string) => all().filter((p) => p.key?.startsWith(prefix)).map((p) => p.key!);
      const x = (key: string) => part(key).center()[0];
      seen.push(step.name);
      if (step.name === 'question') {
        // Three bars on one scale: their lengths are in the ratio of the three counts, and each says its count.
        const widths = [0, 1, 2].map((i) => { const [x0, , x1] = part(`lengths:${i}:bar`).box()!; return x1 - x0; });
        assert.ok(Math.abs(widths[1]! / widths[0]! - hi.points / hi.bytes) < 1e-3 && Math.abs(widths[2]! / widths[0]! - hi.characters / hi.bytes) < 1e-3);
        assert.deepEqual([0, 1, 2].map((i) => said(`lengths:${i}:value`)), [hi.bytes, hi.points, hi.characters].map(String));
        assert.equal(said('word'), hi.text);
      }
      if (step.name === 'points' || step.name === 'bytes') {
        // One cell per code point, left to right in the word's order, each named by its number and kind.
        assert.equal(keyed('cp:hex:').length, hi.points);
        hi.parts.forEach((p, i) => {
          assert.equal(said(`cp:hex:${i}`), p.hex);
          assert.equal(said(`cp:kind:${i}`), p.kind);
          if (i) assert.ok(x(`cp:${i}`) > x(`cp:${i - 1}`));
        });
      }
      if (step.name === 'bytes') {
        // Each code point's bytes stand under its cell, and there are as many boxes as the word has bytes.
        assert.equal(keyed('cp:byte:').filter((k) => k.endsWith(':label')).length, hi.bytes);
        hi.parts.forEach((p, i) => p.bytes.forEach((b, k) => {
          assert.equal(said(`cp:byte:${i}:${k}:label`), byteHex(b));
          assert.ok(Math.abs(x(`cp:byte:${i}:${k}:box`) - x(`cp:${i}`)) < 1e-3);
        }));
      }
      if (step.name === 'characters') {
        // The same six cells: those of one character touch, and characters stand apart.
        hi.parts.forEach((p, i) => {
          if (!i) return;
          const gap = x(`cp:${i}`) - x(`cp:${i - 1}`);
          if (p.cluster === hi.parts[i - 1]!.cluster) assert.ok(Math.abs(gap - CELL) < 1e-3, `cells ${i - 1} and ${i} touch`);
          else assert.ok(gap > CELL + 1, `cells ${i - 1} and ${i} stand apart`);
        });
        assert.equal(all().filter((p) => /^cp:\d+$/.test(p.key ?? '')).length, hi.points);
        assert.deepEqual(hi.read.map((_, k) => said(`read:${k}`)), hi.read);
        assert.equal(keyed('character:').length, hi.characters);
        assert.deepEqual([0, 1, 2].map(i => said(`count:${i}`)), ['1', '1', '4']);
      }
      if (step.name === 'predict') {
        // The Hebrew word's characters, the first at the right; no code point cell is on stage yet.
        he.read.forEach((_, k) => { if (k) assert.ok(x(`he:character:${k}`) < x(`he:character:${k - 1}`)); });
        assert.equal(keyed('he:cp:').length, 0);
        assert.equal(said('word'), he.text);
      }
      if (step.name === 'hebrew') {
        he.parts.forEach((p, i) => {
          assert.equal(said(`he:cp:hex:${i}`), p.hex);
          assert.equal(said(`he:cp:kind:${i}`), p.kind);
          if (i) assert.ok(x(`he:cp:${i}`) < x(`he:cp:${i - 1}`), 'from the right');
        });
      }
      if (step.name === 'table') {
        const row = (id: string) => ['Example', 'Word', 'Bytes', 'Code points', 'Characters'].map((h) => said(`greetings:${id}:${h}`));
        assert.deepEqual(row('composed'), ['é alone', 'café', '5', '4', '4']);
        assert.deepEqual(row('decomposed'), ['e + accent', 'café', '6', '5', '4']);
        for (const w of WORDS) {
          const n = lengths(w.text);
          assert.equal(said(`greetings:${w.id}:Word`), w.id === 'decomposed' ? 'café' : w.text);
          assert.deepEqual(['Bytes', 'Code points', 'Characters'].map((h) => said(`greetings:${w.id}:${h}`)), [n.bytes, n.points, n.characters].map(String));
        }
      }
      if (step.name === 'cut') {
        // Compare the retained prefixes with their UTF-8 storage, independent of the scene’s counter.
        for (const [unit, bytes] of [['bytes', 9], ['points', 12], ['characters', 6]] as const) {
          assert.equal(new TextEncoder().encode(said(`cut:${unit}`)).length, bytes);
          assert.equal(keyed(`kept:${unit}:byte:`).length, bytes);
          assert.equal(keyed(`kept:${unit}:empty:`).length, unit === 'characters' ? 4 : 0);
          assert.ok(part(`cut:${unit}:detail`).box()![2] < part(`kept:${unit}:byte:0`).box()![0]);
          assert.ok(part(`kept:${unit}:byte:0`).box()![3] < part(`cut:${unit}`).box()![1]);
        }
        assert.equal(said('cut:bytes:title'), '10 raw bytes');
        assert.equal(said('cut:bytes:detail'), '9 complete UTF-8 bytes');
        assert.equal(said('cut:characters:detail'), '6 bytes in whole original clusters');
        assert.deepEqual(keyed('discard:'), ['discard:9']);
        const cross = part('discard:9');
        assert.ok(cross instanceof Cross);
        assert.deepEqual(cross.box(), part('kept:bytes:discarded:9').box());
        assert.ok(x('discard:9') > x('kept:bytes:byte:8'));
        assert.ok(part('kept:points:byte:10').height() > part('kept:points:byte:9').height());
        assert.equal(said('cut:bytes'), cutStory(hi.text, 10, 'bytes').text);
        assert.equal(said('cut:points'), cutStory(hi.text, 4, 'points').text);
        assert.equal(said('cut:characters'), cutStory(hi.text, 2, 'characters').text);
      }
    },
  });
  assert.equal(project.scenarios.length, 1);
  assert.deepEqual(seen, ['question', 'points', 'bytes', 'characters', 'predict', 'hebrew', 'table', 'cut']);

  const { trace, Scene } = project.scenario();
  const words = (step: string) => pictureWordsAt(trace, step).full;
  assert.match(words('bytes'), /U\+0928.*E0 A4 A8/);
  assert.match(words('characters'), /न from 1, म from 1, स्ते from 4/);
  assert.match(words('predict'), /read from the right/);
  assert.doesNotMatch(words('predict'), /code point|U\+/);
  assert.match(words('hebrew'), /right.*U\+05E9/);
  assert.match(words('cut'), /10 raw bytes.*9 complete UTF-8 bytes.*Byte 10 is crossed out.*6 bytes in whole original clusters/);

  // Check the moving cells, since a fade between two correct endpoints would also pass at rest.
  const regroup = trace.steps.find(s => s.step === 'characters')!;
  const heights = new Set<number>();
  await new Scene({ skipUntil: regroup.t0, async frame(scene) {
    if (scene.currentStep?.name !== 'characters') return;
    const row = hi.parts.map((_, i) => scene.find(`cp:${i}`)!);
    const y = row[0]!.center()[1];
    if (y < 0.25 || y > 1.65) return;
    heights.add(y);
    row.forEach((cell, i) => {
      assert.ok(Math.abs(cell.center()[1] - y) < 1e-3);
      assert.ok(cell.width() >= CELL - 1e-3);
      if (i) assert.ok(cell.center()[0] > row[i - 1]!.center()[0]);
    });
  } }).run();
  assert.ok(heights.size > 3, 'all six cells move together');
});
