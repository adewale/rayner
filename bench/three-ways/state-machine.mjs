const states = ['CONNECTING','OPEN','CLOSING','CLOSED'];
const outcomes = ['InvalidStateError','queued','quiet return','quiet return'];

export function lantern(L) {
  return class Socket extends L.Scene {
    async construct() {
      const x=i=>-4.95+3.3*i;
      const label=(txt,x,y,color=L.WHITE)=>new L.Text(txt,{fontSize:.41,color}).moveTo([x,y]);
      const pointer=new L.Arrow([x(0),1.8],[x(0),.83],{stroke:L.GOLD});
      this.add(label('send("bye")',0,2.7,L.GOLD),pointer);
      states.forEach((name,i)=>{
        this.add(label(name,x(i),.35));
        if (i) this.add(new L.Arrow([x(i)-2,.35],[x(i)-1.46,.35],{tipLength:.16,stroke:L.GREY}));
      });
      for (const [i,caption] of [
        'Before the server accepts, send throws. Catching the error leaves no message waiting.',
        'The server accepts. A new call now queues the message. Sending leaves the socket OPEN.',
        'Call close first. The same send now returns normally and queues nothing.',
        'The server answers the close. A send still returns quietly. Only OPEN added a message.'
      ].entries()){
        await this.step(states[i].toLowerCase(),{caption});
        if(i) await this.play(pointer.animate.shift([3.3,0]),{runTime:.6});
        const color=i===1 ? L.TEAL : L.GOLD;
        this.state={ready:states[i],outcome:outcomes[i],queuedThisCall:Number(i===1)};
        await this.play(new L.FadeIn(new L.Group(label(outcomes[i],x(i),-.8,color),
          label(i===1 ? '+1 message' : '+0',x(i),-1.65,color))));
      }
    }
  };
}

export function plain() {
  return `<!doctype html><style>
    body{font:16px/1.5 system-ui;padding:8px;color:#193454}
    ol{padding:0;list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:4px}
    li{padding:.55em;text-align:center;background:#edf2f7}li.active{color:white;background:#176a69}
    button{padding:.6em;margin:3px 0}output{display:block;margin:9px 0}
    b{color:#07645d;overflow-wrap:anywhere}
  </style>
  <strong>Does a quiet send always queue a message?</strong>
  <ol>${states.map(s=>'<li>'+s+'</li>').join('')}</ol>
  <button>send("bye")</button> <button></button> <button>New socket</button>
  <p>Messages queued so far &nbsp;<b></b></p><output aria-live="polite"></output>
  <small>Model of a successful WebSocket handshake. Delivery timing is outside this model.</small>
  <script>
    const [send,next,reset]=document.querySelectorAll('button');
    let state, count;
    function show(result){
      document.querySelectorAll('li').forEach((li,i)=>li.classList.toggle('active',i===state));
      next.textContent=['Server accepts','close()','Server answers','Closed'][state]; next.disabled=state===3;
      document.querySelector('b').textContent=count+' '+ '▰ '.repeat(Math.min(10,count));
      document.querySelector('output').value=result;
    }
    send.onclick=()=>{
      if(state===1)count++;
      show(state===0?'Throws InvalidStateError. Nothing waits for open.':state===1?'Returns normally and queues one message.':'Returns normally and queues nothing.');
    };
    next.onclick=()=>{state++;show('Try sending the same message now.')};
    reset.onclick=()=>{state=count=0;show('Send once before the server accepts.')};reset.click();
  </script>`;
}

export const review = {
  claim:'A normal return from send() does not imply queuing.',
  lantern:'Each call leaves a visible result below its state. The scripted trace follows only a successful handshake.',
  plain:'Repeated sends vary the count independently of the highlighted state. The queue is simulated.',
  rayner:'The Node oracle grounds the comparison. The revised prompt separates the ring, the return and the message count.',
  lesson:'Show an operation’s result separately from any state change, including a quiet no-op.'
};
