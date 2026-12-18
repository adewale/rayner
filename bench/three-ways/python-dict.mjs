// Eight slots, CPython 3.12. These keys are all below 32, so perturb vanishes after one shift.
function search(marker, key) {
  const keys=[marker?'D':null,8,null,null,null,null,16,null]
  const path=[]
  let slot=key%8
  while(true) {
    path.push(slot)
    if (keys[slot]===null || keys[slot]===key) break
    slot=(5*slot+1)%8
  }
  return {keys,path,found:keys[slot]===key}
}

export function lantern(L) {
  return class Probe extends L.Scene {
    async construct() {
      const label=(s,x,y,color)=>new L.Text(s,{fontSize:.55,color}).moveTo([x,y])
      const x=i=>1.68*(i-3.5)
      await this.step('empty', {caption:'Delete key 0. If we write an unused slot, a search for 16 stops there. Key 16 remains in slot 6.'})
      const show=async (marker,y)=>{
        const result=search(marker,16)
        this.state={...this.state,[marker?'marked':'cleared']:result}
        result.keys.forEach((k,i)=>{
          this.add(label(String(i),x(i),y+.97,L.GREY),
            new L.Square({side:1.2,stroke:L.GREY}).moveTo([x(i),y]),
            label(String(k??'–'),x(i),y,k===16?L.TEAL:L.WHITE))
        })
        for (const [i,slot] of result.path.entries()) {
          const cursor=new L.Square({side:1.25,stroke:L.GOLD,strokeWidth:.09}).moveTo([x(slot),y])
          await this.play(new L.Create(cursor),new L.FadeIn(label('#'+(i+1),x(slot),y-1,L.GOLD)),{runTime:.5})
        }
        this.add(label(result.found?'D   /   found 16':'dash   /   KeyError',0,y-1.08))
      }
      await show(false,2.1)
      await this.step('marker',{caption:'CPython writes D. Follow the numbered probes from 0 to 1 to 6. Unused slots 2 through 5 are never read.'})
      await show(true,-1.55)
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;text-align:center;color:#143348}select{font:inherit;padding:.3em}
    section{display:flex;justify-content:center;gap:1%;margin:1em auto}
    div{width:11%;font-size:.9em}
    b{display:block;padding:.55em 0;background:#e2eaf2;margin:.35em 0;font-size:1.2em}
    b.read{background:#ffd086}
    </style>
    <strong>Delete 0. Can we still find 16?</strong>
    <p>Slot 0 <select aria-label="Delete rule"><option>– unused (wrong)</option><option>D deleted</option></select></p>
    Look up <select aria-label="Search key"><option>16</option><option>8</option><option>24</option></select>
    <output></output><p>Boxes show keys. Numbers below mark probe order. D means continue. A dash ends the search.</p>
    <script>
    const search=${search.toString()}
    const [mode,key]=document.querySelectorAll('select')
    function show(){
      const {keys,path,found}=search(mode.selectedIndex,Number(key.value))
      document.querySelector('output').innerHTML='<section>'+keys.map((k,i)=>{
        const n=path.indexOf(i)+1
        return '<div>'+i+'<b class="'+(n?'read':'')+'">'+(k??'–')+'</b>'+(n?'#'+n:'')+'</div>'
      }).join('')+'</section>'+path.join(' → ')+(found?' · found '+key.value:' · KeyError')+
        (!found&&keys.includes(Number(key.value))?' even though the key remains stored!':'')
    }
    document.onchange=show
    show()
    </script>`
}

export const review = {
  claim: 'How can deleting key 0 hide a key that is still in slot 6?',
  lantern: 'Numbered probes accumulate on two copies of the index. Skipping four unused slots is visible in the second route.',
  plain: 'Change the deletion rule or look up absent key 24. The boxes show keys directly, omitting the entry array.',
  rayner: 'The separate index and entries show where plum remains stored. The revised stopping rule now includes a successful match.',
  lesson: 'Test an absent key as well as a surviving key. Highlight only slots that the search reads.',
}
