// Fixed reports for the two labelled three-node examples in agentic-mermaid 0.5.1.
export function lantern(L){
  return class extends L.Scene{
    async construct(){
      const t=(s,x,y,color=L.WHITE)=>new L.Text(s,{fontSize:.57,color}).moveTo([x,y]);
      const draw=async(swapped)=>{
        const y=swapped?-1.7:1.7;
        const labels=new L.Group(t('yes',-.1,y+.75,L.GOLD),t('no',-.1,-y+.75));
        this.add(labels);
        const dot=new L.Dot({radius:.16,color:L.GOLD}).moveTo([-2.9,0]);
        this.add(dot);
        await this.play(dot.animate.moveTo([2.7,y]), {runTime: 1});
        const destination=swapped?'Database':'Reply';
        this.state={ok:true,warnings:[],hit:destination};
        const test=t('Hit reaches '+destination+(swapped?' · Fail':' · Pass'),0,-3.15,swapped?L.RED:L.GREEN);
        await this.play(new L.FadeIn(test));
        return [labels,dot,test];
      };
      await this.step('reversed',{caption:'The labelled diamond renders without warnings in agentic-mermaid 0.5.1. A cache hit should skip Database. Follow yes to see the defect.'});
      this.add(t('verify(flow)    ok · 0 warnings',0,3.45),
        new L.Polygon([[-6.8,0],[-4.85,1.45],[-2.9,0],[-4.85,-1.45]],{stroke:L.BLUE}),
        t('Cached?',-4.85,0),t('Reply',4.6,1.7),t('Database',4.6,-1.7),
        ...[1.7,-1.7].map(y=>new L.Arrow([-2.9,0],[2.7,y],{stroke:L.BLUE})));
      const previous=await draw(true);
      await this.step('repair',{caption:'Swap only the labels. The report stays the same, but the hit now reaches Reply. A miss needs its own test.'});
      await this.play(...previous.map(m=>new L.FadeOut(m)));
      await draw(false);
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;background:white;color:#1a2e44;margin:4%}
  svg{display:block;width:100%;margin:.4em auto;max-width:510px;font-size:19px}
  path{stroke:#a7b8cd;stroke-width:3;fill:none}path.active{stroke:#026c68;stroke-width:6}
  button,select{font:inherit;padding:.4em;margin:.3em 0}
  output{display:block;font-weight:bold}
  </style>agentic-mermaid 0.5.1 · Both saved diagrams passed with zero warnings.
  <svg viewBox="0 0 436 170" role=img aria-label="Decision with paths to Reply and Database">
  <polygon points="4,85 76,24 148,85 76,146" fill="#dceafb"/>
  <path d="M148 85L301 28"/><path d="M148 85L301 142"/>
  <text x="39" y="92">Cached?</text><text x="208" y="39"></text><text x="208" y="145"></text>
  <text x="310" y="35">Reply</text><text x="310" y="149">Database</text></svg>
  <button>Swap labels</button>
  <select aria-label="Test case"><option>Hit · yes</option><option>Miss · no</option></select>
  <output aria-live=polite></output>
  <script>
  let reversed=true;
  const q=s=>document.querySelector(s);
  function trace(){
    const edgeLabels=reversed?['no','yes']:['yes','no'];
    const expected=q('select').selectedIndex, actual=edgeLabels.indexOf(expected?'no':'yes');
    document.querySelectorAll('path').forEach((p,i)=>{
      p.classList.toggle('active',i===actual);
      document.querySelectorAll('text')[i+1].textContent=edgeLabels[i];
    });
    const names=['Reply','Database'];
    q('output').textContent=(actual===expected?'Pass':'Fail')+' · Expected '+names[expected]+', reached '+names[actual];
  }
  q('button').onclick=()=>{reversed=!reversed;trace()};
  q('select').onchange=trace;trace()</script>`;
}
export const review={
  claim:'Can a fully labelled cache decision still send a hit to the wrong place?',
  lantern:'Following the moving dot distinguishes the two yes paths while the saved report stays fixed.',
  plain:'The reader can test either branch independently. Reports cover two fixed diagrams only.',
  rayner:'The pinned reports accompany actual snapshots. The comparison now challenges the hit-only test with two paths to Reply.',
  lesson:'Separate renderability from correctness and include a case that passes an incomplete semantic test.'
};
