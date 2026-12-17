export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text=(s,x,y,c=L.WHITE)=>new L.Text(s,{fontSize:.56,color:c}).moveTo([x,y]);
      const mark=new L.Rectangle({width:4.3,height:1.45,stroke:L.GOLD,cornerRadius:.25}).moveTo([-.85,0]);
      const writer=(role,type)=>{this.state={role,author:{type},body:'Medium?'}};
      await this.step('agent',{caption:'Your AI asks “Medium?” The role says which side sent the message. Read the column for the writer.'});
      writer('user','agent');
      this.add(text('Same words every time',0,3.35),text('“Medium?”',0,2.48,L.GOLD),
        text('role',-5,1.25,L.BLUE),text('agent',-.85,1.25,L.BLUE),text('human',4,1.25,L.BLUE),
        text('user',-5,0),text('company',-5,-1.8),text('Your AI',-.85,0),text('You',4,0),
        text('Shop AI',-.85,-1.8),text('Alex',4,-1.8),text('Columns show author.type',1.5,-3.35,L.BLUE));
      await this.play(new L.FadeIn(mark));
      await this.step('you',{caption:'Type those words yourself. Only author.type changes. The message is still on the user side.'});
      writer('user','human');
      await this.play(mark.animate.moveTo([4,0]), {runTime: 1});
      await this.step('alex',{caption:'Now Alex at the shop asks the same question. The writer is still human. Only the role changes.'});
      writer('company','human');
      await this.play(mark.animate.moveTo([4,-1.8]), {runTime: 1});
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.5 system-ui;background:white;margin:5%;color:#182e42}
  main{display:grid;grid-template-columns:1fr 1fr;text-align:center;gap:.6em}
  button{font:inherit;border:1px solid #7792a8;padding:.5em;border-radius:.55em;background:white}
  button[aria-pressed=true]{background:#174976;color:white}
  p{background:#e0eefc;border-radius:1.3em 1.3em 1.3em 0;width:max-content;padding:.65em 1.1em}
  p.right{margin-left:auto;border-radius:1.3em 1.3em 0 1.3em;background:#fae7cd}
  pre{padding:.85em;background:#f0f3f5;white-space:pre-wrap;font:15px/1.6 monospace}
  </style>Who wrote the message?
  <main><b>Your side</b><b>Shop side</b><button>Your AI</button><button>Shop AI</button><button>You</button><button>Alex</button></main>
  <p>Medium?</p><pre aria-live=polite></pre>
  <small>The bubble points to the sender’s side. Only a person’s own words carry the human mark. An AI summary carries the agent mark.</small>
  <script>
  const speakers=[...document.querySelectorAll('button')];
  speakers.forEach((b,i)=>b.onclick=()=>{
    speakers.forEach(x=>x.setAttribute('aria-pressed',x===b));
    const msg={role:i%2?'company':'user',author:{type:i<2?'agent':'human'}};
    document.querySelector('p').className=i%2?'right':'';
    document.querySelector('pre').textContent=JSON.stringify(msg,null,2);
  });speakers[0].click()</script>`;
}

export const review={
  claim:'Can a message with role user have an AI writer?',
  lantern:'Moving across one row and then down a column changes one field at a time. The route is fixed.',
  plain:'Any of four speakers can send identical text. The bubble tracks side while the record shows both fields.',
  rayner:'The table also handles handoff. Its caption now compares the two AIs directly after comparing writers on one side.',
  lesson:'Hold the text fixed and change each field independently. Otherwise a change of speaker can look like a change of side.'
};
