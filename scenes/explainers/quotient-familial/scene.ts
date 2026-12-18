import { Group, Create } from '../../../src/index.ts';
import { callout, code, regionBox, mermaid } from '../../../explain/drawing.ts';
import type { CardRow, Diagram } from '../../../explain/drawing.ts';
import { explain, setting } from '../../../explain/index.ts';
import { studio, type View } from '../../../explain/testing.ts';
import { having } from '../../../explain/model.ts';
import { impot, bareme, tranche, repartition, BAREME, PARAMS, euros, pourcent, partsTexte, NNBSP } from './model.ts';
import type { Impot } from './model.ts';
import { drawRegle } from './picture.ts';
import { field } from '../lib/field.ts';

// Every rule is read from openfisca-france at tag 176.1.3 (commit 5cc6563); the model in
// model.ts quotes file and line for each one.
const OF =
  'https://github.com/openfisca/openfisca-france/blob/5cc6563749b88254b479ef89c98099cb9513d6cb/openfisca_france/';
const STYLE = 'pen-and-ink';
const nb = NNBSP;
/** French « » with narrow no-break spaces inside. */
const guillemets = (t: string) => `«${nb}${t}${nb}»`;
/** A French colon, semicolon or question mark takes a narrow no-break space before it. */
const deux = `${nb}:`,
  pv = `${nb};`;
/**
 * Card values are set in JetBrains Mono, which has no U+202F; every space in a monospaced face
 * is one cell wide anyway, so values take the plain no-break space instead.
 */
const mono = (rows: readonly CardRow[]) =>
  rows.map(([label, value]) => [label, String(value).replace(/\u202f/g, '\u00a0')] as const);
const ENFANTS = ['sans enfant', 'un enfant', 'deux enfants', 'trois enfants'];
const eur2 = (x: number) => euros(x, 2);
const tauxUnique = BAREME[2024][1]!.rate;
// around(1 470 − 0,4525 × impôt) is 0 once the impôt passes 1 469,5 / 0,4525 = 3 247,51 €.
const FIN_DECOTE = Math.ceil((PARAMS[2024].decoteSeuil - 0.5) / PARAMS[2024].decoteTaux);
const RANG = ['1er enfant', '2e enfant', '3e enfant'];
const COUNTS = ['0 enfant', '1 enfant', '2 enfants', '3 enfants'];

/** What the steps record, accumulated: the fields the cards and the rulers below draw from, each part from the step that records it. */
interface QfState {
  rni: number;
  enfants: number;
  parts?: number;
  quotient?: number;
  parPart?: number;
  tranche?: number;
  tauxMoyenPart?: number;
  tranches?: { rate: number; entier: number; parts: number }[];
  brut?: number;
  sansEnfants?: number;
  avantage?: number;
  demiParts?: number;
  plafond?: number;
  plafQf?: number;
  plafonne?: boolean;
  decote?: number;
  impot?: number;
  tauxMoyen?: number;
  parEnfants?: number[];
  impot2025?: number;
}
/** The income as the scene writes it: whole euros, or with cents when it has them. */
const rniTexteDe = (rni: number) => (Number.isInteger(rni) ? euros(rni) : eur2(rni));

// The pipeline the steps walk along: ir_brut, ir_ss_qf, ir_plaf_qf, decote and ip_net in ir.py.
// Tighter ranks than Mermaid's default and two-line labels keep its 13 px labels near 18 px on the stage.
const FLOW = [
  mermaid.frontMatter({ flowchart: { rankSpacing: 24, nodeSpacing: 16 } }),
  'graph LR',
  'RNI["Revenu net<br/>imposable"] --> QUOT["÷ parts"]',
  'QUOT --> BAR["Barème"]',
  'BAR --> FOIS["× parts"]',
  'FOIS --> PLAF["Plafonnement"]',
  'RNI --> REF["Sans enfants<br/>2 parts"]',
  'REF --> PLAF',
  'PLAF --> DEC["Décote"]',
  'DEC --> IMP["Impôt"]',
].join('\n');

// bareme.yaml, the four thresholds' 2024-01-01 entries, then with the 2025-01-01 entries commit
// a59104153d added (lines 134–137, 290–293, 448–451, 608–611 at 176.1.3). The first tranche starts at 0 since 1945.
const yaml = (year: 2024 | 2025) =>
  BAREME[2024]
    .slice(1)
    .flatMap((b, i) => [
      '- threshold:',
      '    2024-01-01:',
      `      value: ${b.from}`,
      ...(year === 2025 ? ['    2025-01-01:', `      value: ${BAREME[2025][i + 1]!.from}`] : []),
    ]);

