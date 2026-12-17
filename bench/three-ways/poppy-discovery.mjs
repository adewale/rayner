export function lantern(L) {
  return class extends L.Scene {
    async construct(){
      const t=(s,x,y,color=L.WHITE)=>new L.Text(s,{fontSize:.52,color}).moveTo([x,y]);
      const listed=['example.com','example.co.uk'];
      const compare=async(shop,y)=>{
        const match=listed.includes(shop);
        this.state[shop]={issuer:'auth.example.com',listed:match};
        this.add(t(shop,-4.4,y+.35));
        await this.play(new L.FadeIn(new L.Arrow([-2.2,y+.35],[1.6,y+.35],{stroke:L.BLUE}),{shift:[.8,0]}));
        const reply=match?new L.Arrow([1.6,y-.45],[-2.2,y-.45],{stroke:L.GREEN}):
          new L.Group(new L.Line([1.6,y-.45],[.1,y-.45],{stroke:L.RED}),new L.Line([.1,y-.82],[.1,y-.08],{stroke:L.RED,strokeWidth:.12}));
        await this.play(new L.FadeIn(reply,{shift:[-.8,0]}),new L.FadeIn(t(match?'Listed':'Absent',-4.4,y-.55,match?L.GREEN:L.RED)));
      };
      await this.step('claim',{caption:'Both shops pass the earlier checks. Each names the same issuer. Look for the first shop in the issuer’s own list of HTTPS origins.'});
      this.add(t('Shop',-4.4,3.25),t('Names issuer',-.25,3.25,L.BLUE),t('auth.example.com',4.3,3.25),
        new L.Rectangle({width:4.65,height:5.6,stroke:L.GREY,cornerRadius:.2}).moveTo([4.3,-.45]),
        t('Listed hosts',4.3,1.65),...listed.map((s,i)=>t(s,4.3,.2-1.4*i,L.GREEN)));
      await compare('evil.example',1.2);
      await this.step('uk',{caption:'Only the UK shop receives confirmation. Both listed shops share the issuer as their Company identifier.'});
      await compare('example.co.uk',-1.75);
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;margin:5%;color:#20324a;background:white}
  select{font:inherit;padding:.35em}
  section{margin:.8em 0;padding:.8em;background:#edf2f8;border-radius:.5em}
  code[hidden]{display:none}code{display:block;padding:.3em;font-size:14px;overflow-wrap:anywhere}
  code.hit{background:#b5eada;color:#094739}
  output{display:block;font-weight:600;margin-top:.6em}
  </style><label>Shop <select><option>evil.example</option><option>example.co.uk</option><option>example.com</option></select></label>
  <div>↓ Names auth.example.com as issuer</div>
  <section><b>Issuer’s protected_resources</b><code>https://example.com</code><code>https://example.co.uk</code><code hidden>https://evil.example</code></section>
  <label><input type=checkbox>Suppose the issuer adds evil.example</label>
  <output aria-live=polite></output>
  <p>Earlier address and metadata checks passed. The shop controls its own claim. Only the issuer controls this list.</p>
  <script>
  const q=s=>document.querySelector(s), entries=[...document.querySelectorAll('code')];
  function check(){
    entries[2].hidden=!q('input').checked;
    const origin='https://'+q('select').value;
    entries.forEach(e=>e.classList.toggle('hit',!e.hidden&&e.textContent===origin));
    q('output').textContent=q('.hit')?'↑ Confirmed for '+origin:'Stop. No entry for '+origin;
  }
  q('input').onchange=q('select').onchange=check;check()</script>`;
}

export const review={
  claim:'Can a shop establish its identity by naming a real issuer?',
  lantern:'The missing return arrow shows why one claim fails. The issuer list stays fixed.',
  plain:'Add a hypothetical issuer entry while leaving the claim untouched. This isolates the final check.',
  rayner:'The full path includes redirects and metadata failures. The caption now gives the exact missing HTTPS origin.',
  lesson:'Identify who can change the missing evidence. Treat issuer confirmation separately from a shop’s claim.'
};
