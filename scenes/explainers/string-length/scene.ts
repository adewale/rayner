import type { DrawContext } from '../../../explain/index.ts';
import { Group, Text, FadeOut, SurroundingRectangle, keyed, Transform } from '../../../src/index.ts';
import type { Mobject } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { illustrate } from '../lib/production.ts';
import { bars, table } from '../../../explain/drawing.ts';
import { WORDS, apart, byteHex, cutStory, lengths, word } from './model.ts';
import type { LengthState } from './model.ts';
import { CELL, byteBoxes, cell, cells, grouped, names, spread, words } from './picture.ts';
import { numberWord } from '../lib/format.ts';

const count = (n: number) => numberWord(n);
const Count = (n: number) => numberWord(n, { capital: true });

const hindi = word('namaste').text;

export default explain({
  meta: {
    // Devanagari, Hebrew, Arabic and Chinese are drawn from their own faces, and bold from real Bold cuts.
    lettering: { scripts: ['Deva', 'Hebr', 'Arab', 'Hani'], styles: ['bold'] },
    textContext: 'explicit' as const,
    sources: [
      'https://www.unicode.org/reports/tr29/tr29-47.html#Grapheme_Cluster_Boundary_Rules',
      'https://www.rfc-editor.org/rfc/rfc3629#section-3',
      'https://docs.python.org/3.12/library/stdtypes.html#str',
      'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter',
    ],
    claims: [
      { says: 'every code point of this word takes two bytes', test: 'model.test.ts: the page’s words taken apart' },
      { says: 'including every letter in this example', test: 'model.test.ts: the model’s bytes are TextEncoder’s' },
      { says: 'Only hello has one length', shown: true as const },
    ],
  },
  style: 'github-light', headingSize: 0.6,
  model: (): LengthState => ({ text: hindi, ...lengths(hindi), view: 'whole' }),
  narrative(say) {
    const whole = this.state;
    const hi = apart(whole.text), he = apart(word('shalom').text);
    say('question', {
        title: `One word, three lengths: ${hi.bytes}, ${hi.points} and ${hi.characters}`,
        line: 'The form accepts this name. Why might storage reject it?',
        caption: `A name field accepts ten characters. The database allows ten bytes. Someone enters ${hi.text}, namaste. We can count ${hi.bytes} bytes, ${hi.points} code points, or the ${hi.characters} characters a reader sees. The name fits the form but overflows the database field. ${this.answer}.` });
    say('points', {
      title: `${Count(hi.points)} code points: the numbered parts the word is stored as`,
      line: 'Each cell is one code point; U+0928 is its number in Unicode.',
      caption: `Unicode assigns numbers to letters and marks. U+0928 is the letter na. Four cells hold letters. U+094D is a virama, which helps join two letters here. The last cell holds a vowel mark. Dotted rings stand in for the letters that carry marks. Python’s len() counts all ${hi.points} code points.` });
    // The row enters as one group, cell after cell, so that the regrouping later moves this group's own cells.
    const closeX = grouped(hi, 1.3);
    const groups = hi.read.map((text, k) => {
      const points = hi.parts.filter(p => p.cluster === k);
      const first = closeX[points[0]!.index]!, last = closeX[points.at(-1)!.index]!;
      return { text, first, last, center: (first + last) / 2, count: points.length, bytes: points.flatMap(p => p.bytes).length };
    });
    say('bytes', {
      title: `${Count(hi.bytes)} bytes: UTF-8 writes each of these code points as three`,
      line: 'One column of three bytes per cell puts the word over the ten-byte limit.',
      caption: `UTF-8 uses one to four bytes per code point. The code points here each take three bytes, including every letter in this example. So the first code point, ${hi.parts[0]!.hex}, becomes ${hi.parts[0]!.bytes.map(byteHex).join(' ')}, and the ${count(hi.points)} code points become ${hi.bytes} bytes. Ten bytes cannot hold this name.` });
    say('characters', {
      title: `${Count(hi.characters)} characters: a mark or a joined letter belongs to the letter before`,
      line: 'What a reader sees, and a cursor steps over, as one: a grapheme cluster.',
      caption: `The last character, ${hi.read.at(-1)}, takes ${groups.at(-1)!.bytes} bytes on its own. Its four cells hold two consonants, the virama between them and a vowel mark. A text editor can select them together as one unit. Unicode calls the group a grapheme cluster. We count one such cluster as one character here, however many code points it contains. That gives ${count(hi.characters)} characters, well within the form’s limit.` });
    say('predict', {
      title: `Shalom has ${count(he.characters)} characters. How many code points?`,
      line: 'Count the dots and dashes as well as the letters. What will Python count?',
      caption: `Another greeting: shalom, in Hebrew, written with its points, the dots and dashes above and below the letters. A reader sees ${count(he.characters)} characters, read from the right. Which letters carry more than one code point? How many will Python’s len() count?`,
      // The reader commits before the cells split; the answer is the model's count.
      predict: { options: [he.characters, he.points, he.bytes].map(String), answer: String(he.points) } });
    // 6. The answer: every code point in its own cell, the vowel points among them.
    const marks = he.parts.filter((p) => p.kind !== 'letter').length, plain = lengths(he.parts.filter((p) => p.kind === 'letter').map((p) => p.char).join(''));
    say('hebrew', {
      predict: {
        prompt: 'Replace é in café with e followed by an accent. Which count stays the same?',
        options: ['Bytes', 'Code points', 'Characters'],
        answer: 'Characters',
      },
      title: `${Count(he.points)}: ${count(marks)} of them are points on a letter`,
      line: `${he.characters} characters, ${he.points} code points, ${he.bytes} bytes.`,
      caption: `Each point is a code point of its own. The first letter carries two, its vowel and the dot that makes it sh, and the third carries one, so ${count(he.characters)} characters are ${he.points} code points, and at two bytes each in UTF-8, ${he.bytes} bytes. Written without its points, as everyday Hebrew usually is, the same word is ${plain.points} code points and ${plain.bytes} bytes. Its length to a reader has not changed: still ${plain.characters} characters.` });
    // 7 and 8. Five greetings and two spellings of café, then the cut: where a limit lands inside a character.
    const rows = WORDS.map((w) => ({ id: w.id, text: w.text, ...lengths(w.text) }));
    const cuts = ([['bytes', 10], ['points', 4], ['characters', 2]] as const).map(([unit, n]) => cutStory(hi.text, n, unit));
    say('table', {
      predict: {
        prompt: 'Back to namaste. Each code point takes three bytes. How many bytes can you keep in ten without splitting a character?',
        options: ['6', '9', '10'],
        answer: '6',
      },
      title: 'Why does café take more bytes in the last row?',
      line: 'Only hello has one length.',
      caption: `The mismatch hides in hello, where all three counts give ${rows[0]!.bytes}. Even two copies of café can take different amounts of space. The first uses a single é (U+00E9). The second uses e (U+0065) followed by an acute accent (U+0301). The single é needs two bytes. The e takes one and the separate accent takes two. A five-byte field accepts the first spelling and rejects the second, even though both have four characters.` });
    say('cut', {
      title: 'Cut by bytes or code points and a character can be cut in half',
      line: 'A ten-byte field must store whole characters. Which cut preserves them?',
      caption: `Keep ${cuts[0]!.n} bytes and the first nine give three complete code points. The tenth starts the virama, so this cut drops it and leaves three bare letters. Keep ${cuts[1]!.n} code points and the virama has no following consonant to join. Keep ${cuts[2]!.n} characters and both are whole. They take six bytes. The next character needs twelve, so a ten-byte field has to leave four bytes unused to preserve whole characters.` });

    illustrate(this, async function (s, at) {
      const shown = (w: typeof hi) => w.parts.map((p) => ({ hex: p.hex, bytes: p.bytes.map(byteHex), cluster: p.cluster }));
      const fade = (...mobs: Mobject[]) => mobs.map((m) => new FadeOut(m, { runTime: 0.3 }));
      const big = (text: string, at: [number, number], size = 1.3) => new Text(text, { fontSize: size, color: s.look.ink, shaping: this.textShaping }).moveTo(at);

      // 1. The question, and the three answers side by side on one scale.
      await at('question', {
          example: whole,
          draw: (st: typeof whole, s: DrawContext) => {
            const chart = bars(s, [
              { label: 'Bytes, in UTF-8', value: st.bytes, display: String(st.bytes) },
              { label: 'Code points', value: st.points, display: String(st.points) },
              { label: 'Characters a reader sees', value: st.characters, display: String(st.characters) },
            ], st.bytes, { key: 'lengths' });
            chart.scale(0.86).moveTo([2.75, -0.35]);
            return new Group(
              keyed(new Text(st.text, { fontSize: 1.35, color: s.look.ink, shaping: s.shaping }).moveTo([-5.15, 0.6]), 'word'),
              words(s, 'namaste: a greeting', [-5.15, -0.6], { soft: true }),
              chart,
            );
          } });

      // 2. The code points: one cell each, with its number and what it is.
      await at('points');
      this.state = { ...whole, view: 'points', shown: shown(hi) };
      const apartX = spread(hi.parts.length, 2.35), row = cells(s.drawing, hi, apartX, 1.7, 'cp');
      const named = names(s.drawing, hi, apartX, 0.45, 'cp');
      // The caption's dotted ring, said on the stage too.
      named.add(words(s.drawing, 'Dotted ring: the letter a mark or a joiner sits on', [0, -1.05], { soft: true }));
      const regrouped = `The same ${count(hi.points)} cells, drawn together where they make one character: ${groups.map(g => g.count).join(', ')} cells`;
      const reveal = { runTime: 1.4, lagRatio: 0.12 };
      await s.action({ draw: row, ...reveal, describe: () => this.state.view === 'characters' ? regrouped
        : `${Count(hi.points)} cells, one for each code point of ${hi.text}`
      });
      await s.action({ add: named, describe: `Under each cell its code point and what it is: ${hi.parts.map((p) => `${p.hex} ${p.kind}`).join(', ')}` });

      // 3. The bytes: each code point's UTF-8, with the first one's in use.
      await at('bytes');
      this.state.view = 'bytes';
      const stored = byteBoxes(s.drawing, hi, apartX, -1.95, 'cp', 0);
      await s.action({ add: stored, describe: `Under each code point its three UTF-8 bytes, first byte on top; the first, ${hi.parts[0]!.hex}, is ${hi.parts[0]!.bytes.map(byteHex).join(' ')}` });

      // 4. The characters: the same cells, regrouped by key into what a reader sees.
      await at('characters');
      this.state.view = 'characters';
      await this.play(...fade(named, stored));
      const together = cells(s.drawing, hi, closeX, 0.2, 'cp');
      // The cells are keyed by their place in the word, so each travels to its place in its character.
      await this.play(new Transform(row, together, { match: 'key', runTime: 1.3 }));
      s.keep(together, { describe: regrouped });
      const frames = groups.map(({ first, last }, k) =>
        keyed(new SurroundingRectangle([first - CELL / 2, 0.2 - CELL / 2, last + CELL / 2, 0.2 + CELL / 2],
          { buff: 0.14, cornerRadius: 0.2, stroke: s.look.emphasis, strokeWidth: 0.06 }), `character:${k}`));
      const read = groups.map(({ text, center }, k) => keyed(big(text, [center, 2.15]), `read:${k}`));
      const tally = groups.map(({ count, center }) => words(s.drawing, String(count), [center, -1.3], { size: 0.8, bold: true }));
      tally.push(words(s.drawing, 'code points in each character', [0, -2.2], { soft: true }));
      await s.action({ add: [...frames, ...read, ...tally], describe: `Each character as a reader sees it, over the code points that make it: ${groups.map(g => `${g.text} from ${g.count}`).join(', ')}` });

      // 5. Another word, and a prediction: its characters are shown, its code points are not yet.
      const heX = spread(he.read.length, 2.6, true);
      await at('predict');
      this.state = { text: he.text, bytes: he.bytes, points: he.points, characters: he.characters, view: 'characters' };
      const heWord = keyed(big(he.text, [0, 2.3], 1.35), 'word');
      const heRead = new Group(...he.read.map((c, k) => cell(s.drawing, c, [heX[k]!, 0.2], `he:character:${k}`)));
      const heNote = words(s.drawing, 'shalom: a greeting, read from the right', [0, -1.25], { soft: true });
      await s.action({ draw: [heWord, heRead, heNote], describe: () => `${he.text}, shalom, and its ${count(he.characters)} characters in cells, read from the right` });
      await at('hebrew');
      this.state = { ...this.state, view: 'points', shown: shown(he) };
      const hePointsX = spread(he.parts.length, 2.2, true), heRow = cells(s.drawing, he, hePointsX, 0.2, 'he:cp'), heNamed = names(s.drawing, he, hePointsX, -1.05, 'he:cp');
      await this.play(...fade(heRead, heNote));
      await s.action({ add: heRow, ...reveal, describe: `${Count(he.points)} cells, one for each code point of ${he.text}, from the right` });
      await s.action({ add: heNamed, describe: `Under each cell its code point and what it is: ${he.parts.map((p) => `${p.hex} ${p.kind}`).join(', ')}` });
      const measurements = { ...whole, table: rows };
      await at('table', {
        example: measurements,
        draw: (st: typeof measurements, s: DrawContext) =>
          new Group(table(s, ['Example', 'Word', 'Bytes', 'Code points', 'Characters'],
            // The embedded face has é. Compose only for display, after counting the original input.
            st.table.map((r) => ({ key: r.id, cells: [WORDS.find((w) => w.id === r.id)!.label, r.text.normalize('NFC'), r.bytes, r.points, r.characters] })),
            { key: 'greetings', columns: { left: -7.4, right: 7.4 }, at: [0, 2.5], gap: 0.88, size: 0.62 })) });
      const prefixes = { ...whole, cuts };
      await at('cut', {
        example: prefixes,
        draw: (st: typeof prefixes, s: DrawContext) =>
          new Group(...st.cuts.flatMap((c, i) => {
            const y = 1.9 - i * 2.1, unit = { bytes: 'bytes', points: 'code points', characters: 'characters' }[c.unit];
            return [
              words(s, `The first ${c.n} ${unit}`, [0, y + 0.36]).moveTo([-7.2, y + 0.36], [-1, 0]),
              words(s, { whole: 'whole characters', joiner: 'ends on a joiner', short: 'the last character is cut short' }[c.ends], [0, y - 0.36], { soft: true }).moveTo([-7.2, y - 0.36], [-1, 0]),
              keyed(new Text(c.text, { fontSize: 1.3, color: s.look.ink, shaping: s.shaping }).moveTo([3.6, y]), `cut:${c.unit}`),
            ];
          })) });
    });
  },
});
