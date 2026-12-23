// Henge's idealised 3D pictures: the place's sky as a sphere around the observer, seen from outside (the
// dome), and the pinhole that places a street's road and walls for the views from its centre (./place.ts).
// Every direction on them comes from the ERFA-checked model in ./model.ts: a day's path is the model's
// sky() swept through the hour angle, ending at the model's own sunset hour angle.
import { Group, Polygon, keyed } from '../../../src/index.ts';
import type { Part, Viewpoint, Vec3, SeenOptions } from '../../../explain/geo.ts';
import { seenFrom, project, circleOn, greatArc } from '../../../explain/geo.ts';
import type { Vec, Text } from '../../../src/index.ts';
import { TYPE, label } from '../../../explain/drawing.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { sunlight } from './sunlight.ts';
import { sky } from './model.ts';

export const INK = '#1e293b', SUN = '#c77900', SUMMER = '#a03b22', WINTER = '#235d9b', MUTED = '#64748b', ROAD = '#eef2f6';
export const WALL = '#d8e0e8';
const SKY = '#dcebf7', GROUND = '#e4dccb';
const rad = Math.PI / 180;

/**
 * Which way the sky sphere is seen. From `outside`, model x, y and z are east, north and up, so the
 * dome keeps the sky's handedness. seenFrom's view from the centre (gnomonic) draws the sphere as a
 * map does, east of its centre to the right as seen from outside; a camera at the centre sees that
 * mirrored, so `inside` turns north into south, and a street-level camera facing west has north on
 * its right.
 */
export type Side = 'outside' | 'inside';
type Enu = { east: number; north: number; up: number };
export const onSphere = ({ east, north, up }: Enu, side: Side): Vec3 => (side === 'outside' ? [east, north, up] : [east, -north, up]);
/** The direction at an azimuth (north 0, east 90) and altitude, in degrees. */
export const azAlt = (azimuth: number, altitude: number, side: Side): Vec3 =>
  onSphere({ east: Math.sin(azimuth * rad) * Math.cos(altitude * rad), north: Math.cos(azimuth * rad) * Math.cos(altitude * rad), up: Math.sin(altitude * rad) }, side);
/** The viewpoint facing an azimuth and altitude: seenFrom's yaw is the model longitude there. */
export const facing = (kind: Viewpoint['kind'], azimuth: number, altitude: number, side: Side, extra: Partial<Viewpoint> = {}): Viewpoint =>
  ({ kind, yaw: side === 'outside' ? 90 - azimuth : azimuth - 90, pitch: altitude, ...extra });
/** A day's path at a latitude, by the model's sky() from hour angle `from` to `to` (degrees, west positive), a point at least every `step`. */
export function dayPath(latitude: number, declination: number, from: number, to: number, side: Side, step = 2): Vec3[] {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => onSphere(sky(latitude, declination, from + ((to - from) * i) / n), side));
}
/** The street's vertical circle above the ground: from the horizon at its bearing, over the zenith, to its other end. */
export function streetCircle(bearing: number, side: Side): Vec3[] {
  const zenith: Vec3 = [0, 0, 1];
  return [...greatArc(azAlt(bearing, 0, side), zenith, 2), ...greatArc(zenith, azAlt(bearing + 180, 0, side), 2).slice(1)];
}
/** A small round marker lying on the sphere around `p`, `size` degrees across. */
const marker = (key: string, p: Vec3, color: string, size: number, fillOpacity = 1): Part =>
  ({ kind: 'face', key, rings: [circleOn(p, size / 2, 1, 12)], fill: color, fillOpacity, stroke: color, width: 0.012, hidden: 'behind' });

/** One day on the sky sphere at a latitude: its declination and the model's sunset hour angle for it. */
export interface Day { latitude: number; declination: number; hourAngle: number }
/**
 * A day's path in two parts: the day, sunrise to sunset, strong, dashed where the dome hides it;
 * and the night below the horizon, faint and dashed. Each part keeps some of itself in sight from
 * the dome's eye all year (the sunset end) and some hidden (the sunrise end), so as the year turns
 * no piece of it appears or vanishes from one frame to the next.
 */
