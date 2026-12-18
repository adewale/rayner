import { Circle, Group, Line, Rectangle, Polygon, Text, type Mobject } from '../../../src/index.ts';
import { chances, onAir } from './model.ts';

type Night = { calls: number };
const ink = '#141731', dusk = '#292852', lavender = '#706ba5', cream = '#fff1d2';
const amber = '#ffca68', green = '#74d9c1', rose = '#ff8274';
const rect = (x:number,y:number,w:number,h:number,fill:string,r=0) =>
  new Rectangle({width:w,height:h,fill,stroke:'none',cornerRadius:r}).moveTo([x,y]);
const disc = (x:number,y:number,r:number,fill:string) =>
  new Circle({radius:r,fill,stroke:'none'}).moveTo([x,y]);
const wire = (x:number,y:number,u:number,v:number,stroke:string,strokeWidth=.04) =>
  new Line([x,y],[u,v],{stroke,strokeWidth});
const words = (s:string,x:number,y:number,fontSize=.56,color=cream) =>
  new Text(s,{fontSize,weight:'bold',color}).moveTo([x,y]);
const group = (...items:Mobject[]) => new Group(...items);
const paper = () => rect(0,0,16,9,ink);

function stars() {
  const sky = group();
  for (let i=0;i<59;i++) {
    const x=(i*97%157)/10-7.8, y=(i*43%52)/10-1.05;
    sky.add(disc(x,y,i%5?.021:.041,i%3?cream:amber));
    if (i%9===1) sky.add(wire(x-.12,y,x+.12,y,cream,.022),wire(x,y-.12,x,y+.12,cream,.022));
  }
  return sky;
}
function skyline() {
  const city = group();
  for(let i=0;i<17;i++){
    const x=i-8, top=-.45-((i*17+3)%9)*.22;
    city.add(rect(x,(top-4.5)/2,1.02,4.5+top,i%2?dusk:'#34305c'));
    for(let j=0;j<6;j++)if((i+j*2)%5<2)city.add(rect(x-.22+.4*(j%2),top-.3-.38*Math.floor(j/2),.13,.18,j%2?lavender:amber));
  }
  return city;
}
function record(x:number,y:number,r:number) {
  const lp=group(disc(x,y,r,'#080c21'));
  for(const f of [.97,.9,.83,.76,.69,.62,.55,.48])lp.add(new Circle({radius:r*f,stroke:'#39385e',strokeWidth:.024,fill:'none'}).moveTo([x,y]));
  lp.add(disc(x,y,.39*r,amber),disc(x,y,.065*r,ink));
  return lp;
}
function radio() {
  const box=group(wire(2.22,1.15,-.35,3.72,cream,.075),disc(-.35,3.72,.1,amber),
    rect(.15,-1.02,7.8,4.25,ink,.56),rect(0,-.86,7.8,4.25,rose,.48),
    rect(0,-.86,7.52,3.98,'#ff9673',.38),disc(-1.78,-.85,1.68,ink));
  for(let y=-7;y<=7;y++){
    const w=Math.sqrt(2.2-(y*.195)**2);
    box.add(wire(-1.78-w,-.85+y*.195,-1.78+w,-.85+y*.195,'#52517c',.066));
  }
  box.add(rect(1.85,-.06,3.17,1.47,ink,.14), words('ON AIR',1.85,.14,.54,cream));
  for(let i=0;i<17;i++)box.add(rect(.55+i*.16,-.48,.046,i%4?.18:.34,green));
  for (const x of [1.04,2.68])box.add(disc(x,-1.83,.67,ink),disc(x,-1.83,.51,cream),wire(x,-1.83,x+.19,-1.45,ink,.085));
  return box;
}
export function studio() {
  return {paper:paper(),stars:stars(),moon:group(disc(5.23,2.35,1.22,amber),disc(5.64,2.67,1.13,ink)),city:skyline(),
    desk:rect(0,-3.77,16,1.5,'#0a0f23'), radio:radio()};
}
export function closing() {
  return {...studio(), playing:group(...[-1,1].flatMap(d=>[0,1,2,3,4].map((j)=>
    rect(d*(4.38+j*.53),.56,.17,[.6,1.45,2.3,1.18,.42][j]!,green,.08))))};
}
export function display({calls}:Night) {
  const {request}=onAir(calls);
  const song=request===1?'Blue Moon':request===17?'Night Train':'—';
  return { paper:paper(),stars:stars(),
    deck:group(rect(0,-.14,13.5,6.46,dusk,.49),rect(0,-.14,13.32,6.28,'#373559',.4)),
    disc:record(-3.61,-.12,2.72),
    arm:group(disc(-1.32,2,.29,cream),wire(-1.32,2,-1.92,-.46,cream,.095),wire(-1.92,-.46,-2.28,-.82,cream,.16)),
    console:group(rect(2.9,.1,6.65,3.65,ink,.2),rect(2.92,-2.35,6.5,.06,lavender)),
    count:words(calls+'  '+(calls===1?'request':'requests'),2.9,1.08,.59,green),
    song:words(song,2.9,-.51,.92),
    backing:rect(2.9,-2.36,3,.67,'#373559'),
    clock:words(calls===1000?'00:00':'ON AIR',2.9,-2.38,.54,rose)};
}
const names=['Alice','Bob','Carol','David','Eve','Frank'];
function share(x:number,y:number,width:number,label:string,color:string){
  return group(rect(x,y,width-.05,1.5,color,.09),words(label,x,y,.61,ink));
}
export function coin() {
  return {paper:paper(),coin:group(disc(0,1.05,1.6,amber),disc(0,1.05,1.45,ink),disc(0,1.05,1.36,amber),words('½',0,1.05,1.64,ink)),
    left:words('Heads',-3.44,.96,.66),right:words('Tails',3.44,.96,.66),
    Alice:share(-3.45,-1.88,6.9,'Alice   ½',amber),Bob:share(3.45,-1.88,6.9,'Bob   ½',green)};
}

