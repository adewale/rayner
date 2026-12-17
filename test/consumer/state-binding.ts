import { Scene, Rectangle, renderFrame } from 'rayner';
import { explain, stage } from 'rayner/explain';
import { traceScene, loadProject } from 'rayner/testing';
import type { TraceOf } from 'rayner/testing';
import type { SceneClass } from 'rayner';

class TypedState extends Scene {
  override state = { count: 1 };
  override shown = { label: 'one' };

  override async construct() {
    const s = stage(this);
    await s.present({ add: [st => new Rectangle({ width: st.count }), (st, _context, sh) => new Rectangle({ width: st.count + sh.label.length })] });
    await s.present({ state: { count: 2 }, shown: { label: 'two' } });
    // @ts-expect-error A reveal cannot also replace the model within a step.
    s.present({ add: () => new Rectangle(), state: { count: 1 } });
    // @ts-expect-error A new caption needs its own named step.
    s.present({ add: () => new Rectangle(), caption: "A separate stop" });
    // @ts-expect-error Select a set or add to it, never both.
    s.present({ id: "both", title: "Both", caption: "Both", draw: [], add: () => new Rectangle() });
    // @ts-expect-error a change needs a model or presentation
    s.present({});
    // @ts-expect-error the model is a complete replacement
    s.present({ state: {} });
    // @ts-expect-error presentation fields do not belong in the model
    s.present({ state: { label: 'two' } });
    // @ts-expect-error a drawing must accept this model
    s.present({ add: (st: { other: number }) => new Rectangle({ width: st.other }) });
    // @ts-expect-error a step advances the whole model, without per-view timing
    s.present({ change: { count: 3 }, runTime: 1, lagRatio: 0.5 });
    await s.present([
      { id: 'count', title: 'Count', line: 'Count.', caption: 'Count.', example: { n: 2 }, draw: (st) => new Rectangle({ width: st.n }) },
      { id: 'name', title: 'Name', line: 'Name.', caption: 'Name.', example: { label: 'three' }, draw: (st) => new Rectangle({ width: st.label.length }) },
    ]);
    const simple = { id: 'summary', title: 'Summary', line: 'Compare.', caption: 'A small card.' };
    const picture = { kind: 'main' as const, draw: (st: { count: number }) => new Rectangle({ width: st.count }) };
    await s.present([{ ...simple, state: { count: 2 } }], picture);
    await s.present([
      { ...simple, example: { name: 'first' }, draw: st => new Rectangle({ width: st.name.length }) },
      { ...simple, stateAt: (t: number) => ({ count: 1 + t }), draw: st => new Rectangle({ width: st.count }) },
    ]);
    // @ts-expect-error a timed step advances the declared model
    await s.present([{ ...simple, stateAt: (t: number) => ({ other: t }), draw: () => new Rectangle() }]);
    // @ts-expect-error a timed step cannot also supply a still
    await s.present([{ ...simple, stateAt: (t: number) => ({ count: t }), state: { count: 2 }, draw: picture.draw }]);
    const doubled = s.observe(st => st.count * 2);
    doubled(this.state).toFixed();
    await s.present([{ ...simple, change: { count: 4 }, runTime: 1 }], picture);
    // @ts-expect-error changing one assumption cannot replace the model too
    await s.present([{ ...simple, state: { count: 3 }, change: { count: 4 } }], picture);
    // @ts-expect-error a change belongs to the declared model
    await s.present([{ ...simple, change: { label: 'four' } }], picture);
    const rules = { ...picture, events: ['add'] as const, next: (st: { count: number }) => ({ count: st.count + 1 }) };
    await s.present([{ ...simple, send: ['add'] }], rules);
    await s.present([{ ...simple, shown: { label: 'again' }, send: ['add'] }], rules);
    // @ts-expect-error an event supplies its own next state
    await s.present([{ ...simple, change: { count: 9 } }], rules);
    await s.present<'add'>([{ ...simple, send: ['add'] }], rules);
    await s.present([
      { id: 'ask', words: stops => {
        // @ts-expect-error only the two declared step names are available
        void stops.unlisted;
        return { title: 'Ask', caption: String(stops.result.count) };
      } },
      { id: 'result', title: 'After', caption: 'Read it.', send: ['add'] },
    ], rules);
    // @ts-expect-error words cannot introduce a move outside the model
    await s.present([{ id: 'ask', words: () => simple, send: ['subtract'] }], rules);
    // @ts-expect-error a step has one source for its words
    await s.present([{ ...simple, words: () => simple }], rules);
    const moves = [{ id: 'ask' }, { id: 'result', send: ['add'] }] as const;
    const text = { title: 'Count', caption: 'Look at the count.' };
    await s.present(moves, {
      ...rules,
      words: stops => {
        const count: number = stops.result.count;
        // @ts-expect-error the model at a step is read-only
        stops.result.count = 4;
        // @ts-expect-error only named steps have results
        void stops.missing;
        return { ask: text, result: { ...text, caption: String(count) } };
      },
      draw: (st, _ctx, _sh, stops) => new Rectangle({ width: stops.result.count - st.count }),
    });
    // @ts-expect-error every move needs its own text
    await s.present(moves, { ...rules, words: () => ({ ask: text }) });
    // @ts-expect-error predictions cannot introduce new events
    await s.present([{ id: 'ask', send: ['subtract'] }], { ...rules, words: () => ({ ask: text }) });
    // @ts-expect-error the words cannot provide both a move and its state
    await s.present([{ id: 'ask', state: { count: 3 } }], { ...rules, words: () => ({ ask: text }) });
    await s.present([simple], { ...rules, draw: [picture.draw, (st, _ctx, sh) => new Rectangle({ width: st.count + sh.label.length })] });
    await s.present([simple], { ...rules, start: { count: 0 }, liveStart: 'start',
      bound: st => st.count > 4 ? 'Stop at five' : undefined,
      motion: change => [{ during: 'ball', present: [change.event] }] });
    // @ts-expect-error motion cannot implicitly select one drawing from two
    await s.present([simple], { ...rules, draw: [picture.draw, picture.draw], motion: () => [] });
    // @ts-expect-error no first drawing
    await s.present([simple], { ...rules, draw: [] });
    // @ts-expect-error the second drawing must also accept the declared state
    await s.present([simple], { ...rules, draw: [picture.draw, (st: { word: string }) => new Rectangle({ width: st.word.length })] });
    // @ts-expect-error a single-picture transition cannot silently choreograph just the first of two
    await s.present([simple], { ...rules, draw: [picture.draw, picture.draw], transition: () => { throw new Error(); } });
    // @ts-expect-error only a declared event can change the model
    await s.present([{ ...simple, send: ['subtract'] }], rules);
    // @ts-expect-error a move and its result cannot both be authored
    await s.present([{ ...simple, send: ['add'], state: { count: 2 } }], rules);
    // @ts-expect-error one shared drawing follows the scene's declared state
    await s.present([{ ...simple, state: { count: 'two' } }], picture);
    await s.present([{ ...simple, example: { Name: 'One', Count: 1, Ready: false } }]);
    // @ts-expect-error nested objects need an explicit drawing
    await s.present([{ ...simple, example: { list: [1, 2] } }]);
    await s.present([{ ...simple, example: { list: [1, 2] }, draw: st => new Rectangle({ width: st.list.length }) }]);
    const stillNumber: number = this.state.count;
    void stillNumber;
    // @ts-expect-error local step keys never become persistent model keys
    this.state.label;
    await s.present([{
      id: 'wrong', title: 'Wrong', line: 'Wrong.', caption: 'Wrong.', example: { n: 1 },
      // @ts-expect-error each draw is inferred from its own specimen
      draw: (st) => new Rectangle({ width: st.label.length }),
    }]);
  }
}

