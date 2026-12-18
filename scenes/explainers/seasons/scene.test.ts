import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProject, loadFonts } from '../../../explain/testing.ts';
import Seasons from './scene.ts';
import { sideOf } from './picture.ts';

test('each observer starts with its own solstice data', () => {
  const sink = { async frame() {} };
  const first = new Seasons(sink), second = new Seasons(sink);
  assert.deepEqual(first.state.june, second.state.june);
  assert.notEqual(first.state.june, second.state.june);
});

test('latitude emphasis is reproduced by a fresh state drawing in every scenario', async () => {
  let compared = 0;
  const project = await loadProject(Seasons, import.meta.dirname, {
    atRest(scene, step) {
      if (step.name === 'june') {
        const marks = scene.find('day-clock')!.children.filter(m => m.key?.startsWith('hour-'));
        assert.equal(marks.length, 24);
      }
      if (step.name !== 'latitude') return;
      const state = scene.state;
      assert.ok(state.daylightTable);
      for (const month of ['June', 'December'] as const) {
        const displayed = scene.find(`${month.toLowerCase()}-latitude`)!;
        const fresh = sideOf(state, month, { ink: '#fff', soft: '#aaa', muted: '#888' }).latitude;
        assert.equal(displayed.children.length, 2);
        assert.deepEqual(displayed.children.map((m) => m.style.strokeWidth), [0.09,0.09]);
        assert.deepEqual(displayed.children.map((m) => m.style.strokeWidth), fresh.children.map((m) => m.style.strokeWidth));
        compared++;
      }
    },
  });
  assert.equal(project.scenarios.length, 4);
  assert.equal(compared, 8);
});

test('exact model day/night absences keep keyed empty slots while all nonempty and full polar-day chords retain their geometry', async () => {
  await loadFonts();
  const { Group, Line, VMobject } = await import('../../../src/index.ts');
  const { sideView, JUNE_C, DEC_C, R, TILT, drawLatitudeCircles } = await import('./picture.ts');
  const { sunlight } = await import('./model.ts');
  const places = [69.65, 51.5, 0, -33.87, -69.65];
  let present = 0, absent = 0, fullDays = 0;
  for (const latitude of places) for (const month of ['June', 'December'] as const) {
    const state = { place: 'Observer', latitude, june: sunlight(latitude, TILT), december: sunlight(latitude, -TILT), daylightTable: { june: {}, december: {} } };
    const picture = sideOf(state, month, { ink: '#ffffff', soft: '#aaaaaa', muted: '#888888' });
    const result = month === 'June' ? state.june : state.december;
    const expected = sideView(month === 'June' ? JUNE_C : DEC_C, R, month === 'June' ? -1 : 1).chord(latitude);
    assert.equal(picture.latitude.children.length, 2);
    assert.deepEqual(picture.latitude.children.map(part => part.style.strokeWidth), [0.09, 0.09]);
    for (const [phase, empty, index] of [['night', result.daylight === 24, 0], ['daylight', result.daylight === 0, 1]] as const) {
      const part = picture.latitude.children[index]!;
      assert.equal(part.key, `${month.toLowerCase()}-${phase}-latitude`);
      if (empty) {
        assert.ok(part instanceof Group && !(part instanceof VMobject));
        assert.equal(part.family().filter(member => member instanceof VMobject && member.hasPoints()).length, 0, 'an absent interval cannot manufacture round-cap ink');
        absent++;
      } else {
        assert.ok(part instanceof Line);
        const span = phase === 'night' ? expected.night : expected.day;
        for (const [actual, target] of [[part.start(), span[0]], [part.end(), span[1]]] as const)
          assert.ok(actual.every((value, axis) => Math.abs(value - target[axis]!) < 1e-6));
        assert.ok(part.start().some((value, axis) => value !== part.end()[axis]));
        present++;
        if (result.daylight === 24 && phase === 'daylight') fullDays++;
      }
    }
    // The same exact model intervals govern the other places' reference circles.
    const reference = drawLatitudeCircles([{ name: 'Observer', lat: latitude, here: false }], '#aaaaaa');
    assert.equal(reference.children.length, 5, 'two phase slots on each globe and one place label');
    for (const [offset, hours] of [[0, state.june.daylight], [2, state.december.daylight]]) {
      assert.equal(reference.children[offset!] instanceof Line, hours !== 24);
      assert.equal(reference.children[offset! + 1] instanceof Line, hours !== 0);
    }
  }
  assert.equal(present, 16);
  assert.equal(absent, 4);
  assert.equal(fullDays, 2, 'full 24h daylight remains a real chord in both hemispheres');
});

