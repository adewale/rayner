import assert from 'node:assert/strict';
import type { Trace } from '../../../explain/testing.ts';
import { assertStepState, pictureWordsAt } from '../../../explain/testing.ts';
import { impot, bareme, tranche, repartition, BAREME } from './model.ts';

/** Every scenario's step state equals the model's answers for its number of children and income. */
export function check(trace: Trace, values: Record<string, string>): void {
  const enfants = Number(values.enfants),
    rni = Number(values.revenu);
  const r = impot(rni, enfants),
    top = BAREME[2024][tranche(r.quotient)]!.rate;
  assertStepState(trace, 'revenu', { rni, enfants });
  assertStepState(trace, 'parts', { parts: r.parts });
  assertStepState(trace, 'quotient', { quotient: rni / r.parts });
  assertStepState(trace, 'bareme', { parPart: bareme(r.quotient).total, tranche: top, tauxMoyenPart: r.parPart / r.quotient });
  // The two rulers: the income's euros in each tranche, whole and by parts.
  assert.equal(trace.steps.find(s => s.step === 'tranches')!.meta.predict?.answer, 'Non');
  assertStepState(trace, 'tranches', { tranches: repartition(rni, enfants) });
  assertStepState(trace, 'multiplie', { brut: r.brut });
  assertStepState(trace, 'reference', { sansEnfants: r.sansEnfants, avantage: r.avantage });
  const cap = pictureWordsAt(trace, 'plafond').full;
  for (const label of ['Impôt sur 2 parts', 'Barre · gain avant plafond', 'Ligne · maximum autorisé'])
    assert.ok(cap.includes(label), cap);
  assertStepState(trace, 'plafond', { plafond: r.plafond, plafonne: r.plafonne, plafQf: r.plafQf, demiParts: r.demiParts });
  assertStepState(trace, 'decote', {
    decote: r.decoteGain,
    impot: r.impot,
    parEnfants: [0, 1, 2, 3].map((n) => impot(rni, n).impot),
    // The household card's last row: the share of the income the tax takes.
    tauxMoyen: r.tauxMoyen,
  });
  const next = impot(rni, enfants, 2025).impot;
  assertStepState(trace, 'revenus-2025', { impot2025: next });
  // The two adjacent cards must highlight this household and agree on its bill.
  // Tax is rounded to whole euros. The picture text below normalizes the narrow spaces.
  const amount = (n: number) => String(n).match(/\d{1,3}(?=(?:\d{3})*$)/g)!.join(' ') + ' €';
  const label = `${enfants} enfant${enfants > 1 ? 's' : ''}`;
  const words = (step: string) => pictureWordsAt(trace, step).full.replace(/\s+/g, ' ');
  assert.ok(words('decote').includes(`Impôt : ${amount(r.impot)} (en évidence)`));
  assert.ok(words('decote').includes(`${label} : ${amount(r.impot)} (ce foyer)`));
  assert.ok(words('revenus-2025').includes(`Impôt de ce foyer : ${amount(r.impot)} → ${amount(next)} (en évidence)`));
}