declare const trace: TraceOf<typeof TypedState>;
const persistent: number = trace.steps[0]!.after.count;
const specimen: unknown = trace.steps[0]!.state?.label;
// @ts-expect-error arbitrary staged data is not promised by the scene's model type
const unsound: string = trace.steps[0]!.state?.label;
void [persistent, specimen, unsound];

interface Counter { count: number }
interface Labels { label: string }
const initial = (): Counter => ({ count: 7 });
class InterfaceState extends Scene {
  override state: Counter = initial();
  override shown: Labels = { label: 'seven' };
}
const accepted: SceneClass = InterfaceState;
const instance = new accepted({ async frame() {} });
// @ts-expect-error an erased model's keys must be narrowed before use
instance.state.missing.toUpperCase();
// @ts-expect-error what an erased scene shows has no known keys either
instance.shown.missing.toFixed();
// @ts-expect-error a scene model is an object
instance.state = 7;
// @ts-expect-error what a scene shows is an object
instance.shown = 'seven';
const json = instance.stateJson().count;
if (typeof json === 'number') json.toFixed();
const counted: Promise<number> = traceScene(InterfaceState).then((t) => t.steps[0]!.after.count);
const framed: Promise<number> = renderFrame(InterfaceState, 0).then((scene) => scene.state.count);
loadProject(InterfaceState, '.');
void [accepted, counted, framed];

