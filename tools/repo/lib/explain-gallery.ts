import { htmlEscape } from '../../../explain/trace.ts';
import { stepQuery } from '../../../explain/settings.ts';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Poster frames are curated; opening a tile starts the reader at step one. Under the title, how the model was checked (its script's Grounding line). */
export function galleryTile(item: { id: string; title: string; lang: string; grounding?: { grade: string; label: string } }, lead = false): string {
  const href = `${item.id}.html`;
  const lang = item.lang === 'en' ? '' : ` lang="${htmlEscape(item.lang)}"`;
  const hreflang = item.lang === 'en' ? '' : ` hreflang="${htmlEscape(item.lang)}"`;
  return `<li${lead ? ' class="lead"' : ''}><a href="${htmlEscape(href)}"${hreflang}><img src="${htmlEscape(item.id)}.png" width="960" height="540" alt="" loading="${lead ? 'eager' : 'lazy'}"><span${lang}>${htmlEscape(item.title)}</span>${item.grounding ? `<small class="grounding" data-grade="${htmlEscape(item.grounding.grade)}"${lang}>${htmlEscape(item.grounding.label)}</small>` : ''}</a></li>`;
}

type GalleryCatalog = Pick<import('../../lib/explain-artifacts.ts').Catalog, 'product'> & {scenes: Pick<import('../../lib/explain-artifacts.ts').CatalogScene, 'id' | 'title' | 'lang' | 'group' | 'tier' | 'grounding'>[]};
/** The player stylesheet's design tokens (everything before its body rule), which the gallery and embed lab share. */
export async function galleryTokens(root: string): Promise<string> {
  const css = await readFile(join(root, 'app/embed.css'), 'utf8');
  return css.slice(0, css.indexOf('\nbody{'));
}
/** A full collection leads with its showcase. A subset shows all the selected cards. */
export function galleryPage(catalog: GalleryCatalog, tokens: string, collection = true): string {
  const { product, scenes } = catalog,
    entry = product.entry;
  const text = (key: keyof GalleryCatalog['product']) => (typeof product[key] === 'string' ? (product[key] as string) : '');
  const tile = (item: GalleryCatalog['scenes'][number], lead = false) =>
    galleryTile({ id: item.id, title: item.title ?? item.id, lang: item.lang ?? 'en', ...(item.grounding ? { grounding: item.grounding } : {}) }, lead);
  const featured = collection
    ? scenes.filter((scene) => scene.tier === 'showcase')
    : scenes;
  const topics = [
    ...featured.filter((scene) => scene.id === entry.id),
    ...featured.filter((scene) => scene.id !== entry.id),
  ];
  const more = collection
    ? scenes.filter((scene) => scene.group === 'topic' && scene.tier === 'gallery' && !featured.includes(scene))
    : [];
  // A lesson with no outside check stays, under a heading that says so: most teach arithmetic or an invented case.
  const library = more.filter((scene) => scene.grounding?.grade !== 'none');
  const unchecked = more.filter((scene) => scene.grounding?.grade === 'none');
  const shown = new Set(scenes.map((scene) => scene.grounding?.grade));
  const legend = (product.evidence ?? []).filter(({ grade }) => shown.has(grade));
  const toolchain = collection
    ? scenes.filter((scene) => scene.group === 'toolchain' && scene.tier === 'gallery' && !featured.includes(scene))
    : [];
  const query = stepQuery(entry.settings ?? {}, entry.step || undefined);
  const entryUrl = entry.id + '.html' + (query ? '?' + query : '');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rayner</title><style>
${tokens}
:root{--outline:rgb(0 0 0/.1)}
@media(prefers-color-scheme:dark){:root{--outline:rgb(255 255 255/.1)}}
body{margin:0;background:var(--bg);color:var(--fg)}
main{max-width:1180px;margin:0 auto;padding:40px 16px 64px}
.intro{max-width:68ch;line-height:1.6;margin:0 0 16px}.intro a{color:var(--accent);text-underline-offset:.2em}h1{font-size:clamp(1.75rem,4vw,2.5rem);line-height:1.15;letter-spacing:-.02em;font-weight:650;margin:0 0 32px;text-wrap:balance}
h2{font-size:1.125rem;font-weight:650;margin:64px 0 16px;padding-top:24px;border-top:1px solid var(--line)}
ul.tiles{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:32px 24px}
ul.tiles .lead{grid-column:1/-1}
@media(min-width:760px){ul.tiles .lead{grid-column:span 2;grid-row:span 2}}
.tiles a{display:block;color:inherit;text-decoration:none;border-radius:12px}
.tiles img{display:block;width:100%;height:auto;aspect-ratio:16/9;border-radius:10px;outline:1px solid var(--outline);outline-offset:-1px;transition:transform 200ms cubic-bezier(.23,1,.32,1)}
.tiles span{display:block;margin-top:12px;font-weight:600;line-height:1.35;text-wrap:balance}
.tiles .lead span{font-size:1.25rem}
.tiles small{display:block;margin-top:4px;color:var(--muted);font-size:.875rem;line-height:1.4}
.grounding::before{content:"";display:inline-block;box-sizing:border-box;width:.7em;height:.7em;margin-right:.45em;border:1.5px solid var(--fg);border-radius:50%}
.grounding[data-grade=live]::before{background:var(--fg)}
.grounding[data-grade=recorded]::before{background:linear-gradient(90deg,var(--fg) 50%,transparent 50%)}
.grounding[data-grade=none]::before{border-style:dashed}
.evidence{max-width:68ch;line-height:1.6;margin:0 0 32px;padding:0;list-style:none;font-size:.9375rem}
.library>p{max-width:68ch;line-height:1.6;margin:0 0 24px}
.tiles a:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
@media(hover:hover) and (pointer:fine){.tiles a:hover img{transform:scale(1.01)}.tiles a:hover span{color:var(--accent)}}
.library{margin-top:48px}.library>summary{cursor:pointer;font-weight:600;margin-bottom:24px}.more{display:flex;flex-wrap:wrap;gap:8px 24px;margin:24px 0 0;padding:0;list-style:none}
.more a{color:var(--accent);text-underline-offset:.2em}
footer{margin-top:64px;font-size:.875rem;color:var(--muted)}
footer a{color:inherit}
@media(prefers-reduced-motion:reduce){.tiles img{transition:none}}
</style></head><body><main><h1>Rayner</h1><p class="intro">${htmlEscape(text('summary'))} ${htmlEscape(text('audience'))}</p><p class="intro">${htmlEscape(text('description'))}</p><p class="intro"><a href="${htmlEscape(text('tutorial'))}">Write your first explainer</a>, use the <a href="${htmlEscape(text('reference'))}">authoring reference</a>, or give an agent the <a href="${htmlEscape(text('skill'))}">authoring skill</a>.${text('install') ? ` ${htmlEscape(text('install'))}${text('installGuide') ? ` <a href="${htmlEscape(text('installGuide'))}">Quick start</a>` : ''}` : ''}</p><p><a href="${htmlEscape(entryUrl)}">${htmlEscape(entry.label ?? entry.id)}</a></p>${legend.length ? `<p class="intro" id="evidence">Each card says what its model was checked against:</p><ul class="evidence" aria-labelledby="evidence">${legend.map(({ grade, label, means }) => `<li><span class="grounding" data-grade="${grade}"><strong>${htmlEscape(label)}</strong></span>: ${htmlEscape(means)}</li>`).join('')}</ul>` : ''}<ul class="tiles">${topics.map((t, i) => tile(t, i === 0)).join('')}</ul>${library.length ? `<details class="library"><summary>More subject lessons</summary><ul class="tiles">${library.map((t) => tile(t)).join('')}</ul></details>` : ''}${unchecked.length ? `<details class="library"><summary>Lessons with no outside check</summary><p>These teach arithmetic, geometry or an invented case. Their models are tested, but nobody has compared them with a real system or measurements.</p><ul class="tiles">${unchecked.map((t) => tile(t)).join('')}</ul></details>` : ''}${toolchain.length ? `<details class="library"><summary>Authoring recipes and how Rayner works</summary><ul class="tiles">${toolchain.map((t) => tile(t)).join('')}</ul></details>` : ''}<ul class="more">${collection ? '<li><a href="embed-lab.html">Two embeds on one host page</a></li>' : ''}<li><a href="evidence.json">Build evidence</a></li></ul><footer>A hard fork of <a href="https://github.com/ivarvong/lantern">Lantern</a> by Ivar Vong (MIT). Diagrams drawn by <a href="https://github.com/adewale/agentic-mermaid">Agentic Mermaid</a>, a sister project.</footer></main></body></html>`;
}
