// Equatorial side view from above the evening meridian, 90° east of solar noon.
// The eye tracks that meridian through the year, so the spin axis always points up.
// The Sun lies in the picture plane. Its disc shows direction, not distance or size.
import { Arrow, Circle, Group, Line, Polygon, VMobject, keyed, type Vec } from '../../../src/index.ts';
import { label, type DrawContext } from '../../../explain/drawing.ts';

const rad = Math.PI / 180;
const globe: Vec = [5.56, 1.02], radius = 1.46;
const gold = '#c77900', city = '#a03b22', ink = '#1e293b';
export type Lighting = { latitude: number; declination: number; hourAngle: number };

export function sunlight({ latitude, declination, hourAngle }: Lighting, s: DrawContext, name: string) {
  const [x, y] = globe, d = declination * rad;
  const towardSun = (distance: number, offset = 0): Vec =>
    [x - distance * Math.cos(d) + offset * Math.sin(d), y + distance * Math.sin(d) + offset * Math.cos(d)];
  // Project the visible hemisphere. Noon is the left limb, midnight the right.
  const at = (lat: number, hour: number): Vec =>
    [x - radius * Math.cos(lat * rad) * Math.cos(hour * rad), y + radius * Math.sin(lat * rad)];
  const circle = (centre: Vec, r: number, fill: string, stroke = 'none') =>
    new Circle({ radius: r, fill, stroke, strokeWidth: 0.04 }).moveTo(centre);
  const sun = towardSun(2.85);
  // The boundary of sunlight is a diameter perpendicular to the parallel rays.
  const lit = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48 - 0.5) * Math.PI;
    return towardSun(radius * Math.cos(a), radius * Math.sin(a));
  });
  const g = new Group(circle(sun, 0.46, '#ffedbf'),
    keyed(circle(sun, 0.32, '#ffbd3b', gold), 'light-sun'),
    ...[-0.28, 0, 0.28].map(offset => new Arrow(towardSun(2.28, offset), towardSun(1.63, offset),
      { stroke: gold, strokeWidth: 0.04, tipLength: 0.15, tipWidth: 0.14 })),
    keyed(circle(globe, radius, '#253953'), 'light-earth'),
    keyed(new Polygon(lit, { fill: '#a0d7ed', stroke: 'none' }), 'light-day'));
  // Longitude lines turn with the city. Their apparent speed falls to zero at the limb.
  const grid = new VMobject({ fill: 'none', stroke: '#ffffff', strokeWidth: 0.026, strokeOpacity: 0.62 });
  for (let k = 0; k < 4; k++) {
    const h = (hourAngle + k * 45) % 180;
    grid.startNewPath(at(-90, h));
    for (let b = -84; b <= 90; b += 6) grid.addLineTo(at(b, h));
  }
  for (const b of [-60, -30, 0, 30, 60]) {
    grid.startNewPath(at(b, 0));
    grid.addLineTo(at(b, 180));
  }
  const here = at(latitude, hourAngle);
  g.add(grid, circle(globe, radius, 'none', '#35536f'),
    keyed(new Line(lit[0]!, lit.at(-1)!, { stroke: '#faf8d0', strokeWidth: 0.05 }), 'light-edge'),
    new Line(at(latitude, 0), at(latitude, 180), { stroke: '#86301a', strokeWidth: 0.046 }),
    keyed(circle(here, 0.14, city, '#ffffff'), 'light-city'),
    new Line([x, y + radius], [x, y + radius + 0.34], { stroke: ink, strokeWidth: 0.04 }),
    label(s, 'N', { at: [x + 0.4, 2.63], size: 0.66, color: ink }),
    label(s, name, { at: [4.76, -0.87], size: 0.66, color: ink }));
  return keyed(g, 'henge-light');
}
