// Build a standalone file. Capture plain() in Node before bundling because some
// examples print a local function's source into their own inline script.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const dest = resolve(process.argv[2] ?? join(root, 'out/three/gallery'));
const ids = readdirSync(here).filter(f => f.endsWith('.mjs') && !['check.mjs', 'run.mjs'].includes(f)).map(f => f.slice(0, -4));
const studies = [];
for (const id of ids) {
  const { review, plain } = await import('./' + id + '.mjs');
  const script = ['scenes/explainers/' + id, 'scenes/tutorial/' + id, ...(id === 'pythagoras' ? ['recipes/how-rayner-works'] : [])]
    .map(dir => join(root, dir, 'script.md')).find(existsSync);
  const title = readFileSync(script, 'utf8').match(/^# (.+)$/m)[1];
  for (const field of ['claim', 'lantern', 'plain', 'rayner', 'lesson']) {
    if (!review[field]?.trim()) throw Error(id + ' has no review.' + field);
  }
  studies.push({ id, title, review, html: plain(), reader: existsSync(join(dest, id + '.html')) });
}

const { outputFiles } = await build({
  stdin: {
    contents: [
      'import * as L from "../../out/lantern-study/src/index.ts";',
      ...ids.map((id, i) => 'import {lantern as make' + i + '} from "./' + id + '.mjs";'),
      '(' + gallery + ')(L,[' + ids.map((_, i) => 'make' + i) + '],' + JSON.stringify(studies) + ')',
    ].join('\n'),
    resolveDir: here,
  },
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2022',
});
mkdirSync(dest, {recursive:true});
const output = join(dest, 'index.html');
writeFileSync(output, shell() + '<script>' + outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>');
console.log(studies.length + ' studies, ' + studies.filter(s => s.reader).length + ' Rayner pages · ' + output);

// Browser entry point, bundled together with the historical Lantern implementation.
function gallery(L, factories, studies) {
  const el = id => document.getElementById(id);
  const fps = 18, select = el('study'), view = el('view');
  let Scene, steps, at, generation = 0;
  const cancelled = Symbol();
  studies.forEach(({ id, title }) => select.add(new Option(id + '  ·  ' + title, id)));

  function display() {
    const { reader, id } = studies[select.selectedIndex];
    for (const section of document.querySelectorAll('section')) {
      section.hidden = view.value !== 'all' && section.id !== view.value;
    }
    if (reader && !el('rayner').hidden && !el('reader').hasAttribute('src')) el('reader').src = id + '.html';
  }
  function buttons(playing) {
    el('replay').disabled = false;
    el('back').disabled = at === 0;
    el('forward').disabled = at + 1 === steps.length;
    el('replay').textContent = playing ? 'Finish step' : 'Replay step';
    el('stage').dataset.status = playing ? 'playing' : 'ready';
  }
  async function draw(position, animate = false) {
    const token = ++generation;
    at = position;
    const step = steps[at], stage = el('stage');
    el('caption').textContent = step.meta.caption;
    el('progress').textContent = (at + 1) + ' / ' + steps.length;
    stage.dataset.step = step.name;
    stage.replaceChildren();
    const sink = new L.DomSink(stage, { background: '#162031', realtime: animate });
    buttons(animate);
    stage.dataset.status = animate ? 'playing' : 'seeking';
    try {
      if (animate) {
        // Stop on this step's last frame. Detach the old sink on a new selection.
        const target = {
          async frame(scene, dt) {
            if (generation !== token) throw cancelled;
            await sink.frame(scene, dt);
            if (scene.time + 1e-8 >= step.t1) throw cancelled;
          },
        };
        await new Scene(new L.SeekSink(target, step.t0), { fps, skipUntil: step.t0 }).run();
      } else {
        await L.renderAt(Scene, step.t1, sink, {fps});
      }
    } catch (error) {
      if (error !== cancelled) throw error;
    }
    if (generation === token) buttons(false);
  }
  async function choose() {
    const token = ++generation;
    const index = Math.max(0, studies.findIndex(s => s.id === location.hash.slice(1)));
    const { id, title, review, html, reader } = studies[index];
    select.selectedIndex = index;
    document.title = title + ' · Three ways';
    el('question').textContent = title;
    el('number').textContent = (index + 1) + ' / ' + studies.length;
    for (const key of Object.keys(review)) el(key + '-note').textContent = review[key];
    el('plain-frame').srcdoc = /^\s*<!doctype/i.test(html) ? html : '<!doctype html>' + html;
    el('reader').removeAttribute('src');
    el('reader').hidden = el('open').hidden = !reader;
    el('missing').hidden = reader;
    el('open').href = id + '.html';
    display();
    el('stage').dataset.status = 'indexing';
    for (const id of ['forward','back','replay']) el(id).disabled = true;
    const next = factories[index](L);
    const timeline = await L.indexScene(next, {fps});
    if (token !== generation) return;
    Scene = next;
    steps = timeline.steps;
    await draw(0);
    document.body.dataset.study = id;
  }
  el('back').onclick = () => draw(at - 1);
  el('forward').onclick = () => draw(at + 1);
  el('replay').onclick = () => draw(at, el('stage').dataset.status !== 'playing');
  select.onchange = () => { location.hash = select.value; };
  el('next').onclick = () => { location.hash = studies[(select.selectedIndex + 1) % studies.length].id; };
  view.onchange = display;
  window.onhashchange = choose;
  choose();
}

function shell() {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Three ways</title>
<style>
*{box-sizing:border-box}
body{font:16px/1.5 system-ui,sans-serif;color:#142636;background:#f3f5f4;margin:0 auto;max-width:1680px;padding:clamp(12px,2vw,36px)}
header,nav,footer,h2{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
nav{flex:1 1 36rem;min-width:0}
#study{flex:1 1 15rem;min-width:0}
header{padding-bottom:1rem;border-bottom:1px solid #cdd7d5}
strong,#number,#progress,small{font:600 .85rem ui-monospace,monospace;color:#275c60}
strong{text-transform:uppercase;letter-spacing:.12em;margin-right:1rem}
button,select,a{font:inherit;color:inherit}
button,select{background:white;border:1px solid #bdcac8;border-radius:6px;padding:.48rem .7rem;cursor:pointer;max-width:100%}
button:hover:enabled,select:hover{border-color:#19736f}
button:disabled{opacity:.45;cursor:default}
#replay,#next{background:#135b58;color:white;border-color:#135b58}
h1{font:500 clamp(1.7rem,3.1vw,3rem)/1.1 Georgia,serif;letter-spacing:-.025em;margin:1.5rem 0 .6rem}
p{margin:.45em 0 1em}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:1rem;margin-top:1.5rem;align-items:start}
section{background:white;min-width:0;border:1px solid #d9e1df;border-radius:12px;overflow:hidden}
h2{font-size:1.1rem;margin:0;padding:.75rem 1rem;border-bottom:1px solid #d9e1df}
h2 a,h2 small{font-size:.84rem;margin-left:auto;color:#306969}
iframe{display:block;border:0;width:100%;height:clamp(480px,60vh,720px)}
#stage{background:#162031;aspect-ratio:16/9}
#stage svg{max-height:70vh}
section:only-child #stage,body:has(#plain[hidden]) #stage{aspect-ratio:auto}
footer{padding:1rem 1rem .4rem}
#progress{margin-left:auto}
section p{padding:0 1rem}
.note{border-top:1px solid #e1e6e5;color:#455866;font-size:.94rem;margin:0;padding:1rem;background:#fafbf9}
aside{margin-top:1.2rem;border-left:4px solid #15706f;padding:.5em 1rem}
aside p{margin:0}
[hidden]{display:none!important}
@media(max-width:600px){body{font-size:15px}header{align-items:stretch}nav{order:1}button,select{padding:.42em}#view{margin-left:auto}#study{flex-basis:10rem}}
</style>
<header><strong>Three ways</strong><nav><span id="number"></span><select id="study" aria-label="Study"></select><button id="next">Next study</button></nav>
<select id="view" aria-label="View"><option value="all">Compare all</option><option value="lantern">Lantern</option><option value="plain">Plain HTML</option><option value="rayner">Rayner</option></select></header>
<h1 id="question"></h1><p id="claim-note"></p>
<main>
<section id="lantern"><h2>Lantern <small>2c7bad5</small></h2>
<div id="stage"></div>
<footer><button id="back">Back</button><button id="replay">Replay step</button><button id="forward">Next step</button><span id="progress"></span></footer>
<p id="caption" aria-live="polite"></p><p class="note" id="lantern-note"></p></section>
<section id="plain"><h2>Plain HTML <small>Interactive</small></h2>
<iframe id="plain-frame" title="Plain HTML experiment" sandbox="allow-scripts"></iframe><p class="note" id="plain-note"></p></section>
<section id="rayner"><h2>Rayner <a id="open" target="_blank" rel="noopener">Open full page ↗</a></h2>
<iframe id="reader" title="Rayner player"></iframe><p id="missing">Build the Rayner page alongside this gallery and rerun the generator.</p><p class="note" id="rayner-note"></p></section>
</main><aside><strong>What to check</strong><p id="lesson-note"></p></aside>`;
}
