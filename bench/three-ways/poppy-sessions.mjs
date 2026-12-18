export function lantern(L){
  return class extends L.Scene {
    async construct(){
      const t=(s,x,y,color=L.WHITE)=>new L.Text(s,{fontSize:.55,color}).moveTo([x,y]);
      const mark=new L.Dot({radius:.21,color:L.GOLD}).moveTo([-6,1.2]);
      const result=(age)=>{
        const replies=[true,false].map(memory=>age>60?'400 · too old':memory?'400 · seen ID':'200 · accepted');
        this.state={age,replies};
        return new L.Group(t(age+' s',-6+age/10,2.15,L.GOLD),...replies.map((s,i)=>t(s,3,-.9-i*1.6,s.startsWith('200')?L.GREEN:L.RED)));
      };
      await this.step('early',{caption:'The original exchange succeeded. Ten seconds later the copy is fresh. Only the shop that stored the request ID (jti) detects a repeat.'});
      this.add(t('Age of the same signed request',0,3.45),
        new L.Line([-6,1.2],[0,1.2],{stroke:L.GREEN,strokeWidth:.12}),
        new L.Line([0,1.2],[6,1.2],{stroke:L.RED,strokeWidth:.12}),
        new L.Line([0,.92],[0,1.48]),t('60 s limit',0,.38),
        t('Stores IDs',-3.6,-.9),t('No memory',-3.6,-2.5),mark);
      const early=result(10);
      await this.play(mark.animate.shift([1,0]), {runTime: 1});
      await this.play(new L.FadeIn(early));
      await this.step('late',{caption:'Try the same copy at two minutes. Both shops reject its signing time before checking memory. The delegation is still valid.'});
      await this.play(new L.FadeOut(early),mark.animate.shift([11,0]), {runTime: 1});
      await this.play(new L.FadeIn(result(120)));
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;background:white;color:#22354a;margin:5%}
  input[type=range]{display:block;box-sizing:border-box;width:100%;margin:1em 0;appearance:none;height:.8em;background:linear-gradient(to right,#80d7b4 50%,#f2b9a2 50%)}
  p{display:flex;justify-content:space-between}output{display:block;background:#eaf0f6;padding:1em;margin:1em 0}
  </style><b>Replay a successful exchange</b>
  <p><span>Signed</span><span>60 s limit</span><span>120 s</span></p>
  <input type=range aria-label="Seconds since signing" min=0 max=120 value=10>
  <label><input type=checkbox checked>Shop stores request IDs</label>
  <output aria-live=polite></output>
  The signature and delegation stay valid. Try a copy at 60 seconds and again at 61.
  <script>
  const age=document.querySelector('input'), memory=document.querySelector('input[type=checkbox]');
  function test(){
    document.querySelector('output').textContent=age.value+' s · '+(age.value>60?'400 · Signing time outside the window. Memory check skipped.':
      memory.checked?'400 · Fresh enough, but this request ID has already been seen.':'200 · Fresh enough. No check for a repeated ID.');
  }
  age.oninput=memory.onchange=test;test()</script>`;
}
export const review={
  claim:'When does the shop’s optional memory affect replay?',
  lantern:'One moving timestamp governs two shops. The animation samples two ages.',
  plain:'The slider tests the exact boundary at 60 seconds. Comparing policies requires a second action.',
  rayner:'The late-copy caption recalls both ten-second outcomes before explaining why the signing time fails first.',
  lesson:'Keep age and memory independent so a time rejection cannot masquerade as replay detection.'
};
