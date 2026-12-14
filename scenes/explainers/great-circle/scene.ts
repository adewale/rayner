import { Scene, Succession } from '../../../src/index.ts';
import type { Viewpoint } from '../../../explain/geo.ts';
import { depthOrder, latLon, toLatLon, between } from '../../../explain/geo.ts';
import { checkStraight } from '../lib/straight.ts';
import { stage, setting, settingsOf, answerOf } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { greatCircle, pole, london, madrid, haversine, rhumb, tens, RADIUS_KM } from './model.ts';
import { MERCATOR, TROPICS, mercator, stretched, globe, westward, gnomonic, onEquator, turnWords } from './picture.ts';
import type { GlobeState, Pair } from './picture.ts';
import { grouped } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';


// ---------------------------------------------------------------- viewpoints: state, turned by a view's tween
const L = london(), M = madrid();
/** The route's midpoint: looking straight at it, the eye lies in the route's plane. */
const middle = greatCircle(L.from, L.to, 2)[1]!;
const EDGE_ON: Viewpoint = { kind: 'orthographic', yaw: middle.lon, pitch: middle.lat };
const HELD: Viewpoint = { ...EDGE_ON, pitch: EDGE_ON.pitch - 38 };
const PAST: Viewpoint = { ...EDGE_ON, pitch: EDGE_ON.pitch + 20 };
const TILTED: Viewpoint = { kind: 'orthographic', yaw: -55, pitch: 18 };
const ATLANTIC: Viewpoint = { kind: 'orthographic', yaw: -38, pitch: 36 };
const GNOMONIC: Viewpoint = { kind: 'gnomonic', yaw: -58, pitch: 50, limit: 51 };

// ---------------------------------------------------------------- checks every frame is held to
/** A great circle seen with the eye in its plane (or on the gnomonic map) must be drawn straight. */
function straight(scene: Scene): true | string | undefined {
  return checkStraight(scene, (key, view, from, to) => {
    if (!key.startsWith('route:') || key.endsWith(':hidden')) return;
    const n = pole(toLatLon(from), toLatLon(to));
    const v = latLon(view.pitch, view.yaw);
    const edgeOn = view.kind === 'gnomonic' || (view.kind === 'orthographic' && Math.abs(n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) < 1e-6);
    if (edgeOn) return `is seen edge-on from ${view.kind} yaw ${view.yaw}, pitch ${view.pitch}`;
  });
}

export default class GreatCircle extends Scene {
  override state: GlobeState & { turn: { from: number; via: number; to: number } } = { viewpoint: { ...HELD }, route: london(), turn: { from: HELD.pitch, via: PAST.pitch, to: EDGE_ON.pitch } };

  static meta = {
    sources: [
      'https://doi.org/10.1007/s00190-012-0578-z',
      'https://pubs.usgs.gov/publication/pp1395',
      'https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_land.geojson',
      'https://pypi.org/project/geographiclib/2.0/',
    ],
    claims: [
      { says: 'the shortest route between two places always runs along one', test: 'model.test.ts: no route between two places is shorter than the great circle' },
      { says: 'Every point on the string lies on one flat sheet', test: 'model.test.ts: the string lies in one plane through the centre' },
      { says: 'Between the equator and either pole, every line of latitude is a smaller circle', test: 'model.test.ts: parallels shrink from the equator to a point at each pole' },
      ...checkedBy(
        'model.test.ts: the gnomonic map draws every great circle straight',
        'Every great circle lies in a plane through the eye',
        'every shortest route is drawn straight',
      ),
      { says: 'Only on the equator, or on a route running due north or south', test: 'model.test.ts: the ruler line is the shortest only along the equator or a meridian' },
      { says: 'turns south over Greenland and crosses Hudson Bay', test: 'model.test.ts: the route crosses Great Britain, Ireland, southern Greenland at its highest point, and Hudson Bay' },
      { says: 'the same scale north–south and east–west at every point on the map', test: 'model.test.ts: Mercator stretches north–south as much as east–west, so headings stay true' },
      { says: 'Is there a flat map on which every shortest route is a ruler’s line', test: 'model.test.ts: the gnomonic map draws every great circle straight' },
      { says: 'The route never changes; only where you look from does', shown: true },
      { says: 'The route did not change as the globe turned; only where you stood did', shown: true },
    ],
  } satisfies ExplainerMeta;

  static settings = [
    setting('second', 'Second route', [['madrid', 'Madrid to New York'], ['equator', 'Two cities on the equator']]),
  ];

