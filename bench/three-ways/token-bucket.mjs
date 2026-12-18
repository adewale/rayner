// R1-R5 empty the five-token bucket at time zero.
function replay(rate) {
  let balance=0, time=0
  return [0,.5,1,1].map((at,i)=>{
    const found=Math.min(5,balance+(at-time)*rate)
    const ok=found>=1
    time=at
    balance=found-Number(ok)
    return {id:'R'+(6+i),at,found,after:balance,status:ok?200:429}
  })
}

export function lantern(L){
  return class Refill extends L.Scene {
    async construct(){
      const t=(s,x,y,color=L.WHITE)=>new L.Text(s,{fontSize:.48,color}).moveTo([x,y])
      const runs=[1,2].map(replay)
      const centers=[-1.25,3.95]
      const show=async (i)=>{
        const y=1.52-i*1.43
        const {id,at}=runs[0][i]
        this.add(t(id+'   '+at+' s',-5.26,y))
        for(const [j,x] of centers.entries()){
          const {found,after,status}=runs[j][i]
          const color=status===200?L.TEAL:L.ORANGE
          this.add(new L.Rectangle({width:2,height:.62,stroke:L.GREY}).moveTo([x-1,y]))
          if(found) await this.play(new L.Create(new L.Rectangle({width:2*found,height:.62,fill:color,stroke:'none'}).moveTo([x-2+found,y])),{runTime:.48})
          this.add(t(String(status),x+.76,y,color),t(String(after),x+2,y))
        }
        this.state={one:runs[0].slice(0,i+1),two:runs[1].slice(0,i+1)}
      }
      await this.step('empty',{caption:'Five simultaneous spends empty both buckets. The sixth arrives with no refill time. Each bar holds one token.'})
      this.add(t('Found    Code   Left',-1.25,2.55),t('Found    Code   Left',3.95,2.55),
        t('1 token / s',-1.25,3.35,L.BLUE),t('2 tokens / s',3.95,3.35,L.BLUE))
      await show(0)
      await this.step('half',{caption:'At half a second one bucket holds half a token. The refusal preserves it. The faster bucket spends its full token.'})
      await show(1)
      await this.step('same-time',{caption:'Both reach one token at one second. R8 spends it. R9 arrives at that same instant and finds zero.'})
      await show(2)
      await show(3)
    }
  }
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.5 system-ui;color:#153447;padding:2%}
  select{font:inherit}table{width:100%;text-align:left;margin:1em 0;border-collapse:collapse}
  td{border-top:1px solid #b2c8ce;padding:.6em 0}meter{width:4em;display:block}
  </style><b>Five tokens spent at once. What can R7 spend?</b>
  <p><label>Tokens per second <select><option>1</option><option>2</option><option>4</option></select></label></p>
  <table><thead><tr><th>Call</th><th>Time</th><th>Found</th><th>HTTP</th><th>Left</th></tr></thead><tbody></tbody></table>
  <output></output>
  <script>
  const replay=${replay}, pick=document.querySelector('select')
  function draw(){
    const rows=replay(+pick.value)
    document.querySelector('tbody').innerHTML=rows.map(r=>
      '<tr><td>'+r.id+'</td><td>'+r.at+'s</td><td>'+r.found+'<meter min="0" max="3" value="'+r.found+'"></meter></td>'+
      '<td style="color:'+(r.status===200?'#086352':'#a4300f')+'">'+r.status+'</td><td>'+r.after+'</td></tr>').join('')
    document.querySelector('output').textContent='R7 leaves '+rows[1].after+'. R8 adds '+pick.value/2+' in half a second. R9 adds zero because the clock stands still.'
  }
  pick.onchange=draw
  draw()
  </script>`
}

export const review={
  claim:'When refill doubles, why can R7 change while R6 and R9 still fail?',
  lantern:'One-token bars reveal half a token carried through a refusal. The comparison stops at two tokens per second.',
  plain:'The four-token setting lets R9 pass on leftover credit even with zero elapsed time.',
  rayner:'The gauge spans the full burst and cap. The refill caption now connects the before and after values across the equal timestamps.',
  lesson:'Place pre-spend and post-spend balances beside each other. A refusal can preserve fractional credit.'
}
