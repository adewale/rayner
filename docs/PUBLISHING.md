# Publishing

How to put a built page on a website. The contracts it relies on (URL parameters, the resize, step and goto messages, and headers) are in [the reference](REFERENCE.md).

## Publish a page

1. Review every scenario and retain the exact reviewed page:

   ```sh
   rayner review scene.ts --out public/cache.html
   ```

   Review runs the checks and served-reader audit, then saves the reviewed HTML, receipt, header recipe and `loader.js`. Test the model and inspect the screenshots under `out/review/<id>/` too. A failed review removes the success receipt and leaves the previous published page alone.

   The `rayner` command comes with the `rayner` package; in a checkout, use `npm run rayner -- review ...`. A host serving the page needs no package. The HTML contains every scenario, poster, sources and licence notices. It makes no network requests at runtime. Use `build` for an unreviewed draft.

2. Upload `cache.html` to any static host, with `loader.js` if you will use the loader. The host loader is about 3.3 KB minified, with a 9 KB test budget. It loads each page's runtime and embedded fonts inside its iframe.

3. Send the headers in `cache.html.headers.json` as HTTP response headers for that file. The CSP pins the page's inline script and style by hash, so a CDN that rewrites or minifies the HTML breaks it; rebuild instead.
   - `frame-ancestors` works only as a response header, never from a `<meta>` tag. The recipe allows any site to frame the page (`frame-ancestors *`); replace `*` with your own origins to restrict it.
   - Do not send `X-Frame-Options: DENY` or `SAMEORIGIN` for a page other sites embed. CORS headers do not grant framing.
   - The page that embeds it needs the artifact's origin in its own `frame-src`, and the loader's in `script-src` if it uses the loader.
   - The recipe's `Cache-Control` revalidates on every load. Long-lived caching is safe only for a URL that changes when the content does, such as one with the receipt's `artifactHash` in it.

