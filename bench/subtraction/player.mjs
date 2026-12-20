// Authors supply prose and a drawing. Only a picture that moves needs a clock.
export function play(story) {
  const stops=[];
  story((title,text,draw,seconds=0)=>stops.push({title,text,draw,seconds}));
  const [back,next]=document.querySelectorAll('button');
  const url=new URL(location.href);
  let index=-1, frame;
  function visit(i){
    if(!stops[i])return;
    cancelAnimationFrame(frame);
    const {title,text,draw,seconds}=stops[i];
    const duration=index>=0 && i===index+1 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? seconds*1000 : 0;
    index=i;
    url.searchParams.set('step',i+1);
    history.replaceState(null,'',url);
    document.querySelector('h1').textContent=title;
    document.querySelector('p').textContent=text;
    document.querySelector('nav span').textContent=(i+1)+' / '+stops.length;
    back.disabled=i===0;
    next.textContent=i===stops.length-1?'Again ↺':'Next →';
    const start=performance.now();
    function paint(){
      const t=duration?Math.min(1,(performance.now()-start)/duration):1;
      document.querySelector('figure').innerHTML=draw(t);
      if(t<1)frame=requestAnimationFrame(paint);
    }
    paint();
  }
  back.onclick=()=>visit(index-1);
  next.onclick=()=>visit((index+1)%stops.length);
  window.onkeydown=e=>{
    if(!e.altKey&&!e.ctrlKey&&!e.metaKey){
      if(e.key==='ArrowLeft')visit(index-1);
      if(e.key==='ArrowRight')visit(index+1);
    }
  };
  const first=Number(url.searchParams.get('step'))-1;
  visit(stops[first]?first:0);
}
