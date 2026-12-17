// Sample the nested scene inside the sink, before Animation.finish() runs.
async function positions(L, nudge) {
  class Increment extends L.Animation {
    interpolate(alpha) { if (alpha > 0) this.mobject.shift([.3, 0]); }
  }
  class Probe extends L.Scene {
    async construct() {
      this.dot = new L.Dot().moveTo([-4.5, 0]);
      await this.play(new L.FadeIn(this.dot), { runTime: .5 });
      await this.play(nudge ? new Increment(this.dot) : this.dot.animate.moveTo([4.5, 0]), { runTime: 1 });
    }
  }
  const observed = [];
  const sink = { async frame(s) {
    if (s.frameCount === 30) observed.push(+s.dot.center()[0].toFixed(3));
  }};
  await new Probe(sink, { fps: 30 }).run();
  await L.renderAt(Probe, 1, sink, { fps: 30 });
  if (observed.length !== 2) throw new Error("Probe missed the target frame");
  return observed;
}

export function lantern(L) {
  return class Seek extends L.Scene {
    async construct() {
      const label = (s,x,y,color=L.WHITE) => new L.Text(s,{fontSize:.42,color}).moveTo([x,y]);
      this.add(label('30 fps    /    15 fade frames + 15 move frames',0,3.15));
      const dots = [1.2,-1.25].map((y,i)=>{
        const color = i ? L.GOLD : L.TEAL;
        this.add(label(i?'Fresh still':'Playback',-5.78,y,color),new L.Line([-4.5,y],[4.5,y],{stroke:L.GREY}));
        for (let j=0;j<=30;j++) this.add(new L.Line([.3*j-4.5,y-.11],[.3*j-4.5,y+.11],{stroke:L.GREY}));
        return new L.Dot({radius:.19,color}).moveTo([-4.5,y]);
      });
      this.add(...dots);
      await this.step('blend', { caption: 'One second into this Lantern scene, the move is halfway through. Playback and a direct seek both blend the endpoints at that time.' });
      const blend = await positions(L,false);
      this.state = { frame:30, blend };
      const rule = label('Elapsed time    /    both halfway',0,-3.08);
      this.add(rule);
      await this.play(...dots.map((dot,i)=>dot.animate.shift([blend[i]+4.5,0])), {runTime: 1});
      await this.step('nudge', { caption: 'Now add one tick per computed move frame. Playback reaches the same midpoint. The fresh still computes only the target tick.' });
      const nudge = await positions(L,true);
      this.state = { frame:30, blend, nudge };
      this.remove(rule);
      this.add(label('One tick per update    /    ' + nudge.map(x=>Math.round((x+4.5)/.3)).join(' vs '),0,-3.08));
      await this.play(dots[1].animate.moveTo([nudge[1],-1.25]), new L.Create(new L.Arrow([nudge[0],-.5],[nudge[1],-.5],{stroke:L.GOLD})));
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.5 system-ui;color:#202f46;padding:8px}input{width:100%}
    .rail{margin:12px 8px 20px;height:5px;background:#bfcbd9;position:relative}
    .rail::before,.rail::after{content:'';position:absolute;border-radius:100%;top:50%;transform:translate(-50%,-50%)}
    .rail::before{left:var(--play);background:#086760;width:12px;height:12px}
    .rail::after{left:var(--seek);border:3px solid #ca5530;width:17px;height:17px}
  </style>
  <b>When does the still fall behind?</b>
  <p>At 30 fps the first 15 frames fade in. Scrub the next 30 frames of motion.</p>
  <label>Frame <output></output><input type="range" min="15" max="45" value="30"></label>
  <p>● Playback &nbsp; <span style="color:#a33815">◯ Fresh still</span></p>
  Elapsed fraction<div class="rail"></div>
  One tick per computed move frame<div class="rail"></div>
  <output aria-live="polite"></output>
  <script>
    const input=document.querySelector('input'), rails=document.querySelectorAll('.rail'), notes=document.querySelectorAll('output');
    function update(){
      const n=+input.value-15;
      notes[0].value=input.value;
      rails.forEach((r,i)=>{
        const measure=ticks=>{const t=(ticks.at(-1)||0)/30;return i ? ticks.length/30 : t**3*(t*(6*t-15)+10)};
        const frames=Array.from({length:n},(_,k)=>k+1);
        r.style.setProperty('--play',measure(frames)*100+'%');
        r.style.setProperty('--seek',measure(frames.slice(-1))*100+'%');
      });
      notes[1].value='Playback adds '+n+' ticks. A fresh still adds '+Math.min(1,n)+'. '+(n>1?'The gap is '+(n-1)+' of 30 ticks.':'They still agree.');
    }
    input.oninput=update;update();
  </script>`;
}

export const review = {
  claim: 'A seek can skip the intermediate samples a frame counter needs.',
  lantern: 'Two nested runs sample actual Lantern playback and renderAt. The midpoint alone cannot establish agreement elsewhere.',
  plain: 'Scrubbing exposes the first mismatch at frame 17 using a simulated clock and a smoothstep blend.',
  rayner: 'The full timeline checks every still. The caption now identifies the one missing nudge at the first mismatch.',
  lesson: 'Compare the same instant under two histories. Keep measured playback distinct from an illustrative model.'
};