// A typed field must be initialized, and its initial value must satisfy every required key.
class MissingState extends Scene {
  // @ts-expect-error an interface annotation alone cannot initialize a model
  override state: Counter;
}
class IncompleteShown extends Scene {
  // @ts-expect-error the authored presentation requires its label at frame zero
  override shown: Labels = {};
}
// @ts-expect-error a subclass cannot claim initial model and shown types independently of a value
class Uninitialized extends Scene<Counter, Labels> {}
class Dictionary extends Scene {
  override state: Record<string, unknown> = {};
}
const dictionary = new Dictionary({ async frame() {} });
dictionary.state.optional = 'value';
const raw = new Scene({ async frame() {} });
// @ts-expect-error a raw scene has no declared domain key
raw.state.count;
void [MissingState, IncompleteShown, Uninitialized, dictionary, raw];

// A standalone observation can have any shape. A snapshot must still fit
// the model if the author moves the drawing onto a single step.
explain({
  model: () => ({ count: 1, unit: 'tokens' }),
  async narrative(s) {
    const words = { id: 'one', title: 'One', caption: 'One token.' };
    await s.present([{ ...words, example: { note: 'separate' } }]);
    await s.present([{ ...words, state: { count: 2, unit: 'tokens' }, draw: st => new Rectangle({ width: st.count }) }]);
    // @ts-expect-error a replacement still needs the unit
    await s.present([{ ...words, state: { count: 3 } }]);
    // @ts-expect-error a pin cannot silently replace a model field
    await s.present({ ...words, change: { pin: 'new' } });
    await s.present({ ...words, change: { count: 3 } });
  },
});

// The same drawing can survive its neighbours changing, with no view handle.
const bar = (state: { count: number }) => new Rectangle({ width: state.count });
const mark = (state: { count: number }) => new Rectangle({ height: state.count });
explain({
  model: () => ({ count: 1 }),
  narrative: [
    { id: 'one', title: 'One', caption: 'One bar.', draw: bar },
    { id: 'two', title: 'Two', caption: 'Compare width and height.', draw: [bar, mark], change: { count: 2 } },
  ],
});
explain({
  async narrative(s) {
    // @ts-expect-error the stage no longer has a separate step builder
    await s.step({ id: 'one', title: 'One', caption: 'One.' });
    // A prepared list is data for the narrative. Constructing it cannot start playback.
    // @ts-expect-error a group of steps is not an imperative playback promise
    const playing: Promise<void> = s.steps([]);
    void playing;
  },
});
const illustration: import('rayner/explain').StagedStep<{ count: number }> = {
  id: 'count', title: 'A sample', caption: 'One bar.', example: { count: 1 }, draw: bar,
};
void illustration;

explain({
  model: () => ({ count: 1 }),
  async *narrative() {
    const simple = { id: 'one', title: 'One', caption: 'A single bar.' };
    yield { ...simple, draw: st => new Rectangle({ width: st.count }) };
    yield { ...simple, stateAt: t => ({ count: 1 + t }) };
    yield { ...simple, events: ['more'], next: st => ({ count: st.count + 1 }) };
    yield { ...simple, example: { count: 2 }, draw: bar };
  },
});
explain({
  model: () => ({ count: 1 }),
  // @ts-expect-error a step cannot invent the outcome of a reader action
  async *narrative() {
    yield { id: 'try', title: 'Try', caption: 'Choose.', events: ['more'], next: () => ({ count: 2 }), state: { count: 3 } };
  },
});
explain({
  // @ts-expect-error sample and drawing must agree about the input
  async *narrative() {
    yield { id: 'bad', title: 'Bad', caption: 'Missing count.', example: { label: 'value' }, draw: bar };
  },
});
explain({
  model: () => ({ count: 1 }),
  // @ts-expect-error a control can only send events defined at that stop
  async *narrative() {
    yield { id: 'try', title: 'Try', caption: 'Choose.', events: ['more'] as const, next: st => st, send: ['less'] as const };
  },
});
explain({
  // @ts-expect-error the same input check applies to a mixed list
  narrative: [{ id: 'bad', title: 'Bad', caption: 'Missing count.', example: { label: 'value' }, draw: bar }],
});
