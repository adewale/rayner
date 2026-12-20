// Small-swing model seen from above. Bearing is clockwise from the chalk, in
// degrees. Earth's spin about the local vertical is the sine of latitude.
const day = 86164
function reading(latitude, seconds) {
  const fraction = Math.sin(latitude * Math.PI / 180), spin = seconds * 360 / day
  return { latitude, seconds, fraction, spin, bearing: spin * fraction || 0 }
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const sites = [[30, '30° N', -4.6], [0, 'Equator', 0], [-30, '30° S', 4.6]]
      const text = (s, x, y, color = L.WHITE, fontSize = .44) => new L.Text(s, { color, fontSize }).moveTo([x, y])
      const lines = sites.map(([, name, x]) => {
        this.add(new L.Circle({ radius: 1.7, stroke: L.GREY }).moveTo([x, .6]),
          new L.Line([x, -1.1], [x, 2.3], { stroke: L.GREY, strokeWidth: .03 }), text(name, x, 2.85))
        return new L.Line([x, -.9], [x, 2.1], { stroke: L.GOLD, strokeWidth: .07 })
      })
      await this.step('release', { caption: 'Three museums, seen from above. Each bob is released along the grey chalk line, so the gold swing line starts on the chalk.' })
      this.state = { readings: sites.map(([lat]) => reading(lat, 0)) }
      await this.play(...lines.map(l => new L.Create(l)))
      await this.step('quarter', { caption: 'Return after a quarter of a sidereal day, just under six hours. At 30° N the swing line has turned 45° clockwise. At the equator it still lies on the chalk. At 30° S it has turned 45° anticlockwise.' })
      const after = sites.map(([lat]) => reading(lat, day / 4))
      this.state = { readings: after }
      await this.play(...lines.map((l, i) => l.animate.rotate(-after[i].bearing * Math.PI / 180)), { runTime: 2 })
      this.add(...after.map((r, i) => text((r.bearing > 0 ? '+' : '') + Math.round(r.bearing) + '°', sites[i][2], -1.7, L.GOLD)))
      await this.step('sine', { caption: 'Earth turned 90° relative to the stars. Only the part of that spin about the local vertical turns the floor, a fraction equal to the sine of latitude: +1/2, 0 and -1/2 here, the full 90° at the North Pole.' })
      this.state = { readings: after, pole: reading(90, day / 4) }
      await this.play(new L.FadeIn(new L.Group(...after.map((r, i) =>
        text('90° x ' + (r.fraction > 0 ? '+' : '') + r.fraction.toFixed(1) + ' = ' + Math.round(r.bearing) + '°', sites[i][2], -2.6)))))
      this.add(text('Positive = clockwise from above', 0, -3.5, L.GREY, .38))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#1c2b44}label{display:block;margin:4px 0}input{vertical-align:middle;width:55%}svg{display:block;margin:auto;width:220px;height:220px}output{display:block;text-align:center}</style>
  <label>Latitude <input type=range min=-90 max=90 value=30> <span></span></label>
  <label>Time <input type=range min=0 max=1436 value=359> <span></span></label>
  <svg viewBox="-110 -110 220 220"></svg><output></output>
  <p>Dashed: the chalk on the floor. Solid: the line between the two ends of the swing, seen from above. Positive turns are clockwise.</p>
  <script>
  const day = ${day}
  ${reading}
  const [lat, time] = document.querySelectorAll('input'), [latText, timeText] = document.querySelectorAll('span')
  function draw() {
    const r = reading(+lat.value, 60 * time.value), a = r.bearing * Math.PI / 180, x = 90 * Math.sin(a), y = -90 * Math.cos(a)
    latText.textContent = Math.abs(r.latitude) + '° ' + (r.latitude > 0 ? 'N' : r.latitude < 0 ? 'S' : '')
    timeText.textContent = Math.floor(time.value / 60) + ' h ' + time.value % 60 + ' min'
    document.querySelector('svg').innerHTML = '<circle r="100" fill="#eef2f6" stroke="#7a8796"/><line y1="-90" y2="90" stroke="#7a8796" stroke-dasharray="6 5" stroke-width="2"/>' +
      '<line x1="'+(-x)+'" y1="'+(-y)+'" x2="'+x+'" y2="'+y+'" stroke="#c27510" stroke-width="5"/><circle cx="'+x+'" cy="'+y+'" r="7" fill="#c27510"/>'
    document.querySelector('output').textContent = 'Earth turned ' + r.spin.toFixed(1) + '° · sine of latitude ' + r.fraction.toFixed(2) + ' · swing line ' + Math.abs(r.bearing).toFixed(1) + '° ' + (r.bearing > 0 ? 'clockwise' : r.bearing < 0 ? 'anticlockwise' : 'on the chalk')
  }
  lat.oninput = time.oninput = draw
  draw()
  </script>`
}

export const review = {
  claim: 'In a quarter of a sidereal day the swing line turns 45° clockwise at 30° N, stays on the chalk at the equator and turns 45° anticlockwise at 30° S.',
  lantern: 'Three dials turning together show the sign flip across the equator. The bob never swings, so the frames could be read as the whole pendulum rotating.',
  plain: 'Latitude and time sliders reach the poles and a full day. The readout states the sine rule without showing why the local vertical matters.',
  rayner: 'The lesson first lets the bob swing once along the chalk, then swaps it for two endpoints, and brings in the globe to show the museum’s height above the equator as the sine of latitude.',
  lesson: 'Check that the reader keeps the chalk fixed to the floor and reads the turn against it, in both hemispheres.',
}
