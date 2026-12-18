const ref = 'op://Personal/Cloud API/credential'
const keys = ['secret-cloud-api', 'secret-cloud-new']

export function lantern(L) {
  return class Rotation extends L.Scene {
    async construct() {
      const label = (s,x,y,color = L.WHITE) =>
        new L.Text(s,{font:'mono',fontSize:.49,color}).moveTo([x,y])
      const field = (s,x,y,color) => new L.Group(
        new L.Rectangle({width:5.7,height:1.2,cornerRadius:.18,stroke:color}).moveTo([x,y]),
        label(s,x,y,color))
      await this.step('launch',{caption:'The agent passes a reference. At launch op reads the vault and gives the app a value.'})
      this.add(label('Agent sends the same reference',0,3.25),label(ref,0,2.45,L.BLUE),
        label('Vault now',0,1.42),label('First launch',-3.4,-1.93))
      const value = field(keys[0],0,.38,L.TEAL)
      this.add(value)
      const launch = async (x,color) => {
        const copy = value.copy()
        await this.play(new L.Create(new L.Arrow([0,-.36],[x,-1.39],{stroke:color})))
        await this.play(copy.animate.moveTo([x,-2.98]), {runTime: 1})
      }
      await launch(-3.4,L.TEAL)
      this.state = {ref,vault:keys[0],launches:[keys[0]]}
      await this.step('rotate',{caption:'Rotate the fictional key and run the same command again. Only the new launch reads the replacement.'})
      await this.play(new L.Transform(value,field(keys[1],0,.38,L.GOLD)))
      this.add(label('Second launch',3.4,-1.93))
      await launch(3.4,L.GOLD)
      this.state = {ref,vault:keys[1],launches:[...keys]}
    }
  }
}

export function plain() {
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;color:#173c41;padding:2%;background:#f6faf9}
  code,strong{background:#d8efea;display:block;padding:.5em;overflow-wrap:anywhere}
  button{font:inherit;padding:.35em .65em;margin:.6em .3em .2em 0}
  li{padding:.3em}li:last-child{color:#945409;font-weight:bold}
  </style><b>Which key reaches the app?</b>
  <p>Agent → op <code>API_KEY="${ref}"</code></p>
  Fictional vault value <strong id="vault"></strong>
  <button id="rotate">Rotate key</button><button id="run">Launch app</button>
  <p>App environments at launch</p><ol id="log" aria-live="polite"></ol>
  <script>
  const keys=${JSON.stringify(keys)}, vault=document.querySelector('#vault')
  let version=0
  vault.textContent=keys[0]
  document.querySelector('#rotate').onclick=()=>{
    version++
    vault.textContent=keys[version] || 'secret-cloud-v'+(version+1)
  }
  function launch(){
    const row=document.createElement('li')
    row.textContent='API_KEY='+vault.textContent
    document.querySelector('#log').append(row)
  }
  document.querySelector('#run').onclick=launch
  launch()
  </script>Rotate once, then launch again. Earlier launches keep their own copy.`
}

export const review = {
  claim:'Can a copied op reference tell you which key yesterday’s app received?',
  lantern:'Two values travel from the same vault slot to distinct launches. Rotation occurs on cue.',
  plain:'Separate rotate and launch buttons let two launches share a key or skip a version. The vault is fictional.',
  rayner:'The command and both environments show the substitution. The revised caption asks what replaying yesterday’s command proves.',
  lesson:'Keep an earlier launch visible when the vault changes. A current value alone loses that evidence.'
}
