// The still page: an explainer with no engine. Every scenario's resting pictures are drawn at build
// time and carried as SVG, and a small script steps through them (app/still.ts). A reader keeps
// the captions, picture descriptions, settings, links to a step and the host API; they lose motion,
// close-ups, predictions and the reader's own experiments. For an explainer of a few short steps it
// is a fraction of the player page; for a long one the pictures outweigh the engine, and the build
// says so by failing the page budget.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { toSvgString } from '../../src/index.ts';
import { htmlEscape } from '../../explain/internal.ts';
import { describeExplainer } from '../../explain/testing.ts';
import { chromeFor } from '../../app/embed-strings.ts';
import type { StillData } from '../../app/still.ts';
import { licenceNotices, minifyCss, policyMeta, sourcesHtml } from './explain-build.ts';
import { useProjectLettering } from './explain-lettering.ts';
import { ROOT, baseReceipt, defaultScenario, hash, sceneSlug, scriptEscape } from './explain-project.ts';
import { GLYPH } from './roots.ts';
import type { Project } from './explain-project.ts';
import { restingPictures } from './explain-shots.ts';
import { pageSize } from './page-budget.ts';

/** JSON inside a <script type="application/json">: nothing in it can close the element. */
const jsonForScript = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** The page budget, which a long explainer's pictures can outgrow where its player page would not. */
function stillSize(html: string) {
  try {
    return pageSize(html);
  } catch (error) {
    throw new Error(`still page: ${(error as Error).message}. Its pictures outweigh the engine: build the player page instead (rayner build without --still)`);
  }
}

