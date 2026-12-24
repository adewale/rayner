import { test } from 'node:test';
import type { View } from '../../../explain/testing.ts';
import assert from 'node:assert/strict';
import { loadProject, describeExplainer, withSettings, loadFonts, assertViewFollowsState } from '../../../explain/testing.ts';
import TokenBucketExplainer from './scene.ts';
import { RATES, TIMES } from './example.ts';
import { TokenBucket } from './model.ts';
import { readFileSync } from 'node:fs';
import { stage, withIntent } from '../../../explain/testing.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';

import type { Box } from '../../../src/index.ts';
import {Scene, Text, Rectangle, Transform, linear} from '../../../src/index.ts';
import {drawAxes, drawLevel, drawShell, SHELL_X} from './picture.ts';
import {paintedPixels} from '../lib/native-ink.ts';

// The scene's metadata with its script's intent adopted, as the command adopts it.
const Bound = withIntent(TokenBucketExplainer, readFileSync('scenes/explainers/token-bucket/script.md', 'utf8'), 'scenes/explainers/token-bucket/script.md');
const scriptMeta = Bound.meta as ExplainerMeta;

test('token-bucket: the state readout shows scene.state at the end of every step, at every rate', async () => {
  await loadFonts();
  for (const rate of RATES.map(String)) {
    const checked = await assertViewFollowsState(
      withSettings(TokenBucketExplainer, { rate }),
      scene => {
        const picture = scene.find('bucket:picture');
        assert.ok(picture?.find('bucket:readout'), 'the checked picture includes the readout');
        return picture?.parent as View | undefined;
      },
    );
    assert.equal(checked, 5, `rate ${rate}: the readout is checked at all five steps`);
  }
});

test('R10 asks about the capped balance before spending, then reveals it at every rate', async () => {
  await loadFonts();
  const { scenarios } = await describeExplainer(Bound, { drawings: false });
  assert.deepEqual(scenarios.map(s => s.values.rate), ['1', '2', '4']);
  for (const { values, steps } of scenarios) {
    const refill = steps.find(s => s.step === 'refill')!, later = steps.find(s => s.step === 'later')!;
    // R9 leaves one token at 4/s and none at 1/s or 2/s. R10 spends after the refill.
    const rate = Number(values.rate), wait = TIMES[9]! - 1;
    const gross = (rate === 4 ? 1 : 0) + rate * wait;
    assert.equal(gross > 5, rate > 1, 'the script says only the two faster rates waste refill');
    const found = Math.min(5, gross);
    assert.match(refill.predict!.prompt!, new RegExp(`After ${wait} seconds`));
    assert.match(later.line, gross > 5 ? /runs flat/ : gross === 5 ? /just as R10 arrives/ : /under the cap/);
    assert.equal(refill.predict!.reveal, later.step);
    assert.equal(refill.predict!.options[refill.predict!.answer], String(found));
    // The prediction compares this rate with another the setting offers: one token a second, or two from there.
    const other = rate === 1 ? 2 : 1, here = run(rate), there = run(other);
    const first = here.findIndex((call, i) => call.ok !== there[i]!.ok);
    assert.equal(first, 6, 'R7 is the first answer the two rates disagree on');
    assert.equal(later.predict!.options[later.predict!.answer], `R${first + 1}`);
    assert.match(later.predict!.prompt!, new RegExp(`Refill per second at ${other} token`));
    assert.equal(later.predict!.reveal, 'trace');
    assert.equal(later.state.tokens, found - 1);
    assert.match(later.title, new RegExp(`${found} tokens`));
  }
});

const run = (rate: number, times = TIMES, capacity = 5) => {
  const bucket = new TokenBucket(rate, capacity);
  return times.map((at) => {
    const ok = bucket.allow(at);
    return { at, ok, found: bucket.tokens + (ok ? 1 : 0) };
  });
};

test('token-bucket: the script\'s check answers are the model\'s, word for word', () => {
  const [bigger, steady, moved] = scriptMeta.questions!.map((c) => c.answer);
  // As the scene wrote them before they moved to script.md, rebuilt from the model now.
  const perSecond = (r: number) => `${r} token${r > 1 ? 's' : ''} a second`;
  const say = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  // A six-token bucket at 2 a second answers R6; no rate does with five (above).
  const six = run(2, TIMES, 6)[5]!.ok ? 200 : 429;
  assert.equal(bigger, `A bigger bucket. R1 to R6 arrive at the same instant, so no time passes and refill adds nothing at any rate. A bucket of six tokens, still at 2 a second, answers R6 with ${six}.`);
  // One request every 0.4 s at 2 a second: the first refused, and how many of requests 101–200 get through.
  const every = run(2, Array.from({ length: 200 }, (_, n) => n * 0.4));
  const first = every.findIndex((c) => !c.ok) + 1, share = every.slice(100).filter((c) => c.ok).length;
  assert.equal(steady, `Yes. Each gap earns 0.8 tokens and each request spends one, so the saved five drain by 0.2 a request and request ${first} is the first refused. From then on ${share} of every 100 get through, 2 a second: the refill rate, however long the flood lasts.`);
  // R10 moved to 1.5 s, at each rate: what R9 left, what R10 found, and its answer.
  const shifted = RATES.map((rate) => {
    const bucket = new TokenBucket(rate, 5);
    TIMES.slice(0, 9).forEach((at) => bucket.allow(at));
    const left = bucket.tokens, ok = bucket.allow(1.5);
    return { rate, left, found: bucket.tokens + (ok ? 1 : 0), ok };
  });
  const refused = shifted.filter((m) => !m.ok).map((m) => perSecond(m.rate));
  assert.equal(refused.length, 1, 'the answer names one rate');
  assert.equal(moved, `At ${refused[0]} only. ${shifted.map((m, i) => `${i ? 'at' : 'At'} ${m.rate} a second R9 leaves ${say(m.left)} and R10 finds ${say(m.found)}`).join('; ')}. Half a second has to earn the token R9 did not leave.`);
});