// Split the old winner's entire span, keeping the order and colours of its two owners.
function three(tickets:number, reveal:boolean) {
  const {keep,newcomer,eachEarlier}=chances(3,tickets);
  const w=13.8, edge=w*(keep-.5);
  const left=-w/2+w*keep/2, right=w/2-w*newcomer/2;
  const upper=1.36;
  const parts:Record<string,Mobject>={paper:paper(),
    guide:wire(edge,.54,edge,-1.02,rose,.045),
    winner:words('Earlier winner',left,2.86,.61),arrival:words('New caller',right,2.86,.61)};
  // Track the areas, but never morph the digits of a fraction into other digits.
  function band(id:string,x:number,y:number,width:number,label:string,color:string){
    parts[id]=rect(x,y,width-.05,1.5,color,.09);
    parts[id+label]=words(label,x,y,.61,ink);
  }
  band('earlier',left,upper,w*keep,tickets===2?'Keep   ½':'Keep   ⅔',cream);
  band('carol',right,upper,w*newcomer,tickets===2?'Carol   ½':'Carol   ⅓',rose);
  if(reveal){
    const half=w*eachEarlier;
    const part=tickets===2?'¼':'⅓';
    band('Alice',-w/2+half/2,-1.83,half,'Alice  '+part,amber);
    band('Bob',-w/2+1.5*half,-1.83,half,'Bob  '+part,green);
    band('Carol',right,-1.83,w*newcomer,tickets===2?'Carol  ½':'Carol  ⅓',rose);
  } else {
    band('Alice',left,-1.83,w*keep,'Alice or Bob',cream);
    band('Carol',right,-1.83,w*newcomer,'Carol',rose);
  }
  return parts;
}
export const anotherFlip=()=>three(2,false);
export const unfair=()=>three(2,true);
export const split=()=>three(3,true);