  override async construct() {
    const answer = answerOf(this);
    const s = stage(this, { style: 'github-light', headingSize: 0.6 });
    const second = settingsOf(this, GreatCircle).second;
    const pairs: Pair[] = [
      [{ code: 'A', city: 'A', lat: 0, lon: -75 }, { code: 'B', city: 'B', lat: 0, lon: -15 }],
      [{ code: 'C', city: 'C', lat: -25, lon: 10 }, { code: 'D', city: 'D', lat: 25, lon: 10 }],
    ].map(([from, to]) => ({ from: from!, to: to!, km: haversine(from!, to!), rhumbKm: rhumb(from!, to!).km }));
    const compare = second === 'madrid' ? M : pairs[0]!;
    // Held on every frame by rayner check, the turn included: nothing behind the globe is drawn in
    // front of it, and a great circle seen edge-on (or on the gnomonic map) is drawn straight.
    this.addInvariant('nothing behind the globe is drawn in front', depthOrder);
    this.addInvariant('a great circle seen edge-on is drawn straight', straight);

    await s.steps([
      { id: 'question', title: 'Why does a flight from London to Los Angeles pass over Greenland?', line: 'Predict: which line is shorter, the bent one or the ruler’s?',
        caption: 'Los Angeles is south of London. Why does the route on the seat-back map start north-west? It turns south over Greenland and crosses Hudson Bay on its way to California. Compare it with a ruler laid across the map. Which route saves distance?',
        state: { viewpoint: MERCATOR, route: L }, draw: (st, s) => mercator(st, s, false), opening: ['map'],
        // The shorter route by the model's distances: the great circle's against the rhumb line's.
        predict: { options: ['The bent one', 'The ruler’s line'], answer: L.km < L.rhumbKm ? 'The bent one' : 'The ruler’s line' } },
      { id: 'shorter', title: `Answer: the bent line, by ${tens(L.extraKm)} km`, line: 'Red: the plane’s route. Blue dashed: the ruler’s line.',
        caption: `The bent one, by a long way: ${tens(L.km)} kilometres against ${tens(L.rhumbKm)}. The ruler’s line is about ${tens(L.extraKm)} kilometres longer. ${answer}. On the globe the shortest route lies along the circle that a flat plane cuts when it passes through both cities and the centre of the Earth. Look at that circle from inside its plane and it is a straight line.`,
        state: { viewpoint: MERCATOR, route: L }, draw: (st, s) => mercator(st, s, true) },
      { id: 'stretch', title: 'Mercator’s map stretches the north sideways', line: 'Each bar spans 1,000 km at a different latitude.',
        caption: `Compare the bars. Mercator keeps compass directions true by using the same scale north–south and east–west at every point on the map. A bar at London’s latitude looks ${L.stretch.from.toFixed(1)} times as long as at the equator. Over Greenland it looks about twice as long. Neither pole fits on the map. This stretching makes the shortcut north look like a detour. The ruler’s line keeps one compass heading but covers more distance.`,
        state: { viewpoint: MERCATOR, route: L, km: 1000, stretch: L.stretch }, draw: stretched },
      { id: 'globe', title: 'On a globe, a tight string swings north', line: 'The pale sheet passes through both cities and the Earth’s centre.',
        caption: 'Now hold a globe, pin London and Los Angeles, and pull a string tight between them. A tight string takes the shortest path along the surface, and it swings north of both pins. Every point on the string lies on one flat sheet through London, Los Angeles and the centre of the globe. That sheet cuts the largest circle the sphere can hold, a great circle, and the shortest route between two places always runs along one.',
        state: { viewpoint: HELD, route: L }, draw: globe, opening: ['globe:seen'] },
    ]);

    // The aha: the same globe, turned. The viewpoint is state; the view tweened over its pitch draws
    // the globe afresh at every angle, so a seek lands on the frame a full play shows.
    await this.step('pause', {
      title: 'The arc looks flatter. Is the trip shorter?',
      line: 'Follow the two pins and the sheet as the globe tips.',
      caption: 'Imagine marking the string where it meets each pin. Has either pin moved along the string? Predict the distance when you look straight along the sheet.',
      predict: { prompt: 'What will the string measure edge-on?', options: ['Less', `${tens(L.km)} km`, 'More'], answer: `${tens(L.km)} km` },
    });
    await s.clear({ runTime: 0.18 });
    const picture = s.view((st, _shown, drawing) => globe(st, drawing));
    s.opening(picture);
    await s.enter(picture, { runTime: 0.24, describe: () => turnWords(this.state.viewpoint, L) });
    const base = { ...this.state };
    // The eye moves from one viewpoint to the next: between() gives the viewpoint a fraction of the way.
    const turnTo = (from: Viewpoint, to: Viewpoint, runTime: number) =>
      picture.tween((t) => ({ ...base, viewpoint: between(from, to, t) }), { runTime });
    const halfway = between(HELD, PAST, 0.5);
    await this.play(turnTo(HELD, halfway, 1.3));
    await this.step('turn', {
      title: `Seen edge-on, the same ${tens(L.km)} km look straight`,
      line: 'The route never changes; only where you look from does.',
      caption: 'Watch the arc bend the other way and then flatten again. The route did not change as the globe turned; only where you stood did. Imagine stretching the string between two points on the same latitude. Which latitude has its plane through Earth’s centre?',
    });
    await this.play(new Succession([turnTo(halfway, PAST, 1.3), turnTo(PAST, EDGE_ON, 1.4)]));

    await s.steps([
      { id: 'north', title: `The sheet tips north, so the route peaks at ${Math.round(L.top.lat)}° N`, line: 'Grey: the equator, the one line of latitude that is a great circle.',
        predict: {
          prompt: `${second === 'madrid' ? 'Madrid to New York' : 'Between two cities on the equator'}: does the string still save distance?`,
          options: ['Yes', 'No'], answer: compare.rhumbKm - compare.km > 1e-6 ? 'Yes' : 'No',
        },
        caption: `The plane through these cities and Earth’s centre tilts north. The arc between them reaches ${Math.round(L.top.lat)} degrees north, over southern Greenland. The equator is the one parallel whose plane passes through Earth’s centre. Between the equator and either pole, every line of latitude is a smaller circle. At each pole it shrinks to a point. Will the ruler catch up with the string on the second route?`,
        state: { viewpoint: TILTED, route: L }, draw: (st, s) => globe(st, s, { sheet: true, top: true, equatorLine: true }) },
      second === 'madrid'
        ? { id: 'another', title: `Madrid to New York: the ruler is ${tens(M.extraKm)} km longer`, line: 'Blue dashed: the ruler, close to Madrid’s latitude. Red: the great circle.',
          caption: `Madrid and New York share nearly the same latitude. Heading almost due west covers ${tens(M.rhumbKm)} kilometres. The great circle starts west-north-west, reaches ${Math.round(M.top.lat)} degrees north and arrives after ${tens(M.km)}. These cities are closer together and farther from the pole, so the saving shrinks. Try the equator next. Only on the equator, or on a route running due north or south, do the ruler and the string agree.`,
          state: { viewpoint: ATLANTIC, route: M, westKm: M.rhumbKm }, draw: westward }
        : { id: 'another', title: 'On the equator, the ruler and the string agree', line: 'Red and blue dashed: one line here, the string and the ruler’s.',
          caption: `What if both cities sat on the equator? The equator is a great circle, so the shortest route follows it and the ruler’s line is the string: ${tens(pairs[0]!.km)} km either way, no saving at all. Switch to Madrid to see what changes farther north. A route due north, along a meridian, is the other such case. Only on the equator, or on a route running due north or south, do the two maps draw the same line.`,
          state: { viewpoint: TROPICS, pairs }, draw: onEquator },
      { id: 'gnomonic', title: 'A map seen from the Earth’s centre draws shortest routes straight', line: 'The gnomonic map: the eye at the centre, the paper touching the globe.',
        caption: 'Is there a flat map on which every shortest route is a ruler’s line? Put the eye at the Earth’s centre and project each place onto a flat sheet touching the globe. Every great circle lies in a plane through the eye, which meets the sheet in a straight line. On this gnomonic map every shortest route is drawn straight. But a ray parallel to the sheet cannot reach it. Even the edge of the hemisphere is out of reach.',
        state: { viewpoint: GNOMONIC, routes: [L, M] }, draw: gnomonic, opening: ['gnomonic:seen'] },
      { id: 'limits', title: 'The shortcut over Greenland is the shortest way on a round Earth', line: `${tens(L.km)} km on a sphere of radius ${grouped(RADIUS_KM)} km.`,
        caption: 'Compare this map with the previous one. The same shortest route looks curved here and straight there. The calculation minimises distance on a sphere. Winds, available airports and airspace restrictions can make a real flight follow a different route.',
        state: { viewpoint: MERCATOR, route: L }, draw: (st, s) => mercator(st, s, true) },
    ]);
  }
}
