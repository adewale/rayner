import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birthdayChance, birthdayStory, evenOdds, pairCount, pairShortcut, dateOf } from './model.ts';
import BirthdayParadox from './scene.ts';
import { drawn, recorded, selected } from './oracle/rooms.ts';
import { readFileSync } from 'node:fs';
import { withIntent } from '../../../explain/testing.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';

// The scene's metadata with its script's intent adopted, as the command adopts it.
const file = 'scenes/explainers/birthday-paradox/script.md';
const script = readFileSync(file, 'utf8');
const scriptMeta = withIntent(BirthdayParadox, script, file).meta as ExplainerMeta;

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<2e-14,`${a} != ${b}`);

test('the birthday story: thresholds, pairs, the shortcut, dates, and the answer and check questions it asks',()=>{
  // The reader compares a smaller and a larger room with the default room of 23.
  assert.equal(BirthdayParadox.settings[0].default, '23');
  const [small, middle, large] = selected;
  assert.ok(selected.length === 3 && small && small < 23 && middle === 23 && large && large > 23);
  const change = script.split('\n').find(line => line.startsWith('- **Changed condition:**'))!;
  const figures = change.match(/\d+(?:\.\d+)?%?/g)!;
  for (const n of [small, large]) {
    assert.ok(figures.includes(String(n * (n - 1) / 2)), `Check the pair count for ${n} people in script.md`);
    assert.ok(figures.includes((100 * recorded(n, 'any').chance).toFixed(1) + '%'), `Check the odds for ${n} people in script.md`);
  }
  // 23 people for an even chance of any match; 254 for someone matching one person, who then has 253 others.
  assert.equal(evenOdds('any'),23);assert.equal(evenOdds('one'),254);
  assert.ok(birthdayChance(22,'any')<.5&&birthdayChance(23,'any')>=.5);
  assert.ok(birthdayChance(253,'one')<.5&&birthdayChance(254,'one')>=.5);
  assert.equal(pairCount(23),253);
  for(let n=1;n<=60;n++){
    let pairs=0;for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)pairs++;
    assert.equal(pairCount(n),pairs);
    // The shortcut is exact for comparisons against one fixed birthday.
    close(pairShortcut(n-1),birthdayChance(n,'one'));
  }
  const threshold = evenOdds('any');
  const odds = (n: number) => (100 * birthdayChance(n, 'any')).toFixed(1) + '%';
  assert.equal(scriptMeta.answer, `The chance of a shared birthday rises from ${odds(threshold - 1)} with ${threshold - 1} people to ${odds(threshold)} with ${threshold}`);
  // Dates of a 365-day year, checked against the calendar of a non-leap year.
  const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  for(let day=1;day<=365;day++){
    const d=new Date(Date.UTC(2023,0,day));
    assert.equal(dateOf(day),`${d.getUTCDate()} ${months[d.getUTCMonth()]}`);
  }
  assert.throws(()=>dateOf(366));
  const room=birthdayStory(23);
  assert.deepEqual(room.shared,[{day:116,date:'26 Apr',people:2},{day:31,date:'31 Jan',people:2}]);
  assert.equal((100*room.shortcut).toFixed(2),'50.05');assert.equal((100*room.chance).toFixed(2),'50.73');
  assert.deepEqual(birthdayStory(10).shared,[]);
  // Count every pair on each repeated date, including dates shared by more than two people.
  for(const n of drawn){
    const story=birthdayStory(n);
    assert.equal(story.matchedPairs.length,story.shared.reduce((sum,d)=>sum+pairCount(d.people),0));
    for(const [i,j] of story.matchedPairs) assert.ok(i<j&&story.sample.first[i]===story.sample.first[j]);
    // The estimate step says the pair shortcut is within a percentage point of the exact chance.
    assert.ok(story.chance-story.shortcut>0&&story.chance-story.shortcut<.01);
    // It also says the shortcut is the chance of sharing one birthday with as many other people as the room has pairs.
    close(story.shortcut,birthdayChance(story.pairs+1,'one'));
  }
  assert.equal(room.matchedPairs.length,2);
  // Transfer exercises: two rooms of 23 merged, and a 100-day year.
  assert.equal(pairCount(46),1035);assert.equal(pairCount(46)-2*pairCount(23),23*23);assert.ok(23*23>2*pairCount(23));
  assert.equal(evenOdds('any',100),13);assert.equal(pairCount(13),78);
  assert.equal((100*birthdayChance(13,'any',100)).toFixed(1),'55.7');assert.equal((100*birthdayChance(12,'any',100)).toFixed(1),'49.7');
  assert.equal(evenOdds('one',100)-1,69);close(pairShortcut(69,100),birthdayChance(70,'one',100));
  assert.equal((100*birthdayChance(70,'one',100)).toFixed(1),'50.0');assert.equal((100*birthdayChance(69,'one',100)).toFixed(1),'49.5');
  const [merged,calendar]=scriptMeta.questions!;
  assert.match(merged!.answer, /529 new pairs/);
  assert.match(merged!.answer, /1,035 pairs, compared with 506/);
  assert.match(calendar!.answer, /13 people suffice/);
  assert.match(calendar!.answer, /55.7%/);
  assert.match(calendar!.answer, /12 people.*49.7%/);

});

