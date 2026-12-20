// A page built with the shared runtime: it loads one content-addressed file beside it, carries
// none of the library, and the receipt says what a first visit fetches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectProject, ROOT } from '../tools/lib/explain-project.ts';
import { buildExplainer } from '../tools/lib/explain-build.ts';
import { isRuntimeFile, RUNTIME_HEADERS, sharedRuntime } from '../tools/lib/shared-runtime.ts';

/** A string only explain/diagrams.ts's Diagram class holds. */
const DIAGRAM_ONLY = 'is not a link of this diagram';
const SCENES = ['scenes/tutorial/lru-mru/scene.ts', 'scenes/explainers/agentic-mermaid/scene.ts'];

test('a shared-runtime page loads one runtime file by its integrity, carries none of the library, and keeps the page budget with it', async () => {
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
      // The runtime beside the page is the file its tag names, and the tag's integrity is that file's.
      const bytes = await readFile(join(out, 'shared', runtime.file));
      assert.equal('sha384-' + createHash('sha384').update(bytes).digest('base64'), runtime.integrity);
      const tags = [...shared.html.matchAll(/<script([^>]*)>/g)].map((m) => m[1]!);
      assert.deepEqual(tags.filter((t) => t.includes('src=')), [` src="${runtime.file}" integrity="${runtime.integrity}"`], scene);
      assert.ok(!portable.html.includes('src='), `${scene}: the portable page loads nothing`);
      const policy = (r: typeof shared) => (r.receipt.headers as Record<string, string>)['Content-Security-Policy']!;
      assert.match(policy(shared), /script-src 'self' 'sha256-/);
      assert.doesNotMatch(policy(portable), /'self'/);
      // The library and its faces are the runtime's, not the page's.
      const components = (r: typeof shared) => r.receipt.components as { embeddedFaceBytes: number; scriptBytes: number };
      assert.equal(components(shared).embeddedFaceBytes, 0, scene);
      assert.ok(components(portable).embeddedFaceBytes > 100_000, scene);
      assert.ok(!shared.html.includes(DIAGRAM_ONLY), `${scene}: the page reads the Diagram class from the runtime`);
      assert.ok(components(shared).scriptBytes < components(portable).scriptBytes / 4, `${scene}: ${components(shared).scriptBytes} script bytes`);
      const record = shared.receipt.runtime as { file: string; bytes: number; firstVisit: { bytes: number }; headers: unknown };
      assert.equal(record.file, runtime.file);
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
