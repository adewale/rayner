// The selector supplies only the inputs. CPython computes the fractions and samples.
// Run node oracle/rooms.ts from this chapter to refresh the recording after an edit.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Birthday from '../scene.ts';

export const selected = Birthday.settings[0].options.map(o => Number(o.value));
// Keep the original drawing cases even when a room leaves the selector.
export const drawn = [...new Set([10, 23, 40, ...selected])];

const file = new URL('../fixtures/birthdays.json', import.meta.url);
export function capture() {
  const script = fileURLToPath(new URL('birthdays.py', import.meta.url));
  return execFileSync('python3', [script, ...selected.map(String)], { encoding: 'utf8' });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(file, capture());

type Vector = { chance: number; sample: { first: number[]; matched: number; trials: number; seed: number; observed: number } };
export const fixture: { python: string; birthdays: Record<string, Vector> } = JSON.parse(readFileSync(file, 'utf8'));
export function recorded(n: number, question: 'any' | 'one') {
  const vector = fixture.birthdays[`${n}:${question}`];
  if (!vector) throw new Error(`No CPython recording for ${n}:${question}. Run node oracle/rooms.ts in birthday-paradox.`);
  return vector;
}
