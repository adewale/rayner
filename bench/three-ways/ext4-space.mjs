// 1 TiB, 4 KiB blocks, mkfs.ext4 1.47.3 on Linux 6.8.
function budget(percent) {
  const metadata=4495258, kernel=4096, blocks=2**28;
  const root=Math.floor(blocks*percent/100);
  return {percent,metadata,kernel,root,users:blocks-metadata-kernel-root};
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const base=budget(5), adjusted=budget(1);
      const fmt=n=>n.toLocaleString('en-US');
      const x=n=>-6+12*n/(base.metadata+base.root);
      const band=(a,b,color)=>new L.Rectangle({width:x(b)-x(a),height:1.2,fill:color,stroke:'none'}).moveTo([(x(a)+x(b))/2,1]);
      const reserve=band(base.metadata,base.metadata+base.root,L.GOLD);
      const read=(v)=>new L.Group(text('Root reserve   '+fmt(v.root),3,-.5,L.GOLD),
        text('Ordinary users   '+fmt(v.users)+' blocks',0,-2,L.TEAL,.58));
      const initial=read(base);
      await this.step('default',{caption:'On this empty 1 TiB disk, magnify the metadata and root reserve. The kernel holds another 4,096 blocks outside this strip.'});
      this.state=base;
      this.add(text('Blocks outside the original user allowance',0,3),text('1 TiB    /    4 KiB blocks    /    initial reserve 5%',0,2.25,L.BLUE),
        band(0,base.metadata,L.BLUE),text('Metadata   '+fmt(base.metadata),-3.6,-.5,L.BLUE));
      await this.play(new L.FadeIn(reserve),new L.FadeIn(initial));
      await this.step('lower',{caption:'Lower the reserve to 1%. Gold turns green as ordinary users gain access to free blocks. Metadata stays put.'});
      this.state={...adjusted,gain:adjusted.users-base.users};
      this.add(band(base.metadata+adjusted.root,base.metadata+base.root,L.TEAL));
      this.bringToFront(reserve);
      await this.play(new L.Transform(reserve,band(base.metadata,base.metadata+adjusted.root,L.GOLD)),new L.FadeOut(initial));
      await this.play(new L.FadeIn(read(adjusted)),new L.FadeIn(text('1% reserve    +'+fmt(this.state.gain)+' usable blocks',0,-3,L.TEAL)));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  section{display:flex;height:3rem;background:#68cdb4;margin:1rem 0}div{background:#72b9df}aside{background:#e4ab48}b{display:inline-block;width:1em;height:1em}input{width:100%}dl{display:grid;grid-template-columns:1fr auto;font-variant-numeric:tabular-nums}dd{margin:0}</style>
  <h2>Who can write these free blocks?</h2>
  <p>Empty 1 TiB ext4 disk, 4 KiB blocks. The strip magnifies the metadata and the original 5% root reserve.</p>
  <label>Root reserve <strong></strong><input type="range" min="0" max="5" value="5"></label>
  <section><div></div><aside></aside></section>
  <dl></dl><output aria-live="polite"></output>
  <script>
  const budget=${budget.toString()}, start=budget(5), input=document.querySelector('input');
  function draw(){
    const b=budget(+input.value), total=start.metadata+start.root;
    document.querySelector('strong').textContent=input.value+'%';
    document.querySelector('div').style.width=100*b.metadata/total+'%';
    document.querySelector('aside').style.width=100*b.root/total+'%';
    document.querySelector('dl').innerHTML=[['Metadata',b.metadata,'#72b9df'],['Root reserve',b.root,'#e4ab48'],['Gain for users',b.users-start.users,'#68cdb4']].map(([k,v,c])=>'<dt><b style="background:'+c+'"></b> '+k+'</dt><dd>'+v.toLocaleString('en-US')+'</dd>').join('');
    document.querySelector('output').textContent='Users can write '+b.users.toLocaleString('en-US')+' blocks. The kernel still holds 4,096 outside the strip.';
  }
  input.oninput=draw;draw();
  </script>`;
}

export const review = {
  claim: 'Cutting the reserve from 5% to 1% releases 10,737,418 blocks on the sample 1 TiB disk.',
  lantern: 'The shrinking reserve exposes the user gain directly. The strip needs its denominator explained.',
  plain: 'A slider exposes every percentage from zero to five, holding disk size constant.',
  rayner: 'The pie includes the whole disk. Its reserve caption now gives the invariant sum of the two moving counts.',
  lesson: 'Separate block ownership from occupation and check the total on both sides of a change.',
};
