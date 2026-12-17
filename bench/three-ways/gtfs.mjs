const trips=[['AB1','AB2','STBA','CITY1','CITY2','BFC1','BFC2'],['AAMV1','AAMV2','AAMV3','AAMV4']];

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const cells=trips.map((group,j)=>group.map((id,i)=>new L.Labeled(
        new L.Rectangle({width:1.68,height:.9,cornerRadius:.12,stroke:j?L.BLUE:L.GOLD}),
        text(id,0,0,L.WHITE,.38)).moveTo([-5.55+1.85*i,1-j*2.35])));
      await this.step('weekly',{caption:'On Monday 4 June 2007 the weekly rule schedules FULLW. WE runs only at weekends. Look for AB1, the 8:00 departure from Beatty Airport.'});
      this.state={exception:false,running:trips[0]};
      const count=text('7 trips scheduled',0,-2.8,L.TEAL);
      this.add(text('Monday 4 June 2007',0,3.25),text('FULLW    /    every day',0,2,L.GOLD),text('WE    /    weekends only',0,-.35,L.BLUE),...cells.flat(),count);
      await this.play(...cells[0].map(c=>c.shape.animate.setFill('#165f59')), {runTime: 1});
      await this.step('exception',{caption:'Apply the sample feed’s exception. Its key is FULLW, so all seven trips turn off together. AB1 remains in trips.txt.'});
      this.state={exception:'FULLW,20070604,2',running:[]};
      await this.play(new L.FadeOut(count),...cells[0].map(c=>c.shape.animate.setFill('none',0)), {runTime: 1});
      await this.play(new L.Create(new L.Line([-6.45,.43],[6.45,.43],{stroke:L.RED,strokeWidth:.08})),
        new L.FadeIn(text('FULLW,20070604,2    /    0 trips run',0,-2.8,L.GOLD)));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  section{margin:1em 0}span{display:inline-block;color:#4b5660;margin:2px;padding:.4em;border:1px dashed;border-radius:.3em}span.on{background:#116559;color:white;border-style:solid}span.removed{text-decoration:line-through;color:#962726;border-style:solid}</style>
  <h2>Where did the 8:00 bus go?</h2>
  <p>Sample feed, June 2007. AB1 leaves Beatty Airport at 8:00 on days FULLW runs.</p>
  <select aria-label="Date"><option value="4">Mon 4 June</option><option value="5">Tue 5 June</option><option value="9">Sat 9 June</option></select>
  <label><input type="checkbox" checked> Apply FULLW,20070604,2</label>
  <section></section><output aria-live="polite"></output>
  <p>Solid green trips run. Dashed trips fall outside the weekly pattern. The exception strikes out a scheduled service for one date.</p>
  <script>
  const trips=${JSON.stringify(trips)}, date=document.querySelector('select'), check=document.querySelector('input');
  function draw(){
    const removed=date.value==='4'&&check.checked;
    const state=[removed?'removed':'on',date.value==='9'?'on':'off'];
    document.querySelector('section').innerHTML=trips.map((set,i)=>'<p>'+(i?'WE · weekends':'FULLW · daily')+'</p>'+set.map(id=>'<span class="'+state[i]+'">'+id+'</span>').join('')).join('');
    const running=trips.filter((set,i)=>state[i]==='on').flat();
    document.querySelector('output').textContent=running.length+' trips run. '+(running.includes('AB1')?'AB1 leaves at 8:00.':'No AB1 departure.');
  }
  date.onchange=check.onchange=draw;draw();
  </script>`;
}

export const review = {
  claim: 'The single Monday exception removes all seven FULLW trips, including AB1.',
  lantern: 'Trip boxes lose service together but keep their identities. Only Monday is staged.',
  plain: 'Changing the date shows the exception has no effect on Tuesday or Saturday.',
  rayner: 'The weekly grid caption now gives the weight of each service row before counting trips.',
  lesson: 'Require a distinction between a scheduled service removed by date and an unscheduled one.',
};
