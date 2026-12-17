import { test } from 'node:test';
import { Text } from '../../../src/index.ts';
import type { View } from '../../../explain/testing.ts';
import { having } from '../../../explain/index.ts';
import assert from 'node:assert/strict';
import { loadFonts, loadProject, withSettings, assertStepState, assertViewFollowsState, describeExplainer, pictureWordsAt } from '../../../explain/testing.ts';
import LatestSearch from './scene.ts';

import LatestSearchExplainer from './fixtures/latest-search-view.ts';
import { TYPED, runSearch, raceReplay, raceLifetimes, racePage } from './model.ts';
import type { RaceEvent } from './model.ts';

test('all four reference chart scenarios derive their final chart and caption from the real promise result', async () => {
  const project = await loadProject(LatestSearchExplainer, 'scenes/explainers/latest-search/fixtures/latest-search-view.ts');
  assert.equal(project.scenarios.length, 4);
  for (const { values, trace } of project.scenarios) {
    const guard = values.guard === 'on';
    const order = values.order as 'new-first' | 'old-first';
    const expected = await runSearch(guard, order);
    const other = await runSearch(!guard, order);
    assertStepState(trace, 'start', { shown: null, completed: [] });
    assertStepState(trace, 'first', { shown: expected.snapshots[1]!.shown, completed: expected.snapshots[1]!.completed });
    assertStepState(trace, 'second', { shown: expected.snapshots[2]!.shown, completed: expected.snapshots[2]!.completed });
    assertStepState(trace, 'compare', {
      shown: expected.snapshots[2]!.shown,
      unguarded: (guard ? other : expected).snapshots[2]!.shown,
      guarded: (guard ? expected : other).snapshots[2]!.shown,
    });
    const caption = String(trace.steps.find(s => s.step === 'compare')!.meta?.caption ?? '');
    assert.match(caption, order === 'new-first' ? /older A|A .*stale/ : /B .*last|latest B/);
  }
});

test('the chart/view on every scenario follows the state recorded at each resting step', async () => {
  await loadFonts();
  for (const guard of ['off', 'on']) for (const order of ['new-first', 'old-first']) {
    const checked = await assertViewFollowsState(
      withSettings(LatestSearchExplainer, { guard, order }),
      scene => (scene as { chart?: View }).chart ?? null,
    );
    assert.equal(checked, 4, `${guard}/${order}: all four resting steps have a state-derived view`);
  }
});

