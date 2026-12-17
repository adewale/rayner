export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const label = (s,x,y,color=L.WHITE) => new L.Text(s,{fontSize:.53,color}).moveTo([x,y]);
      const trial = async (y,original) => {
        const reply = original ? 303 : 400;
        this.state[original?'original':'fresh'] = {stamp:true, cookie:original, spent:true, reply};
        const ticket = new L.Group(new L.Rectangle({width:3.1,height:1.15,stroke:L.BLUE,cornerRadius:.2}),label('Vn3q',-.4,0),
          new L.Dot({radius:.26,color:L.BLUE}).moveTo([1,0])).moveTo([-4.7,y]);
        const socket = new L.Circle({radius:.55,stroke:L.GOLD}).moveTo([2.1,y]);
        this.add(label(original?'Original browser':'Fresh browser',-4.6,y+1),socket,ticket);
        const moves=[ticket.animate.shift([4.5,0])];
        if(original){
          const cookie=new L.Dot({radius:.42,color:L.GOLD}).moveTo([-2.4,y]);
          this.add(cookie);
          moves.push(cookie.animate.shift([4.5,0]));
        }
        await this.play(...moves, {runTime: 1});
        await this.play(new L.FadeIn(label(reply+(original?'  Joined':'  Refused'),4.95,y,original?L.GREEN:L.RED)));
      };
      await this.step('fresh',{caption:'A fresh browser submits an unused code the agent authorized. The gold cookie slot stays empty. Even this failure spends the code.'});
      this.add(label('Stamped',-.2,3.35,L.BLUE),label('Cookie',2.5,3.35,L.GOLD));
      await trial(1.15,false);
      await this.step('original',{caption:'Reset to before submission. The browser that loaded the page sends the matching cookie with the same code. It receives a Session cookie.'});
      await trial(-1.6,true);
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;color:#202b44;background:white;margin:5%}
  label{display:block;padding:.35em 0}
  section{display:flex;gap:.7em;align-items:center;margin:1em 0}
  code,i{display:grid;place-content:center;padding:1em;font:600 15px monospace;border:2px dashed #54647b}
  i{border-radius:50%;aspect-ratio:1}
  .yes{background:#d7f8ee;border:2px solid #097461;color:#075e53}
  button{font:inherit;padding:.45em .8em;margin:0 5px 6px 0}output{display:block;margin-top:.6em}
  </style><b>One-time join · Vn3q</b>
  <label><input type=checkbox id=stamp checked>Agent authorized this code</label>
  <label><input type=checkbox id=cookie>Submit from the original browser</label>
  <section><code></code><i></i></section>
  <button id=send>Submit</button><button id=reset>Reset trial</button>
  <output aria-live=polite></output>
  <script>
  const q=s=>document.querySelector(s), stamp=q('#stamp'), cookie=q('#cookie'), result=q('output');
  let spent=false;
  function draw(){
    q('code').textContent='Vn3q '+(stamp.checked?'stamped':'unstamped');
    q('code').className=stamp.checked?'yes':'';
    q('i').textContent=cookie.checked?'Cookie':'Absent';q('i').className=cookie.checked?'yes':'';
    result.textContent=spent?'Code spent. Try submitting again.':'Unused code. Will the shop issue a Session cookie?';
  }
  q('#send').onclick=()=>{
    const gaps=[spent&&'code already spent',!cookie.checked&&'missing cookie',!stamp.checked&&'missing authorization'].filter(Boolean);
    result.textContent=(gaps.length?'400 · '+gaps.join(', '):'303 · Session cookie issued')+'. This code is spent.';
    spent=true;
    stamp.disabled=true;
  };
  q('#reset').onclick=()=>{spent=false;stamp.disabled=false;draw()};
  stamp.onchange=cookie.onchange=draw;draw()</script>`;
}

export const review={
  claim:'Can a fresh browser join with a copy of an authorized code?',
  lantern:'An empty cookie slot isolates the missing proof. Each row assumes a new first attempt.',
  plain:'Submit twice to expose code consumption. Reset lets the reader isolate the cookie again.',
  rayner:'The join shows two first submissions. The caption now explains why a failed submission forces a reset.',
  lesson:'Make the reset explicit whenever a failed attempt changes the next result.'
};
