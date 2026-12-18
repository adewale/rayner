// These two bounds suffice for Cell<i32> and its two Arc variants.
function traits(wrappers) {
  let type='Cell<i32>', send=true, sync=false
  const layers=[{type,send,sync}]
  for(const w of wrappers){
    type=w+'<'+type+'>'
    if(w==='Arc') send=send && sync
    sync=send
    layers.push({type,send,sync})
  }
  return layers
}

export function lantern(L) {
  return class SharedCell extends L.Scene {
    async construct(){
      const t=(s,x,y,color=L.WHITE)=>new L.Text(s,{fontSize:.51,color}).moveTo([x,y])
      const pointer = x=>new L.Group(new L.Rectangle({width:2.7,height:1,stroke:L.BLUE,cornerRadius:.2}).moveTo([x,1.45]),t('Arc',x,1.45,L.BLUE))
      const edge = (x,y)=>new L.Arrow([x,.83],[Math.sign(x)*1.1,y],{stroke:L.BLUE})
      await this.step('clone',{caption:'Imagine sending one Arc clone. Both owners would reach the same Cell. Arc requires Send and Sync from its contents.'})
      const bare=traits(['Arc'])
      this.add(t('Owner 1',-4,2.65),t('Owner 2',4,2.65),pointer(-4),pointer(4),
        t('Cell<i32>',0,-.8),t('Send only',0,-1.51,L.ORANGE))
      const left=edge(-4,-.4),right=edge(4,-.4)
      const verdict = t(bare.at(-1).type+'    move refused',0,-3.1,L.ORANGE)
      await this.play(new L.Create(left),new L.Create(right))
      this.add(verdict)
      this.state={layers:bare}
      await this.step('lock',{caption:'Put a mutex around the Cell. Cell is Send, so the mutex is Send and Sync. Both owners must take turns.'})
      const wrapped=traits(['Mutex','Arc'])
      this.remove(verdict)
      const mutex = new L.Rectangle({width:6,height:2.6,stroke:L.TEAL,strokeWidth:.07,cornerRadius:.24}).moveTo([0,-1.06])
      await this.play(new L.Create(mutex),
        new L.Transform(left,edge(-4,.33)),new L.Transform(right,edge(4,.33)))
      this.add(t('Mutex   /   Send + Sync',0,-.14,L.TEAL),
        t(wrapped.at(-1).type+'    move allowed',0,-3.1,L.TEAL))
      this.state={layers:wrapped}
    }
  }
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.5 system-ui;color:#132c40;padding:2%}
  select{font:inherit;max-width:100%}
  div{padding:.48em;border:.12em solid #27806d;background:#ecf9f5;margin-top:.4em}
  .blocked{border-color:#b3522e;background:#fff6ed}code{display:block;overflow-wrap:anywhere}
  output{display:block;margin-top:1em;font-weight:bold}
  </style><label>Wrap Cell&lt;i32&gt; in <select>
  <option>Arc</option><option>Arc + Mutex</option><option>Nothing</option></select></label>
  <main></main><output></output>
  <p>Read from the inside out. Arc needs both traits. Mutex needs Send because one thread can put a value in and another can take it out.</p>
  <script>
  const traits=${traits}, select=document.querySelector('select')
  function draw(){
    const layers=traits([['Arc'],['Mutex','Arc'],[]][select.selectedIndex])
    let box
    for(const layer of layers){
      const outer=document.createElement('div'), name=document.createElement('code')
      name.textContent=layer.type
      outer.append(name,'Send '+(layer.send?'yes':'no')+' · Sync '+(layer.sync?'yes':'no'))
      if(!layer.sync) outer.className='blocked'
      if(box) outer.append(box)
      box=outer
    }
    document.querySelector('main').replaceChildren(box)
    const x=layers.at(-1)
    document.querySelector('output').textContent='Move x '+(x.send?'✓':'✗')+'   /   Share &x '+(x.sync?'✓':'✗')
  }
  select.onchange=draw
  draw()
  </script>`
}

export const review={
  claim:'Why does adding a Mutex inside Arc let a Cell<i32> cross threads?',
  lantern:'Two arrows converge on one Cell. The mutex redirects them to a common lock, showing why the clone matters.',
  plain:'Nested boxes compute both traits from the inside out. They show the rule but omit simultaneous access.',
  rayner:'The quadrant view covers more types. Its Arc caption now specifies what was copied and what both writes would touch.',
  lesson:'Pair the type verdict with an aliasing diagram. A move can leave a second pointer behind.'
}
