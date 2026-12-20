// Seconds relative to the on-time bus ahead. Riders join every 15 seconds and
// board the first bus to arrive. Road times cancel, so only boarding moves the gaps.
function route(seconds, delay = 60) {
  let a = 300 + delay, b = 600
  return Array.from({ length: 6 }, (_, i) => {
    const first = Math.floor(a / 15), second = Math.floor(b / 15) - first
    const stop = { stop: i + 1, ahead: a, behind: b - a, first, second, dwellA: first * seconds, dwellB: second * seconds }
    if (i < 5) { a += stop.dwellA - 20 * seconds; b += stop.dwellB - 20 * seconds }
    return stop
  })
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const stops = route(3), [one, two] = stops
      const text = (s, x, y, color = L.WHITE, fontSize = .44) => new L.Text(s, { color, fontSize }).moveTo([x, y])
      const bar = (seconds, y, color) => new L.Rectangle({ width: seconds / 40, height: .5, fill: color, stroke: 'none' }).moveTo([-5 + seconds / 80, y])
      await this.step('gap', { caption: 'A red light holds bus A for a minute at stop one. Riders join every 15 seconds, so A’s six-minute gap holds 24 riders and B’s four-minute gap holds 16.' })
      this.state = { stop: one }
      for (const x of [-5, -5 + 300 / 40]) this.add(new L.Line([x, 3.1], [x, .3], { stroke: L.GREY }))
      const behind = bar(one.behind, 1.2, L.BLUE)
      this.add(text('5 min', -5 + 300 / 40, 3.35, L.GREY), bar(one.ahead, 2.4, L.GOLD), behind,
        text('A  6:00', 5.6, 2.4, L.GOLD), text('B  4:00', 5.6, 1.2, L.BLUE))
      const riders = new L.Group(...[[one.first, 2.4], [one.second, 1.2]].flatMap(([n, y]) =>
        Array.from({ length: n }, (_, i) => new L.Dot({ radius: .07, color: L.WHITE }).moveTo([-5 + (i + 1) * 15 / 40, y]))))
      await this.play(new L.Create(riders, { lagRatio: .05 }))
      await this.step('board', { caption: 'At three seconds per rider A spends 72 seconds at the kerb and B 48. Eight extra riders give B 24 seconds, so the buses leave stop one 3:36 apart.' })
      this.state = { stop: one, leaves: two.behind }
      this.add(text('72 s boarding', 0, -.5, L.GOLD), text('48 s boarding', 0, -1.1, L.BLUE))
      await this.play(new L.Transform(behind, bar(two.behind, 1.2, L.BLUE)))
      this.add(text('Leaves 3:36', 1.6, .6, L.BLUE))
      await this.step('repeat', { caption: 'Each departure gap becomes the next arrival gap. B’s gap behind A shrinks at every stop, from 240 seconds to 45 by stop six.' })
      this.state = { gaps: stops.map(s => s.behind) }
      const rows = [['Gap to B at stops 1-6', stops.map(s => s.behind + ' s'), L.BLUE], ['Riders for A', stops.map(s => s.first), L.GOLD],
        ['Riders for B', stops.map(s => s.second), L.BLUE]]
      await this.play(new L.FadeIn(new L.Group(...rows.map(([name, values, color], i) =>
        text(name + ':    ' + values.join('     '), 0, -2.1 - .7 * i, color))), { lagRatio: .3 }))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#1d3046}label{margin-right:1em}input,select{font:inherit;vertical-align:middle}table{border-collapse:collapse;width:100%;margin:8px 0;font-variant-numeric:tabular-nums}td,th{padding:3px 6px;text-align:right;border-bottom:1px solid #d5dde3}i{display:inline-block;height:12px;background:#2f78a8}</style>
  <label>Seconds per rider <select><option>3<option>2<option>1</select></label>
  <label>Red light <input type=range min=0 max=60 step=5 value=60> <span></span></label>
  <table><thead><tr><th>Stop<th>Gap to A<th>Gap to B<th>Riders A<th>Riders B<th></thead><tbody></tbody></table>
  <p>The bus ahead of A is on time and boards its usual 20. Driving times are equal, so only the extra boarding moves the gaps.</p>
  <script>
  ${route}
  const [speed, delay] = [document.querySelector('select'), document.querySelector('input')]
  function draw() {
    document.querySelector('span').textContent = delay.value + ' s'
    document.querySelector('tbody').innerHTML = route(+speed.value, +delay.value).map(s =>
      '<tr><td>'+s.stop+'<td>'+s.ahead+' s<td>'+s.behind+' s<td>'+s.first+'<td>'+s.second+'<td style="text-align:left"><i style="width:'+s.behind/4+'px"></i>').join('')
  }
  speed.onchange = delay.oninput = draw
  draw()
  </script>`
}

export const review = {
  claim: 'At three seconds per rider, a one-minute delay shrinks the gap behind the late bus from 240 seconds to 216 after one stop and to 45 by the sixth.',
  lantern: 'Rider dots on each gap make the count visible and the bar shortens by exactly the extra boarding. The later stops appear only as numbers.',
  plain: 'The table lets the reader change boarding speed and the delay, including zero, and read every stop. It omits the queue-closing rule behind each rider count.',
  rayner: 'The lesson opens on the stopwatch at stop six, asks for a prediction, then rewinds to subtract boarding times and carry each departure gap to the next arrival.',
  lesson: 'Check that the reader can carry one stop’s difference forward rather than blaming the driver behind.',
}
