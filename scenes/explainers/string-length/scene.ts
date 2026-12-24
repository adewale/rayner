import type { DrawContext } from '../../../explain/drawing.ts';
import { Cross, Group, Rectangle, keyed } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { bars, table } from '../../../explain/drawing.ts';
import { WORDS, apart, byteHex, cutStory, fitClusters, lengths, word } from './model.ts';
import type { LengthState } from './model.ts';
import { characterGroups, describeHindi, identifiers, pointRow, shalom, storage, words } from './picture.ts';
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
      example: whole,
      draw: (st: typeof whole, s: DrawContext) => {
        const chart = bars(s, [
          { label: 'Bytes, in UTF-8', value: st.bytes, display: String(st.bytes) },
          { label: 'Code points', value: st.points, display: String(st.points) },
          { label: 'Characters a reader sees', value: st.characters, display: String(st.characters) },
        ], st.bytes, { key: 'lengths' });
        chart.scale(0.86).moveTo([2.75, -0.35]);
        return new Group(
          keyed(words(s, st.text, [-5.15, 0.6], { size: 1.35 }), 'word'),
          words(s, 'namaste: a greeting', [-5.15, -0.6], { soft: true }),
          chart,
        );
      },
      title: `One word, three lengths: ${hi.bytes}, ${hi.points} and ${hi.characters}`,
      line: 'The form accepts this name. Why might storage reject it?',
      caption: `You set a limit of ten on a form and ten on the database field behind it. “hello” sails through. Someone enters ${hi.text}, pronounced namaste. The form accepts it. The database refuses to save it.\n\nBoth checks counted correctly. The same word measures ${hi.bytes} bytes, ${hi.points} code points, or the ${hi.characters} characters a reader sees. Which ten did you promise?` });
    const shown = (w: typeof hi) => w.parts.map(p => ({ hex: p.hex, bytes: p.bytes.map(byteHex), cluster: p.cluster }));
    const hindiParts = { ...whole, shown: shown(hi) };
    say('points', {
      state: { ...hindiParts, view: 'points' }, draw: [pointRow, identifiers], describe: describeHindi,
      title: `${Count(hi.points)} code points: the numbered parts the word is stored as`,
      line: 'Each cell is one code point; U+0928 is its number in Unicode.',
      caption: `Suppose you ask Python for the length of ${hi.text}. It says ${hi.points}. Python counts code points, the numbers Unicode assigns to letters and marks.\n\nThe first, U+0928, stands for न. Four of the six numbers stand for letters. The other two are a virama (U+094D), which joins consonants here, and a vowel mark. A dotted ring shows where a mark sits on a letter.` });
    say('bytes', {
      state: { ...hindiParts, view: 'bytes' }, draw: [pointRow, identifiers, storage], describe: describeHindi,
      title: `${Count(hi.bytes)} bytes: UTF-8 writes each of these code points as three`,
      line: 'One column of three bytes per cell puts the word over the ten-byte limit.',
      caption: `The database stores those numbers in UTF-8. It uses one to four bytes per code point. Here each takes three, including every letter in this example.\n\nSo the first code point, ${hi.parts[0]!.hex}, becomes ${hi.parts[0]!.bytes.map(byteHex).join(' ')}, and the ${count(hi.points)} code points become ${hi.bytes} bytes. After three code points the field has just one byte left. The fourth won’t fit.` });
    say('characters', {
      state: { ...hindiParts, view: 'characters' }, draw: [pointRow, characterGroups], describe: describeHindi,
      match: 'key', runTime: 1.3,
      title: `${Count(hi.characters)} characters: a mark or a joined letter belongs to the letter before`,
      line: 'What a reader sees, and a cursor steps over, as one: a grapheme cluster.',
      caption: `Suppose you move the cursor backwards from the end of ${hi.text}. An editor that steps over whole grapheme clusters can cross the last four code points in one move. Two consonants, the virama and a vowel mark make ${hi.read.at(-1)}.\n\nCounting each cluster as one character gives न, म and स्ते. That explains why the form accepted the word. The last character alone costs ${lengths(hi.read.at(-1)!).bytes} bytes.` });
    const hebrew = { text: he.text, ...lengths(he.text) };
    say('predict', {
      state: { ...hebrew, view: 'characters' }, draw: shalom,
      title: `Shalom has ${count(he.characters)} characters. How many code points?`,
      line: 'Count the dots and dashes as well as the letters. What will Python count?',
      caption: `Could this happen without joining letters? Consider ${he.text}, the Hebrew greeting shalom. Read from the right. The first letter carries two little marks and the third carries one. Take those marks away and you still have four letters.\n\nWould Python notice?`,
      // The reader commits before the cells split; the answer is the model's count.
      predict: { options: [he.characters, he.points, he.bytes].map(String), answer: String(he.points) } });
    // 6. The answer: every code point in its own cell, the vowel points among them.
    const marks = he.parts.filter((p) => p.kind !== 'letter').length, plain = lengths(he.parts.filter((p) => p.kind === 'letter').map((p) => p.char).join(''));
    say('hebrew', {
      state: { ...hebrew, view: 'points', shown: shown(he) }, draw: shalom,
      predict: {
        prompt: 'Suppose é in café is replaced by e followed by an accent. Which count stays the same?',
        options: ['Bytes', 'Code points', 'Characters'],
        answer: 'Characters',
      },
      title: `${Count(he.points)}: ${count(marks)} of them are points on a letter`,
      line: `${he.characters} characters, ${he.points} code points, ${he.bytes} bytes.`,
      caption: `Each mark has its own number, and every code point of this word takes two bytes. So ${count(he.characters)} characters are ${he.points} code points, and at two bytes each in UTF-8, ${he.bytes} bytes. Written without its points, as everyday Hebrew usually is, the same word is ${plain.points} code points and ${plain.bytes} bytes. For the reader it’s still ${plain.characters} characters.` });
    // 7 and 8. Five greetings and two spellings of café, then the cut: where a limit lands inside a character.
    const rows = WORDS.map((w) => ({ id: w.id, text: w.text, ...lengths(w.text) }));
    const limit = 10, fit = fitClusters(hi.text, limit);
    const byteCut = cutStory(hi.text, limit, 'bytes'), points = cutStory(hi.text, 4, 'points'), safe = cutStory(hi.text, fit, 'characters');
    const cuts = [byteCut, points, safe];
    const validBytes = lengths(byteCut.text).bytes, safeBytes = lengths(safe.text).bytes;
    const measurements = { ...whole, table: rows }, prefixes = { ...whole, cuts };
    say('table', {
      example: measurements,
      draw: (st: typeof measurements, s: DrawContext) =>
        new Group(table(s, ['Example', 'Word', 'Bytes', 'Code points', 'Characters'],
          // The embedded face has é. Compose only for display, after counting the original input.
          st.table.map((r) => ({ key: r.id, cells: [WORDS.find((w) => w.id === r.id)!.label, r.text.normalize('NFC'), r.bytes, r.points, r.characters] })),
          { key: 'greetings', columns: { left: -7.4, right: 7.4 }, at: [0, 2.5], gap: 0.88, size: 0.62 })),
      predict: {
        prompt: 'Back to namaste. Each code point takes three bytes. How many bytes can you keep in ten without splitting a character?',
        options: [safeBytes, validBytes, limit].map(String),
        answer: String(safeBytes),
      },
      title: 'Why does café take more bytes in the last row?',
      line: 'Only hello has one length.',
      caption: `Suppose a field holds five bytes. The letters in “hello” each use one byte. Only hello has one length among these examples. The two characters in 你好 already cost six bytes.\n\nNow suppose you enter “café”. After “caf” you have two bytes left. A single é (U+00E9) fits exactly. An e followed by a separate acute accent takes one byte plus two. The field overflows even though both spellings look alike.` });
    function labels(c: typeof byteCut) {
      const used = lengths(c.text).bytes;
      switch (c.unit) {
        case 'bytes': return [`${c.n} raw bytes`, `${used} complete UTF-8 bytes`] as const;
        case 'points': return [`${c.n} code points`, `${used} bytes, ending on a joiner`] as const;
        case 'characters': return [`${c.n} characters`, `${used} bytes in whole original clusters`] as const;
      }
    }
    say('cut', {
      example: prefixes,
      describe: (st: typeof prefixes) => st.cuts.map(c => {
        const [title, detail] = labels(c);
        const discard = c.unit === 'bytes' ? ` Byte ${c.n} is crossed out. The last character is cut short.` : '';
        return `${title} leaves ${c.text}. ${detail} against a limit of ${st.cuts[0]!.n}.${discard}`;
      }).join(' '),
      draw: (st: typeof prefixes, s: DrawContext) =>
        new Group(...st.cuts.flatMap((c, i) => {
          const y = 1.9 - i * 2.1, [title, detail] = labels(c);
          const capacity = st.cuts[0]!.n, used = lengths(c.text).bytes;
          const boxes = Array.from({ length: Math.max(capacity, used) }, (_, j) => {
            const status = j < used ? 'byte' : c.unit === 'bytes' && j < c.n ? 'discarded' : 'empty';
            const box = keyed(new Rectangle({
              width: 0.3, height: j < capacity ? 0.22 : 0.36, strokeWidth: 0.025,
              stroke: j < capacity ? s.look.ink : s.look.bad,
              fill: j < used ? (j < capacity ? s.look.emphasis : s.look.bad) : 'none',
            }).moveTo([1.89 + 0.38 * j, y - 0.76]), `kept:${c.unit}:${status}:${j}`);
            return status === 'discarded' ? new Group(box, keyed(new Cross(box, { stroke: s.look.bad }), `discard:${j}`)) : box;
          });
          return [
            keyed(words(s, title, [0, 0]).moveTo([-7.2, y + 0.36], [-1, 0]), `cut:${c.unit}:title`),
            keyed(words(s, detail, [0, 0], { soft: true }).moveTo([-7.2, y - 0.36], [-1, 0]), `cut:${c.unit}:detail`),
            keyed(words(s, c.text, [3.6, y + 0.16], { size: 1.3 }), `cut:${c.unit}`),
            ...boxes,
          ];
        })),
      title: 'Cut by bytes or code points and a character can be cut in half',
      line: 'Crossed out means discarded. Taller boxes exceed the ten-byte limit.',
      caption: `Keep ${limit} bytes of namaste and byte ten starts the virama. Dropping it leaves ${validBytes} bytes and splits the last cluster. Keep ${points.n} code points and you need twelve bytes, ending on a joiner. Keep ${fit} characters and both are whole. They use ${safeBytes} bytes.\n\n${this.answer}. Specify the unit. Cut between whole clusters.` });
  },
});
