export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const node=(id,x,y)=>new L.Labeled(new L.Circle({radius:.49,stroke:id==='C'?L.GOLD:L.BLUE}),text(id,0,0)).moveTo([x,y]);
      const edge=(from,to)=>new L.Arrow(from,to,{buff:.56,stroke:L.TEAL});
      const tag=(x,y)=>text('main',x,y,L.GOLD);
      await this.step('fast-forward',{caption:'With main at A, feature’s B already reaches A. Fast-forward main to B. The file is now green.'});
      this.state={main:'B',feature:'B',parents:{B:['A']},colour:'green'};
      const label=tag(-4.5,3.25);
      this.add(node('A',-4.5,2.2),node('B',0,2.2),edge([0,2.2],[-4.5,2.2]),text('feature',0,1.2,L.BLUE),label);
      await this.play(label.animate.shift([4.5,0]),new L.FadeIn(text('green',4.5,2.2,L.TEAL)));
      await this.step('empty',{caption:'Try again with an empty commit C on main. C has A’s files. B’s parent arrow still misses C.'});
      this.state={main:'C',feature:'B',parents:{B:['A'],C:['A']},colour:'blue'};
      const main=tag(0,.15);
      this.add(node('A',-4.5,-1.7),node('B',0,-2.65),text('feature',0,-3.5,L.BLUE),edge([0,-2.65],[-4.5,-1.7]));
      await this.play(new L.FadeIn(node('C',0,-.75)),new L.FadeIn(edge([0,-.75],[-4.5,-1.7])),new L.FadeIn(main));
      await this.step('merge',{caption:'M reaches both C and B. Its files match B exactly. The extra commit preserves history even when no extra file survives.'});
      this.state={main:'M',feature:'B',parents:{...this.state.parents,M:['C','B']},colour:'green'};
      await this.play(new L.FadeIn(node('M',4.5,-1.7)),main.animate.moveTo([4.5,-.7]), {runTime: 1});
      await this.play(...[-.75,-2.65].map(y=>new L.FadeIn(edge([4.5,-1.7],[0,y]))),new L.FadeIn(text('green',4.5,-2.7,L.TEAL)));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  svg{display:block;width:100%;background:#e9f2f7;margin-top:1em}path{stroke:#176c65;stroke-width:2;fill:none}circle{fill:white;stroke:#347188;stroke-width:2}text{font-size:17px;text-anchor:middle;fill:#18344a}</style>
  <h2>Can main just move to B?</h2>
  <label><input type="checkbox"> Add empty commit C to main</label>
  <p><button>Merge feature</button></p>
  <svg viewBox="0 0 340 177" role="img" aria-label="Commit arrows lead to parents">
  <defs><marker id="tip" orient="auto" markerWidth="6" markerHeight="6" refX="5" refY="3"><polygon points="0,0 6,3 0,6" fill="#176c65"/></marker></defs><g></g></svg>
  <output aria-live="polite"></output>
  <script>
  let merged=false;
  const check=document.querySelector('input'),button=document.querySelector('button');
  function draw(){
    const empty=check.checked, main=merged?(empty?'M':'B'):(empty?'C':'A');
    const nodes={A:[36,90],B:[165,126]};
    if(empty)nodes.C=[165,48];
    if(main==='M')nodes.M=[300,88];
    const edge=d=>'<path d="'+d+'" marker-end="url(#tip)"/>';
    const label=(value,x,y)=>'<text x="'+x+'" y="'+y+'">'+value+'</text>';
    document.querySelector('g').innerHTML=edge('M146 121 L57 96')+(empty?edge('M146 54 L57 83'):'')+
      (nodes.M?edge('M281 82 L186 54')+edge('M281 94 L186 120'):'')+
      Object.entries(nodes).map(([k,[x,y]])=>'<circle cx="'+x+'" cy="'+y+'" r="18"/>'+label(k,x,y+6)+(k===main?label('main',x,y-25):'')).join('')+label('feature',165,168);
    button.textContent=merged?'Undo merge':'Merge feature';
    document.querySelector('output').textContent='colour.txt = '+(merged?'green. ':'blue. ')+(empty?'B reaches A but misses C. M needs both parents.':'B reaches A. Main can fast-forward.');
  }
  button.onclick=()=>{merged=!merged;draw()};check.onchange=()=>{merged=false;draw()};draw();
  </script>`;
}

export const review = {
  claim: 'An empty commit changes the merge history even when the final file stays green.',
  lantern: 'The stationary fast-forward above the fork gives a reference while the new parents appear.',
  plain: 'The reader can undo each merge and trace B to A under either history.',
  rayner: 'The files caption asks which file could prove C existed before revealing the graph.',
  lesson: 'Hold the checkout fixed and test parent reachability independently.',
};
