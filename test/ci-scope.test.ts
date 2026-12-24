import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {proseOnly, requiredJobs, completedCampaign, reusableProof} from '../tools/repo/lib/ci-scope.ts';
test('only prose uses the small owner; every tracked executable input forces full validation', () => {
  assert.equal(proseOnly(['README.md', 'docs/TESTING.md', 'skills/rayner-explainers/SKILL.md']), true);
  assert.equal(proseOnly([]), false);
  const files = execFileSync('git', ['ls-files'], {encoding: 'utf8'}).trim().split('\n');
  for (const file of files.filter(path => !path.endsWith('.md')))
    assert.equal(proseOnly(['README.md', file]), false, file);
  for (const file of ['docs/REFERENCE.md', 'docs/TESTING-REFERENCE.md', 'docs/LETTERING.md', 'docs/UPSTREAM.md', 'new-file', '.github/workflows/ci.yml', 'docs/example.json'])
    assert.equal(proseOnly([file]), false, file);
});
test('reusing a campaign requires every owner to have run successfully, the unprotected macOS 26 Safari lane included', () => {
  const jobs = requiredJobs.map(name => ({name, conclusion: 'success'}));
  assert.equal(jobs.length, 10);
  assert.ok(requiredJobs.includes('check-core'));
  assert.ok(requiredJobs.includes('check-browser'));
  assert.ok(requiredJobs.includes('minimum-node-core'));
  assert.ok(requiredJobs.includes('compatibility (macos-26, 24)'));
  assert.equal(completedCampaign(jobs), true);
  assert.equal(completedCampaign(jobs.filter(job => !['check-core', 'check-browser'].includes(job.name))), false, 'an old aggregate success without both workers is not reusable proof');
  assert.equal(completedCampaign(jobs.filter(job => job.name !== 'minimum-node-core')), false, 'a nine-owner campaign cannot stand in for the separate minimum standard worker');
  for (let i = 0; i < jobs.length; i++) {
    for (const conclusion of ['skipped', 'failure', 'cancelled', null])
      assert.equal(completedCampaign(jobs.map((job, j) => i === j ? {...job, conclusion} : job)), false);
    assert.equal(completedCampaign(jobs.filter((_, j) => i !== j)), false);
    assert.equal(completedCampaign([...jobs, jobs[i]!]), false);
  }
});
test('archive and story must bind the same clean, fully validated checkout and Node version', () => {
  const sha = 'a'.repeat(40);
  const story = {sourceCommit: sha, scenarios: 38, stepWidths: 200, consoleErrors: [] as string[], runtimeConnections: [] as string[]};
  const archive = {sourceCommit: sha, dirty: false, node: 'v24.22.1', gates: {package: true, browser: true, letteringCapture: true}};
  const valid = (s = story, a = archive) => reusableProof(s, a, sha, 'v24.22.1');
  assert.equal(valid(), true);
  for (const change of [{sourceCommit: 'b'.repeat(40)}, {scenarios: 0}, {stepWidths: 0}, {consoleErrors: ['broken']}, {runtimeConnections: ['remote']}])
    assert.equal(valid({...story, ...change}), false);
  for (const change of [{sourceCommit: 'b'.repeat(40)}, {dirty: true}, {node: 'v24.0.0'}, {gates: {package: true, browser: false, letteringCapture: true}}])
    assert.equal(valid(story, {...archive, ...change}), false);
  assert.equal(reusableProof({}, {}, sha, 'v24.22.1'), false);
});

