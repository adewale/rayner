import { Group, Rectangle, Text, keyed } from 'rayner';
import type { DrawContext } from 'rayner/explain';
import { vacancies, type Row } from './model.ts';

const x = { A: -3.2, B: 0, C: 3.2 };
export function seats({ ada, bo }: Row, { look: { ink, soft, paper, emphasis } }: DrawContext, { follow } = { follow: 'Ada' }) {
  const row = new Group();
  for (const seat of ['A', 'B', 'C'] as const) {
    row.add(
      keyed(new Rectangle({ width: 2.75, height: 1.65, cornerRadius: 0.2, stroke: soft, strokeWidth: 0.045 })
        .moveTo([x[seat], 0]), 'seat:' + seat),
      keyed(new Text(seat, { fontSize: 0.65, color: soft }).moveTo([x[seat], -1.43]), 'label:' + seat),
    );
  }
  const ticket = (name: string, at: number) => keyed(new Group(
    new Rectangle({ width: 2.43, height: 1.33, cornerRadius: 0.12, stroke: 'none', fill: name === follow ? emphasis : ink }),
    new Text(name, { fontSize: 0.74, color: paper }),
  ).moveTo([at, 0]), name);
  row.add(ticket('Ada', x[ada]));
  if (bo) row.add(ticket('Bo', x.C));
  return row;
}

export function sign(row: Row, { look: { ink } }: DrawContext) {
  return new Group(keyed(new Text(vacancies(row) === 1 ? '1 seat free' : '2 seats free', { fontSize: 0.84, color: ink })
    .moveTo([0, 1.85]), 'vacancies'));
}
