// CPython 3.15.1, Unicode 17.0.0. Each entry is one character.
const examples=[['2',2,2],['²',2,null],['٣',3,3],['½',null,null]];

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const x=[-5.45,-2.2,1.45,5];
      const chip=(s,i,y,color)=>new L.Labeled(new L.Rectangle({width:2.65,height:1,stroke:color,cornerRadius:.2}),text(s,0,0,color)).moveTo([x[i],y]);
      await this.step('classify',{caption:'In Python both characters have a Unicode digit value of two. Both pass isdigit(). Will both reach the same integer?'});
      this.state={guard:'isdigit',accepted:['2','²']};
      this.add(...['Input','isdigit()','Parser sees','int()'].map((s,i)=>text(s,x[i],2.8,L.BLUE)));
      for(const [i,y] of [1,-1].entries()){
        this.add(text(examples[i][0],x[0],y,L.WHITE,.85));
        await this.play(new L.FadeIn(chip('True',1,y,L.TEAL)));
      }
      await this.step('decimal',{caption:'The parser needs a decimal digit here. Superscript two lacks that value, so CPython replaces it with a question mark and raises ValueError.'});
      this.state={...this.state,rewritten:['2','?'],outcomes:[2,'ValueError']};
      for(const [i,y] of [1,-1].entries()){
        const color=i?L.GOLD:L.TEAL;
        await this.play(new L.FadeIn(chip(i?'?':'2',2,y,color)),new L.FadeIn(new L.Arrow([-.8,y],[.04,y],{stroke:color})));
        await this.play(new L.FadeIn(chip(i?'ValueError':'2',3,y,color)),new L.FadeIn(new L.Arrow([2.86,y],[3.60,y],{stroke:color})));
      }
      this.add(text('isdecimal() rejects the lower row.',0,-2.8,L.GOLD));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  article{display:grid;grid-template-columns:1fr 1fr;gap:.5em;margin:1rem 0}section{border:1px solid #b2cbd0;border-radius:8px;padding:.5em;text-align:center}strong{display:block;font-size:2rem}p{margin:.6em 0}b{display:block;padding:.4em;background:#c0ecdf}b.bad{background:#ffddbf}</style>
  <h2>Which digit guard protects int()?</h2>
  <p>Single-character cases from CPython 3.15.1. Compare the Unicode digit and decimal fields.</p>
  <select aria-label="Guard"><option>isdigit</option><option>isdecimal</option></select>
  <select aria-label="Compare with ASCII two"><option>² superscript</option><option>٣ Arabic-Indic</option><option>½ fraction</option></select>
  <article></article><output aria-live="polite"></output>
  <script>
  const rows=${JSON.stringify(examples)},[guard,pick]=document.querySelectorAll('select');
  function draw(){
    const sample=rows[pick.selectedIndex+1];
    document.querySelector('article').innerHTML=[rows[0],sample].map(([c,d,n])=>{
      const pass=(guard.selectedIndex?n:d)!==null;
      return '<section><strong>'+c+'</strong><p>Digit '+(d??'—')+'<br>Decimal '+(n??'—')+'</p><b class="'+(pass&&n===null?'bad':'')+'">'+(pass?'Pass → '+(n??'ValueError'):'Skip int()')+'</b><p>Direct call<br>'+(n??'? → ValueError')+'</p></section>';
    }).join('');
    document.querySelector('output').textContent=sample[2]!==null?'A decimal digit maps to ASCII '+sample[2]+'.':'No decimal value. The parser sees a question mark.';
  }
  guard.onchange=pick.onchange=draw;draw();
  </script>`;
}

export const review = {
  claim: 'Superscript two passes isdigit() but lacks the decimal value that int() needs.',
  lantern: 'Parallel paths pinpoint the rewrite where the characters diverge. They cover single digits only.',
  plain: 'The two selectors distinguish a skipped call from a parse failure and include a non-ASCII success.',
  rayner: 'The ending now tries isdecimal() against the minus sign as well as superscript two.',
  lesson: 'Test both what passes a guard and what an independent call would do.',
};
