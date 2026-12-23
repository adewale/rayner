export function lantern(L) {
  return class Breaker extends L.Scene {
    async construct() {
      const at = { closed: -4.4, open: 0, half: 4.4 }
      const box = (x, label) => new L.Group(
        new L.Rectangle({ width: 3.2, height: 1.3, fill: L.GREY, stroke: 'none' }).moveTo([x, .8]),
        new L.Text(label, { fontSize: .55 }).moveTo([x, .8]))
      const marker = new L.Circle({ radius: .22, fill: L.GOLD }).moveTo([at.closed, -.4])
      const status = new L.Text('3 failures in a row  ·  service called 3 times', { fontSize: .5 }).moveTo([0, -2.2])
      await this.step('closed', { caption: 'The gold dot marks the breaker’s state. Closed, it passed three requests, and all three failed.' })
      this.state = { phase: 'closed', failures: 3, reached: 3, refused: 0 }
      this.add(box(at.closed, 'Closed'), box(at.open, 'Open'), box(at.half, 'Half-open'), marker, status)
      await this.play(new L.Indicate(marker))

      await this.step('open', { caption: 'The third failure opens the breaker. The next request is turned away, and the service is not called.' })
      this.state = { phase: 'open', failures: 3, reached: 3, refused: 1 }
      status.setText('1 request turned away  ·  service called 3 times')
      await this.play(marker.animate.shift([at.open - at.closed, 0]), { runTime: 1 })

      await this.step('trial', { caption: 'When the timeout ends the breaker is half-open. One trial request will decide where the dot goes next.' })
      this.state = { phase: 'half-open', failures: 3, reached: 3, refused: 1 }
      status.setText('timeout over  ·  one trial request allowed')
      await this.play(marker.animate.shift([at.half - at.open, 0]), { runTime: 1 })
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;color:#183649;text-align:center}
    .states{display:flex;gap:.6em;justify-content:center;margin:1em 0}
    .states span{padding:.5em .9em;border:2px solid #74879a;border-radius:.4em}
    .states .on{border-color:#ffbf23;background:#fff4d1;font-weight:600}
    button{font:inherit;padding:.45em .8em;margin:.15em}
    output{display:block;margin:1em}
    </style>
    <strong>What happens to the next request?</strong>
    <div class="states"><span data-phase="closed">Closed</span><span data-phase="open">Open</span><span data-phase="half-open">Half-open</span></div>
    <button id="fail">Request fails</button> <button id="ok">Request succeeds</button> <button id="timeout">Timeout ends</button> <button id="reset">Reset</button>
    <output></output>
    <script>
    const THRESHOLD = 3
    let phase, failures, reached, refused
    const show = msg => {
      for (const s of document.querySelectorAll('.states span')) s.className = s.dataset.phase === phase ? 'on' : ''
      document.querySelector('#timeout').disabled = phase !== 'open'
      document.querySelector('output').value = msg + ' Failures in a row: ' + failures + ' of ' + THRESHOLD + '. Service called ' + reached + (reached === 1 ? ' time' : ' times') + '. Turned away: ' + refused + '.'
    }
    const request = ok => {
      if (phase === 'open') { refused++; return show('Turned away. The service was not called.') }
      reached++
      if (ok) { phase = 'closed'; failures = 0; return show('The service answered. The count is back to zero.') }
      if (phase === 'half-open') { phase = 'open'; return show('The trial failed. Open again, and the timeout restarts.') }
      failures++
      if (failures >= THRESHOLD) { phase = 'open'; return show('That failure reached the threshold. The breaker opens.') }
      show('The service failed.')
    }
    const reset = () => { phase = 'closed'; failures = reached = refused = 0; show('Closed. Send three failing requests, then one more.') }
    document.querySelector('#fail').onclick = () => request(false)
    document.querySelector('#ok').onclick = () => request(true)
    document.querySelector('#timeout').onclick = () => { phase = 'half-open'; show('Half-open. One trial request is allowed.') }
    document.querySelector('#reset').onclick = reset
    reset()
    </script>`
}

export const review = {
  claim: 'Does an open circuit breaker call the service when a request arrives?',
  lantern: 'A dot moves between three fixed boxes in a scripted order. No arrow says which moves are possible.',
  plain: 'Send requests in any order. The count of service calls stays still while the breaker is open, which is the point.',
  rayner: 'The state diagram is Mermaid source, so the transitions are drawn and labelled, and the marked state comes from the tested model.',
  lesson: 'Show the calls the service never received beside the state. The state alone looks the same from outside.',
}
