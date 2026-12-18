import { page } from '../page.ts'
import { london, madrid, tens, northing, greatCircle, landAt, type Place } from '../../../scenes/explainers/great-circle/model.ts'
import { LAND, LANDMASS } from '../../../scenes/explainers/great-circle/land.ts'

// Evidence: great-circle/model.test.ts checks the 6371 km sphere against fixtures/great-circle-geodesic.json and Natural Earth coastline crossings.
const r=london(), other=madrid()
const x = (lon:number) => (356+lon*2.78).toFixed(1)
const y = (lat:number) => (300-northing(lat)*2.78*180/Math.PI).toFixed(1)
const point = (p:Place) => x(p.lon)+','+y(p.lat)
const land = ['Greenland','North America','Great Britain','Ireland'] as const

export default page('Why does a flight from London to Los Angeles pass over Greenland?',`
<p>Los Angeles is south of London, yet the shortest route starts northwest. <strong>The bend comes from flattening the globe.</strong> The route over Greenland saves about ${tens(r.extraKm)} km compared with following a ruler on a Mercator map.</p>
<figure><svg viewBox="0 0 385 242" role="img" aria-label="London at right, Los Angeles at left. The northern arc crosses southern Greenland. The straight constant-heading route passes far to its south.">
${land.map(name=>`<polygon fill="#bcd3ca" points="${LAND[LANDMASS[name]]!.map(([a,b])=>x(a)+','+y(b)).join(' ')}"/>`).join('')}
<path d="M${point(r.from)}L${point(r.to)}" stroke="#294952" stroke-dasharray="6 4" stroke-width="2"/>
<polyline fill="none" stroke="#ac371a" stroke-width="3.5" points="${greatCircle(r.from,r.to).map(point).join(' ')}"/>
${[r.from,r.to,r.top].map(p=>`<circle cx="${x(p.lon)}" cy="${y(p.lat)}" r="4" fill="#142f38"/>`).join('')}
<g fill="#142f38" font-size="15" font-weight="bold">
<text x="12" y="224">Los Angeles</text><text x="310" y="156">London</text>
<text x="218" y="57" text-anchor="middle">${landAt(r.top)}</text>
</g></svg>
<figcaption>Mercator map with selected coastlines. <strong>The arc covers ${tens(r.km)} km.</strong> The dashed route holds one compass heading for ${tens(r.rhumbKm)} km.</figcaption></figure>
<h2>Try a string instead of a ruler</h2>
<p>Pull a string tight between the cities on a globe. It settles along a great circle. Imagine slicing the globe through both cities and its center. The rim of the cut is that circle. The string follows the shorter part of the rim.</p>
<p>Look straight along the cut and the circle appears as a straight line through the center. Turn the globe and the same string bows. Its length hasn’t changed.</p>
<p>Meridians come together near the poles, but Mercator keeps them parallel. Near this route’s highest point, ${Math.round(r.top.lat)}° north, a kilometer looks ${r.stretch.top.toFixed(1)} times as long as at the equator. That makes the northern route look expensive.</p>
<details><summary>When would the ruler and string agree?</summary>
<p>Madrid to New York saves only ${tens(other.extraKm)} km. Put both airports on the equator and the saving vanishes. The equator is already a great circle, and Mercator draws it straight.</p></details>
<p><small>This compares routes on a sphere. Winds, diversion airports and airspace restrictions can change the route a crew actually flies.</small></p>
`)
