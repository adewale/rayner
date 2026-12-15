import { refuse } from 'rayner/explain';

// Ada can switch between A and B. Bo always takes C.
export type Row = { ada: 'A' | 'B'; bo: boolean };
export const events = ['Move Ada', 'Bo leaves', 'Bo returns'] as const;
export const start: Row = { ada: 'A', bo: true };

// Ada always has one of the first two seats. Only Bo can change the count.
export const vacancies = ({ bo }: Row) => bo ? 1 : 2;

export function next(row: Row, event: typeof events[number]) {
  switch (event) {
    case 'Move Ada': return { ...row, ada: row.ada === 'A' ? 'B' : 'A' } satisfies Row;
    case 'Bo leaves': return row.bo ? { ...row, bo: false } : refuse('Bo has already left.');
    case 'Bo returns': return row.bo ? refuse('Bo is already in C.') : { ...row, bo: true };
  }
}
