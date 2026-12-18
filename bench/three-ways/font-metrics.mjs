export function lantern(L) {
  return class Marker extends L.Scene {
    async construct() {
      const x = -4, gap = .5;
      const text = (s, y, color = L.WHITE) => new L.Text(s, { color, fontSize: .43 }).moveTo([0, y]);
      const rows = ['Ink on paper', 'Ink'].map((s, i) => {
        const y = 1.55 - i * 2.6;
        const word = new L.Text(s, { fontSize: .9 });
        const width = word.run.width, estimate = new L.Text(s, { font: 'mono', fontSize: .9 }).run.width;
        const goal = x + width + gap, start = x + estimate + gap;
        const marker = new L.Dot({ color: L.GOLD, radius: .13 }).moveTo([start, y]);
        this.add(word.moveTo([x + width / 2, y]),
          new L.Line([x, y - .6], [goal, y - .6], { stroke: L.TEAL }),
          new L.Circle({ radius: .22, stroke: L.TEAL }).moveTo([goal, y]), marker);
        return { marker, start, goal, y, error: start - goal };
      });
      const shift = rows[0].error;
      await this.step('measure', { caption: 'Both labels use Inter. The gold dots allow a half-unit gap after a JetBrains Mono measurement. The rings use Inter.' });
      this.state = { errors: rows.map(r => r.error) };
      const title = text('Can one shift fix both markers?', 3.18);
      this.add(title);
      await this.play(...rows.map(r => new L.Create(new L.Arrow([r.start, r.y - 1], [r.goal, r.y - 1], { stroke: L.GOLD, tipLength: .15 }))));
      await this.step('shift', { caption: 'Apply the longer label’s correction to both dots. The short label needs much less. Its dot lands inside the word.' });
      this.remove(title);
      const repair = text('Move both left by ' + shift.toFixed(2), 3.18, L.GOLD);
      this.add(repair);
      this.state = { errors: rows.map(r => r.error - shift) };
      await this.play(...rows.map(r => r.marker.animate.shift([-shift, 0])), {runTime: 1});
      await this.step('remeasure', { caption: 'Keep the gap constant. Compute each marker from the advance of the face actually drawn.' });
      this.remove(repair);
      const short = rows[1];
      this.state = { errors: [0, 0] };
      await this.play(short.marker.animate.moveTo([short.goal, short.y]), new L.FadeIn(text('Each width + 0.5', -3.25, L.TEAL)));
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.45 system-ui;color:#203147;padding:8px}button{padding:7px}canvas{width:100%;max-width:560px;display:block}
    output{display:block;margin-top:8px}
  </style>
  <b>Can one shift repair both gaps?</b>
  <p>Both labels use sans-serif. Each ring sits 12 px past the measured end. Place the dots using</p>
  <button>Monospace</button> <button>Same shift</button> <button>Drawn face</button>
  <canvas width="840" height="320" aria-label="Two fixed words with target rings and movable dots"></canvas><output aria-live="polite"></output>
  <script>
    const ctx = document.querySelector('canvas').getContext('2d');
    ctx.scale(2,2);
    function width(word,font) { ctx.font = '36px ' + font; return ctx.measureText(word).width }
    const rows = ['Ink on paper','Ink'].map(s=>({s,estimate:width(s,'monospace'),actual:width(s,'sans-serif')}));
    function draw(mode) {
      const shift = rows[0].estimate - rows[0].actual;
      ctx.clearRect(0,0,420,160);
      const errors = rows.map(({s,estimate,actual},i)=>{
        const y = 32+i*80, goal = 32+actual;
        const dot = mode===2 ? goal : 32+estimate-(mode===1 ? shift : 0);
        ctx.fillStyle='#203147';ctx.font='36px sans-serif';ctx.fillText(s,20,y+10);
        ctx.strokeStyle='#087765';ctx.lineWidth=2;ctx.beginPath();ctx.arc(goal,y,9,0,7);ctx.stroke();
        ctx.fillStyle='#ce4823';ctx.beginPath();ctx.arc(dot,y,5,0,7);ctx.fill();
        ctx.font='15px system-ui';ctx.fillText('Marker error   '+(dot-goal).toFixed(1)+' px',20,y+38);
        return dot-goal;
      });
      document.querySelector('output').textContent = ['Only the ruler uses monospace.',
        'Subtract '+shift.toFixed(1)+' px from both. The short label is '+Math.abs(errors[1]).toFixed(1)+' px off.',
        'Measure each word in sans-serif. Both gaps are 12 px.'][mode];
    }
    document.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>draw(i));draw(0);
  </script>`;
}

export const review = {
  claim: 'A constant offset calibrated on a long label can misplace a short one.',
  lantern: 'Dots move together against fixed targets. Inter and Mono give reproducible errors, but the embedded pair omits Garamond.',
  plain: 'Canvas measures and draws with the same browser fonts. The size of the miss depends on local font selection.',
  rayner: 'Garamond and cut changes extend the example. The opening now separates the intended gap from the width error.',
  lesson: 'Record the drawn and measured face separately and show the residual after applying the proposed fix to a second label.'
};