test('each drawn birthday pair has one square at its coordinate, with the matching pairs red and last inside the declared subject', async () => {
  const { pairGrid } = await import('./picture.ts');
  const { Rectangle } = await import('../../../src/index.ts');
  const { drawContext } = await import('../../../explain/drawing.ts');
  const { loadFonts } = await import('../../../explain/testing.ts');
  await loadFonts();
  const drawing = drawContext({ palette: { paper: '#ffffff', ink: '#222222', accent: '#0969da', muted: '#656d76' } });
  for (const n of drawn) for (const you of [false, true]) {
    const story = birthdayStory(n), cells = pairGrid(drawing, { you, people: n, count: you ? n - 1 : pairCount(n),
      chance: you ? story.one : story.chance, matched: you ? [] : story.matchedPairs, footer: 'One square per comparison' });
    const owner = cells.family().find(part => part.key === (you ? 'birthday-you-lines' : 'birthday-pair-lines'))!;
    const matched = cells.family().find(part => part.key === 'birthday-matched-pairs')!;
    assert.ok(matched.parent === owner, 'red matches belong to the complete pair subject');
    assert.ok(owner.children.at(-1) === matched, 'red squares remain in the last paint layer');
    const squares = owner.family().filter((part): part is InstanceType<typeof Rectangle> => part instanceof Rectangle);
    const pairs = [];
    for (let first = 0; first < n; first++) for (let second = first + 1; second < n; second++)
      if (!you || first === 0) pairs.push({ first, second, red: !you && story.sample.first[first] === story.sample.first[second] });
    assert.equal(squares.length, pairs.length);
    assert.equal(squares.length, you ? n - 1 : pairCount(n));
    assert.equal(matched.children.length, pairs.filter(pair => pair.red).length);
    const cell = Math.min(0.32, 5.3 / (n - 1)), left = -((n - 1) * cell) / 2;
    for (const pair of pairs) {
      const expected = [left + (pair.first + 0.5) * cell, 2.25 - (pair.second - 0.5) * cell];
      const actual = squares.filter(square => square.center().every((value, axis) => Math.abs(value - expected[axis]!) < 1e-6));
      assert.equal(actual.length, 1, `${n} people, pair ${pair.first},${pair.second}: one physical square`);
      const square = actual[0]!;
      assert.equal(square.style.fill, pair.red ? drawing.look.bad : drawing.look.emphasis);
      assert.equal(square.style.fillOpacity, pair.red ? 1 : 0.55);
      assert.ok(Math.abs(square.width() - cell * (pair.red ? 1.3 : 0.82)) < 1e-6);
      assert.equal(square.parent === matched, pair.red);
    }
  }
});

