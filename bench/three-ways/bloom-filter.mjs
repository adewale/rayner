// Project the 32-bit filter onto the only three positions a wolf query reads.
function probe(names) {
  const hashes = { wolf: [23,22,1], cat: [17,22,15], dog: [7,16,1], eel: [23,20,1] }
  const cells = hashes.wolf.map(bit => ({
    bit, owners: names.filter(n => hashes[n].includes(bit))
  }))
  return { names, cells, maybe: cells.every(c => c.owners.length > 0) }
}

export function lantern(L) {
  return class Bloom extends L.Scene {
    async construct() {
      const x = i => (i-1)*4
      const label = (s,x,y,color) => new L.Text(s,{fontSize:.65,color}).moveTo([x,y])
      await this.step('zero', { caption: 'Only cat and dog are taken. Wolf needs all three bits. Zero at 23 rules wolf out.' })
      this.state=probe(['cat','dog'])
      this.add(label('wolf   /   three of 32 bits',0,3))
      const values=[], owners=[]
      for (const [i,c] of this.state.cells.entries()) {
        const value=label(c.owners.length?'1':'0',x(i),.2,c.owners.length?L.TEAL:L.GOLD)
        const owner=label(c.owners.join(' + ')||'unused',x(i),-1.45)
        values.push(value)
        owners.push(owner)
        this.add(label('bit '+c.bit,x(i),1.7),new L.Square({side:1.6,stroke:L.BLUE}).moveTo([x(i),.2]),value,owner)
      }
      const verdict=label('Definitely free   /   skip database',0,-2.9,L.GOLD)
      this.add(verdict)
      await this.play(new L.Indicate(values[0]))
      await this.step('eel', { caption: 'Eel sets 23, 20 and 1. Now wolf gets maybe. The database still lists only cat, dog and eel.' })
      this.state=probe(['cat','dog','eel'])
      this.remove(verdict,values[0],owners[0],owners[2])
      await this.play(new L.FadeIn(label('1',x(0),.2,L.TEAL)),
        ...[0,2].map(i=>new L.FadeIn(label(this.state.cells[i].owners.join(' + '),x(i),-1.45))))
      await this.play(new L.FadeIn(label('Maybe   /   database says free',0,-2.9,L.TEAL)))
    }
  }
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px system-ui;text-align:center;color:#103045}
    label{display:block;padding:.35em}
    section{display:flex;justify-content:center;gap:5%;margin:1em 0}
    div{width:26%}b{display:block;background:#9edfd1;font-size:1.6em;padding:.4em;margin:.25em auto}
    b.zero{background:#ffce90}
    </style>
    <strong>Is wolf taken?</strong><p>Rebuild the 32-bit filter from checked names.</p>
    <label><input type="checkbox" checked value="cat"> cat · 17, 22, 15</label>
    <label><input type="checkbox" checked value="dog"> dog · 7, 16, 1</label>
    <label><input type="checkbox" value="eel"> eel · 23, 20, 1</label>
    <output></output>
    <script>
    const probe=${probe.toString()}
    function show(){
      const row=probe([...document.querySelectorAll(':checked')].map(i=>i.value))
      document.querySelector('output').innerHTML='<section>'+row.cells.map(c=>'<div>bit '+c.bit+
        (c.owners.length?'<b>1</b>':'<b class="zero">0</b>')+(c.owners.join(' + ')||'unused')+'</div>').join('')+
        '</section>'+(row.maybe?'Maybe. A database read finds wolf free.':'A zero rules wolf out. Try adding eel.')+
        '<p>Names explain the bits. Only zeros and ones are stored.</p>'
    }
    document.onchange=show
    show()
    </script>`
}

export const review = {
  claim: 'Can taking eel change the answer for wolf without anyone taking wolf?',
  lantern: 'Only the three positions wolf reads are shown. Eel fills the last zero and shares another set bit.',
  plain: 'Rebuild from checked names to isolate each contribution. Unchecking rebuilds the filter, so it cannot demonstrate unsafe deletion.',
  rayner: 'Two sizes show when eel matters. The revised reveal identifies the missing bit and asks readers to check eel after clearing dog.',
  lesson: 'Separate the bits a query reads from the explanatory labels showing who set them. Verify maybe against the actual list.',
}
