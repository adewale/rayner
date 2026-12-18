import { page } from '../page.ts'
// Evidence: melody-rhythm/model.test.ts checks timing and pitch invariants. boundaryClips changes G and E.
import { phrase, beatMs, boundaryClips, NOTE_NAMES } from '../../../scenes/explainers/melody-rhythm/model.ts'
const clips=[phrase('straight'),phrase('syncopated'),boundaryClips(96)[1]!.notes]
const roll=clips.map((notes,i)=>`<p><button data-index="${i}">▶ ${['Even','Shifted','Shorter G'][i]}</button></p>
<svg viewBox="0 0 320 86" role="img" aria-label="${['E starts on the fifth tap','G continues across the fifth tap','E returns to the fifth tap'][i]}" style="font:12px system-ui;text-anchor:middle">
${[0,1,2,3,4,5,6,7].map(j=>`<path d="M${8+j*38} 18v66" stroke="#adc0bb"/><text x="${8+j*38}" y="13">${1+j%4}</text>`).join('')}
${notes.map(n=>`<g transform="translate(${8+38*n.at} ${67-(n.midi-60)*6})"><rect width="${38*n.duration-1}" height="16" rx="3" fill="${n.midi===67?'#9d421d':'#14675e'}"/><text x="${19*n.duration}" y="12" fill="white">${NOTE_NAMES[n.midi]}</text></g>`).join('')}
<path d="M160 18v66" stroke="#152e39" stroke-width="2" stroke-dasharray="3 2"/></svg>`)
export default page('Why does one version of a tune sound off the beat?',`
<p>Tap <strong>1 2 3 4, 1 2 3 4</strong>. On the second “1”, do you hear a new note, or the tail of the last one? That one missing start explains the tug in the shifted tune.</p>
<figure><figcaption>Time runs right, higher notes sit higher. Each block begins a note. The dashed line marks the fifth tap.</figcaption>${roll.join('')}
<button id="stop">Stop</button> <label><input id="flat" type="checkbox"> Play every note as C</label>
<p><small>96 beats per minute. A quiet click marks each beat. The all-C option changes the sound only.</small></p></figure>
<p>In the even version E starts on tap five. In the shifted version the first E lasts half a beat longer, so G starts halfway through beat four. That G lasts a whole beat. It carries over the line and delays the next E by half a beat.</p>
<aside>Try the shorter G. It starts just as late but ends on the line, so E lands on the fifth tap again. Play all C’s to hear how the timing alone can create that offbeat feeling, called syncopation.</aside>
<script>
const clips=${JSON.stringify(clips)},beat=${beatMs(96)/1000}
let ctx
function stop(){if(ctx){ctx.close();ctx=null}}
document.getElementById('stop').onclick=stop
document.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>{
 stop();ctx=new AudioContext()
 const t=ctx.currentTime+.05,flat=document.getElementById('flat').checked
 function sound(at,len,hz,vol){
 const osc=ctx.createOscillator(),gain=ctx.createGain(),start=t+at*beat,end=start+len*beat
 osc.frequency.value=hz;osc.connect(gain);gain.connect(ctx.destination)
 gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(vol,start+.007)
 gain.gain.setValueAtTime(vol,end-.018);gain.gain.linearRampToValueAtTime(0,end)
 osc.start(start);osc.stop(end)}
 for(let i=0;i<8;i++)sound(i,.06,1400,.035)
 for(const n of clips[b.dataset.index])sound(n.at,n.duration,440*2**(((flat?60:n.midi)-69)/12),.12)
})
</script>`)
