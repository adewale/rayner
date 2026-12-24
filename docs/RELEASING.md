# Releasing the npm package

This is the maintainer's npm release procedure.

## One package

Each version is one npm package, `rayner`, published from the root `package.json`, as 0.1.0 was. It holds:

- the vocabulary and runtime that scenes and hosts import (`src/`, `explain/` and `extras/`, diagram snapshot replay and lettering replay among them, and their compiled `dist/`, with the vendored shaper in `dist/vendor/glyph.js`), the guides, the skill, the tutorial scenes and the Pythagoras proof;
- the `rayner` command (the package's `bin`), bundled into `dist/tools/`, with the player (`app/`) it bundles into each page, diagram capture (bundled from `integrations/agentic-mermaid/`), lettering capture (`tools/lettering.py`, its requirements, the outline font script, `vendor/glyph-math.js`, `vendor/lettering/`) and the page build's font inputs (`vendor/font-data-sfnt.json`, the embedded faces as SFNT, and `vendor/glyph.pin.json`, the pin of the shaper whose Brotli decoder the page build strips).

It depends on esbuild, TypeScript, Playwright and resvg, at exact versions, for the command; Agentic Mermaid and svgpath, the diagram add-on, are optional peer dependencies at exact versions, which an author installs only to capture diagrams ([add-ons](REFERENCE.md#add-ons)). The checkout installs the two peers as devDependencies at the same versions.

`npm run build` (the package's prepack) runs `build:lib`, which compiles the library into `dist/`, then `build:command` (`tools/repo/build-command.ts`), which bundles the command into `dist/tools/`. The bundle imports the library's compiled modules by relative path (`../src/internal.js`), so the command and the scenes it loads, which import `rayner` (`dist/src/index.js`), share one engine; `rayner` exports only its entry points, and the command is not one of them. Repository-only tooling is in `tools/repo/`; `test/package-boundary.test.ts` checks what the archive contains, that the package depends on exactly the packages the command's bundle imports, that the bundle holds no copy of the library, and that the browser, PNG, diagram-capture and lettering-capture code lies behind dynamic imports. [Publishing](PUBLISHING.md) covers an author's HTML pages.

`rayner@0.1.0` was published on 29 October 2026. Its npm archive and `v0.1.0` tag are immutable. Use a new version for changes; never repack or replace the first release to correct its old “unreleased” changelog heading.

## Validate the archive

Use Node 24 and a clean checkout of the release commit. Review failed scheduled property campaigns using [failure triage](TESTING.md#triage-a-failed-random-campaign); record the repair or explicit release disposition of each unresolved failure. A later green fixed-seed run does not close a random counterexample. Install the optional Chromium, Python and font dependencies listed in the CI workflow and [lettering guide](LETTERING.md), then run:

```sh
npm ci
npm run check
npm run test:full
npm run test:embeds
npm run demos:check
EXPLAIN_BROWSER=1 EXPLAIN_LETTERING=1 npm run release:check
npm run demos:review
```

`release:check` packs the package once. It installs the tarball in a temporary author project with a plain `npm install`, checks that the command runs from its bin link, that the optional peers stay out, that the entry points are the only importable modules and that nothing outside `files` ships, then compiles the public TypeScript API and exercises the command. It checks committed Arabic, Devanagari, maths and replacement-face snapshots without Python or source fonts. With `EXPLAIN_LETTERING=1`, it also captures new Arabic and maths through the installed package. The browser flag also captures a new diagram through the installed command and its add-on.

The command retains `out/release/rayner-<version>.tgz` and `manifest.json`, which records the package name, version, source commit, dirty-tree status and gates run, and the archive's SHA-512 integrity and file list. A dirty checkout can be tested locally, but cannot be published by the workflow. Review the file list and licence notices. Do not repack after testing.

`pack:smoke -- --archive <rayner.tgz>` can retest an existing archive without packing again. In CI, all three compatibility lanes download the primary job’s candidate and use `pack:smoke -- --manifest out/release/manifest.json`. This checks the candidate’s package name, source commit and SHA-512 before installation, then confirms the archive bytes after validation. Consumer installs compile no package source and download no fonts; the PNG and browser dependencies are included, and the gate installs the diagram add-on itself after checking that the command asks for it by name.

The compatibility job checks Node 24 on macOS as well as Ubuntu, including an installed starter preview with the normal authoring dependencies. A configured matrix is not evidence of a successful Mac run: require both platforms to pass before tagging.

Video export is deferred to 0.3 in [PR #36](https://github.com/adewale/rayner/pull/36). It is absent from the 0.2 CLI and archive.

## Enable publishing

Before using `.github/workflows/publish.yml`:

1. Require five CI contexts on main: `check`, `catalog`, `story` and the two Ubuntu compatibility checks. The sixth CI context, `compatibility (macos-26, 24)`, is the one macOS check. It runs the WebKit and Safari checks on Apple silicon and is not required for merging, because GitHub's hosted arm64 pool sometimes assigns no runner for 15 minutes and cancels the job before it runs ([actions/runner#4833](https://github.com/actions/runner/issues/4833)); a merge without it gets a full CI run on main. All six must run and pass on the release commit; the publishing dispatch always runs fresh CI, including when normal prose or identical-tree checks would skip work.
2. The 0.1.0 manual publication completed package ownership bootstrap. Subsequent versions use npm trusted publishing for owner `adewale`, repository `rayner`, workflow `publish.yml`, environment `npm-publish`. Keep the npm account protected with 2FA; do not create a long-lived publishing token.
3. The owner configured `npm-publish` with Ade as required reviewer, no admin bypass and a `v*` tag deployment policy. Self-review is allowed because Ade is the sole reviewer. Verify those settings before relying on them; naming an environment in YAML alone does not create its protections.

Trusted publishing requires npm 11.5.1+; the workflow checks that floor and uses Node 24. Its publishing job alone gets `id-token: write`. The normal CI jobs have read-only repository access. The archive gate also runs on Node 24.0.0 to check the declared minimum; the full browser and capture gates run on the current Node 24 release. npm automatically generates provenance for trusted publishing; `repository.url` must match this public repository.

## Publish a tested version

Update the version in `package.json` and the lockfile together, and date the changelog entry. Merge and validate the release commit, then create its matching `v<version>` git tag. Dispatch **publish** on that tag with operation `publish`, selecting `next` for an initial candidate or `latest` for the default install. Approve its protected `npm-publish` deployment after reviewing the tested commit and archive.

The workflow runs reusable CI, retains the exact tested archive for 90 days, waits for the protected environment, and downloads it into its publishing job. It verifies the tag, source SHA, clean checkout, package name, gates and integrity. It also refuses a version npm already has and an undated changelog entry. Before publishing, it uploads the tested tarball, the manifest, served-story review, size/startup report and WebKit/Safari records to a draft GitHub Release. Every report must name the tagged source commit. It publishes `rayner`, checks the registry serves the tested integrity, then exposes the release. No second build occurs. GitHub Release assets have no Actions-artifact expiration.

If npm succeeds but final release promotion fails, inspect the draft, compare its manifest with `npm view rayner@<version> dist.integrity`, then expose that draft. Do not publish the version again. A failed npm publication leaves the draft and tested bytes available for inspection.

## Preserve an existing publication

For the manual 0.1.0 bootstrap, use the `archive` operation on a branch containing the current workflow:

```sh
gh workflow run publish.yml --ref main -f operation=archive -f version=0.1.0
```

The archive job checks out the existing version tag, downloads the original public npm tarball, checks its registry SHA-512, and runs the tagged installed-package gate with browser and lettering capture enabled. It preserves those exact bytes, a manifest and the validation log on GitHub Releases. This is explicitly retrospective validation, not original publication provenance. It does not call `npm publish`, move a tag, overwrite assets or alter an existing public release.

The job reads every page of the release list, including drafts. It reuses a unique empty draft for the exact tag and refuses a public release, retained assets or duplicate matching records. A failed tag lookup is not permission to create another draft. If duplicate records exist, identify each record by its release ID and inspect its assets before deciding how to recover. Preserve the public release, original archive and tag; do not rerun archival to overwrite evidence or resolve an ambiguous record automatically.

After publication, confirm the version and dist-tag with `npm view rayner version dist-tags dist.integrity --json`, and try installation in a fresh author project. For a candidate, ask an outside author to follow the tutorial before promoting it with `npm dist-tag add rayner@<version> latest`. The README's install section reads the same before and after publication, because npm shows the README from the archive and a published archive cannot change: it tells the reader to check `npm view rayner versions` and to build the archive from a clone until npm lists the version. Do not add or remove an "unpublished" note around a release. The site's install line is `PRODUCT.install` in `scenes/explainers/catalog.ts`, which is not in the archive: after publication, change it to the npm command and export the site again. Bumping the version fails `test/front-doors.test.ts` until `PRODUCT.install` and the archive name in the quick start give the new version. A published name/version pair cannot be reused, so correct mistakes in a new version.

## Prepare the website collection

Use the [curated export instructions](PUBLISHING.md#export-the-collection) to prepare the Oshineye.dev showcase. Review the complete catalog before selecting the showcase. Test fixtures stay outside the export. Export and deployment are separate actions.

## Verify the deployed collection

A git tag, dated changelog or successful validation job records preparation. Confirm npm publication in the registry and website publication on the public origin separately. A workflow waiting for an environment review has not deployed. The owner must review and approve the configured environment; do not bypass that gate to finish a checklist.

Keep the reviewed website export, including its `deployment.json` and private `_headers` file. After the website deployment completes, compare the public site with those local bytes:

```sh
node tools/repo/verify-live-site.ts ../website/site \
  --origin https://your.site --path /projects/rayner \
  --clean-urls --out out/live-site-verification.json
```

Use `--clean-urls` when the host serves reader URLs with and without `.html`. The verifier first checks the local manifest, inventory and hashes, then requires the deployed manifest and every public file to match. It checks response media types for the exported HTML, JavaScript, JSON, PNG, CSS, SVG and text assets; unknown extensions require an explicit verifier update. Textual assets must not declare a charset incompatible with UTF-8. HTML, JavaScript and CSS must allow inline rendering. It checks the actual reader CSP, cache and framing headers against `_headers`, which is host configuration and need not be publicly served. The stable loader URL must revalidate, with no positive shared-cache freshness or stale-while-revalidate window. Requests have bounded concurrency, timeout and response lengths; redirects must stay on the supplied origin. `--concurrency` and `--timeout` adjust the defaults of eight requests and 30 seconds per request.

Keep the receipt outside the reviewed site tree. After validating the arguments and checking that output boundary, the verifier removes an earlier receipt at the same path before checking local or deployed content. It writes a new receipt only after all checks pass. An invalid command line leaves existing files alone. Retain the receipt with the reviewed export and deployment commit. These transport checks supplement the browser, story and startup reports; they do not claim a physical iPhone test or prove reader interaction by themselves.

Sources: [npm publish](https://docs.npmjs.com/cli/v11/commands/npm-publish), [trusted publishing](https://docs.npmjs.com/trusted-publishers), [provenance](https://docs.npmjs.com/generating-provenance-statements).
