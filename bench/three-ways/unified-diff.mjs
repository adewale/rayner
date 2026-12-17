// One specific interior hunk. The two inserted lines move the candidate to line four.
function scan(moved,edited) {
  const old=['port = 8080','workers = 2','timeout = 30']
  const file=[...(moved?['; settings','name = demo']:[]),'[web]',edited?'port = 8081':old[0],...old.slice(1),'[admin]','port = 9000']
  const tried=[]
  let match=null
  for(const n of [2,3,1,4,5,6]){
    if(n+old.length-1>file.length)continue
    tried.push(n)
    if(old.every((line,i)=>file[n-1+i]===line)){match=n;break}
  }
  return {old,file,tried,match}
}

export function lantern(L){
  return class Match extends L.Scene {
    async construct(){
      const t=(s,x,y,c=L.WHITE)=>new L.Text(s,{fontSize:.46,font:'mono',color:c}).moveTo([x,y])
      const y=n=>3.09-n*.74
      const compare=async r=>{
        this.clear()
        this.add(t('File',-3.45,3.28),t('Old side at line 2',3.4,3.28,L.BLUE))
        r.file.forEach((line,i)=>this.add(t(String(i+1),-6,y(i+1),L.BLUE),t(line,-3.36,y(i+1))))
        r.old.forEach((line,i)=>this.add(t(line,3.4,1.88-i*.74)))
        const frame=new L.Rectangle({width:5,height:2.18,stroke:L.GOLD,strokeWidth:.07}).moveTo([-3.36,y(3)])
        this.add(frame)
        for(const n of r.tried.slice(1)) await this.play(frame.animate.moveTo([-3.36,y(n+1)]),{runTime:.52})
        if(!r.match)await this.play(frame.animate.moveTo([-3.36,y(5)]), {runTime: 1})
        this.add(t('Tried '+r.tried.join(', '),3.4,-1,L.BLUE),
          t(r.match?'Apply at '+r.match:'Refuse',3.4,-2,r.match?L.TEAL:L.ORANGE))
        this.state=r
      }
      await this.step('offset',{caption:'The header suggests line 2. The three old lines moved together. Git searches outward until all match at line 4.'})
      await compare(scan(true,false))
      await this.step('context',{caption:'Keep the two inserted lines and change just the port. Workers still matches. No three-line window fits.'})
      await compare(scan(true,true))
    }
  }
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.4 system-ui;color:#163750;padding:1%}
  label{display:block;margin:.42em 0}table{width:100%;font:clamp(12px,3.7vw,16px) monospace;border-spacing:0}
  td,th{padding:.38em .1em;text-align:left}tr.yes{background:#ceeee4}tr.no{background:#ffe0d6}
  output{display:block;margin:1em 0;font-weight:bold}
  </style><b>@@ -2,3 +2,4 @@</b>
  <label><input type="checkbox" checked> Insert two lines above</label>
  <label><input type="checkbox"> Change port to 8081</label>
  <table><thead><tr><th>#</th><th>File</th><th>Hunk needs</th></tr></thead><tbody></tbody></table>
  <output></output>
  <script>
  const scan=${scan},[moved,edited]=document.querySelectorAll('input')
  function draw(){
    const {old,file,tried,match}=scan(moved.checked,edited.checked)
    const at=match||(moved.checked?4:2)
    document.querySelector('tbody').innerHTML=file.map((line,i)=>{
      const needed=old[i+1-at]
      return '<tr class="'+(!needed?'':line===needed?'yes':'no')+'"><td>'+(i+1)+'</td><td>'+line+'</td><td>'+(needed||'')+'</td></tr>'
    }).join('')
    document.querySelector('output').textContent='Tried '+tried.join(', ')+(match?' → apply at '+match:' → refused. The port differs.')
  }
  moved.onchange=edited.onchange=draw
  draw()
  </script>`
}

export const review={
  claim:'Can a patch fail at the correct offset even if the workers line still matches?',
  lantern:'A moving three-line frame visits each candidate. It keeps the same offset while the port changes.',
  plain:'Independent toggles combine drift and a changed neighbour. The comparison stays aligned on the candidate workers line.',
  rayner:'The full scene also covers duplicate sections. Its revised offset caption asks readers to cover the numbers and compare all three lines.',
  lesson:'Vary offset and context independently. A match needs the unchanged neighbours as well as the removed line.'
}
