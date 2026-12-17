// A laboratory player for trusted, fixed-topology drawings. No library imports.
export function sample(story, tick) {
  const {narrative, model, representations} = story;
  const i = Math.ceil(tick / 1000), fraction = tick - 1000 * (i-1);
  const to = narrative[i], from = narrative[Math.max(i-1,0)];
  const at = fraction===1000 ? to.at : from.at + (to.at-from.at)*fraction/1000;
  const state = model(at);
  return {i, state, key: to.id+'~'+fraction, say:to.say, html:representations.map(draw=>draw(state)).join('')};
}
export function seek(story,key) {
  const [id, f] = key.split('~');
  const i = story.narrative.findIndex(s=>s.id===id);
  return i>0 && Number.isInteger(+f) && +f>0 && +f<=1000 ? (i-1)*1000 + Number(f):0;
}
function update(el, next) {
  if (!el.isEqualNode(next)) {
    if (el.nodeType===3) { el.data=next.data; return; }
    if(el.nodeName!==next.nodeName || el.childNodes.length!==next.childNodes.length)
      throw Error('This study needs constant drawing order');
    for (const {name,value} of next.attributes) if(el.getAttribute(name)!==value)el.setAttribute(name,value);
    next.childNodes.forEach((child,i)=>update(el.childNodes[i],child));
  }
}
export function perform(story) {
  const get = id=>document.getElementById(id);
  const slider=get('time'), next=get('next'), previous=get('previous'), pictures=get('pictures');
  const max=1000*(story.narrative.length-1);
  let tick, frame;
  slider.max=max;
  function show(t) {
    tick=t;
    const {html,say,key,i}=sample(story,t);
    if (!pictures.firstChild) pictures.innerHTML=html;
    else {
      const fresh=pictures.cloneNode(false);
      fresh.innerHTML=html;
      update(pictures,fresh);
    }
    if(get('words').textContent!==say)get('words').textContent=say;
    slider.value=t;
    slider.setAttribute('aria-valuetext', 'Part '+(i+1)+' of '+story.narrative.length+', '+(t%1000?t%1000/10:100)+'%');
    previous.disabled=t===0;
    next.disabled=t===max;
    history.replaceState(null,'','#'+key);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame=undefined;
    next.textContent='Next';
  }
  function go(t) {stop();show(t)}
  previous.onclick=()=>go(Math.max(0,(Math.ceil(tick/1000)-1)*1000));
  next.onclick=()=>{
    if(frame!==undefined)return stop();
    const end=(Math.floor(tick/1000)+1)*1000;
    const seconds=story.narrative[end/1000].seconds;
    if(!seconds||matchMedia('(prefers-reduced-motion: reduce)').matches)return go(end);
    const start=performance.now(), initial=tick;
    next.textContent='Pause';
    function animate(now) {
      const position=initial+Math.max(0,Math.round((now-start)/seconds));
      if(position>=end)return go(end);
      show(position);
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  };
  slider.oninput=()=>go(+slider.value);
  window.onhashchange=()=>go(seek(story,location.hash.slice(1)));
  window.onhashchange();
}
