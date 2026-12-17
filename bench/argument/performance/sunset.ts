import { atDusk, PLACES, sunsetStops, type Dusk } from '../../../scenes/explainers/henge/model.ts';

const {centre, half} = sunsetStops('manhattan', '2026-05-27');
export const title = 'Two ways to miss the sunset';
export const narrative = [
  {id:'approach', at:centre.utc-150000, say:'Look west along 42nd Street on 27 May 2026. To photograph the Sun dead centre at sunset, two things have to happen together. Its centre must cross the street’s middle line and reach the horizon. Follow the orange disc in both pictures.'},
  {id:'aligned', at:centre.utc, seconds:5, say:'The Sun is centred between the buildings. But even its lower edge is still above the horizon. Look at the unobstructed sky on the right. The disc has reached the vertical line first.'},
  {id:'horizon', at:half.utc, seconds:4, say:'About two minutes later the horizon cuts the disc in half. The Sun has slipped right. Its centre is already behind the wall. A perfect view down the street and a perfect half sunset are different moments.'},
  {id:'assumptions', at:half.utc, say:'This drawing supposes a flat horizon, standard refraction and a straight 30.5 m street out to 11th Avenue. Raise the skyline and the disc meets it earlier, closer to the middle of this street.'},
];
export const model = (utc:number) => atDusk('manhattan',utc);

const gap = Math.atan(15.25/PLACES.manhattan.metres)*180/Math.PI;
function sky(s:Dusk, street:boolean) {
  const x = 160+150*s.horizontal, y = 180-150*s.height;
  const edge = 160-gap*150;
  return `<svg viewBox="0 0 320 226" role="img" aria-label="${street?'Street view with buildings':'Angular position without buildings'}">
    <rect width="320" height="226" fill="#f7dec6"/>
    <circle cx="${x}" cy="${y}" r="${s.radius*150}" fill="#f64914"/>
    ${street?`<path d="M0 0H${edge}V180H${320-edge}V0H320V226H0Z" fill="#123e46"/>`:
      '<path d="M0 180H320" stroke="#173e40"/><text x="12" y="170">Horizon</text><text x="171" y="22">Street axis</text>'}
    <path d="M160 0V180" stroke="#173e40" stroke-dasharray="4 4"/>
    <circle cx="${x}" cy="${y}" r="3" fill="${street?'none':'#172132'}"/>
    </svg>`;
}
export const representations = [
  (s:Dusk) => `<div class="pair">${sky(s,true)}${sky(s,false)}</div>`,
  (s:Dusk) => `<p>Sun’s centre · ${Math.abs(s.horizontal)<.005?'on the axis':Math.abs(s.horizontal).toFixed(2)+'° '+(s.horizontal<0?'left':'right')+' of the axis'} · ${s.height.toFixed(2)}° above the horizon</p>`,
];
