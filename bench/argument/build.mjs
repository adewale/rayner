import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
const out=resolve(process.env.RESULTS||'out/argument');
const arms = process.argv.slice(2);
const subjects=Array.from({length:6}, (_,i)=>readFileSync('bench/argument/briefs/'+i+'.txt','utf8').trim().split('\n').map(line=>line.split(' |')[0])).flat().sort();
if(subjects.length!==60||new Set(subjects).size!==60)throw Error('expected 60 subjects');
if(!arms.length || arms.some(a=>!['method','rayner'].includes(a)))throw Error('Specify method and/or rayner');
for(const arm of arms)mkdirSync(resolve(out,arm),{recursive:true});
const files=subjects.map(id=>{
  const scene=['scenes/explainers','scenes/tutorial','recipes'].map(base=>base+'/'+id+'/scene.ts').find(f=>existsSync(f));
  if(!scene)throw Error('Missing subject '+id+'. The 60-subject study needs its historical checkout. See bench/argument/README.md.');
  return {id,scene};
});
for(const {id,scene} of files){
  if(arms.includes('method')){
    const {default:html}=await import('./method/'+id+'.ts');
    if(typeof html!=='string'||!/^<!doctype html>/i.test(html)||!html.includes('<main>'))throw Error(id);
    writeFileSync(resolve(out,'method',id+'.html'),html);
  }
  if(arms.includes('rayner')){
    const result=spawnSync(process.execPath,['tools/explain.ts','build',scene,'--out',resolve(out,'rayner',id+'.html')],{stdio:'inherit'});
    if(result.status!==0)throw Error(id+' '+String(result.error));
  }
}
console.log(files.length,'subjects',arms.join(' + '));