test('a prose run reports every required compatibility context, and is never a campaign', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const job = (name: string) => workflow.split(new RegExp(`^  ${name}:$`, 'm'))[1]!.split(/^  [a-z-]+:$/m)[0]!;
  const contexts = (name: string) => {
    const [, os] = job(name).match(/^ +os: \[(.+)\]$/m)!, [, node] = job(name).match(/^ +node: \[(.+)\]$/m)!;
    // Each `- os: …` / `node: …` pair under exclude removes that one combination.
    const excluded = [...job(name).matchAll(/^ +- os: (\S+)\n +node: '?([^'\n]+)'?$/gm)].map(([, o, n]) => `${o}, ${n}`);
    return os!.split(', ').flatMap(o => node!.split(', ').map(n => `${o}, ${n.replaceAll("'", '')}`))
      .filter(combination => !excluded.includes(combination)).map(combination => `compatibility (${combination})`);
  };
  const required = requiredJobs.filter(name => name.startsWith('compatibility'));
  // One macOS job: the Node 24 lane on macOS 26, which runs the WebKit and Safari checks.
  assert.deepEqual(required.filter(name => name.includes('macos')), ['compatibility (macos-26, 24)']);
  const explicit = /^    name: (.+)$/m.exec(job('minimum-node-browser'))![1]!;
  assert.equal(explicit, 'compatibility (ubuntu-24.04, 24.0.0)');
  for (const owner of ['compatibility', 'compatibility-prose']) {
    const matrix = contexts(owner);
    assert.equal(matrix.length, 2); assert.equal(new Set([...matrix, explicit]).size, 3);
    assert.deepEqual([...matrix, explicit].sort(), [...required].sort());
  }
  assert.match(job('compatibility-prose'), /if: needs\.scope\.outputs\.full == 'false'/);
  assert.match(job('compatibility-prose'), /name: compatibility \(\$\{\{ matrix\.os \}\}, \$\{\{ matrix\.node \}\}\)/);

  const prose = requiredJobs.map(name => ({name, conclusion: name === 'check' || name === 'catalog' ? 'skipped' : 'success'}));
  assert.equal(completedCampaign(prose), false);
});

test('CI platform checks consume the early validated candidate and six story shards feed a complete final gate', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const job = (name: string) => workflow.split(new RegExp(`^  ${name}:$`, 'm'))[1]!.split(/^  [a-z-]+:$/m)[0]!;
  for (const name of ['check-core', 'check-browser', 'minimum-node-core', 'compatibility']) {
    assert.match(job(name), /needs: \[scope, package\]/);
    assert.doesNotMatch(job(name), /needs: \[scope, check\]/);
  }
  assert.match(job('package'), /run release:check/);
  assert.match(job('package'), /name: rayner-package-\$\{\{ github.sha \}\}/);
  assert.match(job('compatibility'), /name: rayner-package-\$\{\{ github.sha \}\}/);
  assert.doesNotMatch(job('check'), /run release:check/);
  assert.match(job('check'), /if: always\(\)/);
  assert.match(job('check'), /needs: \[scope, package, check-core, check-browser\]/);
  assert.match(job('story-part'), /part: \[1, 2, 3, 4, 5, 6\]/);
  assert.match(job('story-part'), /--shard \$\{\{ matrix.part \}\}\/6/);
  assert.match(job('story-part'), /browser-review-shard-\$\{\{ matrix.part \}\}-of-6.json/);
  assert.match(job('story'), /explain-review-merge.ts --shards 6/);
  assert.match(job('story'), /test "\$CATALOG_RESULT" = success && test "\$STORY_RESULT" = success/);
  assert.ok(requiredJobs.includes('package'));
  assert.match(job('ci-status'), /if: always\(\)/);
  assert.match(job('ci-status'), /needs: \[scope, package, check-core, check-browser, check, catalog, story, minimum-node-core, minimum-node-browser, compatibility\]/);
});

