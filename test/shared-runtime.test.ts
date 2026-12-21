// A page built with the shared runtime: it loads one content-addressed file beside it, carries
// none of the library, and the receipt says what a first visit fetches. Every page carries its
// policy in a <meta> tag too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectProject, ROOT } from '../tools/lib/explain-project.ts';
import { buildExplainer, metaPolicy } from '../tools/lib/explain-build.ts';
import { isRuntimeFile, RUNTIME_GLOBAL, RUNTIME_HEADERS, sharedRuntime, writeRuntime } from '../tools/lib/shared-runtime.ts';

/** A string only explain/diagrams.ts's Diagram class holds. */
const DIAGRAM_ONLY = 'is not a link of this diagram';
const SCENES = ['scenes/tutorial/lru-mru/scene.ts', 'scenes/explainers/agentic-mermaid/scene.ts'];

test('with integrity, the runtime tag carries the SRI hash of the file beside it, and the receipt records it', async () => {
  const out = await mkdtemp(join(tmpdir(), 'rayner-runtime-integrity-'));
  try {
    const runtime = await sharedRuntime();
    const project = await collectProject(join(ROOT, SCENES[0]!), { write: false });
    const pinned = await buildExplainer(project, join(out, 'page.html'), { runtime, integrity: true });
    const text = await readFile(join(out, runtime.file));
    assert.equal(runtime.integrity, 'sha384-' + createHash('sha384').update(text).digest('base64'));
    const tags = [...pinned.html.matchAll(/<script([^>]*)>/g)].map((m) => m[1]!).filter((t) => t.includes('src='));
    assert.deepEqual(tags, [` src="${runtime.file}" integrity="${runtime.integrity}"`]);
    assert.equal((pinned.receipt.runtime as { integrity?: string }).integrity, runtime.integrity);
    // Without it the tag and receipt name no hash, so the page also opens from disk.
    const plain = await buildExplainer(project, join(out, 'plain.html'), { runtime });
    assert.ok(!plain.html.includes('integrity='));
    assert.equal((plain.receipt.runtime as { integrity?: string }).integrity, undefined);
    await assert.rejects(buildExplainer(project, join(out, 'portable.html'), { integrity: true }), /integrity applies to a page that loads a shared runtime/);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('a shared-runtime page loads the one runtime file its id names, carries none of the library, and keeps the page budget with it', async () => {
  const out = await mkdtemp(join(tmpdir(), 'rayner-shared-runtime-'));
  try {
    const runtime = await sharedRuntime();
    assert.ok(isRuntimeFile(runtime.file), runtime.file);
    for (const module of ['src/index.ts', 'explain/diagrams.ts', 'app/embed.ts', 'app/embed-audio.ts'])
      assert.ok(runtime.modules.has(module), `the runtime holds ${module}`);
    assert.ok(runtime.text.includes(DIAGRAM_ONLY), 'the runtime holds the diagram code every page may need');
    for (const scene of SCENES) {
      const project = await collectProject(join(ROOT, scene), { write: false });
      const portable = await buildExplainer(project, join(out, 'portable', 'page.html'));
      const shared = await buildExplainer(project, join(out, 'shared', 'page.html'), { runtime });
      // The runtime beside the page is the file its tag names; it declares the id its name carries,
      // which is the hash of its text with the id left out, and the page checks that id.
      const text = await readFile(join(out, 'shared', runtime.file), 'utf8');
      assert.equal(text, runtime.text);
      assert.equal(runtime.file, `rayner-runtime-${runtime.id}.js`);
      assert.equal(createHash('sha256').update(text.replace(runtime.id, 'r'.repeat(16))).digest('hex').slice(0, 16), runtime.id);
      assert.ok(text.includes(`${RUNTIME_GLOBAL}`) && text.includes(`id:"${runtime.id}"`), 'the runtime declares its id');
      assert.ok(shared.html.includes(`=== ${JSON.stringify(runtime.id)}`), `${scene}: the page checks the id`);
      assert.deepEqual(JSON.parse(await readFile(join(out, 'shared', runtime.file + '.headers.json'), 'utf8')), RUNTIME_HEADERS);
      const tags = [...shared.html.matchAll(/<script([^>]*)>/g)].map((m) => m[1]!);
      assert.deepEqual(tags.filter((t) => t.includes('src=')), [` src="${runtime.file}"`], scene);
      assert.ok(!portable.html.includes('src='), `${scene}: the portable page loads nothing`);
      const policy = (r: typeof shared) => (r.receipt.headers as Record<string, string>)['Content-Security-Policy']!;
      assert.match(policy(shared), /script-src 'self' 'sha256-/);
      assert.doesNotMatch(policy(portable), /'self'/);
      // Each page carries its header policy in a <meta> tag, but for frame-ancestors, which a <meta> cannot set.
      for (const r of [portable, shared]) {
        const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(r.html)?.[1]?.replaceAll('&#39;', "'");
        assert.equal(meta, metaPolicy(policy(r)), scene);
        assert.ok(policy(r).endsWith('; frame-ancestors *') && !meta!.includes('frame-ancestors'), scene);
        assert.ok(r.html.indexOf('http-equiv') < r.html.indexOf('<style>'), `${scene}: the policy precedes everything it governs`);
      }
      // The library and its faces are the runtime's, not the page's.
      const components = (r: typeof shared) => r.receipt.components as { embeddedFaceBytes: number; scriptBytes: number };
      assert.equal(components(shared).embeddedFaceBytes, 0, scene);
      assert.ok(components(portable).embeddedFaceBytes > 100_000, scene);
      assert.ok(!shared.html.includes(DIAGRAM_ONLY), `${scene}: the page reads the Diagram class from the runtime`);
      assert.ok(components(shared).scriptBytes < components(portable).scriptBytes / 4, `${scene}: ${components(shared).scriptBytes} script bytes`);
      const record = shared.receipt.runtime as { file: string; id: string; bytes: number; firstVisit: { bytes: number }; headers: unknown };
      assert.equal(record.file, runtime.file);
      assert.equal(record.id, runtime.id);
      assert.equal(record.firstVisit.bytes, Buffer.byteLength(shared.html) + runtime.bytes);
      assert.deepEqual(record.headers, RUNTIME_HEADERS);
      assert.equal(portable.receipt.runtime, undefined);
    }
    // Two scenes, one file: what a site's pages share.
    assert.deepEqual((await readdir(join(out, 'shared'))).filter(isRuntimeFile), [runtime.file]);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('writing a runtime removes an older one no page in the folder loads, and keeps one a page still loads', async () => {
  const out = await mkdtemp(join(tmpdir(), 'rayner-runtime-prune-'));
  try {
    const runtime = await sharedRuntime();
    const [stale, loaded] = ['rayner-runtime-0000000000000000.js', 'rayner-runtime-1111111111111111.js'];
    for (const name of [stale, loaded]) await writeFile(join(out, name), '');
    await writeFile(join(out, stale + '.headers.json'), '{}');
    await writeFile(join(out, 'older.html'), `<script src="${loaded}"></script>`);
    await mkdir(join(out, 'unrelated'));
    await writeRuntime(out, runtime);
    assert.deepEqual((await readdir(out)).sort(), [loaded, 'older.html', runtime.file, runtime.file + '.headers.json', 'unrelated'].sort());
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
