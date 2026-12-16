// The native-scene equivalent of Lantern's nodes/code/state/steps document.
// Imports are public package imports, so this also runs from an installed archive.
import { Scene, Rectangle, Labeled, Text, Code, Arrow, FadeIn, Create, Transform, Circumscribe } from 'rayner';
import { stage } from 'rayner/explain';
import { card } from 'rayner/drawing';

export interface RequestInput { cached: boolean }
export function route(input: RequestInput): 'cache' | 'database' {
  return input.cached ? 'cache' : 'database';
}

/** Bind ordinary data to a SceneClass; renderFrame and traceScene need no special format. */
export function requestScene(input: RequestInput) {
  // Read the one value the scene needs, checked, so a caller that changes its input later cannot
  // change a replay, and a value the state could not hold is refused here rather than in the trace.
  if (typeof input?.cached !== 'boolean') throw new TypeError('cached must be a boolean');
  const cached = input.cached;
  return class RequestScene extends Scene {
    override state: { cached: boolean; destination: string } = { cached, destination: 'pending' };
    override async construct() {
      const request = new Labeled(new Rectangle({ width: 2.4, height: 1 }), new Text('Request', { fontSize: 0.3 })).moveTo([-4, 1]);
      const destination = new Labeled(new Rectangle({ width: 2.4, height: 1 }), new Text('Pending', { fontSize: 0.3 })).moveTo([1, 1]);
      const edge = new Arrow([-2.7, 1], [-0.3, 1]);
      const code = new Code(['if (cached) return cache;', 'return database;'], { fontSize: 0.28 }).moveTo([-2, -1]);
      const s = stage(this, { style: 'github-dark', heading: false });
      const readout = s.view((st, drawing) => card(drawing, [['cached', st.cached], ['destination', st.destination]], { at: [3.6, -1.8], panel: false, key: 'readout' }));
      await this.step('intro', { caption: 'A database read takes time. If we saved an earlier result in a cache, the first line can return it immediately.' });
      await this.play(new FadeIn(request), new FadeIn(destination), new Create(edge), new FadeIn(code), new FadeIn(readout), { runTime: 0.4 });

      await this.step('route', { caption: cached ? 'Here cached is true. The first return ends the search.' : 'Here cached is false. The first return is skipped, so the second line runs.' });
      this.state.destination = route({ cached });
      const next = new Text(this.state.destination, { fontSize: 0.3 }).moveTo(destination.label!);
      // Semantic state is assigned; the picture is derived from that state.
      await this.play(new Transform(destination.label!, next), readout.sync(), new Circumscribe(code.lines[cached ? 0 : 1]!, { keep: true }), { runTime: 0.5 });
      this.record('route', { cached, destination: this.state.destination });
      await this.step('result', { caption: `The request uses the ${this.state.destination}. ${cached ? 'The database never sees this request.' : 'This time the database has to do the work.'}` });
      await this.wait(0.2);
    }
  };
}

export default requestScene({ cached: true });
