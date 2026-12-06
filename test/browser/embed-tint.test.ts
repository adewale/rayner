// Observe the shipped stylesheet in Chromium, not its token spelling or serialization.
// The WCAG oracle is independent of the player's colour implementation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { Page } from 'playwright-core';
import { PALETTES } from '../../explain/palettes.ts';
import { launch } from '../../tools/lib/browser.ts';

const css = await readFile(new URL('../../app/embed.css', import.meta.url), 'utf8');
const MINIMUM = { fg: 7, muted: 4.5, accent: 3 } as const;
const THEMES = ['light', 'dark'] as const;
type Theme = typeof THEMES[number];

/** WCAG relative luminance and contrast over gamma-encoded 8-bit sRGB channels. */
const luminance = (c: number[]) => {
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
};
const contrast = (a: number[], b: number[]) => {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

async function mount(page: Page, stylesheet: string, system: Theme, explicit?: Theme) {
  await page.emulateMedia({ colorScheme: system });
  await page.setContent(`<style>${stylesheet}</style><section class="tile"><p>Primary</p><p class="live-lede">Secondary</p><a href="#">Accent</a></section>`);
  await page.evaluate(theme => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    // Measure final colours rather than an in-progress palette transition.
    document.querySelector<HTMLElement>('.tile')!.style.transition = 'none';
  }, explicit);
}

async function colours(page: Page, paper: string) {
  return page.evaluate(paper => {
    const tile = document.querySelector<HTMLElement>('.tile')!;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    const rgb = (value: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const rgba = Array.from(ctx.getImageData(0, 0, 1, 1).data);
      if (rgba[3] !== 255) throw new Error(`expected an opaque tile colour, got ${value}`);
      return rgba.slice(0, 3);
    };
    tile.style.removeProperty('--paper');
    const surface = rgb(getComputedStyle(tile).backgroundColor);
    tile.style.setProperty('--paper', paper);
    return {
      surface, paper: rgb(paper), background: rgb(getComputedStyle(tile).backgroundColor),
      fg: rgb(getComputedStyle(tile.querySelector('p')!).color),
      muted: rgb(getComputedStyle(tile.querySelector('.live-lede')!).color),
      accent: rgb(getComputedStyle(tile.querySelector('a')!).color),
    };
  }, paper);
}

type Colours = Awaited<ReturnType<typeof colours>>;
function check(colours: Colours, where: string) {
  const spread = colours.paper.map((channel, i) => channel - colours.surface[i]!);
  const tint = colours.background.map((channel, i) => channel - colours.surface[i]!);
  for (let i = 0; i < 3; i++) {
    // Permit one channel of 8-bit rounding, without depending on private CSS tokens.
    assert.ok(Math.abs(tint[i]!) <= Math.abs(spread[i]!) * 0.1 + 1,
      `${where}: tile tint exceeds the 10% ceiling`);
    assert.ok(tint[i]! * Math.sign(spread[i]!) >= -1,
      `${where}: tint moves away from scenario paper`);
  }
  if (spread.some(channel => Math.abs(channel) >= 20))
    assert.ok(tint.some(channel => channel !== 0), `${where}: scenario tint disappeared`);
  for (const [role, minimum] of Object.entries(MINIMUM) as [keyof typeof MINIMUM, number][]) {
    const ratio = contrast(colours[role], colours.background);
    assert.ok(ratio >= minimum, `${where}/${role}: contrast ${ratio.toFixed(2)}:1 < ${minimum}:1`);
  }
}

test('rendered tile tint and contrast cover every palette, system scheme and explicit override',
  { skip: process.env.EXPLAIN_BROWSER !== '1' && 'set EXPLAIN_BROWSER=1 for computed CSS checks' }, async t => {
    const browser = await launch();
    try {
      const page = await browser.newPage();
      const palettes = Object.entries(PALETTES);
      assert.ok(palettes.length > 0, 'exercise the palette registry');
      const measured = new Map<string, Colours[]>();
      for (const system of THEMES)
        for (const explicit of [undefined, ...THEMES]) {
          const mode = `${system}/${explicit ?? 'auto'}`;
          await t.test(mode, async () => {
            await mount(page, css, system, explicit);
            const rows: Colours[] = [];
            for (const [name, palette] of palettes) {
              const row = await colours(page, palette.paper);
              check(row, `${name}/${mode}`);
              rows.push(row);
            }
            assert.equal(rows.length, palettes.length);
            measured.set(mode, rows);
          });
        }
      await t.test('explicit themes win over either system scheme and automatic themes remain distinct', () => {
        assert.equal(measured.size, 6, 'two system schemes times automatic/light/dark');
        for (const theme of THEMES)
          for (const system of THEMES)
            assert.deepEqual(measured.get(`${system}/${theme}`), measured.get(`${theme}/auto`),
              `explicit ${theme} must override system ${system}`);
        for (let i = 0; i < palettes.length; i++)
          assert.ok(luminance(measured.get('light/auto')![i]!.surface) > luminance(measured.get('dark/auto')![i]!.surface),
            `${palettes[i]![0]}: automatic dark must use a darker surface`);
      });
      await t.test('equivalent CSS whitespace leaves the measured colours unchanged', async () => {
        const formatted = css.replaceAll('.tile{', '.tile {\n').replaceAll(';', ';\n');
        assert.notEqual(formatted, css);
        await mount(page, formatted, 'light');
        const rows = await Promise.all(palettes.map(([, palette]) => colours(page, palette.paper)));
        assert.deepEqual(rows, measured.get('light/auto'));
        for (const [i, row] of rows.entries()) check(row, palettes[i]![0]);
      });
      // Poison the real stylesheet, then use exactly the same measurement and oracle as above.
      // Independent colour overrides prove the mutations applied, rather than matching CSS text.
      const controls = [
        ['missing tint', 'light', '.tile{background:var(--surface)}', /scenario tint disappeared/],
        ['excessive tint', 'light', '.tile{background:color-mix(in srgb,var(--paper,var(--surface)) 40%,var(--surface))}', /10% ceiling/],
        // Keep the unconfigured surface intact; only the paper-configured tile moves the wrong way.
        ['wrong-way tint', 'dark', '.tile[style*="--paper"]{background:#1e1e1e}', /tint moves away/],
        ['primary contrast', 'light', '.tile p:not(.live-lede){color:white}', /\/fg: contrast/],
        ['secondary contrast', 'light', '.tile .live-lede{color:white}', /\/muted: contrast/],
        ['accent contrast', 'light', '.tile a{color:white}', /\/accent: contrast/],
      ] as const;
      for (const [name, system, override, reason] of controls)
        await t.test(`rejects ${name}`, async () => {
          await mount(page, css, system);
          const before = await colours(page, PALETTES.nord!.paper);
          check(before, 'control baseline');
          await page.addStyleTag({ content: override });
          const after = await colours(page, PALETTES.nord!.paper);
          assert.notDeepEqual(after, before, `${name}: poison must change computed colours`);
          assert.throws(() => check(after, name), reason);
        });
    } finally {
      await browser.close();
    }
  });
