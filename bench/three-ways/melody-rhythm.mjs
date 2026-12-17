// Beats relative to the bar line. Both versions begin G on the "and" of 4.
function score(cut) {
  const end = cut ? 0 : .5
  return [['E',-2,-.5],['G',-.5,end],['E',end,1],['D',1,2]]
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const phrase = async (cut,y) => {
        const notes = score(cut)
        this.state[cut?'short':'held'] = notes
        const roll = new L.Group()
        for (const [name,start,end] of notes) {
          const x = 1.45*(start+end), h = y + (name === 'G' ? .72 : name === 'D' ? -.72 : 0)
          roll.add(new L.Rectangle({width:2.9*(end-start),height:.58,fill:name==='G'?L.GOLD:L.BLUE,stroke:'none'}).moveTo([x,h]),
            new L.Text(name,{color:'#182738'}).moveTo([x,h]))
        }
        await this.play(new L.FadeIn(roll, {lagRatio:.14}))
      }
      await this.step('held',{caption:'Count 4, and, 1. The late G continues across the bar. E begins half a beat after 1.'})
      for(let i=-2;i<=2;i++) {
        this.add(new L.Line([2.9*i,-3],[2.9*i,2.65],{stroke:i?L.GREY:L.GOLD}),
          new L.Text(String(i<0?5+i:i+1)).moveTo([2.9*i,3.2]))
      }
      await phrase(false,1.35)
      await this.step('cut',{caption:'Leave the start of G fixed. Give its last half beat to E. Now 1 gets a fresh attack and D still lands on 2.'})
      await phrase(true,-1.4)
      this.add(new L.Text('Same late G     /     Different start for E').moveTo([0,-3.5]))
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#263650}section{position:relative;height:158px;margin:18px 0;background:repeating-linear-gradient(to right,#b1bcc8 0 1px,transparent 1px 25%)}section:after{content:"";position:absolute;left:50%;height:100%;border-left:2px dashed #273548}span,b{position:absolute;text-align:center}span{line-height:36px;border-radius:6px}button{font:inherit}</style>
  <label><input type=checkbox>Give half a beat of G to E</label>
  <section></section><button>Hear four beats</button> <output></output>
  <script>
  ${score}
  const cut=document.querySelector('input'), button=document.querySelector('button')
  function draw(){
    const beats=[3,4,1,2].map((beat,i)=>'<b style="left:'+(25*i+1)+'%">'+beat+'</b>')
    const notes=score(cut.checked).map(([name,s,e])=>'<span style="top:'+({G:32,E:73,D:114}[name])+'px;left:'+(s+2)*25+'%;width:'+(e-s)*25+'%;background:'+(name==='G'?'#ffc070':'#8bd6e8')+'">'+name+'</span>')
    document.querySelector('section').innerHTML=beats.concat(notes).join('')
    document.querySelector('output').textContent=cut.checked?'1 starts E. D still starts on 2.':'1 falls inside G. D starts on 2.'
  }
  cut.onchange=draw
  draw()
  button.onclick=async()=>{
    const a=new AudioContext()
    button.disabled=cut.disabled=true
    await a.resume()
    const start=a.currentTime+.06
    function tone(at,duration,freq){
      const o=a.createOscillator(), g=a.createGain()
      o.frequency.value=freq
      o.connect(g).connect(a.destination)
      g.gain.setValueAtTime(0,at).linearRampToValueAtTime(.13,at+.005).setValueAtTime(.13,at+duration-.02).linearRampToValueAtTime(0,at+duration)
      o.start(at);o.stop(at+duration)
    }
    for(let i=0;i<4;i++) tone(start+i*.625,.06,i===2?1650:1200)
    for(const [n,s,e] of score(cut.checked)) tone(start+(s+2)*.625,(e-s)*.625,{D:294,E:330,G:392}[n])
    setTimeout(()=>{a.close();button.disabled=cut.disabled=false},2700)
  }
  </script>`
}

export const review = {
  claim: 'Starting G late leaves room for a fresh note on 1 if G is cut short.',
  lantern: 'Stacked phrases align both starts of G and D. The comparison is silent.',
  plain: 'The switch edits a single note boundary in both sound and geometry. The accented click marks 1.',
  rayner: 'Tracing the bar line through both G rectangles connects what the reader hears to the edit.',
  lesson: 'Use the same note intervals for audio and drawing, then check the following onset stays fixed.'
}