test('parallel validation owners retain exact setup, pins, oracle requirements and complete test commands', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const job = (name: string) => workflow.split(new RegExp(`^  ${name}:$`, 'm'))[1]!.split(/^  [a-z-]+:$/m)[0]!;
  const core = job('check-core'), browser = job('check-browser');
  const setup = (body: string) => body.slice(body.indexOf('      - uses: actions/checkout@'), body.indexOf('      - name: Check lettering capture and playback') >= 0
    ? body.indexOf('      - name: Check lettering capture and playback') : body.indexOf('      - run: npm run check'));
  assert.equal(setup(core), setup(browser), 'both independent runners retain the same source/browser/font setup');
  for (const body of [core, browser]) {
    assert.match(body, /^    needs: \[scope, package\]$/m);
    assert.match(body, /^    if: always\(\) && needs.scope.outputs.full == 'true'$/m);
    assert.match(body, /runs-on: ubuntu-24\.04/); assert.match(body, /^    timeout-minutes: 60(?:\s+#.*)?$/m);
    assert.match(body, /\n    env:\n(?:      .*\n)*      RAYNER_REQUIRE_ORACLES: '1'/);
    for (const pin of ['checkout@11d5960a326750d5838078e36cf38b85af677262', 'setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020', 'cache@0057852bfaa89a56745cba8c7296529d2fc39830']) assert.ok(body.includes(pin), pin);
    assert.match(body, /persist-credentials: false/); assert.match(body, /fetch-depth: 0/);
    assert.match(body, /node-version: 24\n +check-latest: true\n +cache: npm/);
    for (const command of ['npm ci', 'npx playwright-core install --with-deps --only-shell chromium', 'npm run check']) assert.ok(body.includes(`- run: ${command}`), command);
    for (const command of ['sudo apt-get update', 'sudo apt-get install -y fonts-lmodern', 'python3 -m venv out/lettering-venv',
      'out/lettering-venv/bin/pip install -r tools/lettering-requirements.txt',
      'LETTERING_CJK=1 RAYNER_LETTERING_PYTHON="$PWD/out/lettering-venv/bin/python" bash tools/lettering-outline-fonts.sh',
      'echo "RAYNER_LETTERING_PYTHON=$PWD/out/lettering-venv/bin/python" >> "$GITHUB_ENV"',
      'echo "PLAYWRIGHT_BROWSERS_PATH=$RUNNER_TEMP/ms-playwright" >> "$GITHUB_ENV"']) assert.ok(body.includes(command), command);
    assert.match(body, /key: playwright-\$\{\{ runner.os \}\}-\$\{\{ runner.arch \}\}-\$\{\{ hashFiles\('package-lock.json'\) \}\}/);
    assert.match(body, /PACKAGE_RESULT: \$\{\{ needs.package.result \}\}/);
    assert.match(body, /run: test "\$PACKAGE_RESULT" = success/);
    assert.equal(body.match(/^\s+if:/gm)?.length, 1, 'required commands have no conditional step exclusions');
    assert.doesNotMatch(body, /continue-on-error|\|\||--test-(?:name|skip)-pattern|--test-only|FC_RUNS|needs:.*check(?:-core|-browser)?[\],]/);
  }
  assert.ok(core.includes('run: EXPLAIN_LETTERING=1 EXPLAIN_BROWSER=1 node tools/repo/ci-tests.ts --test --test-reporter=spec test/diagram-natural-lettering.test.ts test/lettering-cache.test.ts test/lettering-outlines.test.ts test/lettering-styles.test.ts test/lettering-rtl.test.ts test/lettering-*-audit.test.ts test/snapshot-capture.test.ts'));
  assert.ok(core.includes('run: FULL=1 node tools/repo/ci-tests.ts --expose-gc --test test/*.test.ts test/browser/*.test.ts scenes/*/*/*.test.ts'));
  assert.doesNotMatch(core, /run: npm run test:embeds/);
  assert.match(browser, /run: npm run test:embeds/); assert.doesNotMatch(browser, /run: FULL=1/);
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts['test:embeds'], 'EXPLAIN_BROWSER=1 node tools/repo/ci-tests.ts --test test/browser/*.test.ts');
});

