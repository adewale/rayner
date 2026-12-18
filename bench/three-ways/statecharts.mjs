export function lantern(L) {
  return class Milk extends L.Scene {
    async construct() {
      const label=(text,x,y,color=L.WHITE)=>new L.Text(text,{fontSize:.45,color}).moveTo([x,y]);
      this.add(new L.Rectangle({width:9,height:4.6,stroke:L.BLUE}).moveTo([-2,0]),
        label('ON',-2,1.75,L.BLUE),new L.Line([-2,-2.3],[-2,1.2],{stroke:L.GREY}),
        label('grinding',-4.25,.55),label('frothing',.25,.55),label('still',.25,-1.2),
        new L.Arrow([2.5,0],[4.1,0],{stroke:L.GOLD}),label('OFF',5.35,0));
      const ring=(x,y)=>new L.Rectangle({width:3.1,height:.95,stroke:L.TEAL,cornerRadius:.23}).moveTo([x,y]);
      const brew=ring(-4.25,.55), milk=ring(.25,.55);
      await this.step('stop',{caption:'Start with grinding and frothing active together. STOP belongs to the frother, so the grinder keeps running.'});
      const stop=label('STOP',-2,3.1);
      this.add(brew,milk,stop);
      await this.wait(.7);
      this.state={event:'STOP',active:['grinding','still']};
      await this.play(milk.animate.shift([0,-1.75]),{runTime:1});
      await this.step('power',{caption:'From the same starting pair, POWER_OFF exits the enclosing ON state. Neither region remains active, even the still state.'});
      this.remove(stop);
      await this.play(milk.animate.shift([0,1.75]),{runTime:.6});
      const off=new L.Circle({radius:.88,stroke:L.GOLD}).moveTo([5.35,0]);
      this.state={event:'POWER_OFF',active:['off']};
      await this.play(new L.FadeOut(brew),new L.FadeOut(milk),new L.Create(off),new L.FadeIn(label('POWER_OFF',3.3,-3,L.GOLD)));
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.5 system-ui;padding:8px;color:#233145}fieldset{display:flex;border:2px solid #4076a5}
    div{flex:1;text-align:center}div+div{border-left:1px dashed #4076a5}
    span{display:block;padding:.35em;color:#63717a}.active{background:#116658;color:white;font-weight:bold}
    button{padding:.6em;margin:5px 2px}output{display:block}
  </style>
  <b>Does stopping the milk stop the grinder?</b>
  <fieldset><legend>ON</legend><div>Beans<span>grinding</span></div><div>Milk<span>frothing</span><span>still</span></div></fieldset>
  <span>OFF</span>
  <button>STOP</button><button>POWER_OFF</button><button>Restore pair</button>
  <output aria-live="polite"></output>
  <script>
    const buttons=document.querySelectorAll('button');
    function show(active,reason){
      document.querySelectorAll('span').forEach(s=>s.classList.toggle('active',active.includes(s.textContent)));
      buttons[0].disabled=!active.includes('frothing');buttons[1].disabled=active.includes('OFF');
      document.querySelector('output').value=reason;
    }
    buttons[0].onclick=()=>show(['grinding','still'],'STOP changes milk alone. Restore the pair to try the shared exit.');
    buttons[1].onclick=()=>show(['OFF'],'POWER_OFF leaves ON. Both regions become inactive.');
    buttons[2].onclick=()=>show(['grinding','frothing'],'Both regions are active. Try STOP first.');
    buttons[2].click();
  </script>`;
}

export const review = {
  claim:'A local stop changes one active state. A parent exit retires both regions.',
  lantern:'Moving one highlight preserves the grinder. A second trial shows both highlights disappearing together.',
  plain:'Restoring the initial pair makes the two events comparable. Only the relevant slice of the machine is drawn.',
  rayner:'A full live chart supports more paths. The caption distinguishes inactive milk from an active still state.',
  lesson:'Give each event comparison a common replay point and expose the full set of active states.'
};
