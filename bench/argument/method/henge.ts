import { page } from '../page.ts'
// Evidence: scenes/explainers/henge/model.test.ts compares alignments and street bearings to fixtures/henge-sun.json (Skyfield, DE440s and GeographicLib).
import { aligned, placeOf, dayName, moment, DATES, TILT } from '../../../scenes/explainers/henge/model.ts'
const street=placeOf('manhattan')
const evenings=DATES.map(date=>moment('manhattan',date,'half'))
const hits=aligned('manhattan','half',evenings)
const date=hits[0]!.date
const other=placeOf('chicago')
const chicago=moment('chicago',date,'half')
const y=(angle:number)=>108-2*(angle-270)
const x=(day:number)=>25+day*312/364
const path=evenings.map((sun,i)=>`${x(i).toFixed(1)},${y(sun.azimuth).toFixed(1)}`).join(' ')
const dates=(events:typeof hits)=>events.map(s=>dayName(s.date)).join(' and ')
export default page('Why does sunset line up with Manhattan’s streets?',`
<p>Face west on ${street.street} at the Tudor City overpass. You’re actually looking <b>${(street.bearing-270).toFixed(1)}° north of west</b>. Most evenings the setting Sun disappears behind a building. Twice a year its path brings it into that narrow opening.</p>
<p>Earth’s axis tilts by about ${TILT.toFixed(1)}°. As Earth travels around the Sun, the northern hemisphere leans toward the Sun and then away. From New York, sunset shifts north until June, then turns south again.</p>
<figure>
<svg viewBox="0 0 365 217" role="img" aria-label="Sunset swings north of the street direction in May, peaks in June and crosses the street direction again in July.">
<path d="M25 108H337" stroke="#577279" stroke-dasharray="4 3"/>
<text x="25" y="101" font-size="14">Due west</text>
<path d="M25 ${y(street.bearing)}H337" stroke="#14645c" stroke-width="2"/>
<text x="25" y="39" fill="#14645c" font-size="15">42nd Street</text>
<polyline points="${path}" fill="none" stroke="#b63b1d" stroke-width="3"/>
${hits.map(s=>`<circle cx="${x(DATES.indexOf(s.date))}" cy="${y(s.azimuth)}" r="5" fill="#b63b1d"/>`).join('')}
<g font-size="15" text-anchor="middle"><text x="25" y="205">Jan</text><text x="159" y="205">Jun</text><text x="327" y="205">Dec</text></g></svg>
<figcaption>The red line tracks sunset through 2026. Higher means farther north along the horizon. The two dots mark ${dates(hits)} when the half-set Sun comes closest to the street direction on a flat horizon.</figcaption></figure>
<h2>Keep the date. Change the street.</h2>
<p>On ${dayName(date)} in Chicago the Sun sets ${(chicago.azimuth-270).toFixed(1)}° north of west, almost the same direction as in Manhattan. But Randolph Street points almost due west. The Sun lands ${(chicago.azimuth-other.bearing).toFixed(1)}° to the right of the street.</p>
<aside>Chicago’s match comes on ${dates(aligned('chicago','half'))}, near the equinoxes. The street’s angle determines which two evenings give the closest match.</aside>
<small>These calculations use an unobstructed horizon with standard atmospheric refraction. A raised skyline or watching for the full disc instead changes the dates.</small>`)
