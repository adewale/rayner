// First pick A. Toss the coin even when its result will be ignored.
function worlds(rule) {
  return ['A','B','C'].flatMap(car => ['B','C'].map(coin => {
    const open = rule === 'random' ? coin : car === 'B' ? 'C' : car === 'C' ? 'B' : rule === 'prefer' ? 'B' : coin
    const prize = car === open ? 'car' : 'goat'
    return { car, coin, open, prize, keep: open === 'B' && prize === 'goat' }
  }))
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color) => new L.Text(s,{color,fontSize:.47}).moveTo([x,y])
      const row = async (rule, y) => {
        const cases = worlds(rule)
        this.state[rule] = cases
        const tiles = cases.map(({open,prize,keep}, i) => {
          const x = (i - 2.5) * 2.1
          const color = keep ? i < 2 ? L.GOLD : L.TEAL : L.GREY
          return new L.Group(new L.Rectangle({width:1.95,height:1.3,stroke:color,fill:color,fillOpacity: keep ? .24 : .04}).moveTo([x,y]),
            text(open,x,y+.26,color), text(prize,x,y-.26,color))
        })
        await this.play(new L.FadeIn(new L.Group(...tiles), {lagRatio:.1}))
      }
      await this.step('forced', { caption: 'Pick A. Each pair shows both coin results for one car position. A host who must show a goat ignores the coin when forced.' })
      for (let i=0; i<3; i++) this.add(text('Car at '+'ABC'[i],4.2*(i-1),3.3))
      this.add(text('Must show goat    /    Keep B + goat',0,2.45))
      await row('informed',1.4)
      this.add(text('Stay 1    Switch 2',0,.33))
      await this.step('random', { caption: 'A random host follows the coin. One winning switch now shows the car. Only two cases still show a goat at B.' })
      this.add(text('Follow coin    /    Keep B + goat',0,-.65))
      await row('random',-1.75)
      this.add(text('Stay 1    Switch 1',0,-2.9))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#213349}table{width:100%;text-align:center;border-collapse:collapse;margin:10px 0}td{padding:4px;background:#edf2f4;border:2px solid white}tr[data-win] td{background:#ffe2ac}tr[data-win=switch] td{background:#aff1dd}select{font:inherit;max-width:100%}</style>
  You pick A. Each row has probability 1/6. Keep B showing a goat.
  <label>Host <select><option value=informed>Show goat, toss on ties</option><option value=random>Follow coin</option><option value=prefer>Show goat, prefer B</option></select></label>
  <table><thead><tr><th>Car<th>Coin<th>Opens<th>Keep</thead><tbody></tbody></table><output></output>
  <script>
  ${worlds}
  const policy = document.querySelector('select')
  function draw() {
    const cases = worlds(policy.value)
    const kept = cases.filter(c=>c.keep)
    document.querySelector('tbody').innerHTML = cases.map(c=>{
      const win = c.car==='A'?'stay':'switch'
      return '<tr'+(c.keep?' data-win="'+win+'"':'')+'><td>'+c.car+'<td>'+c.coin+'<td>'+c.open+' · '+c.prize+'<td>'+(c.keep?win:'—')
    }).join('')
    document.querySelector('output').textContent='Switch wins '+kept.filter(c=>c.car==='C').length+' of '+kept.length+' kept rows. Check the two coin outcomes with the car at C.'
  }
  policy.onchange=draw
  draw()
  </script>`
}

export const review = {
  claim: 'Given B showed a goat, switching wins two of three cases for the fair informed host and one of two for the random host.',
  lantern: 'Aligned sixths reveal the single discarded switch win. Coin faces are implicit in the column order.',
  plain: 'The six-row table exposes even ignored tosses and lets the reader change the tie rule.',
  rayner: 'The strips can combine equal outcomes by width. Both clues now appear before the random-host filter.',
  lesson: 'Check the denominator after filtering on both door and prize. Count cells only if their probabilities agree.'
}
