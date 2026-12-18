// SHA-1 prefixes for independent second commits, same author, timestamp and message.
const changes = [
  ['hello.txt', 'ce01362', 'aaa96ce', '161f392'],
  ['greeting.txt', 'ce01362', '57e9529', '0cdc645'],
  ['hello.txt', '13ab7f7', 'a3424b7', 'dfef583'],
];

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const label = (s,x,y,color=L.WHITE) => new L.Text(s,{fontSize:.43,color}).moveTo([x,y]);
      const card = (s,x,y,color) => new L.Labeled(new L.Rectangle({width:2.9,height:1,stroke:color,cornerRadius:.14}),label(s,0,0,color)).moveTo([x,y]);
      const row = (i,y) => {
        const [name,blob,tree,commit] = changes[i];
        const link = (x,end) => new L.Arrow([x,y],[end,y],{stroke:L.BLUE});
        return new L.Group(card(commit,-4.5,y,L.GOLD),link(-3, -1.55),card(tree,0,y,L.GOLD),
          label(name,0,y-.9),link(1.55,3),card(blob,4.5,y,i===2?L.GOLD:L.TEAL),
          label(i===2?'hello again + LF':'hello + LF',4.5,y-.9));
      };
      await this.step('rename',{caption:'Read from commit to tree to blob. Rename hello.txt and the tree entry changes. The same bytes still give ce01362.'});
      this.state={first:changes[0],rename:changes[1],newObjects:['tree','commit']};
      this.add(label('Commit',-4.5,3.25),label('Tree',0,3.25),label('Blob',4.5,3.25),row(0,2.2));
      await this.play(new L.FadeIn(row(1,0)));
      await this.play(new L.Create(new L.Line([3.17,1.66],[3.17,.53],{stroke:L.TEAL})));
      await this.step('edit',{caption:'Start again from the top. Edit the contents instead and all three ids change. LF is the final newline.'});
      this.state={...this.state,edit:changes[2],newObjects:['blob','tree','commit']};
      const edited=row(2,-2.2);
      await this.play(new L.FadeIn(edited));
      await this.play(new L.Indicate(edited.children[5]));
    }
  };
}

export function plain(){
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  section{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;text-align:center}strong,code{padding:.45em .1em}code{background:#d9efea;border-bottom:3px solid #16705b}code.new{background:#fee6bc;border-color:#b35519}small{display:block}</style>
  <h2>Which objects change in commit two?</h2>
  <p>Start with hello.txt containing hello and a newline. Pick a change from that snapshot.</p>
  <select aria-label="Change"><option value="1">Rename to greeting.txt</option><option value="2">Edit to hello again + newline</option></select>
  <p>Read from the commit through the tree to the file contents. Gold marks new ids.</p>
  <section><strong>Commit</strong><strong>Tree</strong><strong>Blob</strong></section>
  <output aria-live="polite"></output>
  <script>
  const changes=${JSON.stringify(changes)}, pick=document.querySelector('select'), grid=document.querySelector('section');
  const cells = ([file,blob,tree,commit]) => [commit,tree,blob].map((v,i)=>'<code class="'+(changes[0].includes(v)?'':'new')+'">'+v+'<small>'+['',file,blob===changes[0][1]?'6 bytes':'12 bytes'][i]+'</small></code>').join('');
  function draw(){
    const current=changes[pick.value];
    grid.querySelectorAll('code').forEach(el=>el.remove());
    grid.insertAdjacentHTML('beforeend',cells(changes[0])+cells(current));
    document.querySelector('output').textContent=current[1]===changes[0][1]?'2 new objects. The name lives in the tree. The blob stays the same.':'3 new objects. The new blob id changes the tree id, which changes the commit id.';
  }
  pick.onchange=draw;draw();
  </script>`;
}

export const review={
  claim:'Renaming hello.txt reuses ce01362. Editing the contents adds a blob as well as a tree and commit.',
  lantern:'Following the arrows locates the first changed id. Repeated boxes need a link to show reuse.',
  plain:'The switch resets to the same starting snapshot and marks new ids. It uses fixed Git examples.',
  rayner:'The byte view explains why names live in trees. The rename caption now compares the two object counts.',
  lesson:'Check which ids survive a change, as well as how many objects appear.',
};