function dayParts(key: string, d: Day, color: string, side: Side, width = 0.06): Part[] {
  return [
    { kind: 'path', key: `${key}:night`, lines: [dayPath(d.latitude, d.declination, d.hourAngle, 360 - d.hourAngle, side)], color, width: 0.02, opacity: 0.5, dashArray: '0.09 0.07' },
    { kind: 'path', key: `${key}:day`, lines: [dayPath(d.latitude, d.declination, -d.hourAngle, d.hourAngle, side)], color, width, hidden: 'dashed' },
  ];
}
/** The sunset point of a day: where the model's sky() puts the Sun at its sunset hour angle, on the horizon. */
export const sunsetOf = (d: Day, side: Side): Vec3 => onSphere(sky(d.latitude, d.declination, d.hourAngle), side);
/** The celestial pole: the model's sky() at declination 90°, the latitude's degrees above the north point. */
export const poleOf = (latitude: number, side: Side): Vec3 => onSphere(sky(latitude, 90, 0), side);

// ---------------------------------------------------------------- the dome, seen from outside
const DOME_BODY = { radius: 1, fill: SKY, fillOpacity: 0.3, stroke: MUTED, strokeWidth: 0.03, key: 'henge-dome:body' };
/**
 * A hemisphere as a face of eight sectors, rim to centre, rather than one cap: a cap as large as a
 * hemisphere is cut by the limb at two nearly opposite points, and the arc seenFrom draws between
 * them strays off the limb by more than depthOrder allows. Each sector's cut is short.
 */
function hemisphere(centre: Vec3): Vec3[][] {
  const rim = circleOn(centre, 90, 1, 3);
  return Array.from({ length: 8 }, (_, k) => {
    const edge = Array.from({ length: 16 }, (_, i) => rim[(k * 15 + i) % rim.length]!);
    return [...edge, ...greatArc(edge.at(-1)!, centre, 3).slice(1), ...greatArc(centre, edge[0]!, 3).slice(1, -1)];
  });
}
/** The ground under the horizon, drawn on the near side only, so the dome reads as sky above and earth below. */
const ground: Part = { kind: 'face', key: 'henge-dome:ground', fill: GROUND, fillOpacity: 1, rings: hemisphere([0, 0, -1]) };
const horizon: Part = { kind: 'path', key: 'henge-dome:horizon', lines: [circleOn([0, 0, 1], 90)], closed: true, color: INK, width: 0.035, hidden: 'dashed' };
const street = (bearing: number): Part => ({ kind: 'path', key: 'henge-dome:street', lines: [streetCircle(bearing, 'outside')], color: SUMMER, width: 0.055, hidden: 'behind' });
/**
 * The celestial pole, which every day's path circles, and the axis to it from the observer at the
 * centre, seen through the dome (it stops just short of the sphere, so it is a line through the body).
 */
const pole = (latitude: number) => marker('henge-dome:pole', poleOf(latitude, 'outside'), INK, 3.4);
function axis(latitude: number): Part {
  const [px, py, pz] = poleOf(latitude, 'outside');
  return { kind: 'path', key: 'henge-dome:axis', lines: [[[0, 0, 0], [px * 0.995, py * 0.995, pz * 0.995]]], color: INK, width: 0.03, hidden: 'dashed' };
}

/**
 * The dome is seen from outside, west of it and above, facing the western sky where every sunset
 * is: from there north is on the left. The eye stays put whichever way the street points, since
 * the sky does not change with it.
 */
export const DOME_VIEW: Viewpoint = facing('orthographic', 282, 28, 'outside');
export const DOME: SeenOptions = { at: [-2.36, -0.6], scale: 2.95 };

export interface SkyState { afternoon?: number; bearing: number; latitude: number; city: string; days: (Day & { azimuth: number })[] }
const DAY_NAMES = ['December', 'Equinox', 'June'];
const DAY_COLORS = [WINTER, MUTED, SUN];
/** A label beside a point on the dome, drawn from the same viewpoint. */
function nameAt(s: DrawContext, text: string, p: Vec3, vp: Viewpoint, o: SeenOptions, offset: Vec, anchor: -1 | 0 | 1, color: string, size: number = TYPE.small): Text {
  const { at } = project(p, vp, 1, o);
  return label(s, text, { color, size }).moveTo([at[0] + offset[0], at[1] + offset[1]], [anchor, 0]);
}
/** Compass points just outside the horizon, away from the dome's centre. */
function compass(s: DrawContext, vp: Viewpoint, o: SeenOptions, side: Side): Text[] {
  const c = project([0, 0, 0], vp, 1, o).at;
  return ([['N', 0], ['S', 180], ['W', 270]] as const).map(([name, az]) => {
    const p = project(azAlt(az, 0, side), vp, 1, o).at, dx = p[0] - c[0], dy = p[1] - c[1], h = Math.hypot(dx, dy) || 1;
    return label(s, name, { at: [p[0] + (dx / h) * 0.36, p[1] + (dy / h) * 0.36], color: MUTED, size: 0.62 });
  });
}
/** Where the horizon's name goes: beside the horizon's southern end, outside the dome. */
const horizonLabelAt = (): Vec => { const p = project(azAlt(205, 0, 'outside'), DOME_VIEW, 1, DOME).at; return [p[0] + 1.3, p[1] - 1.50]; };
/** The street's name, beside its circle low on its western side, where the sky is clear of the day's paths. */
const streetName = (s: DrawContext, bearing: number, key: string) =>
  keyed(new Group(nameAt(s, 'Street', azAlt(bearing, 16, 'outside'), DOME_VIEW, DOME, [-0.22, 0], 1, SUMMER, 0.62)), key);

