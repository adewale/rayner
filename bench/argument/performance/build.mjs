import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
const out=(process.env.RESULTS||'out/argument')+'/studies';
mkdirSync(out,{recursive:true});
for(const name of ['proof','sunset']) {
  const {title,narrative,model,representations}=await import('./'+name+'.ts');
  // Same argument, endpoints and pictures on an ordinary web page. No player.
  const sections=narrative.map(({say,at},i)=>{
    const state=model(at);
    const pictures=i && at===narrative[i-1].at?'':representations.map(draw=>draw(state)).join('');
    return pictures+'<p>'+say+'</p>';
  });
  writeFileSync(out+'/'+name+'-still.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{max-width:680px;margin:1em auto;padding:0 1em;font:19px/1.5 system-ui;color:#103a40;background:#faf8f0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:3%}svg{width:100%;font-size:18px}</style><main><h1>${title}</h1>${sections.join('')}</main></html>`);
  const bundle=await build({stdin:{contents:`import * as story from './${name}.ts';import {perform} from './player.mjs';perform(story)`,resolveDir:import.meta.dirname},bundle:true,write:false,minify:true});
  writeFileSync(out+'/'+name+'.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>
body{background:#faf8f0;color:#103a40;font:clamp(17px,2.1vw,21px)/1.45 system-ui;margin:auto;padding:4vw;max-width:820px}
h1{font-size:clamp(30px,5vw,58px);line-height:1;letter-spacing:-.05em;margin:0 0 .6em;border-top:7px solid;padding-top:.4em}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:3%;max-width:680px;margin:auto}
svg{width:100%;font-size:18px}nav{display:flex;gap:12px;align-items:center}
#pictures p{font-size:.86em;font-variant-numeric:tabular-nums}
button{font:inherit;background:#103a40;color:white;padding:.6em;border:none;border-radius:5px;min-width:4.5em}
button:disabled{opacity:.5}input{width:100%;min-width:0;accent-color:#b83912;height:44px}
</style><main><h1>${title}</h1><div id="pictures"></div>
<nav><button id="previous">Back</button><input id="time" aria-label="Scrub the story" type="range"><button id="next">Next</button></nav>
<p id="words" aria-live="polite"></p></main><script>${bundle.outputFiles[0].text}</script></html>`);
}