test('the level uses exact chart quantities, with a visible zero baseline rather than a positive sliver', async () => {
  await loadFonts();
  const scene = new Scene({async frame() {}}), colours = stage(scene, {style: 'github-dark'}).look;
  const {axes} = drawAxes(5, 5, colours), zero = axes.c2p(0, 0)[1];
  const shell = drawShell(colours); scene.add(shell);
  for (const tokens of [0, .0001, .001, .5, 1, 2.5, 5]) {
    const level = drawLevel(tokens, 5, colours), expected = axes.c2p(0, tokens)[1];
    assert.equal(level.key, 'bucket:level');
    assert.ok(level instanceof Rectangle);
    assert.ok(Math.abs(level.box()![1] - zero) < 1e-6);
    assert.ok(Math.abs(level.box()![3] - expected) < 1e-6, `${tokens}: the bar and chart share the exact balance`);
    assert.ok(Math.abs(level.height() - (expected - zero)) < 1e-6);
    assert.equal(level.style.fill, colours.emphasis, 'a stable fill hue prevents hollow mid-morph bars');
    assert.equal(level.style.stroke, colours.emphasis);
    assert.equal(level.style.strokeWidth, tokens === 0 ? .03 : 0);
    if (tokens === 0) assert.equal(level.height(), 0, 'zero has no fabricated filled area');
  }
  let cases = 0;
  for (const tokens of [5, 1, 0, .5]) {
    const level = drawLevel(tokens, 5, colours); scene.add(level);
    for (const width of [358, 848, 1280]) {
      assert.ok(await paintedPixels(scene, level, width) > 0, `${tokens}/${width}: the real level indicator contributes native pixels`);
      if (tokens === 0) {
        level.setStyle({strokeWidth: 0});
        try {assert.equal(await paintedPixels(scene, level, width), 0, 'zero area contributes no fill pixels without its explicit baseline');}
        finally {level.setStyle({strokeWidth: .03});}
      }
      cases++;
    }
    scene.remove(level);
  }
  const legacy = new Rectangle({width: .94, height: .001, fill: colours.emphasis, stroke: 'none'}).moveTo([SHELL_X, zero], [0, -1]);
  scene.add(legacy);
  for (const width of [358, 848, 1280]) assert.equal(await paintedPixels(scene, legacy, width), 0, 'the former claimed-visible sliver really contributes no pixels');
  assert.equal(cases, 12);
});

test('positive to zero to positive morphs retain filled positive balances and the same Rectangle carrier', async () => {
  const animate = async (hollow = false) => {
    const seen: {height: number; fill: string; fillOpacity: number; opacity: number; same: boolean}[] = [];
    let carrier: Rectangle;
    class Gauge extends Scene {
      override async construct() {
        const colours = stage(this, {style: 'github-dark'}).look;
        carrier = drawLevel(1, 5, colours); this.add(drawShell(colours), carrier);
        const empty = drawLevel(0, 5, colours); if (hollow) empty.setStyle({fill: 'none'});
        await this.play(new Transform(carrier, empty, {runTime: .3, rateFunc: linear}));
        await this.play(new Transform(carrier, drawLevel(.5, 5, colours), {runTime: .3, rateFunc: linear}));
      }
    }
    await new Gauge({async frame(scene) {
      const level = scene.find('bucket:level');
      if (!carrier) {assert.equal(level, undefined, 'only the initial blank frame precedes the carrier'); return;}
      assert.ok(level instanceof Rectangle);
      seen.push({height: level.height(), fill: level.style.fill, fillOpacity: level.style.fillOpacity,
        opacity: level.style.opacity, same: level === carrier});
    }}).run();
    return seen;
  };
  const assertFilled = (seen: Awaited<ReturnType<typeof animate>>) => {
    assert.ok(seen.length >= 18, 'both complete transitions are sampled');
    assert.ok(seen.some(frame => frame.height === 0));
    assert.ok(seen.some(frame => frame.height > .3 && frame.height < .8), 'positive intermediate frames are actually exercised');
    for (const frame of seen) {
      assert.equal(frame.same, true, 'the addressed carrier survives both transitions');
      if (frame.height > .01) assert.ok(frame.fill !== 'none' && frame.fillOpacity === 1 && frame.opacity === 1, 'a positive intermediate balance must stay filled');
    }
  };
  assertFilled(await animate());
  const hollowFrames = await animate(true);
  assert.throws(() => assertFilled(hollowFrames), /positive intermediate balance/);
});