/** A round top for a value axis: 1, 2 or 5 times a power of ten, at least 100. */
const arrondi = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 100)));
  return [1, 2, 5, 10].map((k) => k * p).find((t) => t >= v) ?? 10 * p;
};
/** A bar chart source with a fixed canvas, so its labels keep their size on the stage, and a value axis from 0. */
const chart = (opts: { width: number; height: number; x: string[]; y: string; bars: number[]; line?: number[] }) =>
  `${mermaid.frontMatter({ xyChart: { width: opts.width, height: opts.height } })}\n` +
  `xychart-beta\n x-axis [${opts.x.map((x) => `"${x}"`).join(', ')}]\n y-axis "${opts.y}" 0 --> ${arrondi(Math.max(...opts.bars, ...(opts.line ?? [])))}\n` +
  ` bar [${opts.bars.map((v) => v.toFixed(2)).join(', ')}]` +
  (opts.line ? `\n line [${opts.line.map((v) => v.toFixed(2)).join(', ')}]` : '');

// How the pipeline is shown, apart from its source: the step in progress, the hops walked and what
// stays undimmed. That is `shown`, not the model; its view draws it, and each change is a sync.
type FlowShown = { current: string[]; walked: [string, string][]; dim: string[] | null };
/** The pipeline, each chart's marked bars, and which year's thresholds file is shown. */
type QfShown = { flow?: FlowShown; barsMarked?: string[]; capMarked?: string[]; bareme?: 2024 | 2025 };

