function snapshot(pops) {
  // Five pushes, two pops, then two pushes. Now drain one value per click.
  const slots=[6,7,3,4,5]
  for(let i=0;i<pops;i++) slots[(2+i)%5]=null
  const head=(2+pops)%5
  const queue=Array.from({length:5-pops},(_,i)=>slots[(head+i)%5])
  return {slots,head,tail:2,length:queue.length,queue}
}

export function lantern(L) {
  return class Ring extends L.Scene {
    async construct() {
      const x=i=>2.3*(i-2)
      const label=(s,x,y,color)=>new L.Text(s,{fontSize:.65,color}).moveTo([x,y])
      await this.step('full',{caption:'Push 1 through 5, pop twice, then push 6 and 7 into the freed slots. Head and tail coincide at 2.'})
      this.state=snapshot(0)
      const values=this.state.slots.map((n,i)=>{
        this.add(new L.Square({side:1.6,stroke:L.BLUE}).moveTo([x(i),0]),label(String(i),x(i),1.35))
        return label(String(n),x(i),0,n>5?L.TEAL:L.WHITE)
      })
      const head=label('H',x(2),-1.45,L.GOLD)
      const status=label('length 5',0,3)
      this.add(...values,head,status,label('T',x(2),-2.55,L.TEAL))
      await this.play(new L.Indicate(values[2]))
      const pop=async k=>{
        const slot=this.state.head
        await this.play(new L.FadeOut(values[slot]),{runTime:.35})
        this.state=snapshot(k)
        status.setText('length '+this.state.length)
        await this.play(head.animate.moveTo([x(this.state.head),-1.45]),{runTime:.5})
      }
      await this.step('wrap',{caption:'Pop 3, 4 and 5. Head wraps to slot 0. The next value is 6, still in its original slot.'})
      for(let i=1;i<=3;i++) await pop(i)
      await this.step('empty',{caption:'Pop 6 and 7. H and T again meet at slot 2. Length now rules out another pop.'})
      await pop(4)
      await pop(5)
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;text-align:center;color:#183649}
    button{font:inherit;padding:.5em .9em}
    section{display:flex;justify-content:center;gap:2%;margin:.8em auto}
    div{width:16%;height:6em}b{display:block;background:#d0e9f5;border-radius:6px;padding:.45em;font-size:1.35em;margin:.2em 0}
    b.head{outline:3px solid #b56a12}
    </style><strong>Do matching markers mean full?</strong>
    <p>Push 1 to 5, pop twice, then push 6 and 7.</p>
    <output></output>
    <p><button>Pop</button> <button>Reset</button></p>
    <p>H reads next. T marks the next write. Watch H after slot 4.</p>
    <script>
    const snapshot=${snapshot.toString()}
    let pops=0
    function show(msg){
      const {slots,queue,length,head,tail}=snapshot(pops)
      document.querySelector('output').innerHTML='<section>'+slots.map((n,i)=>
        '<div>'+i+'<b class="'+(i===head?'head':'')+'">'+(n??'–')+'</b>'+(i===head?'H ':'')+(i===tail?'T':'')+'</div>').join('')+
        '</section>Length '+length+' · Queue '+(queue.join(' → ')||'empty')+'<p>'+msg+'</p>'
    }
    const [pop,reset]=document.querySelectorAll('button')
    pop.onclick=()=>{
      if(pops===5)return show('Empty. Neither marker moves.')
      const n=snapshot(pops).queue[0]
      pops++
      show('Popped '+n)
    }
    reset.onclick=()=>{pops=0;show('Full. Try five pops.')}
    reset.onclick()
    </script>`
}

export const review = {
  claim: 'Can the same head and tail positions describe both a full and an empty ring?',
  lantern: 'Removing the values one by one shows which survive the wrap. The flat strip makes slot numbers easy to compare.',
  plain: 'Queue order updates alongside physical slots. A sixth pop tests refusal. Only the drain phase is interactive.',
  rayner: 'The reader can push as well as pop. The revised invitation pauses at the wrap, then compares length at the same marker positions.',
  lesson: 'Test the ambiguity away from slot zero. Equal pointers at slot 2 rule out a special meaning for the starting slot.',
}
