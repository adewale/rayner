# Why does a flight from London to Los Angeles pass over Greenland?

- **Reader:** anyone who has watched a seat-back flight map and wondered why the plane heads north to reach somewhere south; knows what a globe and a flat map are, no geometry assumed.
- **Answer:** The flat map has bent the shortest route out of shape
- **Changed condition:** the second route. Madrid to New York keeps the great circle shorter, by a smaller margin (170 km against 970), because the cities are closer together and farther from the pole; two cities on the equator, or a route due north, make the ruler's line and the string the same line, with no saving.
- **Reader's own work:** Compare a ruler on a map with a string on a globe. Predict what the string measures as the globe turns. Find a latitude where both routes agree.
- **Checked against:** GeographicLib 2.0's geodesic solver (Karney 2013), run by `oracle/great-circle.py` into `fixtures/great-circle-geodesic.json`: the model's distances, initial bearings and highest points match it on the 6,371 km sphere, and its WGS84 results bound the ellipsoid's effect (0.24% and 0.25%); the law of cosines as a second distance formula; and Natural Earth 1:110m land polygons (written to `land.ts` by the same tool) for which landmasses the route crosses. All in `model.test.ts`.
- **Grounding:** recorded: GeographicLib 2.0’s geodesic solver
- **Leaves out:** real flight tracks, which leave the great circle for winds, ETOPS reach and closed airspace, and the Earth's flattening; both are named in the last step and not drawn. How navigators combined the two maps (ruling a course on a gnomonic chart and steering a few straight Mercator headings along it). Coastlines are coarse at 1:110m, so the model says which landmass, not where its coast is.

## Check yourself

1. Two cities lie on the same line of latitude in the southern hemisphere, far apart. Does the shortest route between them bend toward the equator or toward the South Pole, and why?
   Toward the South Pole. The sheet through both cities and the Earth’s centre tips toward the nearer pole, so the great circle swings poleward of the line of latitude, which is a smaller circle and so a longer way round.
2. On the turned globe the London–Los Angeles route looked straight from one angle and curved from others. Did the route change?
   No. How bent it looks depends on where you look from. With the eye in the sheet through the route and the Earth’s centre, the whole great circle is seen edge-on, as a straight line through the middle of the globe.
3. Two airports both lie on the equator. Will the shortest route be drawn bent on Mercator’s map?
   No. The equator is itself a great circle, so the shortest route follows it, and Mercator draws the equator as a straight line: the ruler line and the string agree.

## Why this explainer

The camera move makes the argument. Turn past the route’s plane by 20° so the arc bows the other way, then stop edge-on. The gnomonic map does that for every visible great circle. It cannot show half the world.

Keep the second routes on the same step for direct comparison. The equator eliminates the distance penalty. Use Madrid on the gnomonic view in both scenarios to avoid extreme edge distortion. The Madrid heading called west is 270.15°. The sphere models a shortest route, not a particular aircraft’s track.