test('two refused probes preserve the credit needed at one second', () => {
  const bucket = new TokenBucket(1, 5, { at: 0, after: 0 });
  assert.deepEqual([0.25, 0.75, 1].map(t => [bucket.allow(t), bucket.tokens]), [[false, 0.25], [false, 0.75], [true, 0]]);
});

test('R7 keeps the half-token and R8 spends the full token beside the final empty gauge', async () => {
  let checked = 0;
  await loadProject(TokenBucketExplainer, import.meta.dirname, {
    atRest(scene, step, settings) {
      if (step.name !== 'refill' || settings.rate !== '1') return;
      const row = (i: number) => [0, 1, 2, 3].map(j => {
        const cell = scene.find(`ledger:${i}:${j}`);
        assert.ok(cell instanceof Text);
        return cell.text;
      });
      assert.deepEqual(row(1), ['R7', '0.5', '0', '0.5']);
      assert.deepEqual(row(2), ['R8', '1', '1', '0']);
      assert.deepEqual(row(3), ['R9', '0', '0', '0']);
      checked++;
    },
  });
  assert.equal(checked, 1);
});

test('six simultaneous requests give way to the retry ledger while the gauge and chart stay put', async () => {
  const scenarios = await loadProject(TokenBucketExplainer, import.meta.dirname);
  assert.equal(scenarios.scenarios.length, 3);
  for (const { Scene } of scenarios.scenarios) {
    const seen = new Set<number>();
    const early: string[] = [];
    let shell: Box | undefined, retry: Box[] | undefined;
    const history = (scene: Scene) => ['balance:axes', 'ledger:1:0', 'ledger:3:3', 'request:R10'].map(key => {
      const box = scene.find(key)?.box();
      assert.ok(box, key);
      return box;
    });
    const afterBurst: string[] = [];
    await new Scene({ async frame(scene) {
      if (scene.currentStep?.name !== 'burst') return;
      const clock = scene.find('burst:clock');
      assert.ok(clock instanceof Text);
      assert.equal(clock.text, 't = 0 s');
      assert.equal(clock.style.opacity, 1);
      assert.equal(scene.find('request:R7'), undefined);
      assert.equal(scene.find('balance:axes'), undefined);
      assert.equal(scene.find('balance:found:R1'), undefined);
      const level = scene.find('bucket:level')!;
      const slots = level.height() / (scene.find('bucket:shell')!.height() - 0.16) * 5;
      if (Math.abs(slots - Math.round(slots)) < 1e-5) seen.add(Math.round(slots));
    }, async stepEnd(scene, step) {
      if (step.name === 'balance' || step.name === 'burst') {
        early.push(step.name);
        shell = scene.find('bucket:shell')!.box()!;
        const text = (key: string) => {
          const m = scene.find(key);
          assert.ok(m instanceof Text && m.style.opacity === 1);
          return m.text;
        };
        assert.equal(text('burst:clock'), 't = 0 s');
        assert.equal(text('balance:label'), 'Tokens left');
        assert.equal(text('balance:value'), step.name === 'balance' ? '5' : '0');
        assert.deepEqual(Array.from({ length: 6 }, (_, i) => text(`name:R${i + 1}`)), ['R1', 'R2', 'R3', 'R4', 'R5', 'R6']);
        assert.equal(scene.find('code'), undefined);
        assert.equal(scene.find('balance:axes'), undefined);
      }
      if (step.name !== 'refill' && step.name !== 'later') return;
      afterBurst.push(step.name);
      assert.deepEqual(scene.find('bucket:shell')?.box(), shell);
      for (let i = 1; i <= 6; i++) {
        assert.equal(scene.find(`request:R${i}`), undefined);
        assert.ok(scene.find(`balance:found:R${i}`), 'the chart retains the result of every burst request');
      }
      if (step.name === 'refill') retry = history(scene);
      else assert.deepEqual(history(scene), retry, 'updating R10 leaves the axes, ledger and request box fixed');
      // R8 and R9 are simultaneous. One clock spans the two response boxes.
      const time = scene.find('arrival:R9');
      assert.ok(time instanceof Text);
      assert.equal(time.text, 't = 1');
      assert.equal(scene.find('arrival:R8'), undefined);
      const mid = (scene.find('request:R8')!.center()[0] + scene.find('request:R9')!.center()[0]) / 2;
      assert.ok(Math.abs(time.center()[0] - mid) < 0.01);
      const cap = scene.find('balance:cap');
      assert.ok(cap instanceof Text && cap.style.opacity === 1);
      assert.equal(cap.text, '  tokens = min(5,');
      assert.equal(scene.find('burst:clock'), undefined);
    }}).run();
    assert.deepEqual(early, ['balance', 'burst']);
    assert.deepEqual([...seen], [5, 4, 3, 2, 1, 0]);
    assert.deepEqual(afterBurst, ['refill', 'later']);
  }
});
