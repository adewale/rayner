#!/usr/bin/env node
// Copy the built collection into a static site, with the response headers it needs.
//   npm run demos:build && npm run site:export -- <site-root> [--path /projects/rayner] [--origin https://example.org]
// Writes <site-root><path>/{<id>.html, <id>.png, loader.js, rayner-runtime-<id>.js}, each step's resting
// picture as <id>/<step>.png, and the `_headers` block for those files to out/site-headers.txt (each
// page's CSP pins its own inline script and style). With --origin (https), also a share page per
// step, <id>/<step>.html, whose link preview is that step, and the same Open Graph and Twitter card
// tags in each explainer page, for its cover step (tools/lib/explain-share.ts); then checks them.
// Each explainer's describeExplainer JSON, as demos:build wrote it, is copied to <id>.json, with an
// llms.txt at the site root (tools/repo/lib/explain-site-describe.ts). Several collections can share
// one site (--path /projects/a, --path /projects/b): each export owns one marked section of the
// site's `_headers` and llms.txt, named by its path, and replaces only that (tools/repo/lib/site-headers.ts);
// its deployment.json (version 2) pins the files under <path> and the digest of each owned section.
// --index none leaves out the generic gallery at <path>/index.html, for a host with its own page;
// --llms-heading names the collection in llms.txt. Each page's known framed heights go
// beside it as <id>.embed.json; with --origin, also an oEmbed response, <id>.oembed.json, named by a
// discovery link in the page. Fails, before writing anything, if
// demos:build has not run since a scene, its folder or the engine changed, if two page ids are
// equal ignoring case, or if a scene's meta.id is not its catalog id.
import { copyFile, mkdir, readdir, readFile, writeFile, mkdtemp, rename, rm } from 'node:fs/promises';
import { isRuntimeFile, RUNTIME_HEADERS } from '../lib/shared-runtime.ts';
import { sharePage, publishedPage, checkCards, writeEmbedFiles } from '../lib/explain-share.ts';
import type { ShareManifest } from '../lib/explain-share.ts';
import { join, resolve, dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { EXPLAINERS } from '../../scenes/explainers/catalog.ts';
import { ROOT, collectProject, defaultScenario, sceneSlug } from '../lib/explain-project.ts';
import { writeDescriptions, checkBuilt } from './lib/explain-site-describe.ts';
import { headerMarkers, manifestSection, markedSection, replaceHeaderBlocks } from './lib/site-headers.ts';
import { buildInputs } from '../lib/build-inputs.ts';
import { checkBuiltOutput } from './lib/explain-built-files.ts';
import {readArtifact, catalog as parseCatalog, catalogEvidence} from '../lib/explain-artifacts.ts';
import { checkPageId, isWholeCollection, onlyIds, selectExport } from './lib/explain-export-selection.ts';
import { restingCardPngs } from '../lib/explain-shots.ts';
import { useProjectLettering } from '../lib/explain-lettering.ts';
import { galleryPage, galleryTokens } from './lib/explain-gallery.ts';
import { offPath } from '../../explain/script.ts';
import { byCodeUnit, exists, listTree, posixPath, readOptional, sha256 } from '../lib/hash.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    path: { type: 'string', default: '/projects/rayner' },
    origin: { type: 'string' },
    only: { type: 'string' },
    entry: { type: 'string' },
    from: { type: 'string' },
    index: { type: 'string', default: 'gallery' },
    'llms-heading': { type: 'string' },
  },
});
const root = positionals[0];
if (!root)
  throw new Error(
    'usage: npm run site:export -- <site-root> [--path /projects/rayner] [--origin https://example.org] [--only id,id] [--entry id] [--from built-directory] [--index gallery|none] [--llms-heading "Heading"]',
  );
// `none`: the host serves its own page for the collection, so no generic gallery is written at <path>/index.html.
if (values.index !== 'gallery' && values.index !== 'none')
  throw new Error(`--index must be gallery (the default) or none, not ${values.index}`);
const heading = values['llms-heading'];
if (heading !== undefined && (!heading.trim() || /[\r\n]/.test(heading) || heading !== heading.trim()))
  throw new Error('--llms-heading must be one line of text, without leading or trailing spaces');
const origin = values.origin;
// Link previews need absolute https URLs: crawlers fetch the pictures from the public site.
if (origin && !/^https:\/\/[^/]+\/?$/.test(origin))
  throw new Error(`--origin must be an https site origin like https://example.org, not ${origin}`);
const path = values.path.replace(/\/$/, '');
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(path))
  throw new Error('--path must be an absolute URL path without dot segments');
