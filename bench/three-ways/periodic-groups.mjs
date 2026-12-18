const rows = [
  'Na Mg Al Si P S Cl Ar',
  'K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr'
];

export function lantern(L) {
  return class Align extends L.Scene {
    async construct() {
      const x = i => (i - 8.5) * .715;
      const label = (s,y) => new L.Text(s,{fontSize:.46}).moveTo([0,y]);
      const run = new L.Group();
      for (const [r,row] of rows.entries()) {
        const names = row.split(' ');
        names.forEach((s,i)=>{
          const hot = s==='Cl'||s==='Br';
          const color = hot ? L.GOLD : i<2 ? L.BLUE : i<names.length-6 ? L.GREY : L.TEAL;
          const tile = new L.Labeled(new L.Square({side:.66,stroke:color}),new L.Text(s,{fontSize:.36,color})).moveTo([x(i),1-r*2]);
          if (!r && i>=2) run.add(tile); else this.add(tile);
        });
      }
      await this.step('pack',{caption:'Read each row in atomic number order. Chlorine is seventh and bromine seventeenth. Both are fifth in the final run of six.'});
      this.state={chlorine:7,bromine:17};
      this.add(label('Period 3   /   2 + 6',2.7),label('Period 4   /   2 + 10 + 6',-2.7));
      await this.play(new L.FadeIn(run));
      await this.step('align',{caption:'Line up the final runs. Period 3 skips the middle ten columns. The gap keeps chlorine and bromine together in group 17.'});
      this.state={chlorine:17,bromine:17};
      await this.play(run.animate.shift([x(10)-x(0),0]),{runTime:1.4});
      await this.play(new L.Create(new L.Line([x(16),.6],[x(16),-.6],{stroke:L.GOLD})));
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.45 system-ui;padding:5px;color:#143944}section{display:grid;grid-template-columns:repeat(18,1fr);gap:1px;margin:10px 0}
    span{font:600 clamp(10px,3.35vw,19px)/2.4 system-ui;text-align:center;background:#b8e6d9}
    span:first-child,span:nth-child(2){background:#c3d6ee}span.middle{background:#e5e7eb}span.hot{background:#ffbf54}
    input{width:96%}output{display:block}
  </style><b>Where do the ten empty places go?</b>
  <p>Period 3 has 2 + 6 elements.</p><section></section>
  <section></section><p>Period 4 adds ten in the middle.</p>
  <label>Insert gaps after magnesium<input type="range" min="0" max="10" value="0"></label><output></output>
  <script>
    const rows=${JSON.stringify(rows)}, input=document.querySelector('input');
    document.querySelectorAll('section').forEach((line,i)=>rows[i].split(' ').forEach((s,j)=>{
      const cell=document.createElement('span');cell.textContent=s;
      cell.className=['Cl','Br'].includes(s)?'hot':i&&j>=2&&j<12?'middle':'';
      line.append(cell);
    }));
    input.oninput=()=>{
      const n=+input.value;
      document.querySelector('section').children[2].style.gridColumnStart=3+n;
      document.querySelector('output').value='Cl at '+(7+n)+', Br at 17. '+(n===10?'Both are fifth in the final run of six, aligned in group 17.':'Slide the six together until Cl sits above Br.');
    };input.oninput();
  </script>`;
}

export const review = {
  claim:'A ten-column gap aligns the six-element endings of periods 3 and 4.',
  lantern:'The final six travel as one group while the first pair stays put. Two rows isolate one gap.',
  plain:'Dragging the gap makes offset and column number explicit. Intermediate positions are trial layouts.',
  rayner:'The full table includes detached rows and helium. Counting back six gives readers a specific check on the first gap.',
  lesson:'Let authors move an intact group and preserve its internal order. Check the chosen neighbours after the move.'
};
