// Two independently mounted views share one physical sample, through the public atomic operation.
import { Scene, Dot, Line, Circle, keyed, linear } from 'rayner';
import { view, tweenState } from 'rayner/explain';

export default class SharedOrbit extends Scene {
  override state = { angle: 0 };
  override async construct() {
    const point = view(this, st => new Dot({ radius: 0.16 }).moveTo([3 * Math.cos(st.angle), 3 * Math.sin(st.angle)]), { place: false });
    const radius = view(this, st => new Line([0, 0], [3 * Math.cos(st.angle), 3 * Math.sin(st.angle)]), { place: false });
    keyed(point, 'orbit:point'); keyed(radius, 'orbit:radius');
    this.add(new Circle({ radius: 3 }), radius, point);
    await this.step('start', { caption: 'A dot sits at the tip of a line. We draw them separately. As the line turns, the dot has to keep up.' });
    await tweenState(this, t => ({ angle: Math.PI * t }), { rateFunc: linear });
    await this.step('end', { caption: 'Half a turn later the two still meet. At every instant the same angle supplied the tip of the line and the centre of the dot.' });
  }
}