test('native nonempty seasons chords contribute ink and old zero-interval round caps are real artifacts, including a wholly covered polar-night day', async () => {
  await loadFonts();
  const { Scene, Line, toSvgString } = await import('../../../src/index.ts');
  const { renderAsync } = await import('@resvg/resvg-js');
  const { sideView, JUNE_C, DEC_C, R, TILT } = await import('./picture.ts');
  const { sunlight } = await import('./model.ts');
  const native = async (svg: string) => { const image = await renderAsync(svg, { font: { loadSystemFonts: false } }); return image.pixels; };
  let nonempty = 0, zeroCaps = 0, hiddenDays = 0;
  for (const latitude of [69.65, 51.5, 0, -33.87, -69.65]) for (const month of ['June', 'December'] as const) {
    const state = { place: 'Observer', latitude, june: sunlight(latitude, TILT), december: sunlight(latitude, -TILT) };
    const picture = sideOf(state, month, { ink: '#ffffff', soft: '#aaaaaa', muted: '#888888' });
    const hours = (month === 'June' ? state.june : state.december).daylight;
    const spans = sideView(month === 'June' ? JUNE_C : DEC_C, R, month === 'June' ? -1 : 1).chord(latitude);
    const scene = new Scene({ async frame() {} }); scene.add(picture.drawing);
    const snapshot = () => toSvgString(scene, { width: 848 });
    const baseline = await native(snapshot());
    for (const [part, empty, span] of [[picture.nightLine, hours === 24, spans.night], [picture.dayLine, hours === 0, spans.day]] as const) {
      if (!empty) {
        part.setOpacity(0); const removed = snapshot(); part.setOpacity(1);
        assert.ok(!baseline.equals(await native(removed)), 'a genuine day/night interval contributes to the actual globe');
        nonempty++;
      } else {
        // Independent legacy construction: even coincident endpoints paint a round-cap dot.
        const legacy = new Line(span[0], span[1], { ...part.style });
        const isolated = new Scene({ async frame() {} });
        const blank = toSvgString(isolated, { width: 848 }); isolated.add(legacy);
        assert.ok(!(await native(blank)).equals(await native(toSvgString(isolated, { width: 848 }))), 'the old zero-length line invents visible ink');
        if (hours === 0) {
          part.add(legacy); const oldPicture = snapshot(); part.remove(legacy);
          assert.ok(baseline.equals(await native(oldPicture)), 'the original polar-night day cap was wholly covered by the place dot');
          hiddenDays++;
        }
        zeroCaps++;
      }
    }
  }
  assert.equal(nonempty, 16);
  assert.equal(zeroCaps, 4);
  assert.equal(hiddenDays, 2);
});

test('only the exact zero-latitude decorative equator is redundant; its real intervals and every other reference still paint', async () => {
  await loadFonts();
  const { Scene, Group, Line, VMobject, toSvgString } = await import('../../../src/index.ts');
  const { renderAsync } = await import('@resvg/resvg-js');
  const { sideView, JUNE_C, DEC_C, R, TILT } = await import('./picture.ts');
  const { sunlight } = await import('./model.ts');
  const colours = { ink: '#ffffff', soft: '#aaaaaa', muted: '#888888' };
  const native = async (svg: string) => { const image = await renderAsync(svg, { font: { loadSystemFonts: false } }); return image.pixels; };
  let visible = 0, redundant = 0;
  for (const latitude of [69.65, 51.5, 0, -33.87]) for (const month of ['June', 'December'] as const) {
    const state = { place: 'Observer', latitude, june: sunlight(latitude, TILT), december: sunlight(latitude, -TILT) };
    const picture = sideOf(state, month, colours), equator = picture.drawing.children[2]!;
    assert.equal(picture.drawing.children.length, 8, 'the original drawing slots stay in place');
    assert.equal(equator.style.strokeWidth, 0.02);
    assert.equal(equator.style.dashArray, '0.08 0.06');
    const view = sideView(month === 'June' ? JUNE_C : DEC_C, R, month === 'June' ? -1 : 1);
    const scene = new Scene({ async frame() {} }); scene.add(picture.drawing);
    const snapshot = () => toSvgString(scene, { width: 1280 });
    const baseline = await native(snapshot());
    if (latitude === 0) {
      assert.ok(equator instanceof Group && !(equator instanceof VMobject));
      assert.equal(equator.family().filter(part => part instanceof VMobject && part.hasPoints()).length, 0);
      assert.equal(state.june.daylight, 12); assert.equal(state.december.daylight, 12);
      assert.ok(picture.dayLine instanceof Line && picture.nightLine instanceof Line, 'the equator remains represented by both actual named intervals');
      const legacy = new Line(view.at(-1, 0), view.at(1, 0), { stroke: colours.muted, strokeWidth: 0.02, dashArray: '0.08 0.06' });
      equator.add(legacy); const oldUnderlay = snapshot(); equator.remove(legacy);
      assert.ok(baseline.equals(await native(oldUnderlay)), 'the old unkeyed equator contributed no pixels beneath the actual latitude intervals');
      redundant++;
    } else {
      assert.ok(equator instanceof Line);
      assert.equal(equator.key, undefined);
      for (const [actual, target] of [[equator.start(), view.at(-1, 0)], [equator.end(), view.at(1, 0)]] as const)
        assert.ok(actual.every((value, axis) => Math.abs(value - target[axis]!) < 1e-6));
      equator.setOpacity(0); const removed = snapshot(); equator.setOpacity(1);
      assert.ok(!baseline.equals(await native(removed)), 'a distinct nonzero-latitude equator still contributes native reference ink');
      visible++;
    }
  }
  assert.equal(visible, 6); assert.equal(redundant, 2);
  for (const latitude of [Number.EPSILON, -Number.EPSILON]) for (const month of ['June', 'December'] as const) {
    const picture = sideOf({ place: 'Near equator', latitude, june: sunlight(latitude, TILT), december: sunlight(latitude, -TILT) }, month, colours);
    assert.ok(picture.drawing.children[2] instanceof Line, 'no epsilon or pixel threshold removes a nonzero-latitude reference');
  }
});
