import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collectProject} from '../../tools/lib/explain-project.ts';
import {buildExplainer, buildLoader} from '../../tools/lib/explain-build.ts';
import {liveSubjects, reviewLiveStates} from '../../tools/lib/explain-live-review.ts';
import {serve} from '../../tools/lib/explain-serve.ts';
import {launch} from '../../tools/lib/browser.ts';
const options = {skip: process.env.EXPLAIN_BROWSER ? false : 'set EXPLAIN_BROWSER=1 for exact empty-bucket reader gates'};

test('five real simultaneous requests show the required zero-level carrier at every rate, both widths and in the frame', options, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-bucket-zero-'));
  const browser = await launch();
  let server: Awaited<ReturnType<typeof serve>> | undefined;
  try {
    const project = await collectProject('scenes/explainers/token-bucket', {write: false});
    assert.deepEqual(project.scenarios.map(scenario => scenario.values.rate).toSorted(), ['1', '2', '4']);
    await buildExplainer(project, join(folder, 'bucket.html'));
    await buildLoader(join(folder, 'loader.js'));
    server = await serve(folder, 0, 'bucket.html');
    const page = await browser.newPage(), errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    let subjects = 0, standaloneRows = 0, framedRows = 0;
    try {
      for (const scenario of project.scenarios) {
        const picked = (await liveSubjects(scenario)).filter(subject => subject.step === 'later' && subject.sent.length === 5 &&
          subject.sent.every(event => event === 'request'));
        assert.equal(picked.length, 1, `${scenario.values.rate}: exact fifth-request obligation`);
        assert.ok(picked[0]!.frame.targets.some(target => target.name === 'changed: bucket:level'), 'the level stays a required painted subject');
        const standalone = await reviewLiveStates(page, `${server.url}/bucket.html`, scenario, picked);
        assert.deepEqual(standalone.map(row => [row.width, row.sent.length]), [[390, 5], [1180, 5]]);
        const framed = await reviewLiveStates(page, `${server.url}/bucket.html`, scenario, picked, undefined, true);
        assert.deepEqual(framed.map(row => [row.width, row.sent.length]), [[390, 5]]);
        subjects += picked.length; standaloneRows += standalone.length; framedRows += framed.length;
      }
      assert.deepEqual(errors, []);
      assert.equal(subjects, 3);
      assert.equal(standaloneRows, 6);
      assert.equal(framedRows, 3);
    } finally {await page.close();}
  } finally {await browser.close(); server?.close(); await rm(folder, {recursive: true, force: true});}
});
