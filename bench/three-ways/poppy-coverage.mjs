export function lantern(L) {
  return class extends L.Scene {
    async construct(){
      const t=(s,x,y,color=L.WHITE)=>new L.Text(s,{fontSize:.52,color}).moveTo([x,y]);
      const attempts=(y)=>['API','Web','Chat'].map((name,i)=>{
        const x=-5.8+2.25*i;
        return new L.Group(new L.Circle({radius:.8,stroke:L.RED}).moveTo([x,y]),t(name,x,y,L.RED));
      });
      const gather=async (y,excluded)=>{
        const failed=attempts(y);
        this.add(...failed);
        const lines=[-5.8,-3.55,-1.3].map(x=>new L.Line([x,y-.82],[.4,y-1.15],{stroke:L.GREY}));
        const c=excluded?L.GOLD:L.GREEN;
        await this.play(...lines.map(line=>new L.Create(line)));
        await this.play(new L.FadeIn(new L.Group(
          new L.Arrow([.4,y-1.15],[1.8,y-1.15],{stroke:c}),
          t(excluded?'Known exclusion':'Unlisted task',4.3,y,c),
          t(excluded?'0 reports':'1 report',4.3,y-1.15,c))));
      };
      await this.step('unlisted',{caption:'The shop offers a feedback endpoint. Payment by gift card failed on every channel. Those three failures describe one unlisted task.'});
      this.state.gift={attempts:3,excluded:false,reports:1};
      this.add(t('Pay by gift card',-3.55,3.35));
      await gather(2,false);
      await this.step('listed',{caption:'The same failures for account closure lead to zero reports. The agent has since learned the shop already lists this gap.'});
      this.state.close={attempts:3,excluded:true,reports:0};
      this.add(t('Close account',-3.55,-.45));
      await gather(-1.8,true);
    }
  };
}

export function plain(){
  return `<!doctype html><style>
  body{font:16px/1.4 system-ui;background:#fff;color:#1e3041;margin:5%}
  p{display:flex;gap:.5em}
  p span{flex:1;background:#fae5dc;color:#842900;padding:.6em .15em;text-align:center}
  label{display:block;padding:.25em 0}
  button,select{font:inherit;padding:.4em .6em}
  output{display:block;margin:1em 0;border-left:5px solid #338d78;padding-left:.8em}
  </style><select aria-label="Failed task"><option>Pay by gift card</option><option>Close account</option></select>
  <p><span>API ×</span><span>Web ×</span><span>Chat ×</span></p>
  All three attempts failed. The shop now supplies its task list.
  <label><input type=checkbox id=known>Task listed as excluded</label>
  <label><input type=checkbox id=box checked>Feedback endpoint available</label>
  <output aria-live=polite></output>
  <button id=send>Send report</button> <button id=clear>Reset reports</button>
  <script>
  const q=s=>document.querySelector(s), reported=new Set(), task=q('select'), known=q('#known');
  function render(){
    const stop=reported.has(task.value)?'Already reported':known.checked?'Shop already knows':!q('#box').checked?'No feedback endpoint':'';
    q('#send').disabled=!!stop;
    q('output').textContent=(stop||'Eligible for one report')+' · Reports sent for this task: '+Number(reported.has(task.value));
  }
  q('#send').onclick=()=>{reported.add(task.value);render()};
  q('#clear').onclick=()=>{reported.clear();render()};
  task.onchange=()=>{known.checked=task.selectedIndex===1;render()};
  known.onchange=q('#box').onchange=render;render()</script>`;
}

export const review={
  claim:'How many coverage reports follow three failed routes to one task?',
  lantern:'Three channels converge on a single decision for each task. The feedback endpoint stays available.',
  plain:'Send once, switch tasks and switch back. The report limit remains attached to the task. The advice that follows is omitted.',
  rayner:'The guide also weighs the shop’s reply. The report caption now explains what another failure at payment would add.',
  lesson:'Show the unit being counted. Keep attempts, tasks and reports visibly distinct.'
};
