export function lantern(L){
  return class extends L.Scene{
    async construct(){
      const t=(s,x,y,c=L.WHITE)=>new L.Text(s,{fontSize:.55,color:c}).moveTo([x,y]);
      const tooth=(x,y)=>new L.Rectangle({width:.36,height:.65,fill:L.GOLD,stroke:'none'}).moveTo([x,y-.3]);
      const key=(y,both)=>new L.Group(
        new L.Circle({radius:.56,strokeWidth:.18,stroke:L.GOLD}).moveTo([-1.5,y]),
        new L.Line([-.95,y],[2,y],{strokeWidth:.23,stroke:L.GOLD}),tooth(.7,y),...(both?[tooth(1.7,y)]:[]));
      await this.step('approve',{caption:'You approve read and write during a second sign-in. The agent still holds its old read-only key. It can read the order but cannot exchange the jacket.'});
      this.state={approved:['read','write'],held:['read'],tag:'pat_8Hk2'};
      const permission=t('Read only',0,-3.15,L.BLUE),old=key(-1.6,false),tag=t('pat_8Hk2',4.3,-1.6);
      this.add(t('Shop',-4.7,1.6),t('Agent',-4.7,-1.6),old,tag,
        t('Approved',4.3,1.6),t('One tooth per permission',0,3.35),
        permission);
      const fresh=key(1.6,true);
      await this.play(new L.FadeIn(fresh));
      await this.step('collect',{caption:'The agent redeems its code. Delivery replaces the key and refresh tag together. Only now can the agent change the order.'});
      this.state={approved:['read','write'],held:['read','write'],tag:'pat_3Fz9'};
      await this.play(new L.FadeOut(old),new L.FadeOut(tag),new L.FadeOut(permission));
      await this.play(fresh.animate.shift([0,-3.2]), {runTime: 1});
      await this.play(new L.FadeIn(t('pat_3Fz9',4.3,-1.6)),new L.FadeIn(t('Read and write',0,-3.15,L.GREEN)));
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;background:white;color:#1c3145;margin:5%}
  main{display:grid;grid-template-columns:2fr 1fr 1fr;gap:.4em;margin:1em 0;align-items:center}
  span{background:#eee;padding:.45em;text-align:center}span.yes{background:#ccf7e7;color:#005944}
  button{font:inherit;padding:.4em .5em;margin:.2em}output{display:block;padding:.8em 0}
  </style><b>Second sign-in · Ask for read and write</b>
  <main><b>Scopes</b><b>Read</b><b>Write</b>New approval<span></span><span></span>Key held<span></span><span></span></main>
  <button>Approve both</button><button>Redeem code</button><button>Reset</button>
  <output aria-live=polite></output>
  <script>
  const [approve,redeem,reset]=document.querySelectorAll('button');
  function show(stage){
    const held=stage===2;
    document.querySelectorAll('span').forEach((e,i)=>{
      const yes=i<2?stage>0:i===2||held;
      e.className=yes?'yes':'';e.textContent=yes?'Yes':'—';
    });
    approve.disabled=stage!==0;redeem.disabled=stage!==1;
    document.querySelector('output').textContent=held?'pat_3Fz9 · Read and exchange both work. The previous tag is retired.':
      'pat_8Hk2 · Read still works. '+(stage?'Both approved. Exchange must wait for token delivery.':'Exchange needs orders:write.');
  }
  approve.onclick=()=>show(1);redeem.onclick=()=>show(2);reset.onclick=()=>show(0);show(0)</script>`;
}
export const review={
  claim:'Can the agent exchange the jacket as soon as you approve write access?',
  lantern:'The two-tooth key moves to the agent only at delivery. The route assumes Direct Sign-In.',
  plain:'Separate approval and redemption controls expose the intermediate state. The table omits the browser exchange.',
  rayner:'The replacement caption now tracks read access across both stages and locates the first possible exchange.',
  lesson:'Compare approved scopes with held scopes before and after token delivery.'
};
