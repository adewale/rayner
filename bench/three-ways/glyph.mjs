export function lantern(L) {
  return class Cells extends L.Scene {
    async construct() {
      const size = 1.5, x = -5.15;
      const label = (s, y) => new L.Text(s, { fontSize: .46 }).moveTo([0, y]);
      this.add(label('Seven letters at one size', 3.25));
      const draw = (letter, font, y, color) => {
        const run = new L.Text(letter.repeat(7), { font, fontSize: size, color });
        const width = run.run.width, cell = width / 7;
        const row = new L.Group(run.moveTo([x + width / 2, y]));
        for (let i = 0; i < 7; i++) {
          row.add(new L.Rectangle({ width: cell, height: 1.75, stroke: color, strokeWidth: .025 }).moveTo([x + cell * (i + .5), y]));
        }
        return { row, width };
      };
      const cells = ['i', 'm'].map((letter,i) => {
        const y = 1.48 - i*2.6;
        return { from: draw(letter, 'sans', y, L.BLUE), to: draw(letter, 'mono', y, L.GOLD) };
      });
      await this.step('proportional', { caption: 'Each cell measures how far the pen advances in Inter. Which line grows when both letters get the same cell?' });
      this.state = { face: 'Inter', widths: cells.map(c=>c.from.width) };
      const footer = label('Inter   /   ' + this.state.widths.map(w=>w.toFixed(2)).join('   vs   '), -3.1);
      this.add(footer);
      await this.play(...cells.map(c=>new L.FadeIn(c.from.row)));
      await this.step('fixed', { caption: 'JetBrains Mono gives each letter one equal step. The i gains width and the m loses it. Equal counts now give equal lengths.' });
      this.state = { face: 'JetBrains Mono', widths: cells.map(c=>c.to.width) };
      this.remove(footer);
      this.add(label('JetBrains Mono   /   7 × ' + (cells[0].to.width/7).toFixed(2) + ' each', -3.1));
      await this.play(...cells.map(c=>new L.Transform(c.from.row,c.to.row)),{runTime:1.5});
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.45 system-ui;color:#173753;padding:9px}
    .line{display:flex;margin:6px 0 16px;font-size:clamp(24px,10vw,52px)}
    span{background:#d9f1fd;outline:1px solid #5d99bc}
    #mono{font-family:monospace}#mono span{background:#ffedc4;outline-color:#c18a20}
    #sans{font-family:sans-serif}input{width:95%;accent-color:#126486}
  </style>
  <b>Seven cells. Which line is longer?</b>
  <p><label>Replace i with m, one at a time<input type="range" min="0" max="7" value="0"></label></p>
  Sans-serif <output></output><div id="sans" class="line"></div>
  Monospace <output></output><div id="mono" class="line"></div>
  <strong aria-live="polite"></strong>
  <p>Each box is one letter’s advance in isolation. The browser picks both fonts.</p>
  <script>
    const control = document.querySelector('input');
    function draw(){
      const n = +control.value;
      const widths = [...document.querySelectorAll('.line')].map(line=>{
        line.replaceChildren();
        for(let i=0;i<7;i++){
          const cell=document.createElement('span');cell.textContent=i<n?'m':'i';line.append(cell);
        }
        const width=[...line.children].reduce((w,cell)=>w+cell.getBoundingClientRect().width,0);
        line.previousElementSibling.value=width.toFixed(1)+' px';return width;
      });
      const d=widths[1]-widths[0];
      document.querySelector('strong').textContent='Switching to monospace '+(d>0?'adds ':d<0?'removes ':'changes the width by ')+Math.abs(d).toFixed(1)+' px.';
    }
    control.oninput=draw;window.onresize=draw;draw();
  </script>`;
}

export const review = {
  claim: 'Monospacing can increase or decrease the width of seven letters.',
  lantern: 'The cell boundaries follow two opposite changes at once. Uniform repeated letters avoid mixed-run spacing.',
  plain: 'The slider exposes the crossover one substitution at a time. Isolated spans omit shaping between neighbours.',
  rayner: 'The phrase keeps real shaped runs. Its signed table now explains the negative H contribution with a reversed prediction.',
  lesson: 'Keep the origin and size fixed. A signed readout should explain what both signs mean.'
};
