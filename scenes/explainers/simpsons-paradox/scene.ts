import { explain, setting } from '../../../explain/index.ts';
import { shots, type Scores } from './model.ts';
import { scoreboard } from './picture.ts';

const read = (s: Scores) => `Above, A takes ${s.A.short} short blocks and ${s.A.long} long, making ${s.A.made} baskets. Below, B takes ${s.B.short} short and ${s.B.long} long, making ${s.B.made}. A black tick splits each strip in half.`;

export default explain({
  meta: {
    sources: ['https://plato.stanford.edu/entries/paradox-simpson/', 'https://doi.org/10.1111/j.2517-6161.1951.tb00088.x'],
    claims: [{ says: 'A scores ten more', test: 'model.test.ts: a reversal takes at least two more short blocks for B' }],
  },
  settings: [setting('mix', 'A’s blocks of short shots', ['2', '4'], '2')],
  style: 'github-light', headingSize: 0.64,
  narrative(say, options) {
    const a = Number(options.mix), scores = shots(a, 10 - a), equal = shots(5, 5);
    const { A, B } = scores;
    say('short', {
      title: 'Who would you pick for a short shot?',
      caption: 'Two basketball players take 100 shots apiece. You get to see their records one distance at a time. Up close A sinks nine shots out of ten. B sinks eight. The empty blocks hold their shooting logs, ten attempts per block.',
      example: scores, draw: (s, d) => scoreboard(s, d, 'short'),
      describe: s => `A makes ${s.A.near} and B ${s.B.near} out of ten short shots. Two strips of ten empty blocks.`,
    });
    say('long', {
      title: 'Move back. A still leads.',
      caption: 'From farther out, both players miss much more often. A makes three shots in ten and B makes two. A has the same one-basket edge at either distance. Who made more baskets in the whole practice?',
      predict: { options: ['A', 'B', 'A tie'], answer: A.made > B.made ? 'A' : A.made === B.made ? 'A tie' : 'B' },
      example: scores, draw: (s, d) => scoreboard(s, d, 'long'),
      describe: s => `Long shots add a second column. A makes ${s.A.far} in ten and B ${s.B.far}.`,
    });
    say('pooled', {
      title: `B wins the practice, ${B.made} to ${A.made}`,
      caption: `Read the blocks from left to right. A took ${A.short * 10} shots up close, B took ${B.short * 10}. The halfway tick marks 50 attempts. Most of B’s blocks show short shots, the easier ones. Each number counts baskets made in that block.`,
      example: scores, draw: (s, d) => scoreboard(s, d, 'blocks'), describe: read,
    });
    say('weights', {
      title: 'What does one extra short block buy?',
      caption: `Count A’s baskets. The ${A.short} short blocks contribute ${A.short * A.near}, the rest contribute ${A.long * A.far}. Repeat for B. Replacing a long block with a short one gives either player six extra baskets. B has ${B.short - A.short} more short blocks, worth ${6 * (B.short - A.short)} baskets. That covers A’s one-basket edge across ten blocks, with ${B.made - A.made} to spare.`,
      example: scores, draw: (s, d) => scoreboard(s, d, 'weights'), describe: read,
    });
    say('equal', {
      title: 'Give both players the same practice',
      caption: 'Keep their rates. Move both colour boundaries to the halfway tick. Five short blocks and five long give A 45 plus 15 baskets. B gets 40 plus 10. A scores ten more. The same margin holds for any shared mix because the players now take matching blocks.',
      example: equal, draw: (s, d) => scoreboard(s, d, 'weights'), describe: read,
    });
    say('compare', {
      title: 'Two different questions',
      caption: `Restore the original shooting logs. Who scored more today? B, by ${B.made - A.made}. Who had the higher rate from a given distance? A, from either spot. This reversal is Simpson’s paradox. ${this.answer}. Before using an overall rate to pick a shooter, ask where the next shot will come from.`,
      example: scores, draw: (s, d) => scoreboard(s, d, 'weights'), describe: read,
    });
  },
});
