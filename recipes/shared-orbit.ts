// The dot and the line share one angle at every instant of the turn.
import { Dot, Line, Circle, keyed } from 'rayner';
import { explain } from 'rayner/explain';

const tip = ({ angle }: { angle: number }): [number, number] => [3 * Math.cos(angle), 3 * Math.sin(angle)];

export default explain({
  heading: false,
  model: () => ({ angle: 0 }),
  draw: [
    () => new Circle({ radius: 3 }),
    state => keyed(new Line([0, 0], tip(state)), 'orbit:radius'),
    state => keyed(new Dot({ radius: 0.16 }).moveTo(tip(state)), 'orbit:point'),
  ],
  narrative(say) {
    say('start', {
      title: 'One angle', caption: 'A dot sits at the tip of a line. The line turns about the centre of the circle.' });
    say('end', {
      title: 'Half a turn', change: { angle: Math.PI }, runTime: 1,
      caption: 'The dot traces a semicircle. It stays on the tip because the same angle locates both.' });
  },
});
