// Endpoints on the same parallel, 120 degrees of longitude apart.
// Their plane through the centre gives tan(lat) = tan(start) cos(lon) / cos(60°).
function compare(latitude) {
  const a = latitude * Math.PI / 180, d = Math.PI / 3
  const arc = 2 * Math.asin(Math.sin(d) * Math.cos(a))
  const points = Array.from({length:81}, (_,i) => {
    const lon = (i / 40 - 1) * d
    const y = Math.asinh(Math.tan(a) * Math.cos(lon) / Math.cos(d))
    return [lon, y - Math.asinh(Math.tan(a))]
  })
  return { points, shortest: Math.round(6371*arc), ruler: Math.round(6371*2*d*Math.cos(a)) }
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const plot = async (latitude, y) => {
        const {points, shortest, ruler} = compare(latitude)
        this.state[latitude] = {shortest,ruler}
        const arc = new L.VMobject({stroke:L.GOLD,strokeWidth:.08})
        for (const [i,[lon,dy]] of points.entries()) {
          const p = [lon * 4 - 2, y + dy * 4]
          if (i) arc.addLineTo(p)
          else arc.startNewPath(p)
        }
        this.add(new L.Line([-2-4*Math.PI/3,y],[-2+4*Math.PI/3,y],{stroke:L.BLUE,strokeWidth:.17}),
          new L.Text(latitude+'° N').moveTo([4.55,y+1.45]),
          new L.Text('String  '+shortest+' km',{color:L.GOLD}).moveTo([4.55,y+.75]),
          new L.Text('Ruler  '+ruler+' km',{color:L.BLUE}).moveTo([4.55,y]))
        await this.play(new L.Create(arc))
      }
      await this.step('north', {caption:'On Mercator, keep both pins at 45° north. The shortest arc bows into the stretched north.'})
      await plot(45,.5)
      await this.step('equator', {caption:'Keep 120° between the pins. At the equator the parallel itself passes through a plane containing Earth’s centre.'})
      await plot(0,-2.9)
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#233846}svg{width:100%;max-height:220px}output{display:block;margin:8px 0}</style>
  <label>Both pins <input type=range min=-60 max=60 value=45 step=5> <b></b></label>
  <svg viewBox="0 0 360 220"><path d="M12 110 H348" stroke="#2079ae" stroke-width="8"/><polyline fill="none" stroke="#b94512" stroke-width="3"/></svg>
  <output></output>Mercator, 120° apart. The straight blue line follows a parallel. The orange string follows a plane through Earth’s centre. Try 0°, then move south.
  <script>
  ${compare}
  const slider = document.querySelector('input')
  function draw(){
    const {points,shortest,ruler}=compare(+slider.value)
    document.querySelector('b').textContent=slider.value+'° latitude'
    document.querySelector('polyline').setAttribute('points',points.map(([x,y])=>[180+x*504/Math.PI,110-y*504/Math.PI]).join(' '))
    document.querySelector('output').textContent='String '+shortest+' km · Ruler '+ruler+' km'
  }
  slider.oninput=draw
  draw()
  </script>`
}

export const review = {
  claim: 'With fixed longitude separation, a Mercator ruler ties the shortest route on the equator and loses on the 45th parallel.',
  lantern: 'Aligned baselines make the added bow visible but omit absolute map position.',
  plain: 'Moving the pins south reverses the bow. The readout measures distances on a sphere.',
  rayner: 'Turning the globe explains the route plane, and reading the scale bars in reverse explains map distance.',
  lesson: 'Hold the longitudes fixed while testing when the two routes coincide.'
}
