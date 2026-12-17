export function lantern(L) {
  return class Prefix extends L.Scene {
    async construct() {
      const tile = (s,x,y,color=L.BLUE) => new L.Group(
        new L.Square({ side: 1.35, stroke: color, fill: '#172841' }),
        new L.Text(s,{ fontSize: .8, color })
      ).moveTo([x,y])
      const row = (a,y) => new L.Group(...a.map((n,i)=>tile(String(n), i*3-3, y, n===25 ? L.GOLD : L.BLUE)))
      const label = (s,y) => new L.Text(s,{ fontSize: .52 }).moveTo([0,y])
      const input = [9,25,2]
      const text = [...input].sort(), numeric = [...input].sort((a,b)=>a-b)
      await this.step('prefix', { caption: 'Compare “2” and “25”. The first digits match, then “2” ends. A prefix comes first.' })
      this.state = { pair: [2,25], decisive: 'end' }
      const end = tile('end', 1, 1, L.GOLD)
      this.add(label('sort() reads from the left', 2.9), tile('2', -1, 1), end,
        tile('2', -1, -1), tile('5', 1, -1))
      await this.play(new L.Indicate(end))
      await this.step('first', { caption: 'Compare “9” and “25”. The first digits already differ. The 5 never enters the decision.' })
      this.state = { pair: [9,25], decisive: 'first digit' }
      this.remove(...this.mobjects)
      const nine=tile('9',-1,1,L.GOLD), two=tile('2',-1,-1,L.GOLD)
      this.add(label('Stop at the first difference', 2.9), nine, two, tile('5',1,-1,L.GREY))
      await this.play(new L.Indicate(nine), new L.Indicate(two))
      await this.step('compare', { caption: 'Switch to subtraction. 25 passes 9, while 2 still comes before 25.' })
      this.remove(...this.mobjects)
      this.state = { input, text, numeric }
      this.add(label('sort()',3), row(text,1.7), label('sort((a,b) => a-b)',-.1))
      await this.play(new L.FadeIn(row(numeric,-1.5)))
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;text-align:center;color:#16354b}
    select{font:inherit;padding:.4em}section{display:grid;grid-template-columns:repeat(2,4em);gap:.4em;justify-content:center;margin:1em}
    b{background:#dbe9f3;padding:.65em;font:20px monospace}
    b.decide{background:#ffcf88}code{display:block;font-size:1.25em;margin:.65em}
    </style>
    Compare 25 with <select aria-label="Other number"><option>2</option><option>9</option></select>
    <output></output>
    <script>
    const select=document.querySelector('select')
    function show(){
      const n=+select.value, a=[25,n], digit=n===2?1:0
      const cells=a.map(k=>[0,1].map(i=>'<b class="'+(i===digit?'decide':'')+'">'+(String(k)[i]||'end')+'</b>').join('')).join('')
      document.querySelector('output').innerHTML='<section>'+cells+'</section>'+
        (digit?'Same first digit. The shorter prefix ends here.':'The first digit decides. Ignore the 5.')+
        '<code>sort() → '+a.slice().sort().join(', ')+'</code><code>a - b → '+a.slice().sort((x,y)=>x-y).join(', ')+'</code>'+
        (digit?'Both rules agree. Try 9.':'Only text order puts 25 first.')
    }
    select.onchange=show
    show()
    </script>`
}

export const review = {
  claim: 'Why does 25 follow 2 under both rules but precede 9 only as text?',
  lantern: 'The highlighted comparison moves from the end of a prefix to the first digit. A final row shows the whole ordering.',
  plain: 'Changing the other key moves the highlight between columns while keeping 25 fixed. Only two keys are shown at once.',
  rayner: 'Adding numbers shows the full array rearranging. The new instructions isolate two pairs to watch across rules.',
  lesson: 'Mark where comparison stops. A shorter key wins on length only when it is a prefix.',
}