export function previousWinner() {
  return {paper:paper(),Alice:share(-4.63,1.46,4.06,'Alice   ½',amber),Bob:share(.07,1.46,4.06,'Bob   ½',green),
    merge:group(wire(-4.63,.64,-2.28,-.92,cream),wire(.07,.64,-2.28,-.92,cream)),
    prior:share(-2.28,-1.75,8.9,'Previous winner',cream),
    Carol:share(4.54,-1.75,4.3,'Carol',rose),incoming:words('New caller',4.54,1.46,.62)};
}
export function tickets() {
  const cards:Record<string,Mobject>={paper:paper()};
  for(const [i,number] of [2,3,1].entries()){
    const x=(i-1)*4.62, color=number===1?rose:cream;
    cards['ticket'+number]=group(rect(x,0,4.17,5.04,color,.22),disc(x-2.09,-.61,.22,ink),disc(x+2.09,-.61,.22,ink),
      ...Array.from({length:10},(_,j)=>rect(x-1.53+j*.34,-.61,.16,.045,ink)),words(String(number),x,.85,1.55,ink),
      words(number===1?'Carol':'Keep',x,-1.5,.72,ink));
  }
  return cards;
}
export function crowd({calls}:Night) {
  const {keep,newcomer}=chances(calls);
  const parts:Record<string,Mobject>={paper:paper(), earlier:words('Earlier winner',-3.55,2.62,.65), newcomer:words('New caller',3.55,2.62,.65),
    ['keep'+calls]:words((calls-1)+'/'+calls,-3.55,1.08,1,green), ['swap'+calls]:words('1/'+calls,3.55,1.08,1,rose),
    keepBand:rect(-7+7*keep,-.42,14*keep,.72,green),swapBand:rect(7-7*newcomer,-.42,14*newcomer,.72,rose)};
  if(calls<=6){
    for(let i=0;i<calls;i++){
      const w=14/calls,x=-7+(i+.5)*w;
      parts[names[i]!]=group(rect(x,-2.28,w-.055,1.36,i===calls-1?rose:cream,.095),
        words(names[i]!,x,-2.28,.57,ink));
    }
  } else {
    parts.pin= new Polygon([[7,-.92],[6.78,-1.32],[7.22,-1.32]],{fill:rose,stroke:'none'});
    parts.zoom=words('One sliver in a thousand',1.73,-2.08,.78,rose);
  }
  return parts;
}

// Each square is one equally likely combination of toss and ticket.
export function bothTosses() {
  const result: Record<string, Mobject> = {paper:paper()};
  const order = [2,3,1];
  for (const [i, ticket] of order.entries()) {
    const x = -1.94 + i*3.61;
    result['ticket'+ticket]=words('Ticket '+ticket,x,2.6,.62);
    for (const [row, face] of ['Heads','Tails'].entries()) {
      const y=.68-row*2.17;
      if(i===0)result[face]=words(face,-5.64,y,.67);
      const caller=ticket===1?2:row;
      result[face+ticket]=share(x,y,3.52,names[caller]!,[amber,green,rose][caller]!);
    }
  }
  return result;
}

// The two factors concern a particular earlier caller, not the group as a whole.
export function anotherCall() {
  function fraction(x:number,top:string,bottom:string,color:string){
    return group(words(top,x,.97,.83,color),wire(x-1.4,.2,x+1.4,.2,color,.046),
      words(bottom,x,-.58,.83,color));
  }
  return {paper:paper(), title:words('Any earlier caller',0,3.13,.84),
    prior:fraction(-4.85,'1','N − 1',amber), times:words('×',-2.42,.2,.97),
    keep:fraction(0,'N − 1','N',green), equals:words('=',2.42,.2,.97),
    result:fraction(4.85,'1','N',cream),
    before:words('On display',-4.85,-2.27,.6,amber),
    survive:words('Stays on',0,-2.27,.6,green),
    after:words('New chance',4.85,-2.27,.6)};
}

// Keep the same width for the whole lottery. Colour follows arrival order.
export function equalShares() {
  const rows:Record<string,Mobject>={paper:paper(),
    count:words('Calls',-6.04,3.32,.65),each:words('Each',5.93,3.32,.65)};
  const colors=[amber,green,rose,'#abd6ff'];
  for(const i of colors.keys()){
    const n=i+1,y=2.08-i*1.23;
    rows['row'+n]=group(words(String(n),-6.04,y,.76),words(n===1?'1':'1/'+n,5.93,y,.76),
      ...Array.from({length:n},(_,j)=>{
        const w=8.9*(n===1?1:chances(n).eachEarlier);
        return rect(-4.45+w*(j+.5),y,w-.06,.8,colors[j]!,.09);
      }));
  }
  rows.rule=group(wire(-6.9,-2.43,6.9,-2.43,lavender),
    words('N',-6.04,-3.38,.87,amber),words('Equal shares',0,-3.38,.68),words('1/N',5.93,-3.38,.87,amber));
  return rows;
}