/** The sky step: December's, the equinox's and June's paths on the dome, each ending at its sunset, with the street's vertical circle. */
export function dome(st: SkyState, s: DrawContext): Group {
  const vp = DOME_VIEW, side: Side = 'outside';
  const parts: Part[] = [ground, horizon];
  st.days.forEach((d, i) => parts.push(...dayParts(`henge-dome:${DAY_NAMES[i]!.toLowerCase()}`, d, DAY_COLORS[i]!, side)));
  parts.push(street(st.bearing), axis(st.latitude), pole(st.latitude));
  // June has its own moving Sun. It arrives at the June sunset point,
  // where it would completely obscure a second, stationary marker.
  st.days.slice(0, 2).forEach((d, i) => parts.push(marker(`henge-dome:sunset:${i}`, sunsetOf(d, side), DAY_COLORS[i]!, 3.6)));
  const june = st.days[2]!;
  const hourAngle = st.afternoon ?? june.hourAngle;
  const current = sky(st.latitude, june.declination, hourAngle);
  parts.push(marker('henge-dome:afternoon', onSphere(current, side), '#f5a30c', 7));
  const picture = seenFrom({ body: DOME_BODY, parts }, vp, { ...DOME, key: 'henge-dome:seen' });
  const g = new Group(picture, ...compass(s, vp, DOME, side));
  // Each path is named beside its highest point, noon.
  st.days.forEach((d, i) => g.add(nameAt(s, DAY_NAMES[i]!, onSphere(sky(d.latitude, d.declination, 0), side), vp, DOME, [0.2, 0.3], -1, DAY_COLORS[i]!)));
  g.add(streetName(s, st.bearing, 'henge-dome-street'),
    nameAt(s, 'Pole', poleOf(st.latitude, side), vp, DOME, [-0.18, 0], 1, INK, TYPE.small),
    keyed(new Group(label(s, `${st.city}’s horizon`, { color: INK, size: TYPE.small }).moveTo(horizonLabelAt(), [-1, 0])), 'henge-dome-horizon'));
  g.add(sunlight({ ...june, hourAngle }, s, st.city + ' · June'));
  return keyed(g, 'henge-dome');
}

// ---------------------------------------------------------------- the year: one day's path, turned by the declination
export interface YearState { bearing: number; latitude: number; longitude: number; start: number; crossings: number[] }
/** The day at an orbital longitude, through the model: its declination, sunset hour angle and sunset azimuth. */
export type DayAt = (longitude: number) => Day & { azimuth: number };
/** How far along the horizon the sunsets have reached between `start` and `longitude`: the southmost and northmost azimuths. */
function reach(dayAt: DayAt, start: number, longitude: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  const n = Math.max(1, Math.ceil(longitude - start));
  for (let i = 0; i <= n; i++) {
    const a = dayAt(start + ((longitude - start) * i) / n).azimuth;
    lo = Math.min(lo, a); hi = Math.max(hi, a);
  }
  return [lo, hi];
}
/** The crossings passed between `start` and `longitude`. */
export const crossedBy = (st: YearState) => st.crossings.filter((c) => c > st.start && c <= st.longitude).length;
/**
 * The sweep step at one orbital longitude: that day's path and sunset, the stretch of horizon the
 * sunsets have covered since `start`, and the street's circle, marked once the sunset has crossed it.
 */
