const starts = [{query:'ca',hits:2},{query:'cat',hits:1},{query:'ca',hits:8}]

export function lantern(L) {
  return class RepeatedQuery extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,size=.52) => new L.Text(s,{fontSize:size,color}).moveTo([x,y])
      const x = n => (n-2)*4.2
      const logs = {text:[],ticket:[]}
      const land = async n => {
        const result = starts[n-1]
        const path = new L.Arrow([x(n),1.98],[x(n),.63],{stroke:L.BLUE})
        await this.play(new L.Create(path))
        this.add(text(result.hits+' hits',x(n),.18,L.BLUE))
        const moves = []
        for (const [rule,target,accept] of [['text',-3,result.query===starts.at(-1).query],['ticket',3,n===starts.length]]) {
          if (!accept) continue
          const token = text(String(result.hits),x(n),-.36,L.GOLD,.86)
          if (logs[rule].length) this.remove(displays[rule])
          logs[rule].push(result.hits)
          displays[rule] = token
          moves.push(token.animate.moveTo([target,-2.58]))
        }
        if (moves.length) await this.play(...moves, {runTime: 1})
        else this.add(text('Neither matches',0,-.45,L.ORANGE,.42))
        this.state = {arrived:n,latest:starts.length,writes:structuredClone(logs)}
      }
      const displays={}
      await this.step('latest',{caption:'Type ca, cat, ca. The third reply arrives first and passes both checks.'})
      this.add(text('Requests in typing order',0,3.35))
      starts.forEach((r,i)=>this.add(text('#'+(i+1)+'  '+r.query,x(i+1),2.54,i===2?L.GOLD:L.WHITE)))
      for(const [target,title] of [[-3,'Query = ca'],[3,'Ticket = 3']]){
        this.add(text(title,target,-1.36),
          new L.Rectangle({width:4,height:1.43,stroke:L.GOLD,cornerRadius:.15}).moveTo([target,-2.58]))
      }
      await land(3)
      await this.step('different',{caption:'Ticket 2 searched for cat. Neither check lets it change the page.'})
      await land(2)
      await this.step('same',{caption:'Ticket 1 says ca again. Its two hits overwrite eight only on the page that checks the query.'})
      await land(1)
    }
  }
}

export function plain() {
  return `<!doctype html><style>
  body{font:16px/1.5 system-ui;color:#173447;padding:2%}
  button{font:inherit;padding:.42em;margin:.15em 0}section{display:flex;gap:.7em}
  section p{flex:1;text-align:center;background:#edf4f8;padding:.6em}
  b{display:block;color:#164b69;font-size:1.4em}li{padding:.2em}
  </style><strong>Typed in order · ca → cat → ca</strong>
  <p>Choose the next reply. Try 3, 2, 1.</p><nav></nav>
  <section aria-live="polite"><p>Text = ca<b>—</b></p><p>Ticket = 3<b>—</b></p></section>
  <ol></ol><button id="reset">Restart</button>
  <script>
  const jobs=${JSON.stringify(starts)}
  const [textPage,ticketPage]=document.querySelectorAll('b')
  const nav=document.querySelector('nav'), log=document.querySelector('ol')
  function start(){
    nav.replaceChildren()
    log.replaceChildren()
    textPage.textContent=ticketPage.textContent='—'
    jobs.forEach(({query,hits},i)=>{
      const button=document.createElement('button')
      button.textContent='Reply '+(i+1)+' · '+query
      nav.append(button)
      new Promise(resolve=>button.onclick=()=>{button.disabled=true;resolve(hits)}).then(count=>{
        if(query===jobs.at(-1).query) textPage.textContent=count
        if(i===jobs.length-1) ticketPage.textContent=count
        const row=document.createElement('li')
        row.textContent='#'+(i+1)+' returned '+count+' → displays '+textPage.textContent+' / '+ticketPage.textContent
        log.append(row)
      })
    })
  }
  document.querySelector('#reset').onclick=start
  start()
  </script>`
}

export const review = {
  claim:'Can checking the query prevent an old response from overwriting a newer one for identical text?',
  lantern:'A single reply travels to both readouts or just one. The fixed reverse order ends on the disagreement.',
  plain:'Resolving three promises by hand lets both pages end on eight after differing earlier. The log preserves that difference.',
  rayner:'The repeated-query table records both histories. The caption asks the reader to cover ticket numbers and identify the newer reply.',
  lesson:'Check each publication. Equal final displays can hide different writes.'
}
