function odds(n) {
  let different = 1
  for (let i = 1; i < n; i++) different *= (365 - i) / 365
  return { people: n, pairs: n * (n - 1) / 2, anyone: 1 - different, yours: 1 - (364 / 365) ** (n - 1) }
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const { GOLD, BLUE } = L
      const label = (s, y, color) => new L.Text(s, { color, fontSize: .5 }).moveTo([3.55, y])
      const points = new L.Group(), column = new L.Group()
      for (let row = 1; row < 23; row++) for (let col = 0; col < row; col++) {
        const d = new L.Dot({ color: col ? BLUE : GOLD, radius: .098 })
        const group = col ? points : column
        group.add(d.moveTo([-6 + .265 * col, 3 - .265 * row]))
      }
      const m = odds(23)
      await this.step('one', { caption: 'You are the first column. Each new arrival makes one pair with you.' })
      this.state = { people: 23, pairs: 22, chance: m.yours }
      this.add(label('23 people', 3), label('With you', 1.8, GOLD), label('22 pairs   5.9%', 1, GOLD))
      await this.play(new L.Create(column))
      await this.step('all', { caption: 'Each row compares one arrival with everyone before them. The last adds 22 chances.' })
      this.state = { people: 23, pairs: m.pairs, chance: m.anyone }
      await this.play(new L.Create(points, { runTime: 2, lagRatio: .03 }))
      this.add(label('Any pair', -.25, BLUE), label('253 pairs   50.7%', -1.05, BLUE),
        label('If 22 dates differ', -2.3), label('343 free dates of 365', -3))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#183144}svg{width:100%;max-height:215px}output{display:block;margin:8px}input{vertical-align:middle}</style>
  <label>People <input type=range min=2 max=35 value=23></label>
  <output></output><svg viewBox="0 0 340 205" aria-label="One dot per pair"></svg>
  <div>Gold pairs include you. Blue pairs leave you out. With independent, equally likely dates, multiply the chances of avoiding a repeat at each arrival. Subtract from 1 to get any match.</div>
  <script>
  ${odds}
  const size = document.querySelector('input')
  function draw() {
    const n = +size.value, m = odds(n)
    const pct = v => (100*v).toFixed(1)+'%'
    document.querySelector('output').textContent = n+' people · With you '+(n-1)+' pairs ('+pct(m.yours)+') · Anywhere '+m.pairs+' pairs ('+pct(m.anyone)+')'
    let dots = ''
    for (let i=1; i<n; i++) for(let j=0; j<i; j++) {
      dots += '<circle cx="'+(6+j*5.8)+'" cy="'+(i*5.8)+'" r="2.45" fill="'+(j?'#137098':'#b66a00')+'"/>'
    }
    document.querySelector('svg').innerHTML = dots+'<g fill="#183144"><text x="175" y="28">Last arrival</text><text x="175" y="52">'+(366-n)+' / 365 free</text><text x="175" y="76">if no earlier match</text></g>'
  }
  size.oninput=draw
  draw()
  </script>`
}

export const review = {
  claim: 'At 23 people your 22 comparisons sit inside 253 possible pairs.',
  lantern: 'Filling rows around a stationary column shows exactly which comparisons the first question missed.',
  plain: 'Moving from 22 to 23 exposes the threshold. The slider recomputes the exact chance but hides most factors.',
  rayner: 'The sampled matches and exact calculation are separate. Reading cards 1 and 2 both ways explains the triangular count.',
  lesson: 'Require the reader to distinguish counting pairs from multiplying conditional probabilities.'
}
