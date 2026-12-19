import { Circle, Dot, Group, Line, keyed, type Vec } from '../../../src/index.ts';
import { label, type DrawContext } from '../../../explain/drawing.ts';
import type { Reading } from './model.ts';

export function place(lat: number) {
  return lat === 0 ? 'Equator' : Math.abs(lat) === 90 ? (lat > 0 ? 'North Pole' : 'South Pole')
    : Math.abs(lat) + (lat > 0 ? '° N' : '° S');
}
export function turn(bearing: number) {
  const degrees = Math.round(Math.abs(bearing));
  return bearing === 0 ? '0°' : String(degrees).padStart(2, '0') + '° ' + (bearing > 0 ? 'clockwise' : 'anticlockwise');
}

function earth(s: Reading, d: DrawContext) {
  const { ink, soft, emphasis } = d.look;
  const cx = 3.48, cy = 0.7, r = 1.36;
  const x = Math.cos(s.latitude * Math.PI / 180), y = s.fraction;
  const site: Vec = [cx + r * x, cy + r * y];
  return keyed(new Group(
    new Circle({ radius: r, stroke: soft, strokeWidth: 0.055, fill: emphasis, fillOpacity: 0.08 }).moveTo([cx, cy]),
    new Line([cx, cy - 1.83], [cx, cy + 1.83], { stroke: ink, strokeWidth: 0.055 }),
    new Line([cx - r, cy], [cx + r, cy], { stroke: soft, strokeWidth: 0.035, dashArray: '0.09 0.11' }),
    keyed(new Line([cx, cy], [cx + 1.82 * x, cy + 1.82 * y], { stroke: emphasis, strokeWidth: 0.087 }), 'vertical'),
    keyed(new Dot({ radius: 0.14, color: emphasis }).moveTo(site), 'site'),
  ), 'earth');
}

export function floor(s: Reading, d: DrawContext, mode: 'release' | 'swing' | 'drift' | 'globe' | 'recap') {
  const { ink, soft, emphasis } = d.look;
  const cx = -3.03, cy = -0.52;
  const point = (a: number, r: number): Vec => [cx + r * Math.sin(a), cy + r * Math.cos(a)];
  const angle = s.bearing * Math.PI / 180;
  const dial = new Group(
    keyed(new Circle({ radius: 2.89, stroke: soft, strokeWidth: 0.047 }).moveTo([cx, cy]), 'rim'),
    ...Array.from({ length: 24 }, (_, i) => {
      const a = i * Math.PI / 12;
      return new Line(point(a, i % 3 ? 2.73 : 2.57), point(a, 2.89), { stroke: soft, strokeWidth: 0.048 });
    }),
    keyed(new Line(point(0, -3.11), point(0, 3.11), { stroke: ink, strokeWidth: 0.16, dashArray: '0.17 0.11' }), 'chalk'),
  );
  const words = (key: string, text: string, y: number, size = 0.64, color = ink) =>
    keyed(label(d, text, { at: [3.45, y], size, color }), key);
  if (mode === 'swing' || mode === 'release') {
    dial.add(keyed(new Dot({ radius: 0.27, color: emphasis }).moveTo(point(angle, 2.33 * s.distance)), 'bob'),
      words('site-name', place(s.latitude), 1.36),
      words('time', s.seconds.toFixed(1).padStart(4, '0') + ' s', 0.05, 0.98, emphasis),
      words('key', 'Dashed chalk line', -1.35, 0.6, soft),
      words('focus', mode === 'release' ? 'Release from rest' : 'One round trip', -2.46));
  } else {
    dial.add(keyed(new Line(point(angle, -2.34), point(angle, 2.34), { stroke: emphasis, strokeWidth: 0.105 }), 'swing-line'),
      ...[-1, 1].map(i => new Dot({ radius: 0.135, color: emphasis }).moveTo(point(angle, i * 2.34))));
    if (mode === 'globe') dial.add(earth(s, d));
    else dial.add(words('time', 'Earth turns ' + String(Math.round(s.spin)).padStart(2, '0') + '°', 1.29, 0.66),
      words('key', 'From the chalk', -0.06, 0.58, soft));
    dial.add(words('site-name', place(s.latitude), -1.66),
      words('bearing', turn(s.bearing), -2.84, 0.63, emphasis));
  }
  return dial;
}
