// One saved slot. Each caller's chance of being on the display after `calls`.
// Coin: every newcomer swaps in half the time. Tickets: caller n swaps in on 1 of n.
function shares(calls, rule) {
  return Array.from({ length: calls }, (_, i) => {
    if (rule === 'tickets') return 1 / calls
    return 0.5 ** (calls - Math.max(i, 1))
  })
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const colors = [L.GOLD, L.BLUE, L.TEAL]
      const strip = (calls, rule, y, name) => {
        let x = -4.5
        const parts = shares(calls, rule).map((p, i) => {
          const width = 9 * p, cx = x + width / 2
          x += width
          const label = 'ABC'[i] + '  ' + (p === 1/3 ? '1/3' : '1/' + Math.round(1 / p))
          return new L.Group(new L.Rectangle({ width: width - .06, height: 1.1, stroke: colors[i], fill: colors[i], fillOpacity: .25 }).moveTo([cx, y]),
            new L.Text(label, { color: colors[i], fontSize: .45 }).moveTo([cx, y]))
        })
        return new L.Group(new L.Text(name, { fontSize: .42 }).moveTo([-5.9, y]), ...parts)
      }
      await this.step('two', { caption: 'Alice called first and her request A is saved. Bob calls. A fair coin keeps A or swaps in B, so each holds half the strip.' })
      this.state = { calls: 2, coin: shares(2, 'coin') }
      await this.play(new L.FadeIn(strip(2, 'coin', 2.2, 'Call 2')))
      await this.step('coin', { caption: 'Carol calls and you toss again. Carol takes half. Alice and Bob must also survive this toss, so each falls to a quarter.' })
      this.state = { calls: 3, coin: shares(3, 'coin') }
      await this.play(new L.FadeIn(strip(3, 'coin', 0, 'Coin')))
      await this.step('tickets', { caption: 'Draw one of three tickets instead. Ticket 1 swaps in Carol. Tickets 2 and 3 keep the saved song, which already stands for Alice and Bob equally. Everyone gets a third.' })
      this.state = { calls: 3, coin: shares(3, 'coin'), tickets: shares(3, 'tickets') }
      await this.play(new L.FadeIn(strip(3, 'tickets', -2.2, '1 in 3')))
      this.add(new L.Text('Keep 2/3 x 1/2 = 1/3 for each earlier caller', { fontSize: .42 }).moveTo([0, -3.6]))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#1d3247}label{margin-right:1em}input,select,button{font:inherit;vertical-align:middle}div{display:flex;height:44px;margin:10px 0}span{display:grid;place-items:center;border:1px solid white;overflow:hidden;font-size:13px}output{display:block;margin:6px 0}</style>
  <label>Rule <select><option value=coin>Fair coin at every call</option><option value=tickets>Caller n swaps in on 1 of n</option></select></label>
  <label>Calls <input type=range min=2 max=8 value=3></label>
  <div></div><output></output><button>Replay 6,000 nights</button><p id=tally></p>
  <script>
  ${shares}
  const [rule, calls] = [document.querySelector('select'), document.querySelector('input')]
  const colors = ['#d9961a','#2f7fb5','#21958b','#8d5fb8','#c4553b','#5d8a2e','#a8744e','#4b6a8f']
  function draw() {
    const p = shares(+calls.value, rule.value)
    document.querySelector('div').innerHTML = p.map((v,i)=>'<span style="width:'+100*v+'%;background:'+colors[i]+'33">'+'ABCDEFGH'[i]+'</span>').join('')
    document.querySelector('output').textContent = p.map((v,i)=>'ABCDEFGH'[i]+' '+(100*v).toFixed(1)+'%').join(' · ')
    document.querySelector('#tally').textContent = ''
  }
  document.querySelector('button').onclick = () => {
    const n = +calls.value, wins = Array(n).fill(0)
    for (let night = 0; night < 6000; night++) {
      let held = 0
      for (let i = 2; i <= n; i++) if (rule.value === 'tickets' ? Math.random() * i < 1 : Math.random() < .5) held = i - 1
      wins[held]++
    }
    document.querySelector('#tally').textContent = 'Saved at midnight: ' + wins.map((w,i)=>'ABCDEFGH'[i]+' '+w).join(', ')
  }
  rule.onchange = calls.oninput = draw
  draw()
  </script>
  <p>Only one song is ever stored. Compare the two rules at two calls, then at three.</p>`
}

export const review = {
  claim: 'A fair coin at every call leaves Carol 1/2 and Alice and Bob 1/4 each, while a one-in-three ticket gives all three callers 1/3.',
  lantern: 'Stacked strips show the coin and ticket shares after the same history. They do not show why the saved song may speak for both earlier callers.',
  plain: 'The rule menu and call count expose how quickly the coin starves early callers, and replayed nights test the shares. The exact bars come from the same formula they illustrate.',
  rayner: 'The lesson grids every equally likely ticket, replays one die under both rules to show which roll changes hands, and extends the rule to a fourth call, the general 1/N and a two-slot pair count.',
  lesson: 'Check that the reader separates one night’s saved song from the odds it represents. A fair-looking winner cannot reveal an unfair rule.',
}
