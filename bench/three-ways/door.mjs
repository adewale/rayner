export function lantern(L) {
  return class Door extends L.Scene {
    async construct() {
      const hinge = [-2, -1]
      const slab = (x, width, height, fill) =>
        new L.Rectangle({ width, height, fill, stroke: 'none' }).moveTo([x, -1])
      const bolt = slab(2, 1.2, .23, L.GOLD)
      const panel = new L.Group(slab(0, 4, .6, L.BLUE), bolt)
      const status = new L.Text('Open refused  ·  bolt in frame', { fontSize: .6 }).moveTo([0, -2.7])
      await this.step('blocked', { caption: 'Look down on the door. The gold bolt reaches into the right wall, blocking a push.' })
      this.state = { event: 'open', locked: true, open: false, refused: true }
      this.add(slab(-4.3, 4.4, 1.1, L.GREY), slab(4.3, 4.4, 1.1, L.GREY),
        panel, new L.Circle({ radius: .18, fill: L.WHITE }).moveTo(hinge), status)
      await this.play(new L.Indicate(bolt))

      await this.step('unlock', { caption: 'The key slides the bolt back. The blue panel still spans the opening.' })
      this.state = { event: 'unlock', locked: false, open: false }
      status.setText('Unlock  ·  panel still shut')
      await this.play(bolt.animate.shift([-1, 0]), {runTime: 1})

      await this.step('retry', { caption: 'Repeat the same push. Now the panel can turn around the white hinge.' })
      this.state = { event: 'open', locked: false, open: true, refused: false }
      status.setText('Open succeeds  ·  path clear')
      const turn = Math.PI / 2
      await this.play(new L.Transform(panel, panel.copy().rotate(turn, { aboutPoint: hinge }), {
        pathFunc: (p, _, t) => L.add(hinge, L.rotate(L.sub(p, hinge), t * turn)),
      }))
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;color:#183649;text-align:center}
    svg{max-width:420px;width:100%}button{font:inherit;padding:.45em .8em}
    output{display:block;margin:1em}
    #door{transform-origin:118px 128px;transition:transform .45s}
    #bolt{transition:transform .25s}
    </style>
    <strong>Which part does the key move?</strong><br>
    <svg viewBox="0 0 340 160" role="img" aria-label="Door from above with a blue panel and gold bolt">
      <path d="M0 128h115m110 0h115" stroke="#74879a" stroke-width="26"/>
      <g id="door"><rect x="118" y="120" width="104" height="16" fill="#13759e"/>
        <rect id="bolt" x="207" y="124" width="32" height="8" fill="#ffbf23"/></g>
      <circle cx="118" cy="128" r="5" fill="white" stroke="#183649"/>
    </svg><br>
    <button>Open</button> <button>Unlock</button> <button>Reset</button>
    <output>Locked. Try Open before and after Unlock.</output>
    <script>
    let locked=true, open=false
    const [push,key,reset]=document.querySelectorAll('button')
    const show=msg=>document.querySelector('output').value=msg
    key.onclick=()=>{
      locked=false
      document.querySelector('#bolt').style.transform='translateX(-22px)'
      key.disabled=true
      show('Bolt withdrawn. The panel is still shut.')
    }
    push.onclick=()=>{
      if(locked)return show('Blocked. The bolt still reaches the wall.')
      document.querySelector('#door').style.transform='rotate(-90deg)'
      push.disabled=true
      show('The same push swings the panel clear.')
    }
    reset.onclick=()=>{
      locked=true
      push.disabled=key.disabled=false
      document.querySelectorAll('g,rect').forEach(el=>el.style.transform='')
      show('Locked. Try Open before and after Unlock.')
    }
    </script>`
}

export const review = {
  claim: 'Does unlocking a door move the panel or change what the next push can do?',
  lantern: 'A fixed hinge and a circular path show precisely when the panel can turn. The push order is scripted.',
  plain: 'Try either action first. A refused push leaves the bolt visibly inside the wall. Reset is the only way back.',
  rayner: 'The three-state model also supports closing and relocking. The new pause after unlock directs attention to the stationary panel.',
  lesson: 'Keep the rejected action visible beside the resulting state. A still picture alone cannot distinguish refusal from waiting.',
}
