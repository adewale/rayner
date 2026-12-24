// A step that gives a change a duration redraws its pictures at every sampled state. When the
// picture is a labelled reading, a value's text changes length on the way (9 to 10, false to true),
// so the card's keyed label and value keep their places while the value's glyphs are replaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import type { Text } from '../src/index.ts';
import { StringSink, SnapshotSink } from '../src/svg.ts';
import { renderFrame } from '../src/timeline.ts';
import { explain } from '../explain/index.ts';
import { loadFonts, traceScene } from '../explain/testing.ts';

await loadFonts();

const reading = (state: { turn: number }) => ({ 'Turned (%)': Math.round(state.turn * 100), 'Past a fifth': state.turn > 0.2 });
const Dial = explain({
  model: () => ({ turn: 0 }),
  draw: reading,
  narrative(say) {
    say('rest', { title: 'A dial at rest', caption: 'The dial has not turned.' });
    say('half', { title: 'The dial turns halfway', caption: 'It turns to the half.', runTime: 1, change: { turn: 0.5 } });
    say('back', { title: 'The dial swings back', caption: 'It swings back past ten.', runTime: 1, stateAt: (t: number) => ({ turn: 0.5 - 0.45 * t }) });
  },
});

test('a timed change over a labelled reading shows each sampled value, whatever the length of its text', async () => {
  const trace = await traceScene(Dial);
  const shown = async (frame: number) => {
    const scene = await renderFrame(Dial, frame);
    const state = scene.state as { turn: number };
    const value = scene.find('value:Turned (%)') as Text, past = scene.find('value:Past a fifth') as Text;
    assert.equal(value.text, String(reading(state)['Turned (%)']), `frame ${frame}`);
    assert.equal(past.text, String(reading(state)['Past a fifth']), `frame ${frame}`);
    assert.equal(value.children.length, value.text.length, `frame ${frame}: one glyph a digit`);
    return { turn: state.turn, value: value.text, past: past.text };
  };
  for (const [name, first, last] of [['half', '0', '50'], ['back', '50', '5']] as const) {
    const step = trace.steps.find((s) => s.step === name)!;
    const seen: Awaited<ReturnType<typeof shown>>[] = [];
    for (let frame = step.frame0; frame <= step.frame1; frame++) seen.push(await shown(frame));
    assert.equal(seen[0]!.value, first);
    assert.equal(seen.at(-1)!.value, last);
    // The value passes through one digit and two, and the other row through both of its words.
    assert.deepEqual([...new Set(seen.map((s) => s.value.length))].sort(), [1, 2]);
    assert.deepEqual([...new Set(seen.map((s) => s.past))].sort(), ['false', 'true']);
    assert.ok(new Set(seen.map((s) => s.value)).size > 10, 'the reading follows the sweep, not only its ends');
  }
});

test('a seek to any frame of the sweep, in any order, draws what a full run drew there', async () => {
  const full = new StringSink();
  await new Dial(full).run();
  const trace = await traceScene(Dial);
  const half = trace.steps.find((s) => s.step === 'half')!, back = trace.steps.find((s) => s.step === 'back')!;
  const middle = (s: typeof half) => Math.round((s.frame0 + s.frame1) / 2);
  // Forward, backward across the digit change, and between the two steps.
  for (const frame of [middle(half), half.frame0 + 3, half.frame1, middle(back), back.frame1, middle(half) - 1, back.frame0 + 2, half.frame0, middle(back) + 1]) {
    const snap = new SnapshotSink();
    await renderFrame(Dial, frame, snap);
    assert.equal(snap.svg, full.frames[frame], `seek ${frame}`);
  }
});

/** A reading that gains a row once the dial passes a fifth. */
const grows = (state: { turn: number }): Record<string, number | boolean> =>
  (state.turn > 0.2 ? { Turned: Math.round(state.turn * 100), Past: true } : { Turned: Math.round(state.turn * 100) });

test('a sweep whose drawing gains a part on the way is refused by its step, in the author\'s terms', async () => {
  const Grows = explain({
    model: () => ({ turn: 0 }),
    draw: grows,
    narrative(say) {
      say('rest', { title: 'A dial at rest', caption: 'The dial has not turned.' });
      say('half', { title: 'The dial turns halfway', caption: 'It turns to the half.', runTime: 1, change: { turn: 0.5 } });
    },
  });
  await assert.rejects(traceScene(Grows), (error: Error) => {
    assert.match(error.message, /^s\.present\(\): half gives its change a duration, so its pictures are redrawn at every sampled state/);
    assert.match(error.message, /the part keyed "(?:state:panel|label:Turned|value:Turned)" would be lost\. Keep the same parts through the change/);
    assert.match(error.message, /or make the change without runTime/);
    return true;
  });
  // Without a duration the same change is a morph between two pictures, which may differ in their parts.
  const Morphs = explain({
    model: () => ({ turn: 0 }),
    draw: grows,
    narrative(say) {
      say('rest', { title: 'A dial at rest', caption: 'The dial has not turned.' });
      say('half', { title: 'The dial turns halfway', caption: 'It turns to the half.', change: { turn: 0.5 } });
    },
  });
  const trace = await traceScene(Morphs);
  assert.deepEqual(trace.steps.map((s) => s.step), ['rest', 'half']);
});

test('`rayner check` passes the sweep: no step of it is a jump, and each picture is what its state draws', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rayner-timed-reading-'));
  try {
    await mkdir(join(folder, 'dial'));
    await writeFile(join(folder, 'dial/scene.ts'), `import { explain } from 'rayner/explain';

export default explain({
  model: () => ({ turn: 0 }),
  draw: (state: { turn: number }) => ({ 'Turned (%)': Math.round(state.turn * 100), 'Past a fifth': state.turn > 0.2 }),
  narrative(say) {
    say('rest', { title: 'A dial at rest', caption: 'The dial has not turned.' });
    say('half', { title: 'The dial turns halfway', caption: 'It turns to the half.', runTime: 1, change: { turn: 0.5 } });
    say('back', { title: 'The dial swings back', caption: 'It swings back past ten.', runTime: 1, stateAt: (t: number) => ({ turn: 0.5 - 0.45 * t }) });
  },
});
`);
    const { status, stdout, stderr } = spawnSync(process.execPath, ['tools/explain.ts', 'check', join(folder, 'dial'), '--json', '--out', join(folder, 'checks')], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
    const [scenario] = (JSON.parse(stdout) as { scenarios: { steps: number; motionEvents: number; viewsChecked: number; seekFrames: number }[] }).scenarios;
    assert.equal(scenario!.steps, 3);
    assert.equal(scenario!.motionEvents, 0);
    assert.ok(scenario!.viewsChecked >= 3, `${scenario!.viewsChecked} views checked`);
    assert.ok(scenario!.seekFrames > 0, 'frames were sought');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
