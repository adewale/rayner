import {aligned,atDusk,sunsetStops,dayName,PLACES,DATES,moment} from '../../scenes/explainers/henge/model.ts';
import {svg,rect,path,label,paper,navy,red} from './ink.mjs';

const place='manhattan';
const [spring,summer]=aligned(place,'half');
const dusk=sunsetStops(place,spring.date);
function street(utc){
  const sun=atDusk(place,utc);
  const x=300+170*sun.horizontal, y=257-170*sun.height;
  let ink='<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ea7660"/><stop offset="1" stop-color="#ffd775"/></linearGradient></defs>';
  ink+=rect(0,0,600,257,'url(#sky)')+`<circle cx="${x}" cy="${y}" r="${170*sun.radius}" fill="#fff9d7"/>`;
  // Mirrored silhouettes frame a fixed vanishing point. These are not a skyline survey.
  for(const side of ['', 'translate(600 0) scale(-1 1)']){
    ink+=`<g transform="${side}">`+rect(0,131,213,126,'#b54a35')+rect(0,105,180,152,'#973732')+
      rect(0,47,130,211,'#592c39')+rect(109,17,3,64,navy)+rect(0,0,65,269,navy);
    for(let y=78;y<235;y+=19)ink+=rect(85,y,6,9,'#eda453')+rect(107,y,6,9,'#eda453');
    ink+='</g>';
  }
  ink+=rect(0,257,600,93,navy)+path('M0 350L260 257H340L600 350Z','#64343b')+
    path('M290 350L299 258H301L310 350Z','#ffd97e');
  return svg(`A fixed view down 42nd Street. The Sun is ${sun.height.toFixed(2)} degrees above the horizon and ${Math.abs(sun.horizontal).toFixed(2)} degrees left of centre.`,ink);
}
const axis=PLACES[place].bearing;
const arc=DATES.slice(DATES.indexOf(spring.date)-8,DATES.indexOf(summer.date)+9).map(date=>moment(place,date,'half'));
function season(t){
  const end=Math.round((arc.length-1)*t);
  const point=i=>[44+i*512/(arc.length-1),210-39*(arc[i].azimuth-axis)];
  const [x,y]=point(end);
  let ink=rect(15,209,570,2)+label(300,242,'Street direction',23)+label(300,40,'Farther north ↑',23);
  for(let i=0;i<=end;i++){
    const [u,v]=point(i);
    ink+=`<circle cx="${u}" cy="${v}" r="3" fill="${red}"/>`;
  }
  for(const date of [spring.date,summer.date]){
    const i=arc.findIndex(a=>a.date===date);
    if(end>=i)ink+=label(point(i)[0],330,dayName(date),24);
  }
  return svg('Sunset direction moves north until June, then south. The horizontal line marks the street bearing.',ink+`<circle cx="${x}" cy="${y}" r="13" fill="${red}"/>`);
}
export function story(tell){
  const before=dusk.half.utc-240000;
  tell('A street frames the Sun','Stand on 42nd Street and look west along the buildings. The street points a little north of west. On most evenings the Sun disappears behind a building. On this May evening, keep your eye on the gap.',()=>street(before));
  tell('Four minutes to the horizon','The setting Sun slides down and to the right. For a moment the street runs straight into it. That is Manhattanhenge. This drawing uses a flat horizon and simplified buildings. A rooftop can hide the Sun earlier.',t=>street(before+240000*t),4);
  tell('Another evening, the same street','Now each dot is a different evening at sunset. Earth’s axis is tilted. As we orbit the Sun, sunsets here shift north until the June solstice and then back south. The street stays fixed, so the sunset crosses its direction twice. These are approximate 2026 dates for half the disk above a flat horizon.',season,4);
}
