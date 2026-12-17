import { page } from '../page.ts'
import { noon, date, sundial, earth, circle, upright, YEAR } from '../../../scenes/explainers/analemma/model.ts'
// Evidence: analemma/model.test.ts compares all 365 noons against the separate Meeus ephemeris and checks both limiting cases.
const labels = ['Earth', 'Circle', 'Upright circle']
const charts = [earth,circle,upright].map((orbit,i)=>{
  const pts=Array.from({length:YEAR},(_,day)=>noon(day,orbit))
  const path=pts.map(p=>(p.minutes*2.5).toFixed(2)+','+(-p.declination*3).toFixed(2)).join(' ')
  return `<g transform="translate(${59+114*i} 106)"><text y="-89" font-size="13" text-anchor="middle">${labels[i]}</text>
  <path stroke="#98afad" d="M-49 0H49M0 -78V78"/>
  ${i===2?'<circle r="3" fill="#a73a18"/>':`<polygon points="${path}" stroke="#a73a18" fill="none" stroke-width="2.6"/>`}</g>`
}).join('')
const examples=[41,306].map(day=>{
  const p=noon(day)
  return `<tr><td>${date(day)}</td><td>${sundial(p.minutes)}</td><td>${Math.abs(Math.round(p.minutes))} min ${p.minutes<0?'before':'past'} south</td></tr>`
}).join('')
export default page("Why does the Sun draw a figure eight?",`
<p>Fix your camera facing south at Greenwich. Take one picture daily at 12:00 GMT, even in summer. The Sun moves up and down with the seasons, but it also wanders left and right. <strong>The clock keeps an average day. The real Sun sometimes runs ahead and sometimes lags.</strong></p>
<figure><table><tr><th>Date</th><th>Sundial</th><th>At clock noon</th></tr>${examples}</table>
<p>Facing south, the Sun is on your left in the February picture, still approaching the middle. In November it has already passed to your right.</p>
<svg viewBox="0 0 346 190" role="img" aria-label="Unequal loops on Earth, equal loops on a circular orbit, one point on an upright circular orbit">${charts}</svg>
<figcaption>One year of noons in each plot. Up means farther north in the sky. Right means ahead of the clock. The sideways motion is enlarged.</figcaption></figure>
<h2>Where do two loops come from?</h2>
<p>Start on the right. With a circular orbit and an upright axis, the Sun moves evenly along the sky’s equator over the year. Every clock noon looks the same.</p>
<p>Now tilt the axis by ${earth.tilt}°. The annual path slants across the equator. At the crossings, some of the Sun’s yearly motion goes north or south. Near the highest and lowest points it moves mostly sideways. So even at constant orbital speed, it gains and loses ground against a clock that tracks steady sideways motion.</p>
<p>That gain and loss happens <b>twice</b> during one yearly rise and fall. The Sun can reach the same height on the way up and down, yet sit on opposite sides of the middle. The two loops meet at the equator in this circular case.</p>
<p>Finally, Earth’s slightly oval orbit speeds it up near January and slows it down near July. That once-a-year variation reinforces one loop’s sideways swing and partly cancels the other’s.</p>
<aside>Photograph at actual solar noon instead and every dot lands on the middle line. The time of the photo will vary. These are approximate 2026 calculations, rounded to the minute.</aside>`)
