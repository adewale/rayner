// Revenus 2024 du cas LexImpact, avant plafond et décote.
function brut(parts,flat=false) {
  const income=65673.88;
  const free=flat?0:Math.min(income,11497*parts);
  const high=flat?0:Math.max(0,income-29315*parts);
  const middle=income-free-high;
  return {parts,bands:[free,middle,high],tax:middle*.11+high*.30};
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE,fontSize=.46) => new L.Text(s,{fontSize,color}).moveTo([x,y]);
      const euros=n=>n.toFixed(2).replace('.',',')+' €';
      const bars=(flat)=>{
        const result=new L.Group();
        for(const [i,v] of [brut(2,flat),brut(2.5,flat)].entries()){
          let start=-6;
          const y=1.2-i*2.45;
          result.add(text(i?'2,5 parts   /   un enfant':'2 parts   /   sans enfant',-3.2,y+.87),text(euros(v.tax),4.3,y+.87,L.GOLD));
          v.bands.forEach((amount,j)=>{
            const width=12*amount/65673.88;
            if(width)result.add(new L.Rectangle({width,height:1,fill:[L.BLUE,L.TEAL,L.GOLD][j],stroke:'none'}).moveTo([start+width/2,y]));
            start+=width;
          });
        }
        return result;
      };
      await this.step('unique',{caption:'Même revenu de 2024, avant plafond et décote. Avec un taux unique fictif de 11 %, diviser puis multiplier par le nombre de parts donne le même impôt.'});
      this.state={flat:[brut(2,true),brut(2.5,true)]};
      const same=bars(true);
      this.add(text('65 673,88 €    /    impôt brut du couple',0,3.25),text('0 %',-4,-2.8,L.BLUE),text('11 %',0,-2.8,L.TEAL),text('30 %',4,-2.8,L.GOLD));
      await this.play(new L.FadeIn(same));
      await this.step('progressif',{caption:'Au barème progressif, la demi-part élargit la tranche à 0 %. Les 7 043,88 € taxés à 30 % sortent entièrement de cette tranche.'});
      this.state={...this.state,progressive:[brut(2),brut(2.5)]};
      await this.play(new L.FadeOut(same));
      await this.play(new L.FadeIn(bars(false)));
    }
  };
}

export function plain() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px/1.45 system-ui;color:#162b42;background:#f8fafc;margin:1rem auto;padding:0 1rem;max-width:43rem}h2{font-size:1.25rem}select,button{font:inherit;color:inherit;background:white;border:1px solid #748694;padding:.3em;border-radius:.3em}input{accent-color:#126c72}output{display:block;margin:1em 0;font-weight:600}
  section{display:flex;height:2.4rem}p{margin:.7rem 0}i{display:inline-block;width:1em;height:1em}label{display:block;margin:1rem 0}</style>
  <main lang="fr"><h2>Que change une demi-part ?</h2>
  <p>Couple marié, revenu net imposable de 65 673,88 € en 2024. Impôt brut avant plafonnement et décote.</p>
  <label><input type="checkbox" checked> Appliquer le barème progressif au lieu d’un taux unique fictif de 11 %</label>
  <i style="background:#62a8df"></i> 0 % &nbsp; <i style="background:#39ba9e"></i> 11 % &nbsp; <i style="background:#ecad48"></i> 30 %
  <article></article><output aria-live="polite"></output></main>
  <script>
  const brut=${brut.toString()},input=document.querySelector('input'), euros=n=>n.toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
  function draw(){
    const cases=[2,2.5].map(p=>brut(p,!input.checked));
    document.querySelector('article').innerHTML=cases.map((v,i)=>'<p>'+(i?'Un enfant · 2,5 parts':'Sans enfant · 2 parts')+' · impôt '+euros(v.tax)+'</p><section>'+v.bands.map((amt,j)=>'<span style="width:'+100*amt/65673.88+'%;background:'+['#62a8df','#39ba9e','#ecad48'][j]+'"></span>').join('')+'</section><small>'+euros(v.bands[2])+' dans la tranche à 30 %</small>').join('');
    document.querySelector('output').textContent='Gain avant plafond et décote : '+euros(cases[0].tax-cases[1].tax);
  }
  input.onchange=draw;draw();
  </script>`;
}

export const review = {
  claim: 'For 2024 income of €65,673.88, a half-share removes the entire 30% slice before the cap.',
  lantern: 'Equal-length bars isolate the rate change. The gross amounts omit the cap.',
  plain: 'One switch restores a flat rate and the gross benefit falls to zero.',
  rayner: 'The caption now tracks the zero-rate boundary. Later steps distinguish gross savings from the capped benefit.',
  lesson: 'Compare the same income and the same tax stage under both rate schedules.',
};
