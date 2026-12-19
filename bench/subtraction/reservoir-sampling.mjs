import {offer} from '../../scenes/explainers/reservoir-sampling/model.ts';
import {rect,label,svg,paper,navy,red,teal} from './ink.mjs';

const callers=['Ada','Ben','Cy','Dee'];
const colors=[navy,teal,red,'#704174'];
const draws=[[{seen:0,slots:[]}]];
for(const [i,name] of callers.entries()){
  draws.push(draws[i].flatMap(previous=>
    Array.from({length:i+1},(_,ticket)=>offer(previous,1,name,ticket+1))));
}

function tickets(n){
  const rows=draws[n-1];
  let ink=label(300,38,n===1?'One name on the slip':'New ticket number',25);
  const w=432/n, h=212/rows.length;
  for(let i=0;i<n;i++){
    const x=n===1?86:146+i*w;
    if(n>1)ink+=label(x+w/2,79,i+1,26,i===0?red:navy);
    rows.forEach((r,j)=>{
      const y=98+j*h;
      const name=draws[n][j*n+i].slots[0];
      if(!i&&n>1)ink+=label(74,y+h/2+8,r.slots[0]+' →',22);
      ink+=rect(x,y,w-4,h-3,colors[callers.indexOf(name)])+label(x+w/2,y+h/2+(n===1?18:8),name,n===1?54:24,paper);
    });
  }
  return svg(draws[n].length+' equally likely outcomes. '+callers.slice(0,n).map(name=>name+' wins '+draws[n].filter(s=>s.slots[0]===name).length).join(', '),ink);
}
export function story(tell){
  tell('One last song','At midnight a radio host will play one caller’s request. She has room for one name and no idea how many people will call. Ada calls first. If the phone falls silent now, Ada wins.',()=>tickets(1));
  tell('Give Ben half a chance','When Ben calls, draw a ticket uniformly from 1 and 2. On 1, write Ben over Ada. On 2, keep Ada. The two boxes show the two equally likely endings. Leave just the winning name on the slip.',()=>tickets(2));
  tell('Why another coin toss fails','Cy would get half the chances, leaving Ada and Ben a quarter each. Instead draw from 1, 2 and 3. Only 1 replaces the name. Read each row from the name that was on the slip. Cy gets two boxes out of six, just like Ada and Ben.',()=>tickets(3));
  tell('The phone can stop at any time','Dee gets one ticket out of four. Count the boxes. Each caller wins six of the 24 equally likely histories. The host never needs this table. She keeps only a name and the count.',()=>tickets(4));
  tell('Every caller has a 1 in N chance','When caller N arrives, replace the name with probability 1/N. Each earlier caller had a 1/(N − 1) chance and survives with probability (N − 1)/N. Multiply them and the N − 1 cancels. At every possible stopping point, each of the N callers has exactly a 1/N chance.',()=>svg('Each older caller keeps one share out of N. The new caller receives one share too.',
    label(300,62,'An earlier caller',26)+label(150,141,'1',38)+label(317,141,'N − 1',38,teal)+
    rect(90,160,120,3)+rect(260,160,115,3)+label(150,208,'N − 1',38,teal)+label(317,208,'N',38)+label(246,176,'×',35)+label(417,175,'=',42)+label(490,141,'1',38,red)+rect(459,160,62,3,red)+label(490,208,'N',38,red)+label(300,295,'The new caller gets 1/N too.',27,red)));
}
