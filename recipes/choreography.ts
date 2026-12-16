import { Scene, Rectangle, Dot, Line } from 'rayner';
import { GrowFromEdge, PulseAlongPath } from 'rayner/extras';
import { stage } from 'rayner/explain';
import { card } from 'rayner/drawing';

export default class ChoreographyScene extends Scene {
  override state = { count: 0 };

  override async construct() {
    const bar = new Rectangle({ width: 2, height: 3, fill: '#58c4dd', fillOpacity: 0.3 }).moveTo([-3, 0]);
    const route = new Line([0, 0], [4, 0]);
    const token = new Dot().moveTo([0, 0]);
    const s = stage(this, { style: 'github-dark', heading: false });
    const readout = s.view((st, drawing) => card(drawing, [['count', st.count]], { at: [1.6, -2], panel: false, key: 'readout' }));
    this.add(route, readout);
    await this.step('grow-and-travel', { caption: 'A bar grows from its base as a dot travels along a line. They start and finish together. The count stays at zero.' });
    await this.play(new GrowFromEdge(bar, [0, -1]), new PulseAlongPath(token, route), { runTime: 1 });

    await this.step('model-samples', { caption: 'The count changes twice, first to 3 and then to 9. The bar and dot have finished moving.' });
    for (const count of [3, 9]) {
      this.state = { count };
      await readout.sync({ runTime: 0.4 });
    }
    await this.step('result', { caption: 'Sharing a clock made the two movements coincide. The count followed a different rule. It changed only when we gave it a new value.' });
    await this.wait(0.2);
  }
}
