// What `rayner check` refuses before and beside a scene's pictures: a scene TypeScript refuses, and
// a shape whose points are not numbers. Node runs a scene with its types stripped, so a constructor
// given the wrong arguments runs, and its shape draws nothing where the caption points.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Line } from '../src/index.ts';
import type { Mobject } from '../src/index.ts';
import { restingShapeProblems } from '../tools/lib/explain-layout.ts';
import { typeProblems } from '../tools/lib/explain-types.ts';

const cli = (...args: string[]) => spawnSync(process.execPath, ['tools/explain.ts', ...args], { encoding: 'utf8' });
const BOLT = "new Rectangle({ width: 0.7, height: 0.32, stroke: 'none', fill: emphasis }).moveTo([0.95, 0.1])";
const WRONG = 'new Line({ start: [0.6, 0.1], end: [1.3, 0.1], stroke: emphasis, strokeWidth: 0.3 })';

test('check type-checks a scene before running it, and names a wrong call by its file and line', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-types-'));
  try {
    const dir = join(folder, 'door'), scene = join(dir, 'scene.ts'), picture = join(dir, 'picture.ts');
    execFileSync(process.execPath, ['tools/explain.ts', 'init', '--machine', dir], { stdio: 'pipe' });
    // The starter's `rayner` imports resolve to the library this command runs.
    assert.deepEqual(typeProblems(scene, folder), []);
    const written = readFileSync(picture, 'utf8');
    assert.ok(written.includes(BOLT));
    const edit = (bolt: string) => writeFile(picture, written.replace("import { Rectangle, Text } from 'rayner';", "import { Line, Rectangle, Text } from 'rayner';").replace(BOLT, bolt));

    // A Line takes its start and its end, not one options object. Node would run this.
    await edit(WRONG);
    const problems = typeProblems(scene, folder);
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0]!, /^door\/picture\.ts:\d+:\d+: .*'start' does not exist in type/);
    for (const command of ['check', 'review']) {
      const refused = cli(command, dir, '--out', join(folder, 'out'));
      assert.equal(refused.status, 1, command);
      assert.match(refused.stderr, /The scene does not type-check\. Node runs it with its types stripped[^\n]*\n[^\n]*picture\.ts:\d+:\d+: /, command);
      // Refused before the scene ran: nothing about its pictures or its model.
      assert.doesNotMatch(refused.stderr, /Machines in|model test/, command);
    }

    // With the types silenced the scene runs, and the bolt has no numbers to draw: the picture check says which shape.
    await edit(`${WRONG.slice(0, -1)} as never)`);
    assert.deepEqual(typeProblems(scene, folder), []);
    const drawn = cli('check', dir, '--out', join(folder, 'out'));
    assert.equal(drawn.status, 1);
    assert.match(drawn.stderr, /the shape "door:bolt" \(a Line\) has points that are not numbers: give its constructor the arguments it takes/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('a painted shape is refused for points that are not numbers, and not for being a single point or unseen', () => {
  const on = (...mobjects: Mobject[]) => restingShapeProblems({ familyMembers: () => mobjects });
  const broken = () => new (Line as unknown as new (options: object) => Line)({ start: [0, 0], end: [1, 0] });
  assert.deepEqual(on(new Line([0, 0], [1, 0])), []);
  assert.deepEqual(on(broken()), ['the shape (a Line) has points that are not numbers: give its constructor the arguments it takes']);
  // A trail starts as one point before it grows.
  assert.deepEqual(on(new Line([1, 1], [1, 1])), []);
  // Nothing of an unseen or unpainted shape is drawn.
  assert.deepEqual(on(broken().setStyle({ opacity: 0 })), []);
  assert.deepEqual(on(broken().setStyle({ stroke: 'none' })), []);
});

test('a picture drawn outside an explanation has no declared diagrams, and says where to declare one', async () => {
  const { drawContext } = await import('../explain/drawing.ts');
  assert.throws(() => drawContext().diagram('flow'), /drawing\.diagram\(\): no diagram named "flow" is declared here\. Name its Mermaid source in explain\(\{ diagrams: \{ "flow": source \} \}\)/);
});
