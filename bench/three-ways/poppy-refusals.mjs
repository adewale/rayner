export function lantern(L) {
  return class extends L.Scene {
    async construct(){
      const t=(s,x,y,color=L.WHITE)=>new L.Text(s,{fontSize:.51,color}).moveTo([x,y]);
      const cart=(x,y,full)=>new L.Group(
        new L.Polygon([[x-.85,y+.4],[x+.85,y+.4],[x+.6,y-.4],[x-.6,y-.4]],{stroke:L.BLUE}),
        ...[-.42,.42].map(dx=>new L.Dot({radius:.12,color:L.BLUE}).moveTo([x+dx,y-.62])),
        ...(full?[t('M',x,y,L.GOLD)]:[]));
      const retry=async(y,ended)=>{
        const error=ended?'session_ended':'invalid_session';
        this.state[error]={status:400,newSession:ended,jacketsAfter:ended?0:1,retry:200};
        const original=cart(-4.7,y,true);
        this.add(original,t('400  '+error,-4.3,y+1.25,L.RED),t(ended?'Start new Session':'Renew delegation',0,y+.46));
        await this.play(new L.FadeIn(new L.Arrow([-3.25,y],[3.25,y],{stroke:L.BLUE})));
        await this.play(new L.FadeIn(cart(4.7,y,!ended),{shift:[1,0]}),
          new L.FadeIn(t(ended?'200  Empty':'200  Kept',4.7,y+1.25,L.GREEN)));
      };
      await this.step('seal',{caption:'A medium jacket sits in the cart. An expired delegation breaks the seal. Renewing it and signing again keeps the Session and the jacket.'});
      await retry(1.75,false);
      await this.step('ended',{caption:'Same HTTP status, different code. The old Session ended. A new Session starts with an empty cart, even though the exchange succeeds again.'});
      await retry(-1.95,true);
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;background:white;color:#132f46;margin:5%}
  select,button{font:inherit;padding:.4em .6em;margin:.3em 0;max-width:100%}
  aside{display:flex;gap:1em;align-items:center;margin:.9em 0}
  strong{display:grid;place-content:center;border:3px solid #306784;border-top:0;min-width:5em;height:3em;background:#e2f4fc}
  output{display:block;margin:.7em 0}
  </style><b>Exchange refused · HTTP 400</b><br>
  <select aria-label="Error code"><option>invalid_session</option><option>session_ended</option></select>
  <div></div>
  <aside><strong>Jacket M</strong>→<strong>?</strong></aside>
  <button>Renew delegation</button> <button>New Session</button>
  <output aria-live=polite>Which repair keeps this cart?</output>
  <script>
  const q=s=>document.querySelector(s), code=q('select'), cart=q('strong:last-child');
  function reset(){
    q('div').textContent=code.selectedIndex?'The seal checks out. The Session closed.':'The Session is open. The delegation expired.';
    cart.textContent='?';q('output').textContent='Choose the first repair before retrying.';
  }
  document.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
    const fixed=code.selectedIndex===i;
    cart.textContent=fixed?(i?'Empty':'Jacket M'):'?';
    q('output').textContent=fixed?(i?'200 · One retry with a fresh Session. The old cart stays behind.':'200 · Sign again in the same Session. The jacket stays in the cart.'):
      (i?'Stop. A new ID cannot repair an expired delegation.':'Stop. A new signature cannot reopen the Session.');
  });
  code.onchange=reset;reset()</script>`;
}

export const review={
  claim:'Do two successful repairs after HTTP 400 preserve the same cart?',
  lantern:'The two carts remain visible after each retry. Only correct repairs are shown.',
  plain:'Try the wrong remedy and see why it fails before retrying. The exercise isolates two causes.',
  rayner:'The longer remedy sequence now compares the two error codes, identical statuses and final carts in one caption.',
  lesson:'Check a side effect alongside the retry status. A 200 alone hides loss of the old cart.'
};
