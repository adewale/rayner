export function lantern(L) {
  return class Marks extends L.Scene {
    async construct(){
      const x=i=>i*3-4.5;
      const label=(txt,y)=>new L.Text(txt,{fontSize:.45}).moveTo([0,y]);
      for(const [i,name] of ['Dusk','Night','Dawn','Day'].entries()){
        this.add(new L.Text(name,{fontSize:.42}).moveTo([x(i),0]),
          new L.Rectangle({width:2.5,height:1.3,stroke:L.BLUE}).moveTo([x(i),0]));
      }
      const ink=Array.from({length:4},(_,i)=>{
        const shape=new L.VMobject({stroke:L.GOLD,strokeWidth:.06});
        shape.startNewPath([-1.25,.65]);
        for (const [a,b] of [[1.25,.65],[1.25,-.65],[-1.25,-.65],[-1.25,.65]]){
          const [u,v]=shape.subpaths[0].slice(-2);
          shape.addLineTo([(u+a)/2+.08*Math.sin(a+i),(v+b)/2+.08*Math.cos(b+i)]);
          shape.addLineTo([a,b]);
        }
        return shape.shift([x(i),.93]);
      });
      await this.step('chain',{caption:'Miss the first mark. Every later box takes an exact step from the last. All four outlines miss by the same amount.'});
      this.state={offsets:[.93,.93,.93,.93]};
      const first=label('One missed start   /   three exact gaps',2.75);
      this.add(first,label('Blue marks     +     gold ink',-2.5));
      for(const box of ink) await this.play(new L.Create(box),{runTime:.5});
      await this.step('reset',{caption:'Keep the first mistake. Start each later stroke at its own blue mark. The outlines still wobble, but the later words fit.'});
      this.remove(first);
      this.add(label('One missed start   /   three fresh starts',2.75));
      this.state={offsets:[.93,0,0,0]};
      await this.play(...ink.slice(1).map(box=>box.animate.shift([0,-.93])),{runTime:1});
    }
  };
}

export function plain(){
  return `<!doctype html><style>
    body{font:16px/1.4 system-ui;color:#18334d;padding:8px}input[type=range]{width:95%}
    svg{display:block;width:100%}text{text-anchor:middle;font:18px system-ui;fill:#17344e}
  </style><b>Can one bad start move all four boxes?</b>
  <p><label>First box offset<input type="range" min="-40" max="40" value="34"></label></p>
  <label><input type="checkbox"> Restart each later stroke at its blue mark</label>
  <svg viewBox="0 0 404 150">
    ${['Dusk','Night','Dawn','Day'].map((name,i)=>`<g transform="translate(${52+i*100} 75)">
      <rect x="-45" y="-22" width="90" height="44" fill="none" stroke="#398bbc" stroke-dasharray="4 2"/>
      <text y="6">${name}</text>
      <path d="M-45 -22 Q-4 -18 45 -22 L44 22 Q0 19 -45 22 L-45 -22" stroke="#a05216" stroke-width="3" fill="none"/>
    </g>`).join('')}
  </svg><output aria-live="polite"></output>
  <script>
    const [offset,reset]=document.querySelectorAll('input');
    function draw(){
      let y=+offset.value;
      document.querySelectorAll('path').forEach((path,i)=>{
        if(i && reset.checked)y=0;
        path.setAttribute('transform','translate(0,'+y+')');
      });
      document.querySelector('output').value='First offset '+offset.value+' units. Last offset '+y+'. '+(reset.checked?'A fresh start contains the error.':'An exact gap preserves the error.');
    }
    offset.oninput=reset.oninput=draw;draw();
  </script>`;
}

export const review={
  claim:'A single misplaced start can shift every later outline even when every subsequent gap is exact.',
  lantern:'The same wobbly outlines return to the fixed marks. The isolated first error remains visible.',
  plain:'Offset and reset can be varied independently. The stylised stroke omits spring dynamics.',
  rayner:'A simulated hand and a complete chart test the layout. The caption now distinguishes correct gaps from correct locations.',
  lesson:'Treat layout and ink as separate observations. Compare both against independent marks after a controlled error.'
};
