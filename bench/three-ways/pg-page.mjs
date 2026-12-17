function tuple(integer,chars) {
  const text=chars?chars+1:0, end=24+integer+text, stored=Math.ceil(end/8)*8;
  return {integer,text,end,stored,pad:stored-end,rows:Math.floor(8168/(stored+4))};
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const scale=.35;
      const pair=(chars,y)=>{
        const parts=[];
        for(const [i,t] of [tuple(4,chars),tuple(8,chars)].entries()){
          const h=y-i*1.18;
          parts.push(text('int'+t.integer,-5.8,h),text(t.rows+' rows',5.55,h,L.WHITE,.43));
          for(let b=24;b<t.stored;b++){
            const fill=b<24+t.integer?L.BLUE:b<t.end?L.TEAL:L.GOLD;
            const x=-4.25+(b-23.5)*scale-(b<32?.24:b<40?.12:0);
            parts.push(new L.Rectangle({width:.31,height:.75,stroke:'none',fill}).moveTo([x,h]));
          }
        }
        return new L.Group(...parts);
      };
      await this.step('padding',{caption:'After 24 header bytes, each group holds eight bytes. Four blue integer bytes and four gold pad bytes take the same space as eight integer bytes.'});
      this.state={bare:[tuple(4,0),tuple(8,0)]};
      this.add(text('Blue integer     Gold padding     Green short text',0,3.4),text('One integer',0,2.7,L.BLUE));
      await this.play(new L.FadeIn(pair(0,2)));
      await this.step('text',{caption:'Append twelve bytes of short text. The int4 tuple ends at 40. The int8 tuple crosses that boundary and rounds up to 48. Every row also needs a four-byte pointer.'});
      this.state={...this.state,withText:[tuple(4,11),tuple(8,11)]};
      this.add(text('Add 11 ASCII characters + length byte',0,-.15,L.TEAL));
      await this.play(new L.FadeIn(pair(11,-1)));
      this.add(text('8,168 bytes available on each 8 KiB page',0,-3.35));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  section{display:grid;grid-template-columns:repeat(24,1fr);gap:1px;max-width:36rem}i{height:2rem;background:#e3ebef}i:nth-child(8n){border-right:3px solid #172a42}i.int{background:#3688bd}i.txt{background:#2cb399}i.pad{background:#e3a72f}input{width:100%}</style>
  <h2>Does a narrower column buy more rows?</h2>
  <label>ASCII text after the integer <strong></strong><input type="range" min="0" max="15" value="0"></label>
  <p>After a 24-byte aligned header, each cell is one byte. Blue is integer data, green is short text including its length byte, and gold is padding. Black lines end eight-byte groups.</p>
  <article></article><output aria-live="polite"></output>
  <script>
  const tuple=${tuple.toString()}, input=document.querySelector('input');
  function draw(){
    const chars=Number(input.value), sizes=[tuple(4,chars),tuple(8,chars)];
    document.querySelector('strong').textContent=chars?chars+' characters':'no text column';
    document.querySelector('article').innerHTML=sizes.map(t=>'<p>int'+t.integer+' · '+t.end+' + '+t.pad+' pad + 4 pointer = '+(t.stored+4)+' B</p><section>'+Array.from({length:24},(_,b)=>'<i class="'+(b<t.integer?'int':b<t.end-24?'txt':b<t.stored-24?'pad':'')+'"></i>').join('')+'</section>').join('');
    document.querySelector('output').textContent='8,168 usable bytes ÷ row cost gives '+sizes[0].rows+' vs '+sizes[1].rows+' whole rows per page.';
  }
  input.oninput=draw;draw();
  </script>`;
}

export const review = {
  claim: 'An int4 saves no space alone, but adding eleven ASCII characters lets 28 more rows fit than with int8.',
  lantern: 'Two pairs expose the alignment boundary. Omitting the common header frees room for larger cells.',
  plain: 'The slider exposes a second tie at fifteen characters and counts the separate line pointer.',
  rayner: 'The complete page view preserves overhead. Its swap caption now directs attention to bytes 28 through 31.',
  lesson: 'Check each padding boundary and convert the allocation to an observable page capacity.',
};
