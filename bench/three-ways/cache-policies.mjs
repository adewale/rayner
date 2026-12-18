function compare(tail) {
  const run = newest => {
    const order = [], log = []
    for (const key of 'ABCD'+tail) {
      const at = order.indexOf(key)
      if (at >= 0) order.splice(at,1)
      else if (order.length===3) order.splice(newest?0:2,1)
      order.unshift(key)
      log.push({key,hit:at>=0,order:order.join('')})
    }
    return log.slice(3)
  }
  return { LRU:run(false), MRU:run(true) }
}

export function lantern(L) {
  return class Scan extends L.Scene {
    async construct() {
      const label = (s,x,y,color) => new L.Text(s,{font:'mono',fontSize:.57,color}).moveTo([x,y])
      await this.step('fork', { caption: 'After A B C D both caches have zero hits. LRU dropped A. MRU dropped C. Newest is on the left.' })
      const base = compare('')
      this.state = base
      this.add(label('After D',-4,3),label('LRU   '+base.LRU[0].order,0,3),label('MRU   '+base.MRU[0].order,4.7,3))
      await this.play(new L.Create(new L.Line([-6,2.35],[6,2.35])))
      for (const [tail,y] of [['ABCD',1.4],['CDCD',-1.6]]) {
        const log = compare(tail)
        if (tail==='ABCD')
          await this.step('scan', { caption: 'Repeat A B C D. Each LRU miss costs the next key. Filled circles mark hits.' })
        else
          await this.step('pair', { caption: 'Restart after D and alternate C and D. Now MRU evicts the next request every time.' })
        this.state = {...this.state, [tail]:log}
        for (const [p,dy] of [['LRU',0],['MRU',-1.1]])
          this.add(label(p,-5,y+dy))
        for (const [i,key] of [...tail].entries()) {
          await this.play(...['LRU','MRU'].map((p,j)=>{
            const hit=log[p][i+1].hit
            const x=2*i-3, h=y-j*1.1
            return new L.FadeIn(new L.Group(
              new L.Circle({radius:.46,fill:hit?L.TEAL:'none',stroke:hit?L.TEAL:L.GREY}).moveTo([x,h]),
              label(key,x,h,hit?L.BLACK:L.WHITE)))
          }),{runTime:.4})
        }
        for (const [i,p] of ['LRU','MRU'].entries())
          this.add(label(log[p].filter(r=>r.hit).length+' hits',5.4,y-1.1*i))
      }
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;color:#183649;text-align:center}
    table{margin:1em auto;text-align:center}td,th{padding:.4em}
    td{background:#e5edf4}td.hit{background:#a8e8ce}button{font:inherit;padding:.4em}
    </style>
    <strong>Three slots after A B C D</strong>
    <p>Which four requests give more hits?</p>
    <button>ABCD</button> <button>CDCD</button>
    <output></output>
    <p>Newest first. LRU drops the oldest item. MRU drops the newest.</p>
    <script>
    const compare=${compare.toString()}
    function show(tail){
      const log=compare(tail)
      const cell=r=>'<td class="'+(r.hit?'hit':'')+'">'+r.order+' · '+(r.hit?'hit':'miss')+'</td>'
      document.querySelector('output').innerHTML='<table><tr><th>Key</th><th>LRU</th><th>MRU</th></tr>'+
        log.LRU.map((r,i)=>'<tr><th>'+(i?r.key:'D (4th)')+'</th>'+cell(r)+cell(log.MRU[i])+'</tr>').join('')+
        '</table>'+['LRU','MRU'].map(p=>p+' '+log[p].filter(r=>r.hit).length+' hits').join(' / ')
    }
    document.querySelectorAll('button').forEach(b=>b.onclick=()=>show(b.textContent))
    show('ABCD')
    </script>`
}

export const review = {
  claim: 'Can the winner reverse when only the requests after D change?',
  lantern: 'Aligned hit marks keep the two continuations visible. The intermediate eviction orders are hidden.',
  plain: 'A table preserves each cache order so a miss can be traced to the previous row. Switching replaces the prior run.',
  rayner: 'Both caches accept the same live requests. The revised first eviction invites a reset and one-key tests of both possible leads.',
  lesson: 'Let readers branch from the same prefix. Check the first unequal hit before comparing totals.',
}
