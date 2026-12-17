// Uniform orbit. The clock tracks orbital longitude t, the sundial its equatorial projection.
function noon(step, tilt) {
  const t = step * Math.PI / 180, a = tilt * Math.PI / 180
  const ra = Math.atan2(Math.sin(t) * Math.cos(a), Math.cos(t))
  return [720 / Math.PI * Math.atan2(Math.sin(t-ra),Math.cos(t-ra)), 180 / Math.PI * Math.asin(Math.sin(t)*Math.sin(a))]
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const at = ([m,d]) => [.28*m,.121*d]
      const loop = new L.VMobject({stroke:L.BLUE,strokeWidth:.07})
      for (let i=0;i<=360;i+=3) {
        const p=at(noon(i,23.44))
        if (i) loop.addLineTo(p)
        else loop.startNewPath(p)
      }
      await this.step('upright',{caption:'Photograph at clock noon on a circular orbit. With an upright axis all exposures coincide.'})
      this.state = {tilt:0, sample:noon(45,0)}
      const dot = new L.Dot({radius:.16,color:L.GOLD})
      this.add(new L.Line([0,-3],[0,3],{stroke:L.GREY}),new L.Text('Sundial noon').moveTo([0,-3.5]))
      await this.play(new L.FadeIn(dot))
      await this.step('tilt',{caption:'Tilt the axis. The Sun returns to the same declination on the way down, but the sundial changes sides.'})
      const [a,b]=[45,135].map(i=>noon(i,23.44))
      this.state = {tilt:23.44, ascending:a, descending:b}
      await this.play(new L.FadeOut(dot), new L.Create(loop,{runTime:2}))
      this.add(new L.Line(at(a),at(b),{stroke:L.GOLD}),
        new L.Text('11:50').moveTo([-4.4,at(b)[1]]),new L.Text('12:10').moveTo([4.4,at(a)[1]]))
      for (const p of [a,b]) this.add(new L.Dot({radius:.15,color:L.GOLD}).moveTo(at(p)))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#12354a}svg{width:100%;max-height:225px}output{display:block}</style>
  Circular orbit · <label>Tilt <input type=range min=0 max=25 value=23></label>
  <svg viewBox="0 0 320 225"><path d="M160 5 V220" stroke="#999"/><g fill="#11648c"></g><path id="span" stroke="#c45009" stroke-width="4" stroke-linecap="round"/></svg>
  <output></output>At clock noon, compare two days equally far from June solstice. Height shows declination. Left means the sundial runs behind. Set tilt to zero.
  <script>
  ${noon}
  const tilt=document.querySelector('input')
  function draw(){
    const points = Array.from({length:120},(_,i)=>noon(i*3,+tilt.value))
    const [m,d]=noon(45,+tilt.value)
    document.querySelector('g').innerHTML=points.map(([x,y])=>'<circle cx="'+(160+x*11)+'" cy="'+(112-4*y)+'" r="2"/>').join('')
    document.querySelector('#span').setAttribute('d','M'+(160-11*m)+' '+(112-4*d)+' H'+(160+11*m))
    document.querySelector('output').textContent=tilt.value+'° tilt · Orange span at '+d.toFixed(1)+'° N = '+(2*m).toFixed(1)+' minutes'
  }
  tilt.oninput=draw
  draw()
  </script>`
}

export const review = {
  claim: 'Tilt alone separates two equal-declination clock noons by about twenty sundial minutes.',
  lantern: 'Tracing the two loops ends with a chord between two positions photographed at the same clock time.',
  plain: 'A continuous tilt slider changes the width of the chord and collapses it to a point.',
  rayner: 'The camera and graph connect one pair of dates to real clock readings. The caption now measures the loop across.',
  lesson: 'Ask for a matched-height pair and its signed time offsets before introducing the oval orbit.'
}
