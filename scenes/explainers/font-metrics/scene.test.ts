import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../explain/testing.ts';
import FontMetrics from './scene.ts';
import { Line, Text } from '../../../src/index.ts';
import type { RulersState } from './picture.ts';

test('font metrics: every Garamond glyph in the phrase advances less than a JetBrains Mono cell and the heavy line connects the two ends of Ink', async () => {
  // Its lettering is replayed from the scene.lettering.json beside it, as the page draws it.
  let rulers = 0;
  const project = await loadProject(FontMetrics, import.meta.dirname, {
    atRest(scene, step, values) {
      if (step.name === 'diagram' && values.widths === 'natural') {
        const words = scene.familyMembers().filter(m => m instanceof Text).map(m => m.text);
        assert.equal(words.filter(w => w === 'stretched ×1.000').length, 2);
        assert.ok(words.includes('Inter ×1.135') && words.includes('Inter ×1.399'), words.join(', '));
      }
      if (step.name !== 'rulers') return;
      const links = scene.familyMembers().filter(m => m instanceof Line && m.height() > 1 && m.width() > 0.05);
      assert.equal(links.length, 12);
      const heavy = links.filter(m => (m.style.strokeWidth ?? 0) > 0.04);
      assert.equal(heavy.length, 1);
      // Three Mono cells less Ink's source-font advance in Garamond at the displayed size.
      assert.ok(Math.abs(heavy[0]!.width() - (3 * 0.54 - 1.337 * 0.9)) < 1e-4);
      rulers++;
    },
  });
  assert.equal(rulers, 2);
  for (const { trace } of project.scenarios) {
    const step = trace.steps.find((s) => s.step === 'rulers')!;
    const { measured, drawn } = step.state!.rulers as RulersState['rulers'];
    const advances = (stops: number[]) => stops.slice(1).map((x, i) => x - stops[i]!);
    const cells = advances(measured),
      glyphs = advances(drawn);
    // JetBrains Mono is monospaced: 12 cells of 0.54 at size 0.9, the width the caption quotes.
    assert.equal(cells.length, 12);
    for (const cell of cells) assert.ok(Math.abs(cell - 0.54) < 1e-5, `Mono cell ${cell}`);
    assert.ok(String(step.meta.caption).includes('advances less than Mono’s 0.54'), String(step.meta.caption));
    // Each Garamond glyph, spaces included, moves the pen on by less than its Mono cell.
    assert.equal(glyphs.length, cells.length);
    glyphs.forEach((glyph, i) => assert.ok(glyph > 0 && glyph < cells[i]!, `glyph ${i}: Garamond ${glyph}, Mono ${cells[i]}`));
  }
});