const destination = resolve(root);
const built = resolve(values.from ?? join(ROOT, 'out/explainers'));
const inputs = await buildInputs(ROOT);
const only = onlyIds(values.only);
const selected = selectExport(
  only,
  await readArtifact(join(built, 'catalog.json'), parseCatalog),
  await readArtifact(join(built, 'evidence.json'), catalogEvidence),
  values.entry,
);
const items = EXPLAINERS.filter((item) => selected.ids.includes(item.id));
if (items.length !== selected.ids.length || items.some((item, i) => item.id !== selected.ids[i]))
  throw new Error('Built catalog and checkout explainers mismatch');
// A host's project page reads these; demos:build has written them since catalog facts existed.
if (!selected.catalog.facts) throw new Error(`${join(built, 'catalog.json')} has no facts: run npm run demos:build`);

// Refuse an explainer whose scene, scene folder or engine changed since demos:build built it;
// check selected pages before staging and again before replacement.
const collection = isWholeCollection(items);
for (const { id } of items) await checkBuilt(join(built, id), join(ROOT, 'scenes/explainers', id), inputs.hash);
await checkBuiltOutput(
  built,
  items.map((e) => e.id),
  { collection, subset: true },
);

// Validate an isolated copy before changing any of the host's files.
await mkdir(dirname(destination), { recursive: true });
const staging = await mkdtemp(join(dirname(destination), '.rayner-export-'));
const target = join(staging, path);
try {
  // Stage only the new catalog; copying the old tree would keep removed lessons public.
  if (await exists(join(destination, 'llms.txt')))
    await copyFile(join(destination, 'llms.txt'), join(staging, 'llms.txt'));
  await mkdir(target, { recursive: true });
  const blocks: string[] = [];
  let shared = 0;
  // The pages load one shared runtime from beside them (demos:build writes it); it is cached for good.
  const runtimes = (await readdir(built)).filter(isRuntimeFile);
  if (runtimes.length !== 1) throw new Error(`${built} should hold one shared runtime, not ${runtimes.length}: run npm run demos:build`);
  const runtime = runtimes[0]!;
  await copyFile(join(built, runtime), join(target, runtime));
  blocks.push(`${path}/${runtime}\n${Object.entries(RUNTIME_HEADERS).map(([k, v]) => `  ${k}: ${v}`).join('\n')}`);
  for (const { id } of items) {
    const page = join(built, id + '.html');
    if (!(await exists(page))) throw new Error(`Missing ${page}: run npm run demos:build first`);
    if (!(await readFile(page, 'utf8')).includes(`<script src="${runtime}"></script>`)) throw new Error(`${page} does not load ${runtime}: run npm run demos:build`);
    const share = JSON.parse(await readFile(join(built, id, 'steps.json'), 'utf8')) as ShareManifest;
    // With an origin, the page carries the same preview tags as its share pages, for its cover step.
    if (origin)
      await writeFile(
        join(target, id + '.html'),
        publishedPage(await readFile(page, 'utf8'), share, origin, path),
      );
    else await copyFile(page, join(target, id + '.html'));
    await copyFile(join(built, id + '.png'), join(target, id + '.png'));
    await writeEmbedFiles(target, built, share, origin, path);
    await mkdir(join(target, id), { recursive: true });
    const project = await collectProject(join(ROOT, 'scenes/explainers', id), { write: false });
    checkPageId(id, sceneSlug(project));
    const scenario = defaultScenario(project);
    await useProjectLettering(project);
    for (const s of share.steps) {
      const index = scenario.trace.steps.findIndex((step) => step.step === s.step), step = scenario.trace.steps[index];
      if (!step || offPath(scenario.trace.steps, index)) throw new Error(`Invalid public step: ${id}/${s.step}`);
    }
    // Every shared step's card from one run of the scene.
    const cards = await restingCardPngs(scenario.Scene, new Set(share.steps.map((s) => s.step)));
    for (const s of share.steps) {
      await writeFile(join(target, id, s.step + '.png'), cards.get(s.step)!);
      if (origin) await writeFile(join(target, id, s.step + '.html'), sharePage(share, s, origin, path));
      shared++;
    }
    const headers = JSON.parse(await readFile(join(built, id + '.html.headers.json'), 'utf8')) as Record<
      string,
      string
    >;
    const lines = Object.entries(headers)
      .map(([k, v]) => `  ${k}: ${v}`)
      .join('\n');
    // The host serves /x.html at /x, so the rule covers both spellings.
    blocks.push(`${path}/${id}\n${lines}\n\n${path}/${id}.html\n${lines}`);
  }
  await copyFile(join(built, 'loader.js'), join(target, 'loader.js'));
  if (collection)
    await copyFile(join(built, 'embed-lab.html'), join(target, 'embed-lab.html'));
  if (values.index === 'gallery')
    await writeFile(join(target, 'index.html'), galleryPage(selected.catalog, await galleryTokens(ROOT), collection));
  await writeFile(join(target, 'evidence.json'), JSON.stringify(selected.evidence, null, 2) + '\n');
  await writeFile(join(target, 'catalog.json'), JSON.stringify(selected.catalog, null, 2) + '\n');
  // For agents: each explainer's describeExplainer object as <id>.json beside its page, and llms.txt at the site root.
  const described = await writeDescriptions(staging, path, items, built, origin, heading);
  console.log(
    `Wrote ${items.length} <id>.json files (${described.json} bytes) and ${join(resolve(root), 'llms.txt')} (${described.llms} bytes).`,
  );
  if (origin) {
    const { pages, problems } = await checkCards(staging, origin, path, selected.ids);
    if (problems.length) throw new Error(`Link preview tags are wrong:\n${problems.join('\n')}`);
    console.log(
      `${pages} pages carry every Open Graph and Twitter card tag, with their pictures at the declared size`,
    );
  }
  // This collection's block of the shared _headers, between comments that name its path.
  const rules = blocks.join('\n\n');
  const headers = markedSection(headerMarkers(path), rules);
  const headersFile = join(ROOT, 'out/site-headers.txt');
  const manifestFiles = [];
  for (const entry of await listTree(target)) {
    if (!entry.isFile() || entry.name === 'deployment.json') continue;
    const file = join(entry.parentPath, entry.name);
    const name = posixPath(file.slice(staging.length));
    manifestFiles.push({
      path: name,
      sha256: sha256(await readFile(file)),
    });
  }
  const hostHeaders = (await readOptional(join(destination, '_headers'), 'utf8')) ?? '';
  const ownedPaths = [`${path}/${runtime}`, ...items.flatMap(({ id }) => [`${path}/${id}`, `${path}/${id}.html`])];
  const publishedHeaders = replaceHeaderBlocks(hostHeaders, path, rules, ownedPaths);
  await writeFile(join(staging, '_headers'), publishedHeaders);
  // Version 2: the shared _headers and llms.txt are pinned by this collection's own section of each,
  // not by the whole file, so exporting another collection to the same site leaves this manifest valid.
  await writeFile(
    join(target, 'deployment.json'),
    JSON.stringify(
      {
        version: 2,
        path,
        build: inputs,
        files: manifestFiles.sort((a, b) => byCodeUnit(a.path, b.path)),
        sections: [
          manifestSection('/_headers', path, publishedHeaders, sha256),
          manifestSection('/llms.txt', path, await readFile(join(staging, 'llms.txt'), 'utf8'), sha256),
        ],
      },
      null,
      2,
    ) + '\n',
  );

  if ((await buildInputs(ROOT)).hash !== inputs.hash) throw new Error('Build inputs changed during export');
  for (const { id } of items) await checkBuilt(join(built, id), join(ROOT, 'scenes/explainers', id), inputs.hash);
  await checkBuiltOutput(built, items.map(item => item.id), {collection, subset: true});

  // Replace the dedicated subtree, then its host-level sidecars. Roll back on an I/O failure.
  await mkdir(dirname(join(destination, path)), { recursive: true });
  const backup = join(staging, '.previous');
  const hadTarget = await exists(join(destination, path));
  const previousLlms = await readOptional(join(destination, 'llms.txt'));
  const hadHeaders = await exists(join(destination, '_headers'));
  if (hadTarget) await rename(join(destination, path), backup);
  try {
    await rename(target, join(destination, path));
    await copyFile(join(staging, 'llms.txt'), join(destination, 'llms.txt'));
    await copyFile(join(staging, '_headers'), join(destination, '_headers'));
  } catch (error) {
    await rm(join(destination, path), { recursive: true, force: true });
    if (hadTarget) await rename(backup, join(destination, path));
    if (previousLlms) await writeFile(join(destination, 'llms.txt'), previousLlms);
    else await rm(join(destination, 'llms.txt'), { force: true });
    if (hadHeaders) await writeFile(join(destination, '_headers'), hostHeaders);
    else await rm(join(destination, '_headers'), { force: true });
    throw error;
  }
  await writeFile(headersFile, headers);
  console.log(
    `Exported ${items.length} explainers and ${shared} step pictures to ${join(destination, path)}` +
      (origin ? `, with a share page for each step` : '; pass --origin to add a share page for each step') +
      `\nUpdated ${join(destination, '_headers')} by replacing this collection's URL rules. Header recipe: ${headersFile}.`,
  );
} finally {
  await rm(staging, { recursive: true, force: true });
}