test('birthday pair squares contribute native paint, and a hidden duplicate under a red match supplies no evidence', async () => {
  const { pairGrid } = await import('./picture.ts');
  const { Rectangle, Scene, toSvgString } = await import('../../../src/index.ts');
  const { drawContext } = await import('../../../explain/drawing.ts');
  const { loadFonts } = await import('../../../explain/testing.ts');
  const { renderAsync } = await import('@resvg/resvg-js');
  await loadFonts();
  const drawing = drawContext({ palette: { paper: '#ffffff', ink: '#222222', accent: '#0969da', muted: '#656d76' } });
  const pixels = async (svg: string) => {
    const image = await renderAsync(svg, { font: { loadSystemFonts: false } });
    return image.pixels;
  };
  for (const n of drawn) {
    const story = birthdayStory(n), picture = pairGrid(drawing, { you: false, people: n, count: story.pairs,
      chance: story.chance, matched: story.matchedPairs, footer: 'One square per pair' });
    const scene = new Scene({ async frame() {} });
    scene.add(picture);
    const snapshot = () => toSvgString(scene, { width: 1180, background: drawing.look.paper });
    const baseline = await pixels(snapshot());
    const owner = picture.family().find(part => part.key === 'birthday-pair-lines')!;
    const red = picture.family().find(part => part.key === 'birthday-matched-pairs')!;
    const ordinary = owner.children.find(part => part instanceof Rectangle)!;
    assert.ok(ordinary);
    for (const square of [ordinary, ...red.children]) {
      square.setOpacity(0);
      const removedSVG = snapshot();
      square.setOpacity(1);
      assert.ok(!baseline.equals(await pixels(removedSVG)), 'every selected ordinary/red square contributes visible native pixels');
    }
    // Reconstruct the old hidden underlays without changing the red foreground or target.
    // This is an inverse witness: their removal changes no pixels, while removing red does.
    const underlays = red.children.map(square => square.copy().scale(0.82 / 1.3).setFill(drawing.look.emphasis, 0.55));
    for (const square of underlays) owner.insert(0, square);
    const duplicatedSVG = snapshot();
    assert.ok(baseline.equals(await pixels(duplicatedSVG)), 'the repair changes ownership/counts while preserving the old native appearance');
    for (const square of underlays) {
      square.setOpacity(0);
      const removedSVG = snapshot();
      square.setOpacity(1);
      assert.ok(baseline.equals(await pixels(removedSVG)), 'a wholly hidden backing cannot prove a visible pair');
    }
  }
});

test('the no-match product agrees with the independent fractions before arrival adds one blocked day per previous card', async () => {
  const { loadProject } = await import('../../../explain/testing.ts');
  const { Text } = await import('../../../src/index.ts');
  const counted: number[] = [], arrivals: number[] = [];
  const previous = recorded(23, 'any').sample.first;
  assert.equal(Array.from({ length: 365 }, (_, i) => i + 1).filter(day => !previous.includes(day)).length, 344);
  await loadProject(BirthdayParadox, import.meta.dirname, { atRest(scene, step, values) {
    const n = Number(values.people);
    if (step.name === 'exact') {
      const intact = ((1 - recorded(n, 'any').chance) * 100).toFixed(2);
      const product = scene.find('birthday-days')!.children.find(m => m instanceof Text && m.text.startsWith('364/365'));
      assert.ok(product instanceof Text);
      assert.equal(product.text, `364/365 × 363/365 × … × ${366 - n}/365 ≈ ${intact}%`);
      counted.push(n);
    }
    if (step.name !== 'arrival') return;
    arrivals.push(n);
    assert.deepEqual(arrivals, counted);
    assert.equal(scene.find('birthday-matched-pairs')!.children.length, 0);
    const days = scene.find('birthday-blocked')!.children;
    assert.equal(days.length, Number(values.people));
    const row = scene.find('birthday-pair-lines')!.children.slice(-days.length - 1, -1);
    days.forEach((day, i) => assert.ok(Math.abs(day.center()[0] - row[i]!.center()[0]) < 1e-5));
  } });
  assert.deepEqual(counted, selected);
  assert.deepEqual(arrivals, selected);
});