4. A short explainer can also be built as a [still page](PUBLISHING.md#still-page), `rayner build scene.ts --out public/cache.html --still`: resting pictures drawn at build time and no engine, often a fifth of the player page's size.
5. Publishing several pages on one site? Review each with `rayner review scene.ts --out public/cache.html --shared-runtime` (or build it with `rayner build --shared-runtime`), and upload the `rayner-runtime-<id>.js` written beside them. Each page then loads that file instead of carrying its own copy of the runtime, and a reader downloads it once ([shared runtime](PUBLISHING.md#shared-runtime)). Serve it with the headers in its `<file>.headers.json` (`Cache-Control: public, max-age=31536000, immutable`). Keep the runtime beside its pages: copied to a folder together, they also open from disk. A page without its runtime shows its poster, caption and a failure message. Add `--integrity` when the runtime passes through a cache or CDN you do not control: the browser then refuses a runtime whose bytes differ, and the pages work only from a web server, over HTTP or HTTPS, not opened from disk.

## Export the collection

Run `npm run demos:check` and `npm run demos:review` to build and review the complete collection in `scenes/explainers/catalog.ts`. The gallery leads with the `showcase` tier and lists the `gallery` tier behind “More”. Both tiers appear in `llms.txt`. The exported catalog records each lesson’s `tier`. Scenes retained solely as [test fixtures](https://github.com/adewale/rayner/blob/main/docs/TESTING.md#an-explainers-own-evidence) have no catalog entry. They cannot be selected with `--only`.

Prepare all pages with `npm run site:export -- <site-root>`. To prepare only the showcase, use:

```sh
npm run site:export -- <site-root> --only showcase
```

`--only showcase` derives its selection from catalog tiers and keeps the declared product entry. The same alias works for `demos:check`; no hand-maintained list of showcase IDs is needed. A toolchain lesson in the showcase tier (lantern) leads the gallery with the subjects; the other toolchain lessons stay under “Authoring recipes and how Rayner works” in a full export.

You can also build and review just the selected pages in an isolated directory:

```sh
npm run demos:check -- --only python-dict,bloom-filter --out out/showcase
npm run demos:review -- --from out/showcase
npm run site:export -- <site-root> --from out/showcase --only python-dict,bloom-filter --entry python-dict
```

Each page is written as `<id>.html`, so the build and the export refuse two catalog ids that are equal ignoring case (on a case-insensitive host one page would replace the other), and a scene whose `meta.id` is not its catalog id. The exporter checks shared files and selected page bytes against their build pins. Unselected pages need not exist. Full catalog CI still requires every catalog lesson, scenario, resting step and reading width.

`--entry` must name a selected lesson. If omitted, export keeps the catalog entry when selected, otherwise it uses the first requested id. No particular subject is mandatory. The exported catalog, evidence and `llms.txt` report only the selected lessons; complete collection checks remain separate.

Every exported page loads the collection's one shared runtime, `rayner-runtime-<id>.js`, from beside it; export copies that file and gives it a long-lived `Cache-Control` rule in the collection's `_headers` section. Export verifies source and built-file fingerprints before writing. It validates a staging directory, replaces the Rayner subtree, replaces only its own sections of the site's `_headers` and `llms.txt` (see [several collections on one site](#several-collections-on-one-site)) and writes a deployment manifest with file hashes. Each selected lesson gets HTML, a poster, JSON description and embed sizes. Public teaching steps get generated cards and, with `--origin https://example.org`, share pages. Detailed steps retain ordinary query links. Step cards are rendered during export, so excluded lessons incur no card-rendering work.

Export prepares files in the directory you supply. Uploading or deploying those files is a separate step.

For a custom selection, pass explicit IDs to `--only`. Their `toolchain` groups remain in the exported catalog. The complete collection remains available in the repository.

### The exported catalog

The exported `catalog.json` (version 2) contains the product copy, authoring links, titles, groups and counts used by the generated gallery; `totals.scenarios` and each scene's `scenarios` count the scenarios built (version 1 called them `cases`). Each scene's `grounding` gives the evidence label its card shows, and `product.evidence` says what each label means. A host with its own page design can render that data into its template. Regenerate that page as part of the host build, so a new explainer or a changed requirement cannot leave a second catalog behind.

Its `facts` object holds what a project page's panel shows beside the explainers. Each fact is taken from `package.json` or from `PRODUCT` in `scenes/explainers/catalog.ts`, so a host types none of them:

| Fact | Source |
| --- | --- |
| `name`, `version`, `license` | `package.json` |
| `repository` | `package.json` `repository.url`, without `git+` and `.git` |
| `install`, `installGuide`, `requirements` | `PRODUCT`, the same strings as in `product` |
| `publishes` | `PRODUCT.publishes`, the last sentence of `PRODUCT.description` |

```json
"facts": {
  "name": "rayner",
  "version": "0.2.0",
  "install": "Rayner 0.2.0, which these guides describe, is not on npm yet: …",
  "installGuide": "https://github.com/adewale/rayner#quick-start",
  "requirements": "Node 24 or later on Ubuntu or macOS. …",
  "publishes": "One interactive HTML page, with no runtime network requests.",
  "repository": "https://github.com/adewale/rayner",
  "license": "MIT"
}
```

The export refuses a catalog whose facts are missing, empty, unknown, not https URLs where a URL is expected, or different from the `product` copy beside them. The catalog version stays 2, since a reader that ignores `facts` reads the rest as before; a catalog exported before `facts` existed has none, so a host should check for it.

### Several collections on one site

One site can hold several collections from one Rayner checkout, each exported to its own `--path`:

```sh
npm run site:export -- <site-root> --from out/main --path /projects/rayner
npm run site:export -- <site-root> --from out/poppy --path /projects/poppy \
  --only poppy,poppy-discovery --entry poppy --llms-heading "Poppy, explained" --index none
```

Each export replaces everything under its own path, and only its own section of the two files the collections share at the site root:

- **`llms.txt`.** The collection's lists sit between `<!-- rayner:begin <path> -->` and `<!-- rayner:end <path> -->`, under `## <heading>` (`--llms-heading`, default `Explainers`; toolchain lessons go under `## How these are made` with the default heading, else `## <heading>: how these are made`). The first export to a site writes the H1, blockquote and intro line above it. Later exports keep everything outside their own markers, the host's preamble and other collections' sections included. An export appends its section the first time and replaces it in place after that. An `llms.txt` the host wrote is kept and the section appended to it.
- **`_headers`.** The collection's URL rules sit between ``# Rayner explainers at <path>: generated by `npm run site:export`; regenerate rather than edit.`` and `# End of Rayner explainers at <path>.`. Rules outside every marked block are the host's and are kept, except a rule for one of the collection's own pages.

An `llms.txt` or `_headers` from an export before sections were marked migrates on the next export: the unmarked `## Explainers` and `## How these are made` lists and the old `# Rayner explainers: generated by` comment are dropped, with the rules under that comment for the exported path, and the marked section is appended. Other sections the host added stay. Rules for explainers that the old comment did not head, and that are no longer exported, stay until removed by hand.

Delete or edit a marker line only together with its section: an export refuses a begin line that appears twice or has no end line after it.

**The deployment manifest.** Each collection's `<path>/deployment.json` (version 2) pins its own bytes and none of another collection's:

```json
{
  "version": 2,
  "path": "/projects/poppy",
  "build": { "...": "the build inputs" },
  "files": [{ "path": "/projects/poppy/catalog.json", "sha256": "…" }],
  "sections": [
    { "path": "/_headers", "begin": "# Rayner explainers at /projects/poppy: generated by `npm run site:export`; regenerate rather than edit.", "end": "# End of Rayner explainers at /projects/poppy.", "sha256": "…" },
    { "path": "/llms.txt", "begin": "<!-- rayner:begin /projects/poppy -->", "end": "<!-- rayner:end /projects/poppy -->", "sha256": "…" }
  ]
}
```

`files` lists every file under the path except `deployment.json`, by SHA-256 of its bytes. Version 1 also listed `/_headers` there, by the digest of the whole file, so any other export to the site made it stale. Version 2 lists neither shared file in `files`. Each `sections` entry gives the SHA-256 of that collection's section: the bytes from the start of the `begin` line to the newline after the next `end` line, both lines included. To verify a section, find the line equal to `begin`, which must appear once, then the first line after it equal to `end`, and hash that text. Check that `begin` and `end` name the manifest's own path. `tools/repo/verify-live-site.ts` does this (`verifySections` in `tools/repo/lib/site-headers.ts`), and reads version 1 manifests as before. A host's own verifier should do the same. It should check `/_headers` by its section, and accept changes to the rest of the file, which belongs to the host and the other collections.

**The collection's index page.** By default each export writes a generic gallery at `<path>/index.html` and pins it in `files`. A host with its own page for the collection passes `--index none`: no `index.html` is written under the path, so the host neither copies its page over the gallery nor rewrites the manifest. Serve the host's page at `<path>.html` (outside the exported subtree, so exports never touch it) and send `<path>/` to it. Cloudflare's `auto-trailing-slash` HTML handling redirects `<path>/` to `<path>` when `<path>/index.html` does not exist; elsewhere, add a redirect. The full collection's `embed-lab.html` links `index.html`; with `--index none` that link is broken unless the host also redirects `<path>/index.html`.

## Embed a page

Let the loader size the iframe to its content. It is the simplest embed, and the one to use in a blog or documentation column:

```html
<div id="cache-explainer"></div>
<script src="/explainers/loader.js"
        data-src="/explainers/cache.html?step=request&request=miss"
        data-target="cache-explainer"
        data-title="Why a cache changes the request path"></script>
```

In a frame the page draws only the explainer's tile: no background or padding of its own, so your page's background shows around it, and the tile is the only edge. Write no card or border around it. The tile's footer carries "Open the explainer", which opens the page at the reader's step and scenario in a new tab.

Where a script is not allowed, use a plain iframe and give it the page's own height:

```html
<iframe src="/explainers/cache.html?step=request&request=miss&theme=light"
        title="Why a cache changes the request path"
        style="width:100%;height:1080px;border:0;border-radius:12px;display:block"
        allow="fullscreen"
        loading="lazy"></iframe>
```

Take the height from `<id>.embed.json` (below), which gives the page's natural height at 390, 640 and 900 px; `review --out` and `build --embed-sizes` write it. A plain iframe keeps its height and scrolls when the content is taller, and a frame much shorter than the page also makes the picture narrower than the column, since the page keeps the start of the caption on screen: at 640 px tall in a 680 px column, the starter's tile is 372 px wide and 459 px of the page is below the fold. Captions make the page taller on phones. Pass `theme=light` or `theme=dark` to match your page's colour scheme; without it the reader's device scheme is used, and a browser may then paint an opaque background behind the tile. `allow="fullscreen"` lets the reader's Enlarge button work; without it the button is hidden.

The loader starts the iframe at 640 px, then follows the page's height messages, accepting them only from that iframe's window and the page's origin, so several embeds on one page size independently. It adds the iframe and nothing else; the way out is the tile's own footer. With `data-theme` absent or `"auto"` it passes your page's computed colour scheme to the player, so the frame stays transparent; `data-theme="light"` or `"dark"` fixes the player's colours. `data-lang` sets the language of the frame's default title, otherwise your page's `lang`. An application can mount and remove embeds itself:

```js
const dispose = RaynerEmbed.mountExplainer(target, '/explainers/cache.html', { title: 'Cache', height: 640, theme: 'auto' });
dispose(); // removes the iframe and the message listener
```

The loader needs the page on HTTP(S): for a `file:` URL it throws and mounts nothing.

**Paste-to-embed.** `site:export --origin https://your.site` also writes `<id>.oembed.json` beside each page and a discovery link in its head, so a CMS that speaks oEmbed can turn a pasted page URL into the iframe. The response is fixed at 640 px wide with the page's height there; a static host cannot honour `maxwidth`, and the iframe shrinks with `max-width:100%`. Without `--origin` neither the file nor the link is written. `<id>.embed.json`, written with or without `--origin`, gives `{ "schema": 1, "aspect": "16/9", "heights": { "390": n, "640": n, "900": n } }`, the page's framed height at those widths, for a host that sizes its iframe before loading.

**Drive an explainer from the host page.** The loader tells the host each step the reader settles on, and lets the host move the player: a scrolling essay can follow along, or a button elsewhere on the page can show a step or a scenario.

```html
<div id="cache-explainer"></div>
<button id="show-miss">Show a cache miss</button>
<script src="/explainers/loader.js"></script>
<script>
  const target = document.getElementById('cache-explainer');
  const explainer = RaynerEmbed.mountExplainer(target, '/explainers/cache.html', { title: 'Cache' });
  // Each settled step: { step, index, total, settings }. The event bubbles from the iframe.
  target.addEventListener('rayner:step', (event) => console.log('rayner:step', event.detail));
  document.getElementById('show-miss').onclick = () => explainer.goTo('request', { request: 'miss' });
</script>
```

`goTo` is validated inside the page as a URL is, replaces the frame's history entry, and does nothing after `explainer()` has disposed of the embed. `options.onStep` receives the same detail as the event. Messages go only between the host's origin and the artifact's, and only between that iframe and its parent, so two embeds on one page never hear or move each other. The message formats are in [the reference](PUBLISHING.md#host-page-api-v1).

## Check what the host serves

The repository's tests run against local files, so check the deployed page too:

- `curl -sI https://your.site/explainers/cache.html` shows the CSP and `Cache-Control` from the recipe.
- The page opens at the step and scenario in its URL, Next plays, and the current picture has a description.
- With two embeds on one page, opening one picture description resizes only that iframe.
- Inside a frame, your page's background shows at the tile's corners, and the tile's footer has "Open the explainer".
- With `--origin`, `<id>.oembed.json` is served as JSON and the page's head links to it.
- Record the `artifactHash` from the receipt beside the URL you published. For the collection, compare the served bytes with `deployment.json`; valid CSP hashes alone do not prove that the latest reviewed page was deployed.

A loader resize conversation needs an exact HTTP or HTTPS parent origin. A sandboxed host with
an opaque origin, a file URL, or a raw iframe without `parentOrigin` uses a fixed-height iframe
with inner scrolling. Set its height explicitly, using the exported `<id>.embed.json` measurements
at 390, 640 and 900 px as a starting point. Include `allow="fullscreen"` when offering enlargement.
Load one chapter at a time when a series would otherwise load several complete HTML artifacts;
each includes its runtime and fonts. Inspect the actual built byte sizes for the selected chapters.

An author-side `rayner review` checks every scenario standalone at phone and desktop widths and
inside the real loader's iframe at 390 px. Its receipt counts framed steps and sampled live states
separately, and the `framed/` subdirectories retain their screenshots. Caption subjects declared
for the standalone page must also be painted in that frame. A scene edited during review fails
with a changed-source diagnostic. Finish concurrent edits and rerun the review on stable input.

An author-side review also measures the default scenario's initial framed height at 390, 640 and
900 px and writes an `<page>.embed.json` file beside the retained HTML. With `review --out answer.html`,
that file is `answer.embed.json`. The receipt records its path and measured sizes. These are initial
heights for a raw iframe. The loader follows later size changes as the reader moves between steps.

`rayner build scene.ts --out answer.html --embed-sizes` writes the same measured
`answer.embed.json` directly from a build, using Chromium. Omit `--embed-sizes` for a Node-only
build. Measurements describe the default scenario's first step with closed disclosures;
choose enough height for later steps or use the loader when the parent has a usable origin.

### Stage colours and page weight

The chrome's `theme` does not recolour authored artwork. For one stage that reads with both
chrome themes, choose an opaque stage palette with sufficient internal contrast, such as
`stage(this,{style:'blueprint'})`, and draw text with `s.look.ink` on `s.look.paper`. Blueprint's
ink and paper have over 7:1 contrast. Keep the ground opaque and check annotations, muted
labels and accent colours too. Review the page with both `theme=light` and `theme=dark`.
`meta.player.paper` optionally carries the palette into the chrome when contrast permits it.

Portable pages carry their runtime and embedded faces. The Poppy pages reported in issue 101
were 610–690 KB raw each; loading eight at once cost about 5.2 MB before compression. A
[shared runtime](PUBLISHING.md#shared-runtime) moves about 500 KB of each page into one cached
file; the exported collection uses one. Actual
sizes vary with scenes, captured diagrams and lettering. The receipt's `bytes`, `gzipBytes`
and `lettering` report distinguish page weight from requested font subsets. `components` additionally records minified script, style, poster and embedded default-face bytes; the face bytes are already included in the script total. HTTP gzip or
Brotli reduces transfer size but does not remove parsing and memory costs.

Mount one chapter at a time on a series host. Dispose the previous loader mount before
mounting the next, or use a lazy iframe below the fold. An iframe's own visibility does not
unload its runtime. The host loader is separately budgeted below 9 KB; it does not carry the
player or its faces.

## Page

`build` writes one self-contained HTML file: one explainer, all its scenarios, a poster, sources and licence notices. It makes no network requests and uses no storage. With `--shared-runtime` it loads one file beside it instead of carrying its runtime ([shared runtime](#shared-runtime)).

Opening a setting records its drawings, camera and phone layouts together in one pass. Stepping between resting pictures and resizing reuse that recording. The player keeps the two most recent settings. Playing motion, sampling between stops and trying live events can run the scene again. If a new setting fails to load, the page keeps the previous setting and reports the failure.

Diagram payloads are compressed losslessly inside the page and decoded with the browser’s native `DecompressionStream` API before the player starts. Without JavaScript the reader sees the opening poster and caption, plus any sources. Builds enforce limits of 1.5 MiB for raw HTML and 450 KiB for its gzip representation, including the poster, and a scene may have at most 64 scenarios ([settings](REFERENCE.md#settings)), each of which adds to the page. Receipts report `bytes` and `gzipBytes`. Reduce scenarios or split an explanation that exceeds either budget.

### Shared runtime

Every page carries the same engine, player, shaper and embedded faces, about 500 KB of its 620 KB–1.1 MB. `build --shared-runtime` moves them into one file beside the page, `rayner-runtime-<id>.js`, named by a hash of its contents, so every page built by one Rayner version loads the same file and a browser fetches it once. The page keeps its scene code, data, poster, style, sources and licence notices. The collection build and `site:export` build every page this way.

| | Portable page | Shared-runtime page |
| --- | --- | --- |
| Files | One HTML file | The HTML file and the runtime beside it |
| Opened offline, from disk | Works | Works, with the runtime in the same folder |
| Without its runtime, or beside another version's | Not applicable | Shows the poster, the caption and the page's failure message |
| Script policy | Each inline script by its hash | Also `'self'`, for the runtime beside it |
| Bytes a reader fetches | The page | The page, and the runtime on their first page (about 280 KB gzipped); afterwards the page alone, 20–176 KB gzipped across the collection |

The page and its runtime together must fit the page budget. The receipt's `runtime` records the file, its `id`, `bytes` and `gzipBytes`, the combined `firstVisit` and the header to serve it with, which the runtime's own `<file>.headers.json` also holds: `Cache-Control: public, max-age=31536000, immutable`, safe because a changed runtime has a new name. A build removes any other runtime in the output folder that no page there loads. The pictures are the same: the runtime holds one copy of every library module, and the page reads its classes and state from it.

The runtime declares its id, the hash its file is named by, and the page checks it before it starts, so a page runs only beside the runtime it was built with. The id check does not check the file's bytes: a changed file that still declares the id would run. By default the tag carries no Subresource Integrity attribute, because browsers refuse integrity checks on a file opened from disk.

With `--integrity` as well, the tag carries the runtime's SHA-384 integrity hash, and the receipt's `runtime.integrity` records it. The browser then refuses a runtime whose bytes differ, for example one altered by a cache or CDN in front of the site, and the page shows its failure message. Such a page works only from a web server, over HTTP or HTTPS: opened from disk, it shows the failure message too. The runtime must come from the same site as the page, as it does from beside it; a runtime moved to another domain would also need a `crossorigin` attribute and CORS headers, which Rayner does not add. Use it for pages you serve, when the runtime passes through anything you do not control.

### Still page

`build --still` writes a page with no engine. The build plays every scenario, draws each step's resting picture as SVG, and keeps the words `describe` gives for it: title, caption and picture description. A script of about 4 KB steps through them. Pictures that are identical in any two steps are stored once.

| | Player page | Still page |
| --- | --- | --- |
| Motion, close-ups, predictions, Try it here, Compare, essay | Yes | No: resting pictures only |
| Settings, links to a step (`?step=` and the settings), keyboard, the host API and `loader.js` | Yes | Yes |
| Without JavaScript | The first picture and caption | The same |
| Size | At least about 570 KB, 225 KB gzipped, mostly the engine and faces | Grows with its pictures |

A still page suits a short explainer. The tutorial starters come out at 190–580 KB, 30–81 KB gzipped, against about 225 KB gzipped for their player pages. A long explainer's pictures outweigh the engine: `token-bucket` is 250 KB gzipped either way, and `bloom-filter`'s still page is over the page budget, which the build says. Its receipt has `"kind": "still"` and counts `pictures` and `pictureBytes`. `review` checks the player page; check a still page by opening it.

### URL parameters

| Parameter | Effect |
| --- | --- |
| `step=<name>` | Open at that step's resting picture |
| `mode=essay` | Read the selected story straight through. Use `rayner.mode=essay` when a scenario setting already uses `mode`. |
| `<setting id>=<value>` | Choose a scenario; missing settings use defaults |
| `theme=light\|dark\|auto` | Player chrome only; default `auto`, the device's scheme. The loader passes the host page's scheme |
| `parentOrigin=<origin>` | Set by the loader; the exact HTTP(S) origin that receives resize and step messages and may send goto messages |

Unknown setting IDs are ignored. An unknown value for a declared setting resets every setting to its default, and a notice names what was wrong. A step the scenario lacks opens the first step, with a notice. Events in `sent` are checked against the step's machine before anything is drawn: the longest prefix it takes is replayed, and a notice names the first event it refused or that is past where the story stops; events for a step with no machine are left out, with a notice. Showing another step, switching scenarios or opening a link without `sent` clears the events. Switching scenarios keeps the step by name. Back and forward restore scenario, step and events. Copy link keeps scenario, step and events and drops `parentOrigin`. On a page `site:export --origin` published, `<meta name="rayner:share">` names the share base and `<meta name="rayner:share-steps">` lists the published teaching steps. Copy link uses `<origin><path>/<id>/<step>` only for a listed step in the default scenario with no events sent. Other scenarios and detail steps retain query links. A share link drops `theme`.

### Read as essay

Choose **Read as essay** in the standalone player’s header to open the same scenario at the current section. For example, `hanoi.html?disks=3&mode=essay` lays out the three-disk argument. The essay uses the titles, captions and resting pictures recorded for that scenario. The main argument comes first. Supporting steps open under a separate disclosure. The player adds playback and sound.

**Compare** keeps a reference picture in place. Choose another moment or change one setting for that picture alone. The alternative uses the same named step in the selected scenario. If the step is absent, the page explains that absence. The control never substitutes another step at the same index. The two most recently requested alternate scenarios are cached.

**Try it here** can expose a slider for a recorded sequence or continuous motion.

The reader draws independent stills from the recorded scenario when advancing. It retains playback for a continuous interval, its landing, model moves and authored transitions. These behaviours require no additional author declarations.

**Open player** under a picture returns to that step. Returning to the original step keeps a supplied move or frame. Choosing a different step or changing the scenario drops that history.

### The tile

The interactive player is one tile. Everything the page shows is inside one bounded object with one edge and one surface: the card's header (the title, the page's one `h1`, and the scenario picker) over a rule, the stage mounted under it, the stepper row, the step's words, then closed rows for the steps (on a narrow page) and any sources, and a footer. By default, on a page at least 1100 px wide the steps rail is the tile's second pane, behind a rule that runs the tile's height; its list stays in view as the page scrolls. The footer holds the Rayner mark, linking to the project, and, inside any frame, **Open the explainer**, which opens the page at the reader's step and scenario in a new tab. Nothing is drawn over the stage. Outside the tile a standalone page has only its background. The player defaults to neutral greys with an ink primary action. Opt in on one explainer with `static meta = { …, player: { accent: true, paper: true, corners: 'square', minStageWidth: 880 } }`. All fields are optional: `accent` takes the current scenario's stage palette accent; `paper` uses its paper for the page and tile surface (replacing the former automatic 10% tint); `corners` is `'rounded'` (default) or `'square'`. Without a stage, colour cues stay neutral.

`meta.player.minStageWidth` sets a standalone page's preferred minimum stage width in CSS pixels, including in **Enlarge**. Only positive, finite numbers take effect; values above 4096 are capped. The floor stays within the available page width without horizontal scrolling, and stages below 600 px retain their close-ups. Above the default 1100 px breakpoint, the steps list stays below the card until the content area can hold the floor plus its 300 px rail. An 880 px floor needs 1180 px of content width, with additional room for page padding and scrollbar space. Wide standalone pages that opt in reserve native scrollbar space so opening content cannot make the rail repeatedly switch positions. The setting is written into that page's hashed stylesheet; pages without it retain their existing sizing, and raw iframes and loader embeds retain host-driven sizing. A short standalone window may need scrolling to reach **Next**. For example, periodic-groups opts into 880 px to keep its smallest full-table labels at least 12 px at 1280×720 and 1366×768; this does not guarantee legibility at every viewport width.

Colour cues accept opaque hex colours only. Each theme checks them independently: paper must retain text 7:1, secondary text 4.5:1 and the neutral accent 3:1; accent must reach 4.5:1 against the page, tile and its button text (it also colours small links). A rejected cue uses that theme's neutral default. A light palette will usually fall back in dark mode; an explicit `?theme=light` or `?theme=dark`, including in a frame, selects the matching checked cues. The build writes the default scenario's cues into the CSP-hashed stylesheet; scenario changes update the same custom properties. These cues affect only that explainer page. Each scenario's paper is in its [description](TESTING-REFERENCE.md#describe) as `paper`.

### Controls and accessibility

The player keeps the title, picture, navigation and explanation in one card. **Next** plays a step and stops on its resting picture. Previous returns to the preceding step; a step-bar segment opens its named step. The bar counts teaching steps, not elapsed time. Implementation notes remain under **Details and sources** and retain direct links.

On a phone, **Next view** changes the framing of the current picture. It leaves the narrative step, model and link alone. Rayner can fit a readout into one view even when nearby source code needs more magnification. A live step also offers close-ups of unchanged labels, so a reader can consult the rules after trying an event. The whole picture keeps the spatial relationships the author drew.

Next stays above the prose so caption length does not move it. The current step's number, title and line lead into its caption in normal flow. On phones, zoom, copy-link and fullscreen tools follow the explanation; on wider pages they sit beside Next. Score audio controls remain immediately below their picture. The stage is keyboard-focusable, names its current subject and exposes a picture description. During playback it is marked `aria-busy`.

Live event controls sit beside the picture in the wide rail. On narrow pages they follow the picture's navigation and precede the prose, so an event's result and its button can remain visible together.

Scenarios appear beside the title. By default, the step list is a side rail at widths of at least 1100 px and a closed **All n steps** disclosure below the words otherwise. A standalone width floor can defer the rail until it fits beside the picture.

A scene with [`meta.watch`](REFERENCE.md#scene) shows selected readouts below the caption: true model changes and current local, shown or derived values. Mixed rows use “At this step”; model-only deltas use “What changed”. Empty rows are hidden. Headings and captions use their natural height; they do not reserve space for another step's longer prose. On a standalone page the stage's height cap leaves room for the header, the stepper row, the step heading and the first two lines of the caption, so a reader at 1280 × 800 or 1366 × 768 sees the picture and the start of what it means without scrolling.

Drag the step bar to inspect the main story in either direction. Each segment is a real stop. Optional details stay in the steps list. Clicking a segment still jumps there, and dragging across many stops leaves a single address in browser history.

When the path includes [timed steps](VIEWS.md#one-clock-several-pictures) or a guided sequence with several events in one `send` array, a slider replaces the segments. The focused slider’s arrows move by a frame, a completed move or a still. Home and End reach the ends of the story. Previous goes directly to the earlier stop. Next from inside a step lands on its endpoint. A copied link preserves a frame (`?step=high&rayner.frame=60`) or a move within that step (`?disks=3&step=clear&rayner.move=2`). A plain step link opens at rest. The reader’s own moves use the separate `sent` history. A guided move is an observation of the author’s route. Live controls become available at the authored landing.

The steps rail and the step bar name a teaching step only once the reader has reached it, or a later step: until then the rail shows its number ("Step 4") without its line, and its bar segment is named "Step 4 of 10". A later title such as "Answer: …" therefore cannot answer an earlier question. Reached steps stay named across scenarios, by step name. A scene whose rail is a reference outline rather than a sequence of questions can show every title from the start with `static meta = { …, player: { outline: true } }`.

Predictions and reader questions are author metadata. Playback does not pause to collect answers. Readers can return to an earlier step or choose another authored setting.


At the last resting step, Next becomes **Start again**. A scene with settings also offers **Try ‘Option’**, which opens the next option of its first setting from step one. On phones this secondary action sits with the tools after the explanation. The right-arrow key does nothing at the end.

The player ignores event lists in old links. It restores the recorded story at the selected step.


Previous, Next, Zoom in, Zoom out and Whole picture name their key in their tooltip ("Next step (→)") and in `aria-keyshortcuts`. The footer carries one quiet, permanent line between the mark and the way out: "← → to step · drag to explore" on a fine pointer, "Drag to explore · tap to jump" on a coarse one, chosen by `matchMedia('(pointer: coarse)')` and followed as it changes. The page stores nothing, so the hint is never dismissed; it wraps on a narrow card and is hidden at 360 px and under.

The steps rail shows words only. Pictures of each step, drawn in the reader's browser in idle time, were built and measured against a budget and left out: at 4× CPU throttling some of their tasks took 92 to 246 ms of main-thread time, over the 50 ms allowed ([the evidence](https://github.com/adewale/rayner/blob/ce11e0ac611cc7b4babc24a573039ef96f179c3f/docs/evidence/player-guidance/README.md)).

The stage's accessible description is a one-sentence summary of the picture. "What the picture shows", under the caption, opens the full description: each diagram, card, code panel and described drawing, with what is marked, dimmed or changed in this step.

The stage takes focus from Tab or a click. With the stage focused, `+`, `-` and `0` zoom and reset, and arrow keys pan when zoomed. Otherwise left and right arrows change step, except on a button, link or field; on a page that has just loaded, before the reader clicks anything, they change step too. In a frame the arrows work once the frame has focus, so the page never takes a key from its host. In the step bar only the current segment is a Tab stop; there left and right arrows change step, Home and End go to the first and last step, and focus follows the current segment. Pinch, Ctrl-scroll and double-click zoom; when zoomed, drag pans and a click recentres on the point clicked. Zoom goes up to 6×, keeps its place across steps, and resets when the scenario changes. It narrows the stage's SVG `viewBox` inside the author's camera (`ReaderSink` in `app/embed-zoom.ts`) rather than scaling the element, so the drawing stays sharp, the page does not move, an author's camera move keeps playing under it, and **Whole picture** shows the author's frame. A stage under 600 px wide is taller than the picture's 16:9 when the scenario on show has close-ups, so a close-up shows the picture's full height where it fits, and a step needs fewer views: as tall as the scenario's most zoomed close-up uses, up to 4:5, and the same height on every step of the scenario. A scenario with no close-ups at that width (every label already reads at 12 px on the whole picture) keeps a 16:9 stage, so the whole picture, and a live step, fill it. The stage is never shorter than 16:9, and on a standalone page never so tall that the stepper row and the caption's first lines leave the screen. The margin around the picture is the scenario's paper. On such a stage, each step opens on a close-up of what it changed (what it brought new before what it only moved or scaled, such as a panel carried aside), zoomed whenever a label near the change is under 12 px so that it reads at 12 px, and kept below the heading the stage draws, zooming a little further when that is what it takes. On screens of every size the step number, title and line appear beneath the controls. Resizing preserves the drawing. A view count and **Next view** button, in one row under the stepper row, let readers inspect the step's other close-ups without advancing the step. The row is hidden when the step has one view. On a step with more than one view the footer's hint says how Next view differs from Next, and Next view names that hint as its description. The close-ups that show what the step newly [emphasised](REFERENCE.md#the-phones-opening-emphasis-and-review-subjects) come right after the first, then the rest of the change, each group in reading order from the first. The small map moves through the same views. On a phone, choose **Whole picture** beside **Next view** to see the context. Tap a part of the picture to go straight to a close-up that contains it. The step and its model state stay the same. **Whole picture** shows the author's frame and keeps it for later steps, and the crosshair button brings close-ups back. A vertical swipe scrolls the page; a sideways drag or a pinch moves the view. With reduced motion, the previous picture crossfades into the step's resting picture instead of playing.

Tab order follows the card: scenario picker, stage and optional audio controls, step navigation, explanation disclosure, secondary tools on phones, steps row (narrow), sources when present, then footer links. On wider pages the secondary tools sit with step navigation. On a wide page the rail pane follows the card, so its list comes after the footer.

### Embedding

- **Framed mode.** Inside any frame the page marks its root `data-framed` before its body is laid out (a one-line inline script, pinned by its own hash in the CSP). Its body is then transparent and `#content` unpadded, so the host's background shows around the tile and at its rounded corners; the tile keeps 1 px inside the frame so its edge is drawn.
- **Colour scheme.** A browser may paint an opaque canvas under a cross-origin frame whose colour scheme differs from its host's. The loader therefore resolves `theme` `auto` (or none) to the host page's computed `color-scheme` (dark when it allows only dark, or allows dark and the device prefers it; otherwise light) and passes it as `?theme=`. A raw iframe should pass `?theme=light` or `?theme=dark` to match its host; without it the device's scheme is used.
- **The way out.** The loader appends nothing but the iframe. The page's footer carries **Open the explainer** in any frame, with or without `parentOrigin`.
- **Known heights.** `demos:build` measures each page as the loader frames it, at 390, 640 and 900 px wide, default scenario, first step, and writes `out/explainers/<id>/embed.json`: `{ "schema": 1, "aspect": "16/9", "heights": { "390": n, "640": n, "900": n } }`. `site:export` copies it beside the page as `<id>.embed.json`.
- **oEmbed.** With `--origin`, `site:export` writes `<id>.oembed.json`, a `rich` oEmbed 1.0 response fixed at 640 px wide (a static host cannot honour `maxwidth`; the iframe shrinks with `max-width:100%`) whose height is `heights["640"]` and whose thumbnail is the poster, and puts `<link rel="alternate" type="application/json+oembed" …>` in each page's head.

### Resize protocol v1

```ts
{ type: 'rayner:resize', version: 1, height: 742 }
```

- The page measures its content root, rounds up, and posts only changed heights, only while framed, and only to the exact `parentOrigin`. It measures on load, on each `ResizeObserver` callback, and whenever the player settles on a step, because browsers can stop rendering an offscreen cross-origin iframe.
- The parent accepts a message only when `event.origin` equals the artifact's origin and `event.source` is that iframe's window. Origin alone cannot tell two embeds from the same host apart.
- Only that type and version, with an integer height from 1 to 100,000, is accepted. The message carries nothing else.

### Host-page API v1

Under the same rule as the resize message (framed, with a valid `parentOrigin`; accepted only from the expected origin and window), the page and its host exchange two more messages:

```ts
// Page → host, on every settled step. Nothing else: no captions or other content.
{ type: 'rayner:step', version: 1, step: 'request', index: 3, total: 4, settings: { request: 'miss' } }
// Host → page.
{ type: 'rayner:goto', version: 1, step?: 'request', settings?: { request: 'miss' } }
```

- The page posts `rayner:step` to `parentOrigin` wherever it dispatches its own `rayner:step` document event: once per settled step. `index` counts from 0. The index and total refer to the complete source sequence, including optional detail steps. The player’s main step bar counts only the teaching path; use the stable `step` name to address either kind of step.
- The page accepts `rayner:goto` only when `event.origin` is `parentOrigin` and `event.source` is `window.parent`, and ignores every other message. It validates the step and settings as it validates URL parameters: an undeclared setting id is ignored, an unknown value resets the settings to their defaults with the same notice, and a step the scenario lacks opens the first step with a notice. Given settings replace those of the scenario on show; a request without a step keeps the step by name. The navigation replaces the frame's history entry rather than adding one.
- A raw iframe without `parentOrigin` neither posts nor accepts these messages.
- The loader dispatches `new CustomEvent('rayner:step', { bubbles: true, detail })` on the iframe for each accepted step message (`detail` is `{ step, index, total, settings }`) and calls `options.onStep(detail)`. `mountExplainer` returns its dispose function with a `goTo(step?, settings?)` method that posts `rayner:goto` to the artifact's origin; after dispose it does nothing. The script-tag form dispatches the same event. Parsing and validation are pure functions in `app/embed-protocol.ts`.

### Headers

`<page>.html.headers.json` is the response-header recipe: a CSP that pins the inline script and style by SHA-256, `connect-src 'none'`, no fonts, base or objects, and `frame-ancestors *`, plus `Cache-Control: public, max-age=0, must-revalidate`. `<page>.html.receipt.json` is the receipt: what the build produced, from which inputs. Its fields:

| Field | What it records |
| --- | --- |
| `version` | The receipt's format, 1 |
| `scene`, `title` | The explainer's id and page title |
| `sourceHash` | The scene's code bundled with what it imports from its own folder, the engine left out, with the checkout's and the author's folders replaced so the hash is the same wherever it is built |
| `engine` | A fixed label for the engine's lineage (`lantern@2c7bad5+explainer`), not a hash |
| `agenticMermaid` | The Agentic Mermaid release whose capture the snapshots replay |
| `snapshotHashes` | One hash per diagram snapshot the page carries |
| `letteringHash` | The outline lettering snapshot's hash, for a page that uses the [outline workflow](LETTERING.md) |
| `artifactHash` | The page's own hash |
| `scenarios` | Each scenario's `settings`, number of `steps` and `duration` |
| `bytes`, `gzipBytes` | The page's size, raw and gzipped, held to [the page budget](#page) |
| `headers` | The response headers above, as the header recipe holds them |
| `lettering` | For a page that asked for subset lettering, what it weighs ([lettering on request](REFERENCE.md#lettering-on-request)) |
