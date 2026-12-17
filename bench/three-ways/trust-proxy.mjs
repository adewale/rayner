// Walk from the socket through the forwarded entries in reverse header order.
function walk(cdn,list) {
  const route=[['Balancer','10.0.0.5']]
  if(cdn) route.push(['CDN','192.0.2.10'])
  route.push(['Sender','198.51.100.9'],['Claim','1.2.3.4'])
  const stop=route.findIndex(([,ip],i)=>list?!['10.0.0.5','192.0.2.10'].includes(ip):i===2)
  return {route,stop,ip:route[stop][1]}
}

export function lantern(L){
  return class Proxy extends L.Scene {
    async construct(){
      const t=(s,x,y,c=L.WHITE)=>new L.Text(s,{fontSize:.45,color:c}).moveTo([x,y])
      const x=i=>-4.86+i*3.24
      const row=async(y,name,cdn,list)=>{
        const r=walk(cdn,list)
        this.add(t(name+'    /    req.ip = '+r.ip,0,y+.72))
        r.route.forEach(([label,ip],i)=>{
          const c=i>r.stop?'#9aafbd':i===r.stop?L.GOLD:L.BLUE
          this.add(t(label,x(i),y,c),t(ip,x(i),y-.58,c))
        })
        const cursor=new L.Rectangle({width:3.06,height:1.21,stroke:L.GOLD,cornerRadius:.1}).moveTo([x(0),y-.29])
        this.add(cursor)
        for(let i=1;i<=r.stop;i++)await this.play(cursor.animate.moveTo([x(i),y-.29]),{runTime:.65})
        this.state={...this.state,[name]:r}
      }
      await this.step('cdn',{caption:'Start at the socket. Trust two positions, the balancer and CDN. Express stops on the sender before the supplied claim.'})
      await row(2.68,'Two positions via CDN',true,false)
      await this.step('direct',{caption:'Remove the CDN. Position two now contains the sender. Skipping it leaves the supplied claim.'})
      await row(.14,'Two positions direct',false,false)
      await this.step('addresses',{caption:'Trust just the known proxies by address. On the same short route Express stops at the sender again.'})
      await row(-2.4,'Known proxies direct',false,true)
    }
  }
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;color:#18304a;padding:2%}
  label{display:block;margin:.6em 0}ol{padding-left:1.4em}
  li{padding:.5em;margin:.18em 0;background:#ecf3f7}li[aria-current]{background:#ffe6a8}
  code{display:block}output{font-weight:bold}
  </style><b>Walk from the Express socket</b>
  <label><input type="checkbox" checked> Include the CDN</label>
  <label><input type="checkbox"> Trust two known proxy addresses instead of two positions</label>
  <ol></ol><output></output><p>The sender supplied the claim. Each proxy appends the address it saw.</p>
  <script>
  const walk=${walk}, [cdn,list]=document.querySelectorAll('input')
  function draw(){
    const {route,stop,ip}=walk(cdn.checked,list.checked)
    document.querySelector('ol').innerHTML=route.map(([who,address],i)=>
      '<li'+(i===stop?' aria-current="step"':'')+'>'+who+' · '+(i<stop?'trusted':i===stop?'stop':'unread')+'<code>'+address+'</code></li>').join('')
    document.querySelector('output').textContent='req.ip = '+ip+' ('+route[stop][0]+')'
  }
  cdn.onchange=list.onchange=draw
  draw()
  </script>`
}

export const review={
  claim:'Who occupies the second trusted position when a request skips the CDN?',
  lantern:'The cursor repeats the same two jumps across a shorter chain, then stops earlier with known proxy addresses.',
  plain:'Two independent switches expose the route and rule. The fixed address pair covers only these example proxies.',
  rayner:'The Express comparison includes ranges and recorded outputs. Its caption now tells the reader where to start counting and which position changes.',
  lesson:'A correct address on one route proves little. Keep the sender and claim fixed and test a shorter route.'
}
