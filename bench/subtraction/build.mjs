// Local experiment. Run with Node from a Rayner checkout.
import {build} from 'esbuild';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dest = fileURLToPath(new URL('../../out/subtraction/editions/',import.meta.url));
await mkdir(dest,{recursive:true});
const names = {
  hanoi:'The Towers of Hanoi', 'reservoir-sampling':'The last song of the night',
  henge:'Manhattanhenge', 'state-machine':'The missing farewell', 'how-rayner-works':'Pythagoras’s theorem',
};
const style = `
*{box-sizing:border-box}body{margin:0;background:#faf6eb;color:#182e3d;font:18px/1.45 Georgia,serif}
main{width:min(100%,780px);margin:auto;padding:clamp(14px,4vw,32px)}
header,nav{display:flex;align-items:center;justify-content:space-between;font:600 13px system-ui;letter-spacing:.06em}
header{border-top:4px solid;padding:12px 0;text-transform:uppercase}
h1{font:normal clamp(31px,5vw,46px)/1.05 Georgia,serif;letter-spacing:-.035em;margin:20px 0 10px}
p{margin:0;max-width:58ch;font-size:clamp(18px,2.6vw,22px)}
svg{display:block;width:100%}figure{margin:0}nav{border-bottom:1px solid;padding:8px 0;gap:8px}
button{font:inherit;color:inherit;background:transparent;min-height:44px;border:0;padding:0 8px;cursor:pointer}
button:last-child{background:#182e3d;color:white;padding:0 16px}button:disabled{opacity:.45;cursor:default}
a{color:inherit;text-decoration-thickness:1px;text-underline-offset:4px}
`;
for(const [id,name] of Object.entries(names)){
  const built=await build({stdin:{contents:`import {play} from './player.mjs';import {story} from './${id}.mjs';play(story)`,resolveDir:import.meta.dirname},bundle:true,write:false,minify:true});
  await writeFile(join(dest,id+'.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title><style>${style}</style>
<main><header>${name}</header><figure></figure><nav><button>← Back</button><span></span><button>Next →</button></nav><article aria-live="polite"><h1></h1><p></p></article></main><script>${built.outputFiles[0].text}</script></html>`);
}
await writeFile(join(dest,'index.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Five short stories</title><style>${style}</style><main><header>Rayner / A player experiment</header><h1>Five short stories</h1>${Object.entries(names).map(([id,name])=>`<h2><a href="${id}.html">${name}</a></h2>`).join('')}</main></html>`);
