import {start,next} from '../../scenes/tutorial/hanoi/model.ts';
import {plan} from '../../scenes/tutorial/hanoi/strategy.ts';
import {svg,rect,label,teal,navy,red,paper} from './ink.mjs';

const towers=[start(3)];
for(const move of plan(3).flat())towers.push(next(towers.at(-1),move));

function position(tower,disk){
  const peg=tower.pegs.findIndex(p=>p.includes(disk));
  return [110+190*peg,216-40*tower.pegs[peg].indexOf(disk)];
}
const board=(from,to)=>t=>{
  const time=from+(to-from)*t;
  const a=towers[Math.floor(time)], b=towers[Math.ceil(time)];
  const phase=(time%1)*3;
  let ink=rect(18,256,564,7);
  for(const [i,name] of ['A','B','C'].entries()){
    const x=110+190*i;
    ink+=rect(x-4,89,8,167)+label(x,308,name,30);
  }
  for(const disk of [3,2,1]){
    const [x,y]=position(a,disk), [end,z]=position(b,disk);
    const width=32+disk*46;
    const left=x+(end-x)*Math.min(1,Math.max(0,phase-1));
    const top=x===end?y:phase<1?y+(24-y)*phase:24+(z-24)*Math.max(0,phase-2);
    ink+=rect(left-width/2,top,width,38,[null,teal,navy,red][disk])+label(left,top+28,disk,25,paper);
  }
  return svg(b.pegs.map((p,i)=>'ABC'[i]+' from bottom: '+(p.join(', ')||'empty')).join('. '),ink);
};
export function story(tell){
  tell('Free the red disk','Move the tower from A to C. Only a top disk can move, and a larger disk can never sit on a smaller one. So where can the two small disks go? The big disk needs A clear above it and C completely empty.',board(0,0));
  tell('Build a smaller tower on B','Both disks must end up on the only peg left. Move the smallest to C for a moment, move the middle disk to B, then put the smallest on top of it.',board(0,3),3.3);
  tell('One move in the middle','The two small disks stay together on B. Now the big disk can cross to C. It will never have to move again.',board(3,4),1.5);
  tell('Solve the same puzzle again','Move the little tower from B to C. That took three moves, one big move and three more. With any taller tower on three pegs, the same argument works. Move the smaller tower aside, move the largest, then rebuild the smaller tower. Four disks take 7 + 1 + 7 = 15 moves.',board(4,7),3.3);
}
