// Both sums lie in [1/4,1/2). One gap = 2^-54. Count quarter gaps
// as integers so that adding the two stored operands remains exact.
function tie(tenths) {
  const b=tenths/10, expected=(1+tenths)/10, sum=.1+b;
  const quarters=BigInt(.1*2**56)+BigInt(b*2**56);
  const low=quarters/4n, offset=Number(quarters%4n)/4;
  return {b,expected,sum,offset,even:Number(low%2n),target:expected*2**54-Number(low)};
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const cases=[tie(2),tie(3)];
      const x=t=>-3+6*t;
      const row=(v,y)=>{
        const mark=new L.Dot({color:L.GOLD,radius:.19}).moveTo([x(v.offset),y]);
        const ticks=[0,1].map(i=>new L.Group(new L.Line([x(i),y-.2],[x(i),y+.2],{stroke:L.BLUE}),
          text(i===v.even?'even':'odd',x(i),y-.65,L.BLUE)));
        this.add(text('0.1 + '+v.b,-5,y),new L.Line([-3,y],[3,y]),...ticks,
          new L.Circle({radius:.32,stroke:L.TEAL}).moveTo([x(v.target),y]),mark);
        return mark;
      };
      await this.step('ties',{caption:'Each row spans one gap between doubles. The exact sum of the stored inputs lands halfway. Which ring will the rounded sum hit?'});
      this.state={cases,rounded:false};
      this.add(text('Ring = stored target     •     Dot = sum',0,3.4),text('0.3',-3,2.4,L.TEAL),text('0.4',3,-.6,L.TEAL));
      const dots=[row(cases[0],1.55),row(cases[1],-1.45)];
      await this.play(...dots.map(d=>new L.Indicate(d)));
      await this.step('even',{caption:'Ties go to the tick whose last bit is zero. Both sums round up, but only the second lands on the stored target.'});
      this.state={cases,rounded:true};
      await this.play(...dots.map((d,i)=>d.animate.shift([6*(cases[i].even-cases[i].offset),0])), {runTime: 1});
      await this.play(...cases.map((v,i)=>new L.FadeIn(text(v.sum===v.expected?'true':'false',5,1.55-3*i,v.sum===v.expected?L.TEAL:L.GOLD))));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  article{margin:1.4rem 0}div{border-top:3px solid #385e74;position:relative;margin:1.5rem 1rem .6rem}i,b{position:absolute;top:0;border-radius:50%;transform:translate(-50%,-55%)}i{height:23px;width:23px;border:3px solid #047668}b{height:16px;width:16px;background:#c06512}footer{display:flex;justify-content:space-between}</style>
  <h2>Which tie passes the equality test?</h2>
  <p>The green ring marks the stored right side. The orange dot starts at the exact sum of the stored numbers.</p>
  <label><input type="checkbox"> Round both sums to the even tick</label>
  <section></section>
  <script>
  const tie=${tie.toString()}, check=document.querySelector('input');
  function draw(){
    document.querySelector('section').innerHTML=[2,3].map(tie).map(v=>
      '<article>0.1 + '+v.b+' == '+v.expected+' &nbsp; '+(check.checked?(v.sum===v.expected)+' (sum '+v.sum+')':'?')+
      '<div><i style="left:'+100*v.target+'%"></i><b style="left:'+100*(check.checked?v.even:v.offset)+'%"></b></div><footer><span>Odd</span><span>Even</span></footer></article>').join('');
  }
  check.onchange=draw;draw();
  </script>
  <p>Each line spans one gap between doubles. The even endpoint has a final binary digit of zero.</p>`;
}

export const review = {
  claim: 'Both sums tie and round upward, yet only 0.1 + 0.3 lands on the stored target.',
  lantern: 'Two moving dots show the common tie direction. The magnification hides the size of a gap.',
  plain: 'One switch rounds both exact sums and exposes each JavaScript result.',
  rayner: 'The fraction view supplies the missing scale. Its opening now asks readers to track the two sides of equality separately.',
  lesson: 'Compare two ties before attributing failure to a tie alone.',
};
