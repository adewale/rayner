export function lantern(L) {
  return class Hanoi extends L.Scene {
    async construct() {
      const x = i => (i - 1) * 4
      const y = n => -1.7 + n * .7
      const pegs = [[3], [2, 1], []]
      const disks = {}
      await this.step('block', { caption: 'Only a top disk can move. Put disk 1 on C. Can disk 3 follow it?' })
      pegs.forEach((stack, i) => {
        this.add(new L.Rectangle({ width: .12, height: 3, fill: L.GREY }).moveTo([x(i), -.5]),
          new L.Text('ABC'[i], { fontSize: .55 }).moveTo([x(i), -2.75]))
        stack.forEach((n, level) => {
          disks[n] = new L.Group(
            new L.Rectangle({ width: 1 + n * .75, height: .64, cornerRadius: .18, fill: n === 3 ? L.GOLD : L.BLUE }),
            new L.Text(String(n), { fontSize: .45, color: L.BLACK })
          ).moveTo([x(i), y(level)])
          this.add(disks[n])
        })
      })
      const move = async (a, b) => {
        const n = pegs[a].at(-1)
        if (n > pegs[b].at(-1)) {
          this.state = { pegs, blockedBy: pegs[b].at(-1) }
          await this.play(new L.Indicate(disks[pegs[b].at(-1)]))
          return
        }
        for (const point of [[x(a), 2], [x(b), 2], [x(b), y(pegs[b].length)]])
          await this.play(disks[n].animate.moveTo(point), { runTime: .35 })
        pegs[b].push(pegs[a].pop())
        this.state = { pegs }
      }
      await move(1, 2)
      await move(0, 2)
      await this.step('clear', { caption: 'A larger disk cannot rest on a smaller one. Send 1 back to B. Now 3 is uncovered and C is empty.' })
      await move(2, 1)
      await this.step('land', { caption: 'Disk 3 can land. The two small disks had to wait together on B. They still need a second trip.' })
      await move(0, 2)
      await this.step('rebuild', { caption: 'Use A for disk 1 while disk 2 moves to C. Then put 1 on top.' })
      await move(1, 0)
      await move(1, 2)
      await move(0, 2)
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;color:#223846;text-align:center}
    section{display:flex;gap:.4em;margin-bottom:1em}
    article{flex:1}
    div{display:flex;flex-direction:column-reverse;align-items:center;gap:2px;height:110px;
      background:linear-gradient(#789,#789) center / 4px 100% no-repeat;border-bottom:4px solid #789}
    b{display:block;background:#96d9ee;padding:.2em 0;border-radius:8px}
    button{font:inherit;padding:.4em}
    output{display:block;margin-top:.8em}
    </style><strong>Can disk 3 reach C?</strong>
    <p>Move one top disk at a time. A larger disk cannot land on a smaller disk.</p>
    <section>${[...'ABC'].map(k=>'<article><div></div><button>'+k+'</button></article>').join('')}</section>
    <button id="restart">Reset</button>
    <output></output>
    <script>
    const buttons=[...document.querySelectorAll('article button')]
    let pegs, source
    function draw(message){
      document.querySelectorAll('div').forEach((el,i)=>{
        el.innerHTML=pegs[i].map(n=>'<b style="width:'+(25+n*24)+'%;background:'+(n===3?'#ffc36e':'#96d9ee')+'">'+n+'</b>').join('')
        buttons[i].textContent=(source==null?'From ':source===i?'Cancel ':'To ')+'ABC'[i]
      })
      document.querySelector('output').value=message
    }
    buttons.forEach((button,i)=>button.onclick=()=>{
      if(source==null){
        if(!pegs[i].length)return draw('That peg is empty.')
        source=i
        return draw('Where should disk '+pegs[i].at(-1)+' land?')
      }
      const a=source, n=pegs[a].at(-1)
      source=null
      if(a===i)return draw('Select a top disk.')
      if(n>pegs[i].at(-1))return draw('Blocked. Disk '+n+' cannot land on '+pegs[i].at(-1)+'.')
      pegs[i].push(pegs[a].pop())
      draw(pegs[2].length===3?'Solved. The two smaller disks made their second trip.':
        pegs[0].at(-1)===3&&!pegs[2].length?'All smaller disks wait on B. Try A to C.':'Moved disk '+n+'.')
    })
    const reset=()=>{pegs=[[3],[2],[1]];source=null;draw('Try A to C. Then clear the landing and try again.')}
    document.querySelector('#restart').onclick=reset
    reset()
    </script>`
}

export const review = {
  claim: 'Why does exposing disk 3 still leave its direct move to C blocked?',
  lantern: 'Lifting a single disk above the posts separates a blocked landing from a completed move. The remaining moves play automatically.',
  plain: 'Start with disk 1 in the way and choose either peg for its next move. The board updates instantly, so the route is implicit.',
  rayner: 'The full solution counts both transfers. The revised parking step invites a detour onto C and back to isolate the landing constraint.',
  lesson: 'Test both conditions for one move. Change destination occupancy while the moving disk remains uncovered.',
}
