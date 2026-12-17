// Fraction of the rotation for which the Sun's centre is above a level horizon.
function day(latitude, tilt) {
  const rad = Math.PI / 180
  const edge = -Math.tan(latitude * rad) * Math.tan(tilt * rad)
  return 24 * Math.acos(Math.min(1, Math.max(-1, edge))) / Math.PI
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const lat = [51.5,-51.5]
      const bars = tilt => lat.map((p,i) => {
        const width = day(p,tilt) / 2
        return new L.Rectangle({ width, height:.75, fill:L.GOLD, stroke:'none' }).moveTo([0,1.5-i*3])
      })
      const values = tilt => new L.Group(...lat.map((p,i)=>new L.Text((i?'51.5° S':'51.5° N')+'    '+day(p,tilt).toFixed(1)+' h',{fontSize:.55}).moveTo([0,2.45-i*3])))
      await this.step('June', { caption: 'Same orbit, opposite latitudes. When the north leans sunward its place spends more of a turn in daylight.' })
      this.state = { month:'June', hours:lat.map(p=>day(p,23.44)) }
      for (const y of [1.5,-1.5]) this.add(new L.Rectangle({width:12,height:.75,fill:'#34456a',stroke:'none'}).moveTo([0,y]))
      const lit = bars(23.44), june = values(23.44)
      for (const x of [-6,0,6]) this.add(new L.Text(x ? 'Midnight' : 'Noon').moveTo([x,-2.75]))
      await this.play(new L.FadeIn(new L.Group(...lit)), new L.FadeIn(june))
      await this.step('December', { caption: 'Half an orbit later, the south leans sunward. The places exchange their daylight hours.' })
      this.state = { month:'December', hours:lat.map(p=>day(p,-23.44)) }
      const winter = bars(-23.44)
      await this.play(new L.FadeOut(june), ...lit.map((m,i)=>new L.Transform(m,winter[i])))
      await this.play(new L.FadeIn(values(-23.44)))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#1c344e}section{margin:1em 0}div{background:#243458;display:grid;justify-items:center}span{display:block;background:#f5ae44;height:30px}small{display:flex;justify-content:space-between}input{vertical-align:middle}</style>
  <label>June solstice · Latitude <input type=range min=0 max=80 value=52></label>
  <label><input type=checkbox>Upright axis</label>
  <section></section><small>Midnight<b>Noon</b>Midnight</small>
  <p>Gold shows daylight on a flat horizon. Move toward the pole until one place gets a full day. Straighten the axis without changing orbital distance.</p>
  <script>
  ${day}
  const [latitude, upright] = document.querySelectorAll('input')
  function draw(){
    document.querySelector('section').innerHTML=['N','S'].map((side,i)=>{
      const hours=day((i?-1:1)*latitude.value,upright.checked?0:23.44)
      return latitude.value+'° '+side+' · '+hours.toFixed(1)+' hours<div><span style="width:'+hours*100/24+'%"></span></div>'
    }).join('<br>')
  }
  latitude.oninput=upright.onchange=draw
  draw()
  </script>`
}

export const review = {
  claim: 'Mirrored latitudes gain and lose the same daylight as the Sun shifts between hemispheres.',
  lantern: 'The bars exchange lengths around noon, but their edges interpolate between solstices without a calendar.',
  plain: 'A latitude slider finds polar day and night. Standing the axis upright restores 12 hours to both places.',
  rayner: 'Adding the opening pair gives 24 hours before the globe explains where the hours came from.',
  lesson: 'Demand a comparison that keeps distance common to both observers. Distinguish duration from noon power.'
}
