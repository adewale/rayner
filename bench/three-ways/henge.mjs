// Manhattan latitude, geometric sunset, circular orbit, phase measured from June solstice.
function sweep() {
  const r = Math.PI / 180
  const k = Math.sin(23.44*r) / Math.cos(40.75*r)
  return Array.from({length:181},(_,i)=>Math.asin(k*Math.cos((2*i-180)*r))/r)
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const directions = sweep(), point=(i,d)=>[i/16-5.625,d*.069]
      const curve = new L.VMobject({stroke:L.GOLD,strokeWidth:.08})
      directions.forEach((d,i)=>i?curve.addLineTo(point(i,d)):curve.startNewPath(point(i,d)))
      const street = d => new L.Line(point(0,d),point(180,d),{stroke:L.BLUE,strokeWidth:.055})
      await this.step('twice',{caption:'The gold sunset curve passes the blue street direction twice, bracketing June. Angles are north of west.'})
      this.state={street:29,peak:directions[90],crossings:2}
      const line=street(29), label=new L.Text('Street 29°    /    Two alignments',{color:L.BLUE}).moveTo([0,3.45])
      for (const x of [-5.625,0,5.625]) this.add(new L.Text(x ? 'Dec' : 'June').moveTo([x,-3]))
      this.add(line,label)
      await this.play(new L.Create(curve,{runTime:2}))
      const x=Math.acos(Math.sin(29*Math.PI/180)/Math.sin(directions[90]*Math.PI/180))*90/Math.PI
      const dots=new L.Group(...[90-x,90+x].map(i=>new L.Dot({color:L.TEAL,radius:.14}).moveTo(point(i,29))))
      await this.play(new L.FadeIn(dots))
      await this.step('miss',{caption:'Rotate only the street. At 36° it points farther north than even the June sunset.'})
      this.state={street:36,peak:directions[90],crossings:0}
      await this.play(new L.FadeOut(dots),new L.FadeOut(label),new L.Transform(line,street(36)))
      this.add(new L.Text('Street 36°    /    No alignment',{color:L.BLUE}).moveTo([0,3.45]))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#203342}svg{display:block;width:100%;max-height:225px}output{display:block}</style>
  <label>Street north of west <input type=range min=0 max=40 value=29></label>
  <svg viewBox="0 0 360 216"><polyline fill="none" stroke="#c05700" stroke-width="3"/><path stroke="#125f9f" stroke-width="2"/><g fill="#203342"><text x="4" y="210">Dec</text><text x="162" y="210">June</text><text x="326" y="210">Dec</text></g></svg>
  <output></output>Orange tracks sunset at Manhattan’s latitude on a flat horizon without refraction. Move the blue street from due west past the June peak. This ideal year gives directions, not exact dates.
  <script>
  ${sweep}
  const street=document.querySelector('input'), directions=sweep()
  document.querySelector('polyline').setAttribute('points',directions.map((d,i)=>[i*2,100-2.25*d]).join(' '))
  function draw(){
    const d=+street.value, peak=directions[90]
    document.querySelector('path').setAttribute('d','M0 '+(100-2.25*d)+' H360')
    document.querySelector('output').textContent=d+'° · Peak '+peak.toFixed(1)+'° · '+(d<peak?'Two crossings':'No crossing')
  }
  street.oninput=draw
  draw()
  </script>`
}

export const review = {
  claim: 'At Manhattan’s latitude 29° north of west is reached twice, whereas 36° is out of reach.',
  lantern: 'A fixed curve and moving line isolate orientation. The two points disappear before the line moves.',
  plain: 'The street slider closes the separation continuously to within one degree of the limit.',
  rayner: 'The new caption distinguishes touching a smooth peak from crossing twice. Real evenings still use the ephemeris.',
  lesson: 'Hold the sky fixed when testing the street. Distinguish a continuous direction curve from sampled dates.'
}
