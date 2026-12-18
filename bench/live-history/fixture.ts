// A bounded benchmark input, not a lesson: count changes and reducer calls are independently observable.
export const historyScene = `import {Scene,Text,Group,keyed} from 'rayner';
import { Machine } from 'rayner/drawing';
import { refuse } from 'rayner/model';
import { stage, settingsOf } from 'rayner/testing';
export default class History extends Scene {
static meta={id:'history-cost'};
static settings=[{id:'shape',label:'State',default:'counter',options:[{value:'counter',label:'Counter'},{value:'growing',label:'Growing array'}]}];
state={n:0,values:[]};
async construct(){const growing=settingsOf(this).shape==='growing',s=stage(this);
const p=await s.present({add:st=>new Group(keyed(new Text('count '+st.n,{fontSize:.6}),'count')),runTime:0});
s.keep(p,{describe:()=>p.texts.join(' ')});
const m=new Machine(this,{start:{n:0,values:[]},events:['again','refuse','beyond'],views:[p],runTime:.001,
next:(st,e)=>{globalThis.historyReducerCalls=(globalThis.historyReducerCalls??0)+1;return e==='refuse'?refuse('deliberate refusal'):{n:st.n+1,values:growing?[...st.values,st.n]:[]}},
bound:(_st,e)=>e==='beyond'?'story boundary':undefined});
await this.step('read');m.offer();await this.wait(.05);}}
`;
