// Evidence: model.test.ts compares 2024 LexImpact cases and OpenFisca outputs including the family cap and décote.
import { page } from '../page.ts';
import { impot, euros, partsTexte, BAREME } from '../../../scenes/explainers/quotient-familial/model.ts';
const revenu=65673.88;
const base=impot(revenu,0), enfant=impot(revenu,1), modeste=impot(30000,0);
const cent=(n:number)=>euros(n,2);
const taux=BAREME[2024][2]!.from;
const lignes=[0,1,2,3].map(k=>{
 const r=impot(revenu,k);
 return `<tr><th>${k}</th><td>${partsTexte(r.parts)}</td><td>${cent(r.quotient)}</td><td>${cent(r.brut)}</td></tr>`;
});
export default page("Comment les parts changent-elles l’impôt d’un couple ?", `
<p>Avec un taux unique de 10 %, diviser le revenu par deux, calculer l’impôt puis le multiplier par deux ne changerait rien. Mais le barème est <b>progressif</b>. Chaque part profite à nouveau des premières tranches, les moins taxées.</p>
<p>Prenons un couple marié ou pacsé qui déclare ensemble <b>${cent(revenu)}</b> de revenu net imposable pour 2024. Les deux premiers enfants à charge exclusive ajoutent chacun une demi-part. Le troisième ajoute une part entière.</p>
<figure><table><tr><th>Enfants</th><th>Parts</th><th>Revenu par part</th><th>Impôt brut du couple</th></tr>${lignes.join('')}</table>
<figcaption>On applique le barème au revenu par part, puis on multiplie l’impôt obtenu par le nombre de parts. Les montants affichés sont arrondis au centime.</figcaption></figure>
<p>En 2024, chaque part bénéficie de ${euros(BAREME[2024][1]!.from)} à 0 %. Puis vient la tranche à 11 %. Seule la fraction au-delà de ${euros(taux)} passe à 30 % dans cet exemple.</p>
<p>Sans enfant, ${cent(base.quotient-taux)} par part atteignent cette tranche à 30 %. Avec un enfant, le quotient descend à ${cent(enfant.quotient)}. Plus aucun euro ne l’atteint.</p>
<h2>Le gain a une limite</h2>
<p>La demi-part réduit l’impôt brut de ${cent(enfant.avantage)}. Or le plafond est de ${euros(enfant.plafond)} pour cette demi-part. On rajoute donc ${cent(enfant.plafQf-enfant.brut)} à l’impôt brut, ce qui donne ${cent(enfant.plafQf)} avant arrondi.</p>
<aside>À ${euros(modeste.rni)}, c’est la décote qui change le résultat. Même sans enfant, elle suffit à effacer les ${cent(modeste.brut)} d’impôt brut. Le couple paie déjà zéro.</aside>
<small>Exemples limités aux revenus de 2024, hors garde alternée, situations particulières, réductions, crédits d’impôt et seuil de recouvrement.</small>
`, 'fr');