export default explain({
  meta: {
    lang: 'fr',
    watch: [{ source: 'model', key: "rni", label: 'Revenu net imposable' }, { source: 'model', key: "parts", label: 'Parts' }, { source: 'model', key: "quotient", label: 'Quotient' }, { source: 'model', key: "impot", label: 'Impôt' }] as const,
    sources: [
      OF + 'parameters/impot_revenu/bareme_ir_depuis_1945/bareme.yaml',
      OF + 'parameters/impot_revenu/calcul_impot_revenu/plaf_qf/plafond_avantages_procures_par_demi_part/general.yaml',
      OF + 'parameters/impot_revenu/calcul_impot_revenu/plaf_qf/decote/seuil_couple.yaml',
      OF + 'parameters/impot_revenu/calcul_impot_revenu/plaf_qf/decote/taux.yaml',
      OF + 'model/prelevements_obligatoires/impot_revenu/ir.py#L1326-L1403',
      OF + 'model/prelevements_obligatoires/impot_revenu/ir.py#L1499-L1554',
      OF + 'model/prelevements_obligatoires/impot_revenu/ir.py#L1615-L1652',
      OF + 'model/prelevements_obligatoires/impot_revenu/ir.py#L3744-L3830',
      'https://github.com/openfisca/openfisca-france/commit/a59104153d67db9c269ad02b57dcefb10206e034',
      'https://github.com/openfisca/openfisca-france/tree/5cc6563749b88254b479ef89c98099cb9513d6cb/tests/leximpact/2024',
    ],
    // The French sentences that reach beyond the scenario on screen, and the tests that hold them.
    claims: [
      {
        says: 'moins d’euros atteignent les tranches les plus taxées que sur le revenu entier',
        test: 'model.test.ts: fewer euros reach each tranche',
      },
      { says: 'ne peuvent réduire l’impôt de plus de', test: 'model.test.ts: each year’s cap bounds' },
    ],
  },
  settings: [
    setting('enfants', 'Enfants à charge', ['0', '1', '2', '3'], '1'),
    setting('revenu', 'Revenu net imposable', [
      ['30000', euros(30000)],
      ['65673.88', euros(65673.88, 2)],
      ['150000', euros(150000)],
    ], '65673.88'),
  ] as const,
  style: STYLE, headingSize: 0.6,
  model: (options): QfState => ({ rni: Number(options.revenu), enfants: Number(options.enfants) }),
  shown: {} as QfShown,
  narrative(say) {
    const { enfants, rni } = this.state;
    const r: Impot = impot(rni, enfants),
      tous = [0, 1, 2, 3].map((n) => impot(rni, n)),
      r25 = impot(rni, enfants, 2025);
    const rniTexte = rniTexteDe(rni);
    say('revenu', {
      render: paintRevenu,
      title: `Un couple ${enfants ? `avec ${ENFANTS[enfants]}` : 'sans enfant'} déclare ${rniTexte}`,
      line: `Prédire${deux} diviser par des parts puis multiplier, cela change-t-il l’impôt${nb}?`,
      caption: `Un couple marié ou pacsé prépare sa déclaration pour 2024. Son revenu net imposable est de ${rniTexte}. Pour comprendre ce qu’il va payer, le couple refait le calcul du fisc.\n\nPremière surprise. On commence par diviser le revenu par ${partsTexte(r.parts)}. Un peu plus loin, on multiplie par ${partsTexte(r.parts)}. Pourquoi se donner cette peine si les deux opérations s’annulent${nb}?` });
    say('parts', {
      render: paintParts,
      title: `Ce revenu fait vivre ${2 + enfants} personnes${deux} ${partsTexte(r.parts)} parts`,
      line: !enfants
        ? 'Le couple compte 2 parts et aucun enfant n’en ajoute.'
        : `Le couple compte 2 parts, ${enfants > 1 ? 'les enfants' : 'l’enfant'} ${RANG.slice(0, enfants)
            .map((_, i) => (i < 2 ? '0,5' : '1'))
            .join(' + ')}.`,
      caption:
        `Le nombre qui revient deux fois est celui des parts fiscales. Dans ce foyer, le couple compte pour deux parts. Les deux premiers enfants à charge ajoutent chacun une demi-part. À partir du troisième, chacun ajoute une part entière.\n\n${enfants ? `Avec ${ENFANTS[enfants]}, le couple a donc ${partsTexte(r.parts)} parts.` : "Sans enfant, le couple garde ses deux parts."} Une part sert à calculer l’impôt. Elle ne dit pas qui a gagné l’argent.` });
    say('quotient', {
      render: paintQuotient,
      title: `Le quotient${deux} ${eur2(r.quotient)} par part`,
      line: `${rniTexte} ÷ ${partsTexte(r.parts)} parts${deux} le barème s’applique à une seule part.`,
      caption: `Faisons la division. ${rniTexte} ÷ ${partsTexte(r.parts)} = ${eur2(r.quotient)}. Ce revenu par part s’appelle le quotient familial.\n\nLe couple n’a rien retranché de sa déclaration. Pourtant, c’est ce montant plus petit qu’il va maintenant comparer aux seuils du barème.` });
    // ------------------------------------------------------------ barème
    const b = bareme(r.quotient),
      TRANCHES = BAREME[2024].map((x) => pourcent(x.rate)),
      reached = b.slices.filter((x) => x.base > 0),
      top = reached.at(-1)!,
      moyen = r.parPart / r.quotient;
    say('bareme', {
      render: paintBareme,
      title:
        top.rate > 0
          ? `Une part paie ${eur2(b.total)}, tranche par tranche`
          : `Un quotient sous ${euros(BAREME[2024][1]!.from)} ne paie rien`,
      line:
        top.rate > 0
          ? `Seuls ${eur2(top.base)} dépassent ${euros(top.from)} et paient ${pourcent(top.rate)}${pv} taux moyen ${pourcent(moyen, 1)}.`
          : `Ce quotient de ${eur2(r.quotient)} reste dans la tranche à ${pourcent(top.rate)}.`,
      caption:
        `Les premiers ${euros(BAREME[2024][1]!.from)} d’une part sont taxés à 0${nb}%. ${top.rate > 0 ? `Puis le taux passe à ${pourcent(BAREME[2024][1]!.rate)}. Chaque taux s’applique aux seuls euros de sa tranche.\n\nIci, ${guillemets(`passer dans la tranche à ${pourcent(top.rate)}`)} signifie que les ${eur2(top.base)} au-dessus de ${euros(top.from)} sont taxés à ce taux. Les euros précédents gardent le leur. Au total, une part doit ${eur2(b.total)}, soit ${pourcent(moyen, 1)} du quotient.` : `Le quotient de ${eur2(r.quotient)} tient tout entier dans cette première tranche. L’impôt d’une part est donc nul.`}` });
    // --------------------------------------------------------- tranches: the same euros, whole and by parts
    const rep = repartition(rni, enfants),
      haut = tranche(rni),
      tHaut = pourcent(BAREME[2024][haut]!.rate),
      wHaut = rep[haut]!.entier,
      pHaut = rep[haut]!.parts;
    say('tranches', {
      render: paintTranches,
      title: pHaut > 0 ? `Par parts, ${euros(pHaut)} atteignent la tranche à ${tHaut}, contre ${euros(wHaut)}` : `Par parts, aucun euro n’atteint la tranche à ${tHaut}`,
      line: `Comparez les zones à 0${nb}% sur les deux barres de ${rniTexte}.`,
      predict: {
        prompt: `Avec un seul taux sur chaque euro, les parts changeraient-elles l’impôt brut${nb}?`,
        options: ['Oui', 'Non'],
        answer: eur2(r.quotient * tauxUnique * r.parts) === eur2(rni * tauxUnique) ? 'Non' : 'Oui',
      },
      caption:
        `Imaginons un instant qu’on applique le barème une seule fois aux ${rniTexte}. Seuls ${eur2(rep[0]!.entier)} bénéficieraient du taux zéro. Dans la tranche la plus élevée atteinte par ce revenu, ${eur2(wHaut)} seraient taxés à ${tHaut}.\n\nAvec ${partsTexte(r.parts)} parts, on recommence à zéro pour chaque part. Au total, ${eur2(rep[0]!.parts)} échappent ainsi à l’impôt. ${pHaut > 0 ? `Il ne reste que ${eur2(pHaut)} dans la tranche à ${tHaut}.` : `Plus aucun euro n’atteint la tranche à ${tHaut}.`} Le même revenu se répartit autrement entre les tranches.` });
    // --------------------------------------------------------- multiplie
    const gros = bareme(rni),
      enGros = gros.total;
    say('multiplie', {
      render: paintMultiplie,
      title: `Pourquoi la multiplication ne défait pas la division`,
      line: `Barres${deux} ${partsTexte(r.parts)} × l’impôt d’une part, par tranche${pv} ligne${deux} le barème sur le revenu entier.`,
      caption: `À taux unique, le couple aurait raison. À ${pourcent(tauxUnique)} sur chaque euro, on trouverait ${eur2(rni * tauxUnique)} dans les deux cas.\n\n${this.answer}. On multiplie l’impôt d’une part par ${partsTexte(r.parts)} et on obtient ${eur2(r.brut)} d’impôt brut, contre ${eur2(enGros)} en appliquant le barème au revenu entier. Les montants affichés sont arrondis au centime après calcul.` });
    say('reference', {
      render: paintReference,
      predict: {
        prompt: `Le plafond de ${euros(r.plafond)} réduit-il le gain des enfants pour ce revenu${nb}?`,
        options: ['Oui', 'Non'],
        answer: r.plafonne ? 'Oui' : 'Non',
      },
      title: `Ce que les enfants changent au calcul`,
      line: enfants
        ? `2 × barème(${eur2(rni / 2)})${pv} l’écart de ${eur2(r.avantage)} vient des enfants.`
        : `Les deux calculs donnent ${eur2(r.sansEnfants)}${pv} l’écart est nul.`,
      caption: `Pour mesurer l’effet des enfants, il faut changer de comparaison. Sans enfant, le couple aurait déjà deux parts. Gardons le même revenu. À deux parts, le quotient serait de ${eur2(rni / 2)}${tranche(rni / 2) > tranche(r.quotient) ? ` et atteindrait la tranche à ${pourcent(BAREME[2024][tranche(rni / 2)]!.rate)}` : ""}. Le couple devrait ${eur2(r.sansEnfants)}.\n\n${enfants ? `Avec ${ENFANTS[enfants]}, l’impôt brut descend à ${eur2(r.brut)}. Le gain avant plafonnement est de ${eur2(r.avantage)}. Le couple peut-il le conserver en entier${nb}?` : "C’est déjà la situation de ce couple. Son avantage au titre des enfants est donc nul."}` });
    // ----------------------------------------------------------- plafond
    const lies = tous.filter((t) => t.plafonne).map((t) => t.enfants);
    const liesTexte = !lies.length
      ? 'À ce revenu, le plafond ne réduit le gain d’aucune des familles étudiées.'
      : `À ce revenu, le plafond réduit le gain avec ${lies.join(', ').replace(/, (\d)$/, ' et $1')} enfant${lies.length > 1 || lies[0]! > 1 ? 's' : ''}.`;
    const plafondTexte = euros(PARAMS[2024].plafond);
    say('plafond', {
      render: paintPlafond,
      title: !enfants
        ? 'Sans enfant, le plafond n’a rien à reprendre'
        : r.plafonne
          ? `Le plafond reprend ${eur2(r.avantage - r.plafond)}`
          : `L’avantage reste sous le plafond de ${euros(r.plafond)}`,
      line: !enfants
        ? 'Les barres sont l’avantage des enfants, la ligne est le plafond.'
        : r.plafonne
          ? `${eur2(r.sansEnfants)} − ${euros(r.plafond)} = ${eur2(r.plafQf)} d’impôt retenu.`
          : `Plafond${deux} ${r.demiParts} demi-part${r.demiParts > 1 ? 's' : ''} × ${plafondTexte}${pv} l’impôt reste ${eur2(r.brut)}.`,
      caption:
        `En 2024, les enfants ne peuvent réduire l’impôt de plus de ${plafondTexte} par demi-part supplémentaire dans ce cas. ${enfants ? `Pour ce foyer, le maximum autorisé est de ${euros(r.plafond)}. Le gain calculé est de ${eur2(r.avantage)}. On garde le plus petit des deux, soit ${eur2(Math.min(r.avantage, r.plafond))}. On retranche ce gain de l’impôt sur deux parts. Il reste ${eur2(r.plafQf)}.` : "Le couple n’a pas de demi-part supplémentaire. Le calcul sur deux parts reste valable."}\n\n${rni === 65673.88 ? `À ce même revenu, le plafond intervient avec un enfant. Avec deux, le gain atteint ${eur2(tous[2]!.avantage)}, mais le plafond passe à ${euros(tous[2]!.plafond)}. Le couple garde alors tout le gain.` : liesTexte}` });
    // ------------------------------------------------------------ décote
    const seuil = PARAMS[2024].decoteSeuil,
      taux = PARAMS[2024].decoteTaux,
      fin = FIN_DECOTE;
    say('decote', {
      render: paintDecote,
      title:
        r.plafQf === 0
          ? 'Pas d’impôt, rien à décoter'
          : r.decoteGain > 0 && r.impot === 0
            ? 'La décote annule l’impôt'
            : r.decoteGain > 0
              ? `La décote retire ${euros(r.decoteGain)}${deux} impôt ${euros(r.impot)}`
              : `Pas de décote${deux} impôt ${euros(r.impot)}`,
      line: `Décote${deux} ${euros(seuil)} − ${pourcent(taux)} de l’impôt, nulle dès ${euros(fin)}.`,
      caption: `La décote allège les petits impôts${deux} ${euros(seuil)} moins ${pourcent(taux)} de l’impôt, sans dépasser l’impôt lui-même. Elle vaut zéro dès ${euros(fin)} d’impôt. ${
        r.plafQf === 0
          ? 'Ici l’impôt est déjà nul.'
          : r.decoteGain > 0
            ? `Ici elle retire ${euros(r.decoteGain)}, et l’impôt est de ${euros(r.impot)}.`
            : `Ici l’impôt de ${eur2(r.plafQf)} est au-dessus${deux} il reste ${euros(r.impot)}.`
      } C’est le montant obtenu pour ${rniTexte} de revenu, avant réductions et crédits d’impôt.` });
    // ----------------------------------------------------- revenus 2025
    // Each threshold rises by 0,896 % to 0,901 %; the title names the rounded figure only if all four share it.
    const hausses = [1, 2, 3, 4].map((i) => pourcent(BAREME[2025][i]!.from / BAREME[2024][i]!.from - 1, 1)),
      hausse = hausses.every((h) => h === hausses[0]) ? hausses[0]! : `${hausses[0]} à ${hausses.at(-1)}`;
    say('revenus-2025', {
      render: paintRevenus2025,
      kind: 'detail' as const,
      title: `Pour les revenus 2025, les seuils montent de ${hausse}`,
      line:
        r25.impot === r.impot
          ? `Taux inchangés${pv} ce foyer paierait le même impôt, ${euros(r.impot)}.`
          : `Taux inchangés${pv} ce foyer paierait ${euros(r25.impot)} au lieu de ${euros(r.impot)}.`,
      caption: `Changeons seulement l’année. Pour les revenus de 2025, les taux restent les mêmes et les seuils montent. Chaque part peut donc accueillir davantage d’euros à taux zéro. Le plafond par demi-part passe à ${euros(PARAMS[2025].plafond)} et la formule de la décote part de ${euros(PARAMS[2025].decoteSeuil)}.\n\nÀ revenu et famille identiques, ce couple paierait ${r25.impot === r.impot ? `le même impôt, ${euros(r.impot)}` : `${euros(r25.impot)} au lieu de ${euros(r.impot)}`}. Pour vérifier sa déclaration, il lui faut donc le barème de la bonne année et deux comparaisons distinctes. Le quotient détermine quels euros changent de tranche. Le calcul sur deux parts mesure le gain soumis au plafond. Ici le calcul s’arrête avant les réductions et crédits d’impôt.` });

    const { scene: canvas, stage: s } = studio(this);
    // The pipeline sits on top for the first ten steps; each step's picture is below it.
    const TOP = regionBox('top', { bottom: -0.3 }),
      BELOW = regionBox('bottom', { top: -0.5 }),
      LEFT = regionBox(BELOW, { right: 1.2 }),
      RIGHT = regionBox(BELOW, { left: 1.5 });
    let flow: Diagram;
    let calloutOf: (draw: (st: QfState) => Group) => Promise<View<Group, QfState, QfShown>>;
    let sous: (id: string, texte: (st: QfState) => string) => Promise<View<Group, QfState, QfShown>>;
    let showFlow: (change: Partial<FlowShown>) => Promise<void>;
    let walkFlow: (hops: [string, string][], change?: Partial<FlowShown>, parallel?: boolean) => Promise<void>;
    let chartView: (d: Diagram, name: "barsMarked" | "capMarked", as: string) => (marked: string[]) => Promise<void>;

    async function paintRevenu() {
      flow = await s.show({ source: FLOW }, { box: TOP });
      /** A callout drawn from the state, drawn in and kept. */
      calloutOf = async (draw: (st: QfState) => Group) => {
        const v = await s.action({ add: draw, runTime: 0 });
        await canvas.play(new Create(v, { runTime: 0.6, lagRatio: 0.15 }));
        return v;
      };
      /** A step's arithmetic, from the state, said under the node of the pipeline that does it. */
      sous = (id: string, texte: (st: QfState) => string) => {
        const b = flow.get(id).box()!,
          bas = flow.get('REF').box()![1] - 0.4;
        return calloutOf((st) => callout(s.drawing, b, texte(st), { side: 'below', gap: b[1] - bas, size: 0.32, color: s.look.emphasis }));
      };
      const flowOf = (sh: QfShown) => field(sh, 'flow');
      canvas.shown.flow = { current: [], walked: [], dim: null } satisfies FlowShown;
      s.diagramView(flow, (_st, sh) => {
        const f = flowOf(sh);
        return {
          marks: { ...flow.trail(f.walked), ...Object.fromEntries(f.current.map((id) => [id, { color: flow.emphasis, as: 'étape en cours' }])) },
          dim: f.dim,
        };
      });
      showFlow = async (change: Partial<FlowShown>) => {
        await s.action({ shown: { ...canvas.shown, flow: { ...flowOf(canvas.shown), ...change } } });
      };
      /** The pipeline's hops walked, the token first, then the trail they leave added to the state. */
      walkFlow = async (hops: [string, string][], change: Partial<FlowShown> = {}, parallel = false) => {
        await flow.walk(hops, { parallel });
        await showFlow({ ...change, walked: [...(change.walked ?? flowOf(canvas.shown).walked), ...hops] });
      };
      /**
       * A chart shown by a view of its marks (`name` in `shown`), each said by `as`; returns what marks
       * parts. Made as soon as the chart is shown, so what is drawn over the chart stays over it.
       */
      chartView = (d: Diagram, name: 'barsMarked' | 'capMarked', as: string) => {
        canvas.shown[name] = [];
        s.diagramView(d, (_st, sh) => ({
          marks: Object.fromEntries(field(sh, name).map((id) => [id, { color: d.emphasis, as }])),
        }));
        return async (marked: string[]) => {
          await s.action({ shown: { ...canvas.shown, [name]: marked } });
        };
      };
      await showFlow({ current: ['RNI'] });
      await s.card(st => ({
        at: LEFT, title: 'Ce foyer',
        rows: mono([
          ['Foyer', 'couple marié ou pacsé'],
          ['Enfants à charge', String(st.enfants)],
          ['Revenu net imposable', rniTexteDe(st.rni)],
          ['Revenus de l’année', '2024'],
        ]),
      }));
      await s.card(
        [
          ['Réductions, crédits d’impôt', 'non'],
          ['Seuil de recouvrement de 61 €', 'non'],
          ['Célibataires, veufs, invalidité', 'non'],
        ],
        { at: RIGHT, title: 'Hors du modèle' },
      );
    }

    async function paintParts() {
      await s.action({ draw: flow });
      await showFlow({ current: ['QUOT'] });
      canvas.state.parts = r.parts;
      await sous(
        'QUOT',
        (st) =>
          [`2 pour le couple`, ...RANG.slice(0, st.enfants).map((_, i) => (i < 2 ? '0,5' : '1'))].join(' + ') +
          ` = ${partsTexte(st.parts!)} parts`,
      );
    }

    async function paintQuotient() {
      await s.action({ draw: flow });
      await walkFlow([['RNI', 'QUOT']], { current: [], walked: [] });
      canvas.state.quotient = r.quotient;
      await sous('QUOT', (st) => `${rniTexte} ÷ ${partsTexte(st.parts!)} = ${eur2(st.quotient!)}`);
    }

    async function paintBareme() {
      await s.action({ draw: flow });
      await walkFlow([['QUOT', 'BAR']], { current: [], walked: [] });
      const bars = await s.show(
        {
          source: chart({
            width: 540,
            height: 210,
            x: TRANCHES,
            y: 'Impôt sur une part (€)',
            bars: b.slices.map((x) => x.tax),
          }),
        },
        { box: BELOW },
      );
      const markBars = chartView(bars, 'barsMarked', 'dernière tranche du quotient');
      // Each tranche the quotient reaches says its tax over its own bar.
      for (const [i, x] of b.slices.entries())
        if (x.base > 0)
          await calloutOf((st) => callout(s.drawing, bars.get(`bar:0:${pourcent(x.rate)}`), eur2(bareme(field(st, 'quotient')).slices[i]!.tax), { side: 'above', gap: 0.2, size: 0.26 }));
      // The quotient's top tranche, not the household's taux marginal: when the plafond binds, OpenFisca's
      // ir_taux_marginal is the two-part calculation's, which can be higher. The default couple's quotient is
      // in the 11 % tranche while its taux marginal is 30 % (model.test.ts holds both).
      await markBars([`bar:0:${pourcent(top.rate)}`]);
      canvas.state.parPart = r.parPart;
      canvas.state.tranche = top.rate;
      canvas.state.tauxMoyenPart = moyen;
    }

    async function paintTranches() {
      await s.action({ draw: flow });
      canvas.shown.barsMarked = [];
      await showFlow({ current: [], walked: [] });
      // Two rulers on one scale of euros, each cut at the barème's thresholds and coloured by rate.
      canvas.state.tranches = rep;
      // Both rulers are one view of the tranches, the income, its parts and its quotient.
      const ligne = (cle: 'entier' | 'parts') =>
        field(canvas.state, 'tranches').filter((t) => t[cle] > 0)
          .map((t) => `${eur2(t[cle])} à ${pourcent(t.rate)}`)
          .join(', ');
      await s.action({ add: (state, drawing) => {
          const st = having(state, 'tranches', 'parts', 'quotient');
          return new Group(
            drawRegle(st, 'entier', `Revenu entier, ${rniTexteDe(st.rni)}`, -1.5, drawing.look),
            drawRegle(st, 'parts', `Par parts, ${partsTexte(st.parts)} × ${eur2(st.quotient)}`, -2.95, drawing.look),
          );
        },
        describe: () =>
          `Deux barres de ${rniTexteDe(canvas.state.rni)} à la même échelle, coupées par tranche du barème${deux} revenu entier, ${ligne('entier')}${pv} par parts, ${ligne('parts')}.`,
      });
      s.opening('qf-tranches:entier', 'qf-tranches:parts');
    }

    async function paintMultiplie() {
      await s.action({ draw: flow });
      await showFlow({ current: [], walked: [], dim: ['RNI', 'QUOT', 'BAR', 'FOIS'] });
      await walkFlow([['BAR', 'FOIS']]);
      canvas.state.brut = r.brut;
      await sous('FOIS', (st) => `${eur2(st.parPart!)} × ${partsTexte(st.parts!)} = ${eur2(st.brut!)}`);
      // Tranche by tranche: the parts' tax (bars) against the barème on the whole income (line).
      const entier = await s.show(
        {
          source: chart({
            width: 540,
            height: 210,
            x: TRANCHES,
            y: 'Parts (barres), entier (ligne), €',
            bars: b.slices.map((x) => x.tax * r.parts),
            line: gros.slices.map((x) => x.tax),
          }),
        },
        { box: BELOW, build: 'frame' },
      );
      // The y-axis title names the bars and the line, so the renderer's legend stays out.
      await entier.reveal(entier.order.filter((id) => id !== 'legend' && !entier.visible.has(id)));
    }

    async function paintReference() {
      await s.action({ draw: flow });
      await showFlow({ dim: ['RNI', 'REF', 'QUOT', 'BAR', 'FOIS', 'PLAF'] });
      await walkFlow([['RNI', 'REF']]);
      canvas.state.sansEnfants = r.sansEnfants;
      canvas.state.avantage = r.avantage;
      await s.card(state => {
        const st = having(state, 'avantage', 'brut', 'parts', 'sansEnfants');
        return {
          at: regionBox(BELOW, { left: -3.8, right: 3.8 }), lit: { row: 'Avantage des enfants' },
          rows: mono([
            ['Impôt sur 2 parts (sans enfants)', eur2(st.sansEnfants)],
            [`Impôt sur ${partsTexte(st.parts)} parts`, eur2(st.brut)],
            ['Avantage des enfants', eur2(st.avantage)],
          ]),
        };
      });
    }

    async function paintPlafond() {
      await s.action({ draw: flow });
      await showFlow({ dim: ['REF', 'FOIS', 'PLAF'] });
      await walkFlow(
        [
          ['FOIS', 'PLAF'],
          ['REF', 'PLAF'],
        ],
        {},
        true,
      );
      const cap = await s.show(
        {
          source: chart({
            width: 540,
            height: 210,
            x: COUNTS,
            y: 'Avantage (barres), plafond (ligne), €',
            bars: tous.map((t) => t.avantage),
            line: tous.map((t) => t.plafond),
          }),
        },
        { box: LEFT, build: 'frame' },
      );
      // The y-axis title names the bars and the line, so the renderer's legend ("Bar 1", "Line 1") stays out.
      await cap.reveal(cap.order.filter((id) => id !== 'legend' && !cap.visible.has(id)));
      await chartView(cap, 'capMarked', 'ce foyer')([`bar:0:${COUNTS[enfants]}`]);
      canvas.state.plafond = r.plafond;
      canvas.state.plafonne = r.plafonne;
      canvas.state.plafQf = r.plafQf;
      // Retain the two-part reference while the chart switches from tax to savings.
      canvas.state.demiParts = r.demiParts;
      await s.card(state => {
        const st = having(state, 'avantage', 'demiParts', 'plafQf', 'plafond', 'sansEnfants');
        return {
          at: RIGHT, lit: { row: 'Impôt après plafonnement' },
          rows: mono([
            ['Impôt sur 2 parts', eur2(st.sansEnfants)],
            ['Barre · gain avant plafond', eur2(st.avantage)],
            ['Ligne · maximum autorisé', euros(st.plafond)],
            ['Demi-parts × plafond unitaire', `${st.demiParts} × ${plafondTexte}`],
            ['Impôt après plafonnement', eur2(st.plafQf)],
          ]),
        };
      });
    }

    async function paintDecote() {
      await s.action({ draw: flow });
      canvas.shown.capMarked = [];
      await showFlow({ dim: ['PLAF', 'DEC', 'IMP'] });
      await walkFlow([
        ['PLAF', 'DEC'],
        ['DEC', 'IMP'],
      ]);
      canvas.state.decote = r.decoteGain;
      canvas.state.impot = r.impot;
      canvas.state.parEnfants = tous.map((t) => t.impot);
      // The share of the income the tax takes, the household card's last row.
      canvas.state.tauxMoyen = r.tauxMoyen;
      await s.card(state => {
        const st = having(state, 'decote', 'impot', 'plafQf', 'tauxMoyen');
        return {
          at: LEFT, title: 'Ce foyer', lit: { row: 'Impôt' },
          rows: mono([
            ['Impôt après plafonnement', eur2(st.plafQf)],
            ['Décote', '− ' + euros(st.decote)],
            ['Impôt', euros(st.impot)],
            ['Part du revenu', pourcent(st.tauxMoyen, 1)],
          ]),
        };
      });
      await s.card(st => ({
        at: RIGHT, title: `Impôt, revenu de ${rniTexteDe(st.rni)}`,
        lit: { row: COUNTS[st.enfants]!, as: 'ce foyer' },
        rows: mono(field(st, 'parEnfants').map((v, n) => [COUNTS[n]!, euros(v)] as const)),
      }));
    }

    async function paintRevenus2025() {
      // The thresholds file is a view: which year's file it shows is in `shown.bareme`, and the lines the
      // 2025 revision adds are marked added. Both years take the 2024 file's width, with the code at the
      // panel's left padding, and the panel keys each line by its text, so a line both years share stays.
      const yamlOpts = { at: regionBox('full', { right: 0.2 }), align: 'top', size: 0.21, fitHeight: true } as const;
      canvas.shown.bareme = 2024;
      const width = code(s.drawing, yaml(2024), yamlOpts).panel.width();
      await s.action({ draw: s.code((_st, sh) => {
        const year = field(sh, 'bareme'),
          lines = yaml(year);
        return {
          lines, ...yamlOpts,
          width,
          added: year === 2025 ? lines.flatMap((l, i) => (l === '    2025-01-01:' ? [i, i + 1] : [])) : [],
          key: 'bareme',
        };
      }) });
      await s.action({ shown: { ...canvas.shown, bareme: 2025 as const }, runTime: 0.9 });
      canvas.state.impot2025 = r25.impot;
      // The thresholds, rates and parameters are the same in every scenario; the household's tax is its state.
      await s.card(state => {
        const st = having(state, 'impot', 'impot2025');
        return {
          at: regionBox('full', { left: 0.6 }), title: 'bareme.yaml et paramètres, 2024 → 2025',
          lit: { row: 'Impôt de ce foyer' },
          rows: mono([
            ['Seuils', '+' + hausse],
            ['Taux', 'inchangés'],
            ['Plafond par demi-part', `${euros(PARAMS[2024].plafond)} → ${euros(PARAMS[2025].plafond)}`],
            ['Décote, couple', `${euros(PARAMS[2024].decoteSeuil)} → ${euros(PARAMS[2025].decoteSeuil)}`],
            ['Impôt de ce foyer', `${euros(st.impot)} → ${euros(st.impot2025)}`],
          ]),
        };
      });
    }
  },
});
