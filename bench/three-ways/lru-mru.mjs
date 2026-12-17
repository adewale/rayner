function trial(hit) {
  const order = [...'CBA']
  if (hit) order.unshift(...order.splice(order.indexOf(hit), 1))
  const admit = i => ({ out: order[i], kept: ['D', ...order.filter(k => k !== order[i])] })
  return { order, LRU: admit(2), MRU: admit(0) }
}

export function lantern(L) {
  return class Recency extends L.Scene {
    async construct() {
      const direct = trial(), replay = trial('B')
      const x = i => i * 2 - 2
      const label = (s, x, y, color) => new L.Text(s, { fontSize: .54, color }).moveTo([x, y])
      await this.step('direct', { caption: 'A B C filled three slots. D would replace the oldest item in LRU and the newest in MRU.' })
      this.state = { direct }
      this.add(label('newest', -2, 3.3), label('oldest', 2, 3.3))
      for (const [data, y, name] of [[direct, 2, 'A B C'], [replay, -1, 'A B C B']]) {
        if (data === replay) {
          await this.step('touch', { caption: 'Repeat B first. The hit moves B to the front without adding or losing an item.' })
          this.state = { direct, afterHit: replay.order }
        }
        this.add(label(name, -5, y))
        const cards = direct.order.map((k, i) =>
          new L.Group(new L.Square({ side: 1.3, fill: '#233951', stroke: L.BLUE }), label(k, 0, 0))
            .moveTo([x(i), y]))
        this.add(...cards)
        if (data === replay) {
          await this.play(cards[1].animate.shift([0, -1.5]), {runTime: 1})
          await this.play(cards[0].animate.shift([2, 0]), cards[1].animate.shift([-2, 0]), {runTime: 1})
          await this.play(cards[1].animate.shift([0, 1.5]), {runTime: 1})
          await this.step('replace', { caption: 'D now costs MRU the item just touched, B. A stays oldest, so LRU makes the same choice both times.' })
          this.state = { direct, replay }
        }
        await this.play(...['MRU', 'LRU'].map((p, i) =>
          new L.FadeIn(label(p + ' drops ' + data[p].out, x(2*i), y-1.4, i ? L.GOLD : L.TEAL))))
      }
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;text-align:center;color:#143447}
    button{padding:.4em .7em;font:inherit}
    section{display:flex;align-items:center;justify-content:center;gap:.35em;margin:.75em auto}
    b{background:#cde9f4;padding:.65em;border-radius:.25em}
    b:first-of-type{background:#ade7db}b:last-of-type{background:#ffe4af}
    </style>
    <strong>A B C filled the cache. What should D replace?</strong>
    <p>Repeat one key before D</p>
    <select aria-label="Repeat before D" style="font:inherit;padding:.45em">
      <option value="">None</option><option>A</option><option>B</option><option>C</option>
    </select>
    <output></output>
    <script>
    const trial=${trial.toString()}
    const control=document.querySelector('select')
    const boxes=row=>row.map(k=>'<b>'+k+'</b>').join('')
    function show(){
      const t=trial(control.value)
      document.querySelector('output').innerHTML='<section>newest '+boxes(t.order)+' oldest</section>'+
        ['MRU','LRU'].map(p=>'<section>'+p+' drops '+t[p].out+boxes(t[p].kept)+'</section>').join('')+
        'MRU drops the newest. LRU drops the oldest. Compare B with None.'
    }
    control.onchange=show
    show()
    </script>`
}

export const review = {
  claim: 'Can a hit change who gets evicted even though the resident keys stay the same?',
  lantern: 'B slides around C in one copy of the cache. The untouched order remains above for comparison.',
  plain: 'Repeat A, B or C and see each replacement. Only one history is visible at a time.',
  rayner: 'The inserted B tests recency in a longer run. A new cue asks readers to use the order row to predict a hit before seeing totals.',
  lesson: 'Show membership and order separately. Comparing eviction totals alone hides the effect of a hit.',
}
