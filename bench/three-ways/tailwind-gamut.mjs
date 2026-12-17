// Tailwind 4.3.3 shade 500. sRGB limits at the original OKLCH lightness and hue.
const swatches=[
  {name:'lime',C:.233,edge:.209383834,color:'#9bd31a'},
  {name:'cyan',C:.143,edge:.126453827,color:'#19c4df'}
];

export function lantern(L) {
  return class Chroma extends L.Scene {
    async construct() {
      const label=(s,x,y,color=L.WHITE)=>new L.Text(s,{color,fontSize:.43}).moveTo([x,y]);
      const bars = relative => swatches.map(({name,C,edge,color},i)=>{
        const scale=relative ? 9/edge : 45, y=1.45-i*2.8;
        const base=scale*edge, extra=(C-edge)*scale;
        return new L.Group(
          new L.Rectangle({width:base,height:.65,stroke:'none',fill:color}).moveTo([-5.5+base/2,y]),
          new L.Rectangle({width:extra,height:.65,stroke:'none',fill:L.GOLD}).moveTo([-5.5+base+extra/2,y]),
          new L.Line([-5.5+base,y-.53],[-5.5+base,y+.53]),
          label(name+'-500',-4.45,y+.92),
          label(relative ? (100*C/edge).toFixed(1)+'%' : '+'+(C-edge).toFixed(3),3,y+.92,L.GOLD)
        );
      });
      await this.step('raw',{caption:'Gold measures excess chroma past each white sRGB limit. Lime asks for more extra chroma than cyan.'});
      const raw=bars(false);
      this.state={excess:swatches.map(s=>s.C-s.edge)};
      const units=label('Excess chroma',0,-3);
      this.add(units);
      await this.play(...raw.map(b=>new L.FadeIn(b)));
      await this.step('relative',{caption:'Scale each bar until its limit reaches 100%. Cyan’s smaller excess now takes a larger share of its shorter allowance.'});
      this.state={share:swatches.map(s=>s.C/s.edge)};
      this.remove(units);
      this.add(label('Requested chroma as a share of the limit',0,-3));
      const share=bars(true);
      await this.play(...raw.map((b,i)=>new L.Transform(b,share[i])),{runTime:1.3});
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.45 system-ui;color:#153541;padding:8px}button{padding:8px}
    div{height:22px;background:#f2ac55;margin:5px 0 16px}
    i{display:block;height:100%;border-right:3px solid #213f54}
  </style><b>Which Tailwind 500 shade exceeds sRGB most?</b>
  <p>Dark tick = limit at this hue and lightness. Orange = excess.</p>
  <button>Chroma</button> <button>Share of limit</button>
  <section></section><output aria-live="polite"></output>
  <p>Colours label the bars. These are modelled limits, independent of your screen.</p>
  <script>
    const data=${JSON.stringify(swatches)};
    function plot(relative){
      const section=document.querySelector('section');section.replaceChildren();
      for(const {name,C,edge,color} of data){
        const label=document.createElement('p'), bar=document.createElement('div'), inside=document.createElement('i');
        label.textContent=name+'  '+(relative?(C/edge*100).toFixed(1)+'% of limit':C+' − '+edge.toFixed(3)+' ≈ '+(C-edge).toFixed(3));
        bar.style.width=100*C/(relative?1.2*edge:.25)+'%';
        inside.style.width=100*edge/C+'%';inside.style.background=color;
        bar.append(inside);section.append(label,bar);
      }
      document.querySelector('output').value=relative?'Cyan leads because its limit is smaller. Both colours still exceed their limits.':'Lime leads by raw excess. Divide by each limit to compare shares.';
    }
    document.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>plot(i));plot(0);
  </script>`;
}

export const review = {
  claim:'Lime-500 overshoots sRGB by more chroma. Cyan-500 overshoots by a larger percentage.',
  lantern:'The two white limits align as the bars rescale. Colours act as labels, not calibrated samples.',
  plain:'The toggle exposes the denominator in two compact bars. It uses recorded limits for two shades only.',
  rayner:'The full radar adds shade and screen changes. Its caption now highlights the invariant set outside the ring.',
  lesson:'Normalize with full precision. Check both what changes rank and what remains outside the boundary.'
};
