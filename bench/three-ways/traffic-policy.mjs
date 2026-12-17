// Under Local with equal node weights, empty nodes drop out before the pod split.
function divide(counts) {
  const active=counts.filter(Boolean).length
  return counts.map(n=>({node:n ? 1/active : 0, pods:Array(n).fill(1/(active*n))}))
}

export function lantern(L){
  return class Local extends L.Scene {
    async construct(){
      const word=(s,x,y,c=L.WHITE)=>new L.Text(s,{fontSize:.48,color:c}).moveTo([x,y])
      const split=(counts,y)=>{
        const parts=divide(counts)
        const items=[word(counts.join(' / '),-4.8,y+1.02)]
        let x=-6
        parts.forEach(({node,pods},i)=>{
          if(!node)return
          const width=12*node,color=i===0?L.TEAL:L.GOLD
          items.push(word('Node '+(i+1)+'   1/2',x+width/2,y+.34,color))
          for(const share of pods){
            const w=12*share
            items.push(new L.Rectangle({width:w-.05,height:1,stroke:'none',fill:color}).moveTo([x+w/2,y-.68]),
              word('1/'+Math.round(1/share),x+w/2,y-.68,L.BLACK))
            x+=w
          }
        })
        return new L.Group(...items)
      }
      await this.step('asymmetric',{caption:'Under Local, the empty third node gets nothing. One healthy node divides its half three ways, the other gives its half to one pod.'})
      this.add(word('Local   /   long-run share per pod',0,3.43))
      await this.play(new L.FadeIn(split([3,1,0],1.66)))
      this.state={before:divide([3,1,0])}
      await this.step('rebalanced',{caption:'Move one pod to Node 2. Both nodes still get half. Now each pod gets a quarter.'})
      await this.play(new L.Create(new L.Line([0,1.63],[0,-3.12],{stroke:L.WHITE,strokeWidth:.04})))
      await this.play(new L.FadeIn(split([2,2,0],-1.89)))
      this.state={...this.state,after:divide([2,2,0])}
    }
  }
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.5 system-ui;color:#153447;padding:2%}
  section{display:flex;margin:1.2em 0}article{min-width:0;text-align:center}
  div{display:flex;gap:2px;background:white}b{flex:1;line-height:4;background:#99ded0}
  article:nth-child(2) b{background:#f8cb75}button{font:inherit;padding:.45em}
  </style><b style="background:none;line-height:1">Local · four pods, two healthy nodes</b>
  <p>Each healthy node receives half the traffic. Node 3 has no pods and receives none.</p>
  <section></section><button></button><p><output></output></p>
  <script>
  const divide=${divide}, move=document.querySelector('button')
  let balanced=false
  function draw(){
    const nodes=divide(balanced?[2,2,0]:[3,1,0])
    document.querySelector('section').innerHTML=nodes.map(({node,pods},i)=>!node?'':'<article style="width:'+node*100+'%">Node '+(i+1)+
      ' · ½<div>'+pods.map(p=>'<b>1/'+Math.round(1/p)+'</b>').join('')+'</div></article>').join('')
    move.textContent=balanced?'Return one pod to Node 1':'Move one pod to Node 2'
    const ratio=nodes[1].pods[0]/nodes[0].pods[0]
    document.querySelector('output').textContent='Long-run traffic per pod on Node 2 is '+ratio+'× that on Node 1.'
  }
  move.onclick=()=>{balanced=!balanced;draw()}
  draw()
  </script>`
}

export const review={
  claim:'Can Local balance four pods without changing node weights?',
  lantern:'A common midpoint holds both half shares fixed across the two placements. The third node is excluded.',
  plain:'Moving one pod redivides the same width and updates the ratio. This isolates Local and omits the Cluster path.',
  rayner:'The network diagram also follows the source address. The comparison caption now describes a one-pod move between two placements.',
  lesson:'Compare placements at a fixed policy before switching policies. Node weights and pod counts have different effects.'
}