test('the public story compares both rules and shows each ticket decision in both finish orders', async () => {
  const a = `“${TYPED.A}”`, b = `“${TYPED.B}”`;
  assert.deepEqual(LatestSearch.settings[0]!.options, [
    { value: 'new-first', label: `${b} answers first` },
    { value: 'old-first', label: `${a} answers first` },
  ]);
  const checked: string[] = [];
  const p = await loadProject(LatestSearch, import.meta.dirname, { atRest(scene, step, values) {
    const newFirst = values.order === 'new-first';
    const first = newFirst ? b : a, last = newFirst ? a : b;
    const members = scene.familyMembers();
    const expectText = (key: string, text: string) => {
      const matches = members.filter(m => m.key === key);
      assert.equal(matches.length, 1, key);
      assert.deepEqual(matches[0]!.family().filter(m => m instanceof Text).map(m => m.text), [text], key);
    };
    if (['race', 'overwrite', 'reader-guard'].includes(step.name)) {
      assert.equal(members.filter(m => m.key === 'reader-picture').length, 1, step.name + ' exposes one full timeline for phone review');
      for (let tick = 0; tick < 4; tick++) expectText(`event:${tick}`, String(tick + 1));
      expectText('timeline-search:A:label', a);
      expectText('timeline-search:B:label', b);
      if (step.name === 'race' && !newFirst) {
        expectText('final-0:label', `Page 1 · ${b}`);
        expectText('final-1:label', `Page 2 · ${b}`);
      }
      if (step.name === 'race') expectText('timeline-wants', `The user wants ${b}`);
      else {
        ['nothing', first, last].forEach((text, i) => expectText('timeline-page-off:span:' + i, text));
        if (step.name === 'reader-guard')
          ['nothing', b].forEach((text, i) => expectText('timeline-page-on:span:' + i, text));
      }
    } else if (step.name === 'reader-first' || step.name === 'reader-ticket') {
      const reply = step.name === 'reader-first' ? first : last;
      const guarded = !newFirst && step.name === 'reader-first' ? 'nothing' : b;
      expectText('arrival:label', `${reply}: ticket ${reply === a ? 1 : 2}`);
      expectText('decision', reply === a ? `Drop ${a}` : `Publish ${b}`);
      expectText('page-now', `No guard: ${reply}. Guard on: ${guarded}.`);
    } else if (step.name === 'tickets') {
      const tickets = members.filter(m => m instanceof Text).map(m => m.text).filter(t => t.includes(': ticket '));
      assert.deepEqual(tickets, [`${a}: ticket 1`, `${b}: ticket 2`]);
    } else return;
    checked.push(values.order + ':' + step.name);
  } });
  assert.deepEqual(checked.sort(), ['new-first', 'old-first'].flatMap(order =>
    ['race','overwrite','tickets','reader-first','reader-ticket','reader-guard'].map(step => order + ':' + step)).sort());
  assert.equal(p.scenarios.length,2);
  for(const v of p.scenarios){
    assert.deepEqual(v.trace.steps.map(s=>s.step),['race','overwrite','tickets','reader-first','reader-ticket','reader-guard','repeat','page-only']);
    const order=v.values.order as 'new-first'|'old-first';
    const off=await runSearch(false,order),on=await runSearch(true,order);
    // The overwrite and guard steps are the race machines' states after the scenario's events: A and B start, then
    // the two landings in the completion order. Each machine's run matches the real promises' run.
    const events:RaceEvent[]=['start A','start B',...(order==='new-first'?['B lands','A lands'] as const:['A lands','B lands'] as const)];
    const result=having(v.trace.steps.find(s=>s.step==='reader-guard')!.after,'log','guarded');
    assert.deepEqual(result,raceReplay(true,events));
    const overwrite=having(v.trace.steps.find(s=>s.step==='overwrite')!.after,'log','guarded');
    assert.deepEqual(overwrite,raceReplay(false,events));
    for(const [st,run] of [[overwrite,off],[result,on]] as const) {
      assert.equal(st.page,run.snapshots.at(-1)!.shown);
      assert.deepEqual(st.writes,run.snapshots.at(-1)!.writes);
      // The timeline: the lifetimes and the page track drawn from the machine's state are the promise run's.
      assert.deepEqual(raceLifetimes(st),run.lifetimes);
      assert.deepEqual(racePage(st).map(({stale:_,...span})=>span),run.page);
    }
    // Both runs start and land the searches at the same ticks, so one set of bars serves both tracks.
    assert.deepEqual(on.lifetimes,off.lifetimes);
    assert.deepEqual(v.trace.steps.find(s=>s.step==='race')!.state,{order,completion:off.snapshots.slice(1).map(x=>x.completed.at(-1)),lifetimes:off.lifetimes});
    for(const step of v.trace.steps.filter(s=>s.step==='reader-first'||s.step==='reader-ticket')){
      const r=having(step.state!,'ticket','accepted');
      assert.equal(r.latest,2);assert.equal(r.accepted,r.ticket===2);
    }
  }
});


test('the optional page-only experiment hides in-flight requests while retaining the full race model', async () => {
  const project = await loadProject(LatestSearch, 'scenes/explainers/latest-search');
  const described = await describeExplainer(project.Scene, { drawings: false });
  assert.equal(project.scenarios.length, 2);
  for (const { trace } of project.scenarios) {
    const page = trace.steps.find(step => step.step === 'page-only')!;
    assert.equal(page.meta.kind, 'detail');
    assert.deepEqual(page.after, {guarded:true,latest:0,tickets:{A:null,B:null},log:[],page:null,writes:[]});
    assert.match(pictureWordsAt(trace,'page-only').full,/Result: Nothing published yet/);
  }
  assert.equal(described.scenarios.length, 2);
  for (const scenario of described.scenarios) {
    assert.equal(scenario.machines!.length, 3);
    assert.deepEqual(scenario.machines!.map(machine => [machine.states,machine.observations,machine.complete]), [[10,10,true],[10,10,true],[10,3,true]]);
    assert.equal(scenario.machines![2]!.step,'page-only');
  }
});
