import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shaperFor, Text } from '../../../src/index.ts';
import { loadFonts } from '../../../explain/testing.ts';
import GlyphExplainer from './scene.ts';
import { readFileSync } from 'node:fs';
import { stage, withIntent } from '../../../explain/testing.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { frames } from './picture.ts';

// The scene's metadata with its script's intent adopted, as the command adopts it.
const scriptMeta = withIntent(GlyphExplainer, readFileSync('scenes/explainers/glyph/script.md', 'utf8'), 'scenes/explainers/glyph/script.md').meta as ExplainerMeta;

const SIZE = 0.9;

const advances = (font: 'sans' | 'mono', text: string) => shaperFor(font)(text, SIZE).glyphs.map((g) => ({ ch: text[g.cluster]!, ax: g.ax }));

const width = (font: 'sans' | 'mono', text: string) => shaperFor(font)(text, SIZE).width;

test('glyph: the check answers’ widths are the shapers’ own', async () => {
  await loadFonts();
  const answers = scriptMeta.questions!.map((c) => c.answer).join(' ');
  // “illicit” and “mammoth”: seven cells each in JetBrains Mono; thin stems against wide m’s in Inter.
  for (const word of ['illicit', 'mammoth']) assert.equal(width('mono', word).toFixed(2), '3.78');
  assert.equal(width('sans', 'illicit').toFixed(2), '1.90');
  assert.equal(width('sans', 'mammoth').toFixed(2), '4.24');
  assert.equal(advances('sans', 'm')[0]!.ax.toFixed(3), '0.788');
  for (const quoted of ['3.78', '1.90', '4.24', '0.788']) assert.ok(answers.includes(quoted), quoted);
  // The diagram-measurement question (a label measured in Inter, drawn in Mono) left with the diagram step.
  assert.ok(!answers.includes('recorded width'));
});

test('the ink bars span the l outlines, with the same scale as the dashed advances', async () => {
  await loadFonts();
  const s = stage(new GlyphExplainer({ async frame() {} }));
  for (const font of ['sans', 'mono'] as const) {
    const frame = frames(font)[1];
    const parts = frame.draw(frame.example, s.drawing).family();
    for (const f of [font, frame.example.other]) {
      const letter = parts.find(p => p.key === `l:${f}`)!;
      const bar = parts.find(p => p.key === `ink:${f}`)!;
      const [left, bottom, right] = letter.children[0]!.box()!;
      const [x0, , x1, top] = bar.box()!;
      assert.ok(top < bottom && Math.abs(left - x0) < 1e-6 && Math.abs(right - x1) < 1e-6, f);
      const advance = width(f, 'l');
      assert.ok(Math.abs(bar.width() / letter.width() * advance - frame.example.ink[f]) < 1e-6);
      assert.ok(frame.example.ink[f] < advance);
      const expected = f === 'sans' ? '0.079' : '0.468';
      assert.ok(parts.some(p => p instanceof Text && p.text === `ink ${expected}`));
    }
  }
});

test('one more Mono space adds one advance and no outline', async () => {
  await loadFonts();
  const [once, twice] = ['Hello, outlines', 'Hello,  outlines'].map(text =>
    new Text(text, { font: 'mono', fontSize: SIZE }));
  assert.ok(Math.abs(twice!.advance() - once!.advance() - 0.54) < 1e-6);
  assert.deepEqual([once!.children.length, twice!.children.length], [14, 14]);
});
