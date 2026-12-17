function units(s) {
  const bytes=[...new TextEncoder().encode(s)];
  return {bytes:bytes.map(b=>b.toString(16).toUpperCase()),points:[...s].map(c=>c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')),
    clusters:[...new Intl.Segmenter().segment(s)].map(g=>g.segment)};
}

export function lantern(L) {
  return class Accent extends L.Scene {
    async construct() {
      const text=(s,x,y,color=L.WHITE)=>new L.Text(s,{color,fontSize:.42}).moveTo([x,y]);
      this.add(text('Can café fit in five UTF-8 bytes?',0,3.3));
      const x=i=>i*1.48-3.5;
      this.add(new L.Line([x(4)+.74,2.8],[x(4)+.74,-2.8],{stroke:L.GOLD}));
      for (const [i,s] of ['café','cafe\u0301'].entries()){
        await this.step(i?'split':'single',{caption:i?'Separate the accent. The e takes one byte and the mark takes two. The word keeps four grapheme clusters but crosses the limit.':'The last character is U+00E9. Its two bytes just fill the field.'});
        const {bytes,points,clusters}=units(s);
        const row=new L.Group(), y=1.45-i*2.85;
        this.state[s===s.normalize('NFC')?'single':'split']={bytes,points,clusters:clusters.length};
        row.add(text(points.length+' points',-5.5,y+.5),text(bytes.length+' bytes',-5.5,y-.48));
        let offset=0;
        points.forEach((p,j)=>{
          const width=units([...s][j]).bytes.length;
          const mid=x(offset+(width-1)/2);
          row.add(new L.Rectangle({width:1.48*width-.12,height:.78,stroke:L.TEAL}).moveTo([mid,y+.5]),text(p,mid,y+.5));
          offset+=width;
        });
        bytes.forEach((b,j)=>row.add(text(b,x(j),y-.48,j>=5?L.GOLD:L.WHITE)));
        await this.play(new L.FadeIn(row));
      }
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.5 system-ui;color:#123c54;padding:8px}button{padding:8px}
    section{display:flex;margin:12px 0}div{flex:1;text-align:center;outline:1px solid white;background:#d7f0e5}
    small{display:block}code{display:flex}i{flex:1;background:#e1edf8;font:15px/2 monospace;border-right:1px solid white}
    .over{background:#ffcd99}
  </style><b>Five bytes for café</b>
  <p>Change the encoding of the last character. Which count stays the same?</p>
  <button>Single é</button> <button>e + accent</button>
  <section></section><output aria-live="polite"></output>
  <script>
    ${units}
    function show(s){
      const {bytes,points,clusters}=units(s);
      let i=0;
      const line=document.querySelector('section');line.replaceChildren();
      points.forEach((p,j)=>{
        const cell=document.createElement('div'),part=units([...s][j]).bytes;
        cell.style.flex=part.length;
        cell.innerHTML='<small>U+'+p+'</small><code>'+part.map(b=>'<i class="'+(i++>=5?'over':'')+'">'+b+'</i>').join('')+'</code>';
        line.append(cell);
      });
      document.querySelector('output').value=s+' · '+clusters.length+' graphemes · '+points.length+' code points · '+bytes.length+' bytes. '+(bytes.length>5?'The sixth byte completes the accent.':'Fits exactly.');
    }
    const [a,b]=document.querySelectorAll('button');a.onclick=()=>show('café');b.onclick=()=>show('cafe\u0301');a.click();
  </script>`;
}

export const review = {
  claim:'Two spellings of café keep four grapheme clusters while only one fits five bytes.',
  lantern:'Code-point boxes span their encoded bytes on a fixed scale. The limit stays in place for both rows.',
  plain:'TextEncoder and Intl.Segmenter count the live spelling. The toggle replaces the previous row.',
  rayner:'The multilingual tour covers more failure modes. The café caption now explains the extra byte with a concrete storage limit.',
  lesson:'Keep source spelling separate from display normalization and align related units on a shared scale.'
};
