function orders(n) {
  const a = [4, 7, 9, n]
  return { input: a, text: a.slice().sort(), number: a.slice().sort((x,y) => x-y) }
}

export function lantern(L) {
  return class Sort extends L.Scene {
    async construct() {
      const row = (values, y, numeric, n) => new L.Group(
        new L.Text(numeric ? 'a - b' : 'sort()', { fontSize: .52 }).moveTo([-5, y]),
        ...values.map((v,i) => {
          const x = i * 2.1 - 2
          const color = v === n ? L.GOLD : L.BLUE
          const height = v * .18
          return new L.Group(
            new L.Rectangle({ width: 1.4, height, fill: color, stroke: 'none' }).moveTo([x,y-1+height/2]),
            new L.Text(numeric ? String(v) : JSON.stringify(String(v)), { fontSize: .48, color }).moveTo([x,y-1.5]))
        }))
      await this.step('eight', { caption: 'Add 8 to [4, 7, 9]. Bar height shows size. The two sorts agree.' })
      const pair = n => {
        const data = orders(n)
        this.state = data
        return new L.Group(row(data.text, 2, false, n), row(data.number, -1.3, true, n))
      }
      const eight = pair(8)
      await this.play(new L.FadeIn(eight))
      await this.step('ten', { caption: 'Add 10 instead. The first character puts “10” before “4”. Only the numeric comparator keeps the tallest bar last.' })
      await this.play(new L.FadeOut(eight))
      const ten = pair(10)
      await this.play(new L.FadeIn(ten))
      await this.play(new L.Indicate(ten.children[0].children[1]), new L.Indicate(ten.children[1].children[4]))
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;color:#183757;text-align:center}
    button{padding:.4em .8em;font:inherit}section{display:flex;justify-content:center;align-items:end;height:7.5em;gap:3%}
    b{width:15%;background:#a2d9e8;border-radius:4px 4px 0 0}
    b.new{background:#ffc877}
    </style>
    <strong>Add to [4, 7, 9]</strong>
    <button>8</button> <button>10</button> <button>11</button>
    <output></output>
    <script>
    const orders=${orders.toString()}
    function show(n){
      const {text,number}=orders(n)
      function graph(a,rule,quoted){
        return '<section>'+a.map(v=>'<b class="'+(v===n?'new':'')+'" style="height:'+v*.55+'em">'+
          (quoted?JSON.stringify(String(v)):v)+'</b>').join('')+'</section><code>'+rule+'</code>'
      }
      document.querySelector('output').innerHTML=graph(text,'sort()',true)+graph(number,'sort((a,b) => a-b)',false)+
        '<p>'+(text[0]===n?'The first digit 1 beats 4 as text. The tallest bar goes first.':'Both put 8 between 7 and 9. Try a two-digit number.')+'</p>'
    }
    document.querySelectorAll('button').forEach(b=>b.onclick=()=>show(Number(b.textContent)))
    show(8)
    </script>`
}

export const review = {
  claim: 'Which addition to [4, 7, 9] reveals whether JavaScript sorted by size?',
  lantern: 'Bar height exposes the inversion while quoted labels show the comparison keys. The two additions play in sequence.',
  plain: 'Native sort runs with both comparators. A third choice, 11, tests the same first digit.',
  rayner: 'The starter asks readers to choose a revealing input. The revised prediction gives a way to compute a position by counting preceding values.',
  lesson: 'Include a case that both rules pass before asking readers to choose a distinguishing input.',
}