export function year(st: YearState, dayAt: DayAt, s: DrawContext): Group {
  const vp = DOME_VIEW, side: Side = 'outside', today = dayAt(st.longitude);
  const [lo, hi] = reach(dayAt, st.start, st.longitude);
  const steps = Math.max(1, Math.ceil(hi - lo));
  const crossed = crossedBy(st);
  // The crossing's marker fills over the next few degrees of the orbit, rather than in one frame.
  const fill = Math.max(0, ...st.crossings.filter((c) => c > st.start).map((c) => Math.min(1, (st.longitude - c) / 6)));
  const trail: Part = { kind: 'path', key: 'henge-year:trail', lines: [Array.from({ length: steps + 1 }, (_, i) => azAlt(lo + ((hi - lo) * i) / steps, 0, side))], color: SUN, width: 0.16, opacity: 0.45, hidden: 'behind' };
  const parts: Part[] = [ground, horizon, trail, ...dayParts('henge-year:today', today, SUN, side, 0.07), street(st.bearing), axis(st.latitude), pole(st.latitude),
    marker('henge-year:crossing', azAlt(st.bearing, 0, side), SUMMER, 6, fill),
    marker('henge-year:sunset', sunsetOf(today, side), SUN, 3.6)];
  const picture = seenFrom({ body: DOME_BODY, parts }, vp, { ...DOME, key: 'henge-year:seen' });
  return keyed(new Group(picture, ...compass(s, vp, DOME, side), streetName(s, st.bearing, 'henge-year-street'),
    nameAt(s, 'Pole', poleOf(st.latitude, side), vp, DOME, [-0.18, 0], 1, INK, 0.62),
    sunlight(today, s, Math.abs(today.declination) < 1e-6 ? 'At the equinox' : today.declination < 0 ? 'South pole lit' : 'North pole lit'),
    keyed(new Group(label(s, 'Gold band:', { color: SUN, size: 0.62 }).moveTo([1.95, -1.65], [-1, 0]),
      label(s, 'the sunsets so far', { color: SUN, size: 0.62 }).moveTo([1.95, -2.45], [-1, 0]),
      label(s, `Street crossings: ${crossed}`, { color: SUMMER, size: 0.62 }).moveTo([1.95, -3.25], [-1, 0])), 'henge-year-count'),
  ), 'henge-year');
}

// ---------------------------------------------------------------- the street, seen from the sphere's centre
/** The street in the observer's frame, in metres: half its width, the walls' height and far end, the eye's height. */
export interface Canyon { half: number; height: number; near: number; far: number; eye: number }
/** The view's axes, as seenFrom's gnomonic lens has them. */
function axes(vp: Viewpoint) {
  const p = vp.pitch * rad, l = vp.yaw * rad;
  return {
    toward: [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)] as Vec3,
    right: [-Math.sin(l), Math.cos(l), 0] as Vec3,
    up: [-Math.sin(p) * Math.cos(l), -Math.sin(p) * Math.sin(l), Math.cos(p)] as Vec3,
  };
}
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * A point in front of the eye placed as the gnomonic view places it: the camera at the sphere's
 * centre is a pinhole, so the same rule draws the buildings, which are nearer than the sky and hide it.
 */
export function pinhole(p: Vec3, vp: Viewpoint, o: { at: Vec; scale: number }): Vec {
  const { toward, right, up } = axes(vp), k = o.scale / dot3(p, toward);
  return [o.at[0] + k * dot3(p, right), o.at[1] + k * dot3(p, up)];
}
/** A flat polygon in the observer's frame, cut where it passes behind the eye, as the pinhole draws it. */
export function flat(corners: Vec3[], vp: Viewpoint, o: { at: Vec; scale: number }): Vec[] {
  const { toward } = axes(vp);
  const depth = (p: Vec3) => dot3(p, toward) - 0.5;
  const kept: Vec3[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!, da = depth(a), db = depth(b);
    if (da >= 0) kept.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  });
  return kept.map((p) => pinhole(p, vp, o));
}
/** The canyon's surfaces in the model's (inside) frame: the road, then each wall. */
export function canyon(bearing: number, c: Canyon) {
  const along = azAlt(bearing, 0, 'inside'), across = azAlt(bearing + 90, 0, 'inside');
  const at = (d: number, x: number, z: number): Vec3 => [along[0] * d + across[0] * x, along[1] * d + across[1] * x, along[2] * d + z];
  const { half, height, near, far, eye } = c;
  return {
    road: [at(near, -half * 0.55, -eye), at(far * 60, -half * 0.55, -eye), at(far * 60, half * 0.55, -eye), at(near, half * 0.55, -eye)],
    walls: [-1, 1].map((s) => [at(near, s * half, -eye), at(far, s * half, -eye), at(far, s * half, height - eye), at(near, s * half, height - eye)]),
  };
}
/** A polygon, or an unseen one where the eye sees none of it, so the picture keeps its shape from frame to frame. */
export const shape = (points: Vec[], style: ConstructorParameters<typeof Polygon>[1]) =>
  (points.length > 2 ? new Polygon(points, style) : new Polygon([[0, 0], [0.01, 0], [0, 0.01]], { ...style, opacity: 0 }));
