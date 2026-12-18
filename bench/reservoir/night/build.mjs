import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { story, comparison, pack } from './render.mjs';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8');

const labels = {
  night:'A radio glows against the city skyline under a crescent moon.',
  'one-space':'The turntable has a blank song display. The counter reads zero.',
  alice:'One request. Blue Moon is on the display.',
  bob:'A coin gives Alice heads and Bob tails. The two halves are equal.',
  gone:'Two requests. Only Blue Moon remains.',
  carol:'A second toss gives Carol half the space and the earlier winner the other half.',
  unfair:'The earlier half divides into a quarter for Alice and a quarter for Bob. Carol keeps half.',
  'bob-again':'Three requests received. Blue Moon is still on the display as you consider Carol.',
  winner:'Alice and Bob feed into a single position, the previous winner. Carol stands alone.',
  three:'Tickets two and three say Keep. Ticket one says Carol.',
  thirds:'The earlier winner’s two thirds divide into one third each for Alice and Bob. Carol gets the last third.',
  fair:'Heads gives Alice tickets two and three. Tails gives Bob those tickets. Carol wins ticket one in either row. Two outcomes apiece.',
  david:'Three quarters for the earlier winner. One quarter for David.',
  five:'Four fifths for the earlier winner. One fifth for Eve.',
  six:'Five sixths for the earlier winner. One sixth for Frank.',
  thousand:'The earlier winner’s strip covers 999 parts in a thousand. An arrow marks the remaining sliver for the new caller.',
  midnight:'At midnight the display reads Night Train, with a count of 1,000.',
  play:'Music radiates from the radio over the city.',
  'one-more':'For each earlier caller, 1 over N minus 1 times the survival probability of N minus 1 over N gives 1 over N.',
  reservoir:'After one, two, three and four calls, each share is one, one half, one third and one quarter. After N calls, each is 1/N.'
};
labels.coin=labels.unfair;
labels.tickets=labels.thirds;
const esc = t => t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const title = story[0].title;
const note = '<small>One entry per caller, independent fair draws and a fixed closing time. Tonight’s result is one possible sequence, chosen to illustrate the rule.</small>';
const mast = `<header><span class="dial"><svg aria-hidden="true" viewBox="0 0 36 26"><path d="M2 11v4m5-9v14m5-17v20m5-14v8m5-12v16m5-13v10m5-7v4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>Midnight Radio</span><span>99.1 FM</span><button id="mode"></button></header>`;
const art = id => `<div role="img" class="art" data-still="${id}" aria-label="${esc(labels[id])}"></div>`;
function illustration(id,options){
  return `<figure id="${id}" class="interactive">${art(options[0][0])}
<div class="choices">${options.map(([key,text,note],i)=>`<button data-id="${key}" data-note="${esc(note)}" aria-pressed="${i===0}">${text}</button>`).join('')}</div>
<figcaption aria-live="polite">${options[0][2]}</figcaption></figure>`;
}
const compare = illustration('compare',[
  ['coin','Toss again','With a second toss, Carol takes half. Alice and Bob share what’s left.'],
  ['tickets','Draw a ticket','Now give the earlier winner two thirds. Watch where the dividing line falls. All three callers have equal shares.']
]);
const callers = illustration('callers',[
  ['david','4 calls','The four names divide the same space equally. David needs just one quarter.'],
  ['five','5 calls','Eve needs one fifth. The other four fifths stay with the winner so far.'],
  ['six','6 calls','Frank gets one sixth. Each earlier caller gets a fifth of five sixths.'],
  ['thousand','1,000 calls','The arrow points to the thousandth caller’s share. It’s as small as the share of any one of the first 999.']
]);
// Layout choices only. Both modes read the same paragraphs in scene order.
const illustrations = {
  thirds:compare,
  fair:`<figure>${art('fair')}<figcaption>Six equally likely endings if the calls stop at three. Cover the bottom row to see what’s still possible after heads. Uncover it to see the chances before the toss.</figcaption></figure>`,
  thousand:callers,
  'one-more':`<figure>${art('one-more')}<figcaption>Multiply the chance that a particular song was on the display by the chance it stays there.</figcaption></figure>`,
};
const headings = new Set(['carol','winner','fair','david','midnight','one-more','reservoir']);
const lead = new Set(['one-space','alice','bob','gone','play']);
function section({id,title,copy},index) {
  const paragraphs = copy.split('\n\n');
  const opening = lead.has(id) ? `<span class="essay">${esc(title)}${/[.?!]$/.test(title)?'':'.'} </span>` : '';
  const body = paragraphs.map((t,i)=>{
    const last = index===story.length-1 && i===paragraphs.length-1;
    return (last?`<figure class="essay">${art(id)}</figure>`:'')+
      `<p${last?' class="quote"':''}>${i===0?opening:''}${esc(t)}</p>`;
  }).join('');
  return `<section id="stop-${id}" class="${index===0?'opening':''}">
    <h1 class="screen">${esc(title)}</h1>
    ${headings.has(id)?`<h2 class="essay">${esc(title)}</h2>`:''}
    ${body}
    ${illustrations[id]?`<div class="essay">${illustrations[id]}</div>`:''}
    ${index===story.length-1?note:''}
  </section>`;
}
const body = `${mast}
<main>
<div class="hero essay"><h1>${esc(title).replace('of the night','<em>of the night</em>')}</h1>${art('night')}</div>
<div class="screen stage">${art('night')}</div>
<article>${story.map(section).join('')}</article>
</main>
<nav class="transport screen" aria-label="Story playback">
<button id="prev" aria-label="Previous page">← Back</button>
<button id="play">▷ Play story</button>
<input type="range" id="seek" min="0" max="${story.length-1}" value="0" aria-label="Page">
<span id="counter" class="index"></span><button id="next" class="primary">Next →</button>
</nav>
<footer class="essay"><span>Midnight Radio</span><span>Rayner</span></footer>`;

const film = pack([...story,...comparison]);
for(const [file,mode] of [['The-last-song.html','player'],['The-last-song-essay.html','essay']]) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${read('style.css')}</style></head>
<body><div id="reader" class="page" data-default="${mode}">${body}</div>
<script type="application/octet-stream" id="film">${film}</script>
<script type="module">const labels=${JSON.stringify(labels)};\n${read('player.js')}</script></body></html>`;
  console.log(file,Buffer.byteLength(html));
  writeFileSync(join(process.argv[2]||'.',file),html);
}