test('required check executes its real aggregate shell and rejects every missing or unsuccessful selected owner', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const body = workflow.split(/^  check:$/m)[1]!.split(/^  [a-z-]+:$/m)[0]!;
  assert.match(body, /if: always\(\)/); assert.doesNotMatch(body, /continue-on-error/);
  assert.match(body, /needs: \[scope, package, check-core, check-browser\]/);
  for (const binding of ['SCOPE_RESULT: ${{ needs.scope.result }}', 'FULL: ${{ needs.scope.outputs.full }}',
    'PACKAGE_RESULT: ${{ needs.package.result }}', "CORE_RESULT: ${{ needs['check-core'].result }}", "BROWSER_RESULT: ${{ needs['check-browser'].result }}"]) assert.ok(body.includes(binding), binding);
  const script = /^        run: \|\n((?:          .*\n)+)/m.exec(body)?.[1]?.replace(/^          /gm, '');
  assert.ok(script, 'the required check runs an actual aggregate shell');
  const good: Record<string, string> = {SCOPE_RESULT: 'success', FULL: 'true', PACKAGE_RESULT: 'success', CORE_RESULT: 'success', BROWSER_RESULT: 'success'};
  const inherited = {...process.env}; for (const key of Object.keys(good)) delete inherited[key];
  const run = (env: Record<string, string>) => spawnSync('bash', ['--noprofile', '--norc', '-e', '-c', script], {env: {...inherited, ...env}, encoding: 'utf8'}).status;
  assert.equal(run(good), 0);
  for (const owner of ['SCOPE_RESULT', 'PACKAGE_RESULT', 'CORE_RESULT', 'BROWSER_RESULT']) {
    for (const status of ['', 'failure', 'skipped', 'cancelled', 'timed_out', 'neutral', 'stale', 'null']) assert.notEqual(run({...good, [owner]: status}), 0, `${owner}/${status}`);
    const missing = {...good}; delete missing[owner];
    assert.notEqual(run(missing), 0, `missing ${owner}`);
  }
  for (const full of ['', 'FALSE', '0', 'undefined']) assert.notEqual(run({...good, FULL: full}), 0, `invalid scope ${full}`);
  const prose = {...good, FULL: 'false', PACKAGE_RESULT: 'skipped', CORE_RESULT: 'skipped', BROWSER_RESULT: 'skipped'};
  assert.equal(run(prose), 0, 'only an explicit successful prose decision allows unselected workers');
  assert.notEqual(run({...prose, SCOPE_RESULT: 'failure'}), 0);
});

test('minimum Node separates standard and native owners without changing setup, commands, budgets or other platform dependencies', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const job = (name: string) => workflow.split(new RegExp(`^  ${name}:$`, 'm'))[1]!.split(/^  [a-z-]+:$/m)[0]!;
  const core = job('minimum-node-core'), browser = job('minimum-node-browser'), matrix = job('compatibility');
  const chromium = '      - run: npx playwright-core install --with-deps --only-shell chromium';
  const setup = (body: string) => body.slice(body.indexOf('      - uses: actions/checkout@'), body.indexOf(chromium) + chromium.length)
    .replace(/^        if: needs.scope.outputs.full == 'true'\n/gm, '').trimEnd();
  const expected = setup(matrix).replace('node-version: ${{ matrix.node }}', "node-version: '24.0.0'")
    .replace("check-latest: ${{ matrix.node == '24' }}", 'check-latest: false');
  assert.equal(setup(core), expected); assert.equal(setup(browser), expected);
  assert.match(core, /^    needs: \[scope, package\]$/m);
  assert.match(core, /^    if: needs.scope.outputs.full == 'true'$/m);
  assert.match(browser, /^    needs: \[scope, package, minimum-node-core\]$/m);
  assert.match(browser, /^    if: always\(\)$/m);
  assert.match(matrix, /^    needs: \[scope, package\]$/m);
  assert.doesNotMatch(matrix, /needs:.*minimum-node|needs:.*check/);
  for (const body of [core, browser]) {
    assert.match(body, /^    runs-on: ubuntu-24\.04$/m); assert.match(body, /^    timeout-minutes: 30$/m);
    assert.match(body, /node-version: '24\.0\.0'\n +check-latest: false\n +cache: npm/);
    assert.match(body, /persist-credentials: false/); assert.match(body, /fetch-depth: 0/);
    assert.doesNotMatch(body, /^    env:|RAYNER_REQUIRE_ORACLES|FULL=|continue-on-error|\|\||--test-(?:name|skip)-pattern|--test-only|FC_RUNS/m);
    for (const pin of ['checkout@11d5960a326750d5838078e36cf38b85af677262', 'setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020', 'cache@0057852bfaa89a56745cba8c7296529d2fc39830']) assert.ok(body.includes(pin), pin);
  }
  const standard = 'npm run check && node tools/repo/ci-tests.ts --expose-gc --test test/*.test.ts test/browser/*.test.ts scenes/*/*/*.test.ts';
  const native = 'EXPLAIN_BROWSER=1 node tools/repo/ci-tests.ts --test test/explain-cli.test.ts test/browser/explain-review-scene.test.ts';
  const smoke = 'EXPLAIN_BROWSER=1 node tools/repo/ci-tests.ts "$(command -v npm)" run pack:smoke -- --manifest out/release/manifest.json';
  assert.ok(core.split('\n').includes('      - run: ' + standard));
  assert.equal(core.match(/^\s+if:/gm)?.length, 1, 'all standard assertions run whenever that worker is selected');
  assert.doesNotMatch(core, /EXPLAIN_BROWSER=|pack:smoke|fonts-lmodern|lettering-venv/);
  assert.ok(browser.split('\n').includes('      - run: npm run check'), 'native public imports get their own compiled dist');
  assert.ok(browser.indexOf('      - run: npm run check') < browser.indexOf(native));
  assert.ok(browser.split('\n').includes('      - run: ' + native)); assert.ok(browser.split('\n').includes('      - run: ' + smoke));
  assert.doesNotMatch(browser, /--expose-gc --test test\/\*\.test/);
  assert.ok(browser.includes('download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093'));
  assert.match(browser, /name: rayner-package-\$\{\{ github.sha \}\}/); assert.match(browser, /path: out\/release\//);
  const steps = browser.split(/^      - /m).slice(1);
  assert.equal(steps.length, 11); assert.match(steps[0]!, /^name: Require the selected minimum-Node standard owner/);
  assert.doesNotMatch(steps[0]!, /^        if:/m, 'the required scope/result guard cannot be conditionally skipped');
  for (const step of steps.slice(1)) assert.match(step, /^        if: needs.scope.outputs.full == 'true'$/m, 'every setup/native/smoke step is selected only for full scope');
  assert.ok(!matrix.includes(standard) && !matrix.includes(native), 'moved commands have one owner each');
  assert.ok(matrix.includes(smoke), 'the other two platforms retain the exact candidate smoke');
});

