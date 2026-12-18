import type { Scene } from '../../../src/index.ts';
import { smooth } from '../../../src/index.ts';
import type { Viewpoint } from '../../../explain/geo.ts';
import { depthOrder, latLon, toLatLon, between } from '../../../explain/geo.ts';
import { checkStraight } from '../lib/straight.ts';
import { explain, setting } from '../../../explain/index.ts';
import { greatCircle, pole, london, madrid, haversine, rhumb, tens, RADIUS_KM } from './model.ts';
import { MERCATOR, TROPICS, cut, mercator, stretched, globe, westward, gnomonic, onEquator, turnWords } from './picture.ts';
import type { GlobeState, Pair } from './picture.ts';
import { grouped } from '../lib/format.ts';
import { checkedBy } from '../lib/claims.ts';


// ---------------------------------------------------------------- viewpoints along the route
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

export default explain({
  meta: {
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
      { says: 'Only your viewpoint changes as the globe turns', shown: true },
      { says: 'The pins stayed fixed on the same sheet throughout the turn', shown: true },
    ],
  },
  settings: [
    setting('second', 'Second route', [['madrid', 'Madrid to New York'], ['equator', 'Two cities on the equator']]),
  ],
  style: 'github-light', headingSize: 0.6,
  model: (): GlobeState => ({ viewpoint: { ...HELD }, route: london() }),
  narrative(say, options) {
    const answer = this.answer;

    const second = options.second;
    const pairs: Pair[] = [
      [{ code: 'A', city: 'A', lat: 0, lon: -75 }, { code: 'B', city: 'B', lat: 0, lon: -15 }],
      [{ code: 'C', city: 'C', lat: -25, lon: 10 }, { code: 'D', city: 'D', lat: 25, lon: 10 }],
    ].map(([from, to]) => ({ from: from!, to: to!, km: haversine(from!, to!), rhumbKm: rhumb(from!, to!).km }));
    const compare = second === 'madrid' ? M : pairs[0]!;
    // Held on every frame by rayner check, the turn included: nothing behind the globe is drawn in
    // front of it, and a great circle seen edge-on (or on the gnomonic map) is drawn straight.
    this.addInvariant('nothing behind the globe is drawn in front', depthOrder);
    this.addInvariant('a great circle seen edge-on is drawn straight', straight);

    const mapRoute = { viewpoint: MERCATOR, route: L };
    say('question', { title: 'Why does a flight from London to Los Angeles pass over Greenland?', line: 'Predict: which line is shorter, the bent one or the ruler’s?',
      caption: `You’re flying from Heathrow to Los Angeles. Your destination lies well south of London. Then the seat-back map shows you heading north-west. The route turns south over Greenland and crosses Hudson Bay. Draw a ruler’s line between the airports on this map and the flight looks like a spectacular detour.`,
      example: mapRoute, draw: (st, s) => mercator(st, s, false), opening: ['map'],
      // The shorter route by the model's distances: the great circle's against the rhumb line's.
      predict: { options: ['The bent one', 'The ruler’s line'], answer: L.km < L.rhumbKm ? 'The bent one' : 'The ruler’s line' } });
    say('shorter', { title: `The bend saves ${tens(L.extraKm)} km`, line: 'Red: the plane’s route. Blue dashed: the ruler’s line.',
      caption: `Measure both routes along the surface of a globe and the flight wins, ${tens(L.km)} kilometres against ${tens(L.rhumbKm)}. ${answer}. Your ruler made one quiet assumption. A centimetre near Greenland ought to buy you as many kilometres as a centimetre at the equator.`,
      example: mapRoute, draw: (st, s) => mercator(st, s, true) });
    say('stretch', { title: 'Mercator’s map stretches the north sideways', line: 'Each bar spans 1,000 km at a different latitude.',
      caption: `Lines of longitude meet at the poles. A rectangular Mercator map draws them parallel, so it has to stretch the country between them. On paper, 1,000 km at London’s latitude takes ${L.stretch.from.toFixed(1)} times the space it does at the equator. Near our northernmost point it takes ${L.stretch.top.toFixed(1)} times as much.\n\nMercator uses the same scale north–south and east–west at every point on the map. That preserves local angles. A ruler’s line gives a steady compass heading.`,
      example: { viewpoint: MERCATOR, route: L, km: 1000, stretch: L.stretch }, draw: stretched });

    say('arcs', {
      title: 'Two ways around the same circle',
      line: 'Slice through both cities and Earth’s centre. Look straight at the cut.',
      caption: `So how far north should you go? Pin both airports on a globe. Imagine slicing straight through both pins and the centre. The rim of the cut is a great circle. Going one way between the pins takes 78.8° of a turn. Going the other takes 281.2°. The shorter arc is the one we want.\n\nIf the pins were exactly opposite, both arcs would span 180°. Pivot the cut around the pins and every semicircle would tie.`,
      example: { route: L }, draw: (st, s) => cut(st.route, s),
    });

    // The pins and sheet stay in the same drawing. Only the eye moves.
    const { route } = this.state;
    const outward = 1.3, back = 1.4, pivot = outward / (outward + back);
    const halfway = between(HELD, PAST, 0.5);
    const look = (from: Viewpoint, to: Viewpoint, t: number) =>
      ({ route, viewpoint: between(from, to, smooth(t)) });
    say('globe', { title: 'On a globe, a tight string swings north', line: 'The pale sheet passes through both cities and the Earth’s centre.',
      caption: `Imagine London as a new north pole. To reach Los Angeles you must cross 78.8 degrees of latitude. Moving sideways takes distance without gaining latitude. A tight thread follows the direct route, a meridian from that pole.\n\nEvery point on the string lies on one flat sheet through the centre. Its rim is a great circle, and on a sphere the shortest route between two places always runs along one.`,
      opening: ['globe:seen'], draw: (st, drawing) => globe(st, drawing), describe: st => turnWords(st.viewpoint, st.route) });
    say('pause', { title: 'The globe turns beneath our view',
      line: 'Follow the two pins and the sheet as the globe tips.',
      caption: `Keep the thread pinned and turn the globe. As the sheet tips away you see less of its face, and the thread looks flatter. You can change how much the route bends in a picture without changing its length by a metre.`,
      predict: { prompt: 'What will the string measure edge-on?', options: ['Less', `${tens(L.km)} km`, 'More'], answer: `${tens(L.km)} km` },
      stateAt: t => look(HELD, halfway, t), runTime: outward });
    say('turn', { title: `Seen edge-on, the same ${tens(L.km)} km look straight`,
      line: 'Only your viewpoint changes as the globe turns.',
      caption: `Look along the sheet’s edge. The arc appears straight. Go a little farther and it bends the other way. The pins stayed fixed on the same sheet throughout the turn. The bend alone can’t tell you how direct a route is.`,
      stateAt: t => t < pivot ? look(halfway, PAST, t / pivot) : look(PAST, EDGE_ON, (t - pivot) / (1 - pivot)),
      runTime: outward + back });

    say('north', { title: `The sheet tips north, so the route peaks at ${Math.round(L.top.lat)}° N`, line: 'Grey: the equator, the one line of latitude that is a great circle.',
      predict: {
        prompt: `${second === 'madrid' ? 'Madrid to New York' : 'Between two cities on the equator'}: does the string still save distance?`,
        options: ['Yes', 'No'], answer: compare.rhumbKm - compare.km > 1e-6 ? 'Yes' : 'No',
      },
      caption: `Put the real North Pole back at the top. The sheet through the two airports and Earth’s centre tips north. Its short arc reaches ${Math.round(L.top.lat)} degrees north, over southern Greenland. Going all the way to the pole would take us off that arc.\n\nWhat if the airports were level on the map? Only the equator cuts through Earth’s centre. Between the equator and either pole, every line of latitude is a smaller circle.`,
      example: { viewpoint: TILTED, route: L }, draw: (st, s) => globe(st, s, { sheet: true, top: true, equatorLine: true }) });
    if (second === 'madrid') {
      say('another', { title: `Madrid to New York: the ruler is ${tens(M.extraKm)} km longer`, line: 'Blue dashed: the ruler, close to Madrid’s latitude. Red: the great circle.',
        caption: `Madrid and New York share nearly the same latitude. Heading almost due west covers ${tens(M.rhumbKm)} kilometres. The great circle starts west-north-west, reaches ${Math.round(M.top.lat)} degrees north and arrives after ${tens(M.km)}. These cities are closer together and farther from the pole, so the saving shrinks. Try the equator next. Only on the equator, or on a route running due north or south, do the ruler and the string agree.`,
        example: { viewpoint: ATLANTIC, route: M, westKm: M.rhumbKm }, draw: westward });
    } else {
      say('another', { title: 'On the equator, the ruler and the string agree', line: 'Red and blue dashed: one line here, the string and the ruler’s.',
        caption: `What if both cities sat on the equator? The equator is a great circle, so the shortest route follows it and the ruler’s line is the string: ${tens(pairs[0]!.km)} km either way, no saving at all. Switch to Madrid to see what changes farther north. A route due north, along a meridian, is the other such case. Only on the equator, or on a route running due north or south, do the two maps draw the same line.`,
        example: { viewpoint: TROPICS, pairs }, draw: onEquator });
    }
    say('gnomonic', { title: 'A map seen from the Earth’s centre draws shortest routes straight', line: 'The gnomonic map: the eye at the centre, the paper touching the globe.',
      caption: 'Is there a flat map on which every shortest route is a ruler’s line? Put the eye at the Earth’s centre and project each place onto a flat sheet touching the globe. Every great circle lies in a plane through the eye, which meets the sheet in a straight line. On this gnomonic map every shortest route is drawn straight. But a ray parallel to the sheet cannot reach it. Even the edge of the hemisphere is out of reach.',
      example: { viewpoint: GNOMONIC, routes: [L, M] }, draw: gnomonic, opening: ['gnomonic:seen'] });
    say('limits', { title: 'The shortcut over Greenland is the shortest way on a round Earth', line: `${tens(L.km)} km on a sphere of radius ${grouped(RADIUS_KM)} km.`,
      caption: `Back in your seat, a straight line on Mercator would tell you which compass heading to keep. A tight thread on the globe tells you which route covers the least ground. For Heathrow to Los Angeles on our sphere, that thread crosses Greenland.\n\nA crew planning an actual flight has more to consider. Earth is slightly flattened, winds change the flying time and some airspace may be closed.`,
      example: mapRoute, draw: (st, s) => mercator(st, s, true) });
  },
});
