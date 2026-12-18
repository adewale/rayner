// Both presentations consume the recorded pictures. No model runs in the browser.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const bytes = Uint8Array.from(atob(document.getElementById('film').textContent),c=>c.charCodeAt(0));
const loaded = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
const {dictionary, data} = await loaded;
const film = new Map(data);
function player(art, ids, start) {
  let current = start, pending;
  return (index, animate=true) => {
    cancelAnimationFrame(pending);
    const from = current;
    current = index;
    const stop = film.get(ids[index]);
    const transition = film.get(ids[Math.max(from,index)]);
    const paint = frame => {art.innerHTML=frame.map(i=>dictionary[i]).join('')};
    art.setAttribute('aria-label',labels[ids[index]]);
    if(!animate || reduced.matches || Math.abs(from-index)!==1 || transition.length<2) return paint(stop.at(-1));
    const time = performance.now();
    function run(now) {
      const i = Math.max(0,Math.floor((now-time)*30/1000));
      if(i>=transition.length-1) return paint(stop.at(-1));
      paint(transition[index>from ? i : transition.length-1-i]);
      pending=requestAnimationFrame(run);
    }
    pending=requestAnimationFrame(run);
  };
}
for(const art of document.querySelectorAll('.essay .art')){
  art.innerHTML=film.get(art.dataset.still).at(-1).map(i=>dictionary[i]).join('');
}
for(const figure of document.querySelectorAll('figure.interactive')) {
  const options = [...figure.querySelectorAll('button')];
  const show = player(figure.querySelector('.art'),options.map(b=>b.dataset.id),options.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
  options.forEach((b,i)=>b.onclick=()=>{
    options.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
    figure.querySelector('figcaption').textContent=b.dataset.note;
    show(i);
  });
}
{
  const get = id => document.getElementById(id);
  const article = document.querySelector('article');
  const stops = [...article.children], ids=stops.map(s=>s.id.slice(5));
  const seek=get('seek'),play=get('play'),prev=get('prev'),next=get('next');
  const show=player(document.querySelector('.stage .art'),ids,0);
  const reader=get('reader'), mode=get('mode');
  const requested = new URLSearchParams(location.search).get('mode');
  let essay = (['essay','player'].includes(requested)?requested:reader.dataset.default)==='essay';
  const last=stops.length-1;
  let current=0, timer, playing=false;
  function pause() {
    playing=false;
    clearTimeout(timer);
    play.textContent='▷ Play story';
  }
  function go(n,animate=true) {
    if(n<0 || n>last)return;
    current=n;
    stops.forEach((s,i)=>s.hidden=i!==n);
    prev.disabled=n===0;
    next.textContent=n===last?'↻ Restart':'Next →';
    seek.value=n;
    seek.setAttribute('aria-valuetext', (n+1)+' of '+stops.length+', '+stops[n].querySelector('h1').textContent);
    get('counter').textContent=String(n+1).padStart(2,'0')+' / '+stops.length;
    show(n,animate);
    if(n===last)pause();
    if(playing) {
      const words=stops[n].innerText.trim().split(/\s+/).length;
      timer=setTimeout(()=>go(n+1),2000+words*365);
    }
    if(location.hash || n) history.replaceState(null,'','#'+ids[n]);
  }
  function manual(n,animate=true) {
    pause(); go(n,animate);
    if(scrollY>0)scrollTo(0,0);
  }
  next.onclick=()=>manual(current===last?0:current+1);
  prev.onclick=()=>manual(current-1);
  play.onclick=()=>{
    if(playing)return pause();
    playing=true;
    play.textContent='Ⅱ Pause';
    go(current===last?0:current,false);
  };
  seek.oninput=()=>manual(Number(seek.value),false);
  document.addEventListener('keydown',e=>{
    if(essay || e.target===seek || e.metaKey || e.ctrlKey || e.altKey)return;
    if(e.key==='ArrowRight')manual(current+1);
    if(e.key==='ArrowLeft')manual(current-1);
  });
  function restore() {
    current=Math.max(0,ids.indexOf(location.hash.slice(1)));
    renderMode();
  }
  function renderMode(){
    pause();
    reader.className=essay?'page':'show';
    mode.textContent=essay?'Open player':'Read as essay';
    if(essay){
      article.removeAttribute('aria-live');
      stops.forEach(s=>s.hidden=false);
      if(current)stops[current].scrollIntoView();
      else scrollTo(0,0);
    }else{
      article.setAttribute('aria-live','polite');
      manual(current,false);
    }
  }
  mode.onclick=()=>{
    if(essay){
      // Preserve the selected paragraph until the reader scrolls past it.
      const y=document.querySelector('header').offsetHeight+32;
      const here=stops[current].getBoundingClientRect();
      if(here.bottom<y || here.top>innerHeight*.6)
        current=Math.max(0,stops.findLastIndex(s=>s.getBoundingClientRect().top<=y));
    }
    essay=!essay;
    const url=new URL(location.href);
    url.searchParams.set('mode',essay?'essay':'player');
    url.hash=ids[current];
    // Some file viewers only permit fragment changes.
    try { history.replaceState(null,'',url) }
    catch { history.replaceState(null,'',url.hash) }
    renderMode();
  };
  window.addEventListener('hashchange',restore);
  restore();
}
document.documentElement.dataset.ready='true';
