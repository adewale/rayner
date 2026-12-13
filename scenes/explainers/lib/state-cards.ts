import { having, type Having, type Stage, type View } from '../../../explain/index.ts';
import { card, type Card, type CardOptions, type CardRow } from '../../../explain/drawing.ts';

/** Draw a storage breakdown from the fields introduced so far. Check the same fields on redraw. */
export function stateCards<S extends object, Sh extends object>(stage: Stage<S, Sh>) {
  const cardOf = <K extends keyof S & string>(
    needs: readonly [K, ...K[]],
    rows: (st: Having<S, K>) => readonly CardRow[],
    options: CardOptions | ((st: Having<S, K>) => CardOptions),
  ) => stage.view((state, _, drawing) => {
    const st = having(state, ...needs);
    return card(drawing, rows(st), typeof options === 'function' ? options(st) : options);
  });
  const enterCard = (v: View<Card>) => stage.enter(v, { runTime: 0.35, shift: [0, -0.08] });
  return { cardOf, enterCard };
}