test('minimum compatibility executes its actual guard and cannot pass with a missing, failed or skipped standard worker', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const body = workflow.split(/^  minimum-node-browser:$/m)[1]!.split(/^  [a-z-]+:$/m)[0]!;
  for (const binding of ['SCOPE_RESULT: ${{ needs.scope.result }}', 'FULL: ${{ needs.scope.outputs.full }}',
    'PACKAGE_RESULT: ${{ needs.package.result }}', "CORE_RESULT: ${{ needs['minimum-node-core'].result }}"]) assert.ok(body.includes(binding), binding);
  const script = /^        run: \|\n((?:          .*\n)+)/m.exec(body)?.[1]?.replace(/^          /gm, '');
  assert.ok(script);
  const good: Record<string, string> = {SCOPE_RESULT: 'success', FULL: 'true', PACKAGE_RESULT: 'success', CORE_RESULT: 'success'};
  const inherited = {...process.env}; for (const key of Object.keys(good)) delete inherited[key];
  const run = (env: Record<string, string>) => spawnSync('bash', ['--noprofile', '--norc', '-e', '-c', script], {env: {...inherited, ...env}}).status;
  assert.equal(run(good), 0);
  for (const owner of ['SCOPE_RESULT', 'PACKAGE_RESULT', 'CORE_RESULT']) {
    for (const status of ['', 'failure', 'skipped', 'cancelled', 'timed_out', 'neutral', 'stale', 'null']) assert.notEqual(run({...good, [owner]: status}), 0, `${owner}/${status}`);
    const missing = {...good}; delete missing[owner]; assert.notEqual(run(missing), 0, `missing ${owner}`);
  }
  for (const full of ['', 'FALSE', '0', 'undefined']) assert.notEqual(run({...good, FULL: full}), 0);
  const prose = {...good, FULL: 'false', PACKAGE_RESULT: 'skipped', CORE_RESULT: 'skipped'};
  assert.equal(run(prose), 0); assert.notEqual(run({...prose, SCOPE_RESULT: 'failure'}), 0);
});
