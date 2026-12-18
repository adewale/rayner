function route(word) {
  let rights = 0
  const track = [[0, 0]]
  for (const turn of word) {
    if (turn === 'R') rights++
    track.push([2 * rights - track.length, track.length])
  }
  return { word, track, rights }
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const place = ([x, row]) => [x * 1.5, 2.4 - 1.4 * row]
      const show = async (word, color) => {
        const path = route(word)
        this.state[word] = path.rights
        const stroke = new L.VMobject({ stroke: color, strokeWidth: .09 })
        path.track.forEach((p, i) => i ? stroke.addLineTo(place(p)) : stroke.startNewPath(place(p)))
        this.add(new L.Text(word, { color, fontSize: .53 }).moveTo([4.7, 2.7 - Object.keys(this.state).length * .75]))
        await this.play(new L.Create(stroke))
      }
      await this.step('edge', { caption: 'To reach the left edge, use all three turns to go left.' })
      for (let i = 0; i < 4; i++) for (let r = 0; r <= i; r++) {
        const [x, y] = place([2*r-i, i])
        this.add(new L.Dot({ radius: .13 }).moveTo([x, y]))
        if (i === 3) this.add(new L.Text(r + ' R').moveTo([x, y - .7]))
      }
      await show('LLL', L.GREY)
      await this.step('swap', { caption: 'Move the single right turn earlier. Three different orders deliver a ball to the same bin.' })
      await show('LLR', L.GOLD)
      await show('LRL', L.BLUE)
      await show('RLL', L.TEAL)
      this.add(new L.Text('Fair pegs     1 in 8 at the edge     3 in 8 next door').moveTo([0,-3.35]))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;text-align:center;color:#12354a}button{font:inherit;margin:2px;padding:5px 10px}button[aria-pressed=true]{background:#155674;color:white}svg{display:block;width:100%;max-height:210px}</style>
  Pick a route through three fair pegs.
  <div></div><svg viewBox="0 0 340 200"></svg><output></output>
  <script>
  ${route}
  const paths = Array.from({length:8}, (_,i)=>route(i.toString(2).padStart(3,'0').replaceAll('0','L').replaceAll('1','R')))
  const at = ([x,y]) => [170+x*45,10+y*46]
  const menu = document.querySelector('div')
  for(const p of paths) {
    const button = document.createElement('button')
    button.textContent=p.word
    menu.append(button)
    button.onclick=()=>{
      for(const b of menu.children) b.setAttribute('aria-pressed', b===button)
      const same=paths.filter(q=>p.rights===q.rights)
      const rails=[...paths,p].map(q=>'<polyline fill="none" stroke="'+(q===p?'#b74916':'#b4cfdb')+'" stroke-width="5" points="'+q.track.map(at).join(' ')+'"/>')
      const bins=[0,1,2,3].map(i=>'<text text-anchor="middle" x="'+(35+90*i)+'" y="183" fill="'+(i===p.rights?'#b74916':'#12354a')+'">'+paths.filter(q=>q.rights===i).length+'/8</text>')
      document.querySelector('svg').innerHTML=rails.concat(bins).join('')
      document.querySelector('output').textContent=p.rights+' right turns. Routes to this bin — '+same.map(q=>q.word).join(', ')+'. Try moving one R or choosing LLL.'
    }
  }
  menu.children[1].click()
  </script>`
}

export const review = {
  claim: 'With three fair turns the second bin receives three times the probability of the left edge.',
  lantern: 'Tracing each path shows where routes merge. Later strokes can cover shared segments.',
  plain: 'Picking a turn order isolates each path and lists its siblings, but leaves the deeper board unexplored.',
  rayner: 'Covering the early rows asks what the shared final hop conceals before the six-row count.',
  lesson: 'Check that the reader can recover multiple histories from one destination.'
}