/** Build a project's still page at `out`, with its receipt and header recipe beside it. */
export async function buildStillExplainer(project: Project, out: string): Promise<{ html: string; receipt: Record<string, unknown> }> {
  const title = project.Scene.meta?.title ?? sceneSlug(project),
    lang = project.Scene.meta?.lang ?? 'en',
    t = chromeFor(lang);
  await useProjectLettering(project);
  const described = await describeExplainer(project.Scene, { snapshots: project.store });
  // Each distinct picture once: steps that rest on the same picture, in any scenario, share it.
  const svgs: string[] = [], byText = new Map<string, number>();
  const picture = (svg: string) => {
    let at = byText.get(svg);
    if (at === undefined) byText.set(svg, (at = svgs.push(svg) - 1));
    return at;
  };
  const data: StillData = { settings: described.settings.map((s) => ({ id: s.id, label: s.label, default: s.default, options: s.options })), scenarios: [] };
  for (const scenario of described.scenarios) {
    const played = project.scenarios.find((v) => Object.keys(scenario.values).every((key) => v.values[key] === scenario.values[key]));
    if (!played) throw new Error(`still page: no built scenario for ${JSON.stringify(scenario.values)}`);
    const drawn = [...(await restingPictures(played.Scene, (scene) => toSvgString(scene))).values()];
    if (drawn.length !== scenario.steps.length)
      throw new Error(`still page: ${scenario.name || 'the scenario'} has ${scenario.steps.length} steps but ${drawn.length} resting pictures`);
    data.scenarios.push({
      values: scenario.values,
      steps: scenario.steps.map((step, i) => ({
        step: step.step,
        title: step.title,
        caption: step.caption,
        picture: step.picture,
        place: t.stepOf(i + 1, scenario.steps.length, step.title),
        svg: picture(drawn[i]!),
      })),
    });
  }
  const first = data.scenarios[project.scenarios.indexOf(defaultScenario(project))]?.steps[0] ?? data.scenarios[0]!.steps[0]!;
  const bundled = await build({
    entryPoints: [join(ROOT, 'app/still.ts')],
    bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false, minify: true, logLevel: 'silent',
    // The still page's script reads the engine's constants, whose modules import the shaper beside
    // them. The installed package ships the shaper once, beside the compiled modules (GLYPH), so
    // the import must resolve there even though the bundle drops it.
    plugins: [{ name: 'shaper', setup(b) { b.onResolve({ filter: /glyph\.js$/ }, (args) => resolve(args.resolveDir, args.path) === join(ROOT, 'vendor/glyph.js') ? { path: GLYPH } : undefined); } }],
  });
  const js = scriptEscape(bundled.outputFiles[0]!.text),
    css = await minifyCss(await readFile(join(ROOT, 'app/still.css'), 'utf8')),
    framedJs = "if(parent!==window)document.documentElement.dataset.framed=''";
  const settings = data.settings.map((s) =>
    `<label>${htmlEscape(s.label)} <select data-setting="${htmlEscape(s.id)}">${s.options.map((o) => `<option value="${htmlEscape(o.value)}"${o.value === s.default ? ' selected' : ''}>${htmlEscape(o.label)}</option>`).join('')}</select></label>`).join('');
  const sources = sourcesHtml(project, lang, t.checkedAgainst);
  const sri = (value: string) => "'sha256-" + createHash('sha256').update(value).digest('base64') + "'";
  const policy = `default-src 'none'; script-src ${sri(framedJs)} ${sri(js)}; style-src ${sri(css)}; img-src data:; connect-src 'none'; font-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors *`;
  // Without JavaScript the reader has the first picture, its caption and the sources, as on the player page.
  const html = `<!doctype html>\n<html lang="${htmlEscape(lang)}"><head><meta charset="utf-8">${policyMeta(policy)}<meta name="viewport" content="width=device-width,initial-scale=1"><title>${htmlEscape(title)}</title><meta name="generator" content="Rayner"><style>${css}</style></head><body><script>${framedJs}</script>` +
    `<main id="content" class="still"><h1>${htmlEscape(title)}</h1>` +
    (settings ? `<form class="settings" data-interactive hidden>${settings}</form>` : '') +
    `<figure class="stage" role="img" aria-label="${htmlEscape(first.picture)}">${svgs[first.svg]}</figure>` +
    `<div class="caption" aria-live="polite">${first.caption.split(/\n{2,}/).map((p) => `<p>${htmlEscape(p)}</p>`).join('')}</div>` +
    `<nav class="controls" data-interactive hidden><button type="button" class="previous">${htmlEscape(t.previous)}</button><button type="button" class="next">${htmlEscape(t.next)}</button><span class="place"></span></nav>` +
    `<ol class="steps" aria-label="${htmlEscape(t.steps)}" data-interactive hidden></ol>` +
    (sources ? `<details class="sources"><summary>${htmlEscape(t.sources)}</summary>${sources}</details>` : '') +
    `</main>${svgs.map((svg, i) => `<template data-picture="${i}">${svg}</template>`).join('')}` +
    `<template id="licenses"><pre>${htmlEscape(await licenceNotices(project))}</pre></template>` +
    `<script type="application/json" id="still-data">${jsonForScript(data)}</script><script>${js}</script></body></html>\n`;
  const receipt = {
    ...baseReceipt(project),
    kind: 'still',
    title,
    artifactHash: hash(html),
    scenarios: data.scenarios.map((s) => ({ settings: s.values, steps: s.steps.length })),
    ...stillSize(html),
    components: {
      scriptBytes: Buffer.byteLength(js), styleBytes: Buffer.byteLength(css),
      pictures: svgs.length, pictureBytes: svgs.reduce((n, svg) => n + Buffer.byteLength(svg), 0),
    },
    headers: { 'Content-Security-Policy': policy, 'Cache-Control': 'public, max-age=0, must-revalidate' },
  };
  out = resolve(out);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, html);
  await writeFile(out + '.receipt.json', JSON.stringify(receipt, null, 2) + '\n');
  await writeFile(out + '.headers.json', JSON.stringify(receipt.headers, null, 2) + '\n');
  return { html, receipt };
}
