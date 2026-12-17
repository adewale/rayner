const dates=['2 Nov','9 Nov','16 Nov','23 Nov','30 Nov','7 Dec'];

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const x=i=>-3.9+i*1.96;
      const cell=(i,y)=>new L.Rectangle({width:1.76,height:1,cornerRadius:.12,stroke:L.BLUE}).moveTo([x(i),y]);
      await this.step('invite',{caption:'Six Mondays in 2026, all at 09:00 UTC. Only Alice has the weekly rule. Bob gets a REQUEST for 16 November alone.'});
      this.state={alice:dates,bob:{date:dates[2],rule:false},message:'REQUEST'};
      this.add(text('Weekly stand-up    /    COUNT=6',0,3.25),text('Alice',-5.95,1),text('Bob',-5.95,-.7));
      const invited=text('09:00',x(2),-.7,L.TEAL), third=text('09:00',x(2),1,L.TEAL);
      dates.forEach((date,i)=>this.add(text(date,x(i),2.1,L.BLUE,.4),cell(i,1),cell(i,-.7),
        i===2?third:text('09:00',x(i),1,L.TEAL)));
      const request=text('REQUEST   /   16 Nov only',0,-2.4,L.TEAL);
      await this.play(new L.FadeIn(request),new L.FadeIn(invited));
      await this.step('cancel',{caption:'Alice excludes the third start. On this Baïkal server the CANCEL marks Bob’s stored event. His other weeks never had events.'});
      this.state={alice:dates.filter(d=>d!==dates[2]),bob:{date:dates[2],status:'CANCELLED',rule:false},message:'CANCEL'};
      await this.play(new L.FadeOut(third),new L.FadeOut(invited),new L.FadeOut(request));
      await this.play(new L.FadeIn(text('EXDATE',x(2),1,L.GOLD,.37)),new L.FadeIn(text('X',x(2),-.7,L.GOLD,.6)),
        new L.FadeIn(text('CANCEL   /   X = stored as CANCELLED',0,-2.4,L.GOLD)));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  table{border-spacing:4px;width:100%;text-align:center}td{padding:.3em;background:#e6ebef}td.active{background:#c4ece2}td.changed{background:#ffe4bd}th{text-align:left;font-size:.93em}</style>
  <h2>Did Bob lose week three?</h2>
  <p>Baïkal 0.10.1, stored copies in UTC. Alice sends Bob only the third meeting in her six-week series.</p>
  <label>Alice’s edit <select><option>None</option><option>Move week two</option><option>Cancel week three</option></select></label>
  <table><thead><tr><th>2026</th><th>Alice</th><th>Bob</th></tr></thead><tbody></tbody></table>
  <output aria-live="polite"></output>
  <script>
  const dates=${JSON.stringify(dates)}, edit=document.querySelector('select');
  function draw(){
    const skip=edit.selectedIndex===2, move=edit.selectedIndex===1;
    document.querySelector('tbody').innerHTML=dates.map((d,i)=>'<tr><th>'+d+'</th>'+
      (i===2&&skip?'<td class="changed">EXDATE</td>':i===1&&move?'<td class="changed">10 Nov 14:00</td>':'<td class="active">09:00</td>')+
      (i!==2?'<td>—</td>':skip?'<td class="changed">CANCELLED</td>':'<td class="active">09:00</td>')+'</tr>').join('');
    document.querySelector('output').textContent=skip?'CANCEL marks the event Bob already has. Alice keeps five dates.':move?'The new REQUEST repeats Bob’s 16 Nov event. It omits the move.':'REQUEST gives Bob one event and no recurrence rule.';
  }
  edit.onchange=draw;draw();
  </script>`;
}

export const review = {
  claim: 'Bob can retain a cancelled event even though Alice excludes its original start.',
  lantern: 'The aligned weeks distinguish a cancelled event from an empty slot. A move needs a separate case.',
  plain: 'The edit menu tests a non-attendee move beside a cancellation with the same invitation.',
  rayner: 'The stored-copy caption now compares weeks three and four and distinguishes storage from app visibility.',
  lesson: 'Compare each recipient’s message, stored state and displayed result separately.',
};
