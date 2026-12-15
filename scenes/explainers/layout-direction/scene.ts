import { Scene } from '../../../src/index.ts';
import { stage, setting, settingsOf, answerOf, having } from '../../../explain/index.ts';
import { card, code } from '../../../explain/drawing.ts';
import type { Card } from '../../../explain/drawing.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';

export const INITIAL = 123, UPDATED = 456;
// The code panel leaves out the cards' width, font size and titles: they affect neither placement nor field order.
const CARD = { width: 7.2, size: 0.8 } as const;

// This explainer has no model of its own: every card is the engine's own s.card, placed by the stage, and
// the state records where each one landed, measured from the card. Its limit: Latin labels and digits only.
// Font and script support and bidirectional text shaping are separate from the panel and field-column
// directions shown here.
/** Which half of the stage a card sits in, and which side of its value the field name sits on. */
function layoutOf(card: Card) {
  const label = card.labels.get('Field')!.box()!, field = card.values.get('Field')!, value = field.box()!;
  return {
    side: card.center()[0] < 0 ? 'left' : 'right',
    name: label[2] <= value[0] ? 'left of value' : value[2] <= label[0] ? 'right of value' : 'overlapping',
    value: field.text,
  };
}

/** The cards' value, and where each card landed, measured from the card on the stage. */
type LayoutState = { field?: number; cards?: Record<string, ReturnType<typeof layoutOf>> };

export default class LayoutDirectionExplainer extends Scene {
  override state: LayoutState = {};
  override shown: { lit?: string | null } = {};

  static meta = {
    sources: ['https://github.com/adewale/rayner/blob/main/docs/REFERENCE.md#stage'],
    watch: [{ source: 'derived', key: 'startLabelSide', label: 'Field name on Start' }],
    // The code step's sentence speaks of the code panel it draws.
    claims: [{ says: 'This layout never says left or right', shown: true as const }],
  } satisfies ExplainerMeta;
  static settings = [setting('direction', 'Stage direction', [['rtl', 'Right to left'], ['ltr', 'Left to right']])];

  override async construct() {
    const answer = answerOf(this);
    const direction = settingsOf(this, LayoutDirectionExplainer).direction,
      rtl = direction === 'rtl';
    const s = stage(this, { style: 'nord', direction, headingSize: 0.6 });
    const reading = rtl ? 'right-to-left' : 'left-to-right';

    // 1. The author's input: a layout that names logical places, and a prediction. The code panel is
    // drawn from the layout the step's state records: the stage's direction and each card's options.
    const layout = { direction, start: { at: 'start' }, end: { at: 'end', direction: 'ltr' } } as const;
    await s.steps([
      {
        id: 'code',
        title: `One layout on a ${reading} stage: which side is Start?`,
        line: `Which side of ${INITIAL} will the Start card put Field on?`,
        caption: `This layout never says left or right. Read it in two passes. First, look at the “at” option to place each card on the stage. Start is where reading begins. Then read “direction” to order the columns inside each card. Start inherits the stage direction. End sets its own columns to ltr (left to right).`,
        predict: { prompt: 'Will both field names appear on the same side?', options: ['Same side', 'Opposite sides'], answer: direction === layout.end.direction ? 0 : 1 },
        state: layout,
        draw: (st, s) =>
          code(
            s,
            [
              `stage(this, { direction: '${st.direction}' })`,
              `s.card(rows, { at: '${st.start.at}' })`,
              `s.card(rows, { at: '${st.end.at}',`,
              `               direction: '${st.end.direction}' })`,
            ],
            { at: 'full', size: 0.56, key: 'layout' },
          ),
      },
    ]);

    // 2. The output: placement from the stage, columns from the stage unless the card overrides them.
    await this.step('columns', {
      title: rtl ? `Start lands on the right, its Field name right of ${INITIAL}` : 'Start lands on the left, and both cards put Field first',
      line: rtl
        ? 'Find End on the left. Its own ltr puts Field to the left of the number.'
        : 'Find End on the right. Its own ltr matches the stage.',
      caption: `${answer}. Both cards read ${INITIAL}. The digits keep their order. ${rtl
        ? 'Switch to ltr. Which card moves across the stage but keeps Field on the left?'
        : 'Switch to rtl. Both cards move. Which one also swaps the positions of Field and its number?'}`,
    });
    await s.clear();
    this.state.field = INITIAL;
    this.shown.lit = null;
    // Both cards enter together without a slide, then keep their own columns through updates.
    const logical = (place: typeof layout.start | typeof layout.end) =>
      s.view((st, sh, drawing) => card(drawing, [['Field', having(st, 'field').field]], {
        ...CARD, ...place, key: `${place.at}-card`,
        title: place.at === 'start' ? `Start, ${direction}` : `End, own ${place.direction}`,
        lit: sh.lit == null ? null : { row: sh.lit, as: 'updated' },
      }));
    const start = logical(layout.start), end = logical(layout.end);
    await s.enter(start, end);
    const stopMeasuringStart = this.addJson(() => ({ startLabelSide: layoutOf(start.current).name }));
    const measure = () => {
      s.opening(start, end);
      this.state.cards = { start: layoutOf(start.current), end: layoutOf(end.current) };
    };
    measure();

    // 3. An update keeps each card's columns.
    await this.step('updates', {
      predict: {
        prompt: 'A map compass must stay on the left. Which placement survives both reading directions?',
        options: ['start', 'left', 'end'],
        answer: (['start', 'left', 'end'] as const).find(at =>
          (['rtl', 'ltr'] as const).every(dir => card({ ...s.drawing, direction: dir }, [['Field', INITIAL]], { at, ...CARD }).center()[0] < 0))!,
      },
      title: 'Change the number. Does Field move?',
      line: `Follow Field as both cards change from ${INITIAL} to ${UPDATED}.`,
      caption: `Compare the two versions of Start. Its number changes, but Field stays on the ${rtl ? 'right' : 'left'} of the number. End keeps Field on the left because it sets its own direction. Which card would swap columns if the stage changed direction?`,
    });
    await s.change({ state: { ...this.state, field: UPDATED }, shown: { lit: 'Field' } });
    measure();

    // 4. The countercase: physical regions do not follow the stage.
    await this.step('physical', {
      title: rtl ? 'A card placed at left stays on the left' : 'At left and at start name the same half here',
      line: `Compare Left with Start at the same value, ${INITIAL}.`,
      caption: rtl
        ? 'Use left for the compass. Compare Left here with Start on the right in the first pair. Their Field names still sit to the right of the digits. Where would you put a chapter heading that should follow reading order? These Latin labels and digits show placement only. Arabic or Hebrew shaping is a separate question.'
        : 'Here Left and Start look alike. Try rtl to test your compass. Left stays put while Start crosses the stage. A chapter heading that follows reading order needs start. These Latin labels and digits show placement only. Arabic or Hebrew shaping is a separate question.',
    });
    stopMeasuringStart();
    await s.clear();
    this.state.field = INITIAL;
    this.shown.lit = null;
    const rows = [['Field', this.state.field]] as const;
    const left = card(s.drawing, rows, { at: 'left', key: 'left-card', ...CARD, title: `Left, ${direction}` });
    const right = card(s.drawing, rows, { at: 'right', key: 'right-card', ...CARD, title: `Right, ${direction}` });
    await s.enter(left, right);
    s.opening(left, right);
    this.state.cards = { left: layoutOf(left), right: layoutOf(right) };
  }
}
