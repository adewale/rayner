import { Scene, Text, Group } from '../../../src/index.ts';
import { stage, setting, settingsOf, answerOf } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { callout, card, code } from '../../../explain/drawing.ts';
import {
  CHARS,
  TWO,
  LINEUP,
  PREDICATES,
  COUNTS,
  fields,
  flags,
  numericType,
  predicates,
  asciiFor,
  intOf,
  guarded,
  accepts,
  valueOf,
} from './model.ts';
import { grouped } from '../lib/format.ts';
import type { Char, CharId, NumericType, Predicate } from './model.ts';
import { SIZE, drawLineup, drawSets } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';

// Sources: CPython at tag v3.15.1 and the Unicode Character Database 17.0.0. Lines are quoted beside
// each claim here and in model.ts; CPython's own answers are frozen in model.test.ts.
const CPY = 'https://github.com/python/cpython/blob/v3.15.1/';
const UCD = 'https://www.unicode.org/Public/17.0.0/ucd/';

const WIDE = 7.8;
const STYLE = 'hand-drawn';
const TOP = 3.05;
const BOTTOM = -4.25;

const q = (c: Char) => `'${c.char}'`;
const TF = (b: boolean) => (b ? 'True' : 'False');


/** The row as three lines: fields 0 to 4, fields 5 to 9 (the numeric ones in the middle), fields 10 to 14. */
const rowLines = (c: Char) => {
  const f = c.ucd.split(';');
  return [f.slice(0, 5).join(';') + ';', f.slice(5, 10).join(';') + ';', f.slice(10).join(';')];
};

/** What the steps record of this scenario's character, each part from the step that records it. */
type DigitState = {
  /** The character the guard checks. */
  char?: string;
  control?: { char: string; passes: boolean };
  guard?: { predicate: Predicate; passes: boolean };
  int?: ReturnType<typeof intOf>;
  fields?: ReturnType<typeof fields>;
  numericType?: NumericType;
  flags?: ReturnType<typeof flags>;
  predicates?: ReturnType<typeof predicates>;
  /** The database lines the step quotes, the character's row split where its numeric fields are. */
  ucd?: string[];
  accepts?: Record<string, number>;
};

export default class IsDigitExplainer extends Scene {
  override state: DigitState = {};

  static meta = {
    sources: [
      CPY + 'Doc/builtins/stdtypes.rst#L2432-L2523',
      CPY + 'Doc/builtins/functions.rst#L1050-L1086',
      CPY + 'Tools/unicode/makeunicodedata.py#L595-L603',
      CPY + 'Tools/unicode/makeunicodedata.py#L1205-L1222',
      CPY + 'Objects/unicodectype.c#L105-L144',
      CPY + 'Objects/unicodeobject.c#L12048-L12158',
      CPY + 'Objects/unicodeobject.c#L9515-L9557',
      CPY + 'Objects/longobject.c#L3187-L3212',
    CPY + 'Objects/floatobject.c#L180-L189',
      UCD + 'UnicodeData.txt',
      UCD + 'Unihan.zip',
      'https://www.unicode.org/reports/tr44/tr44-38.html#UnicodeData.txt',
    ],
    // Sentences that reach past the eight characters on screen, and the test that holds each.
    claims: [
      { says: 'call int() only if the check passes', shown: true as const },
      { says: 'Eight numerals; int() accepts only the first four', shown: true as const },
      { says: 'int() and isdecimal() accept only the first four', shown: true as const },
      { says: 'has a value only in field 8', shown: true as const },
      { says: 'fills only', shown: true as const },
      ...checkedBy(
        'model.test.ts: the model gives CPython 3.15.1',
        'is in the innermost box, so every check passes it',
        'A scan of every code point in CPython 3.15.1',
      ),
      { says: 'Every decimal also has a digit value, and every digit has a numeric value', test: 'model.test.ts: the three predicates nest, whatever the row' },
      ...checkedBy(
        'model.test.ts: int() accepts a non-ASCII character exactly when isdecimal() does',
        'The innermost box holds the only single characters int() accepts',
        'For one character, only isdecimal() matches int()',
      ),
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('char', 'Character', [
      ['arabic', '٣ Arabic-Indic'],
      ['super', '² superscript'],
      ['half', '½ fraction'],
      ['roman', 'Ⅻ Roman'],
      ['han', '三 Chinese'],
    ], 'super'),
    {
      id: 'guard',
      label: 'Checked with',
      default: 'isdigit',
      options: PREDICATES.map((p) => ({ value: p, label: `${p}()` })),
    },
  ] as const;

  override async construct() {
    const scriptAnswer = answerOf(this);
    const values = settingsOf(this, IsDigitExplainer);
    const id = values.char,
      guard = values.guard;
    const c = CHARS[id];
    const s = stage(this, { style: STYLE, headingSize: 0.6 });
    const type = numericType(c),
      f = fields(c),
      p = predicates(c),
      int = intOf(c),
      run = guarded(c, guard);
    const parsed = 'value' in int;
    const pair = id === 'super' && guard === 'isdigit';
    const { int: plain, passes } = guarded(TWO, guard);
    const plainParses = 'value' in plain;

    // ------------------------------------------------------------------ the guard
    // The code panel is a view of the step's state, with its focus bar and the callout of what the check returns.
    await this.step('guard', {
      title: pair ? 'Two ways to write 2' : `A guard: ${guard}() checks ${q(c)} before int()`,
      line: pair ? 'Compare ASCII 2 with superscript ².' : `Predict: what happens if you call int(${q(c)}) directly?`,
      predict: pair ? {
        prompt: 'Which characters will int() parse?',
        options: ['Both', 'ASCII 2 only', 'Superscript ² only', 'Neither'],
        answer: plainParses ? (parsed ? 'Both' : 'ASCII 2 only') : (parsed ? 'Superscript ² only' : 'Neither'),
      } : { options: ['A number', 'ValueError'], answer: parsed ? 'A number' : 'ValueError' },
      caption: pair ? `The rule is to call int() only if the check passes. The characters ${q(TWO)} and ${q(c)} have the same numeric value. Check what isdigit() returns for each, then predict what int() will do.`
        : `The rule is to call int() only if the check passes. Would you trust ${guard}()? ${q(c)} has a Unicode numeric value of ${valueOf(c)}. The guard returns ${run.passes ? 'True, so this code calls int()' : 'False, so this code skips int()'}. Now predict the parser’s own decision.`,
    });
    await s.clear();
    // `char`: the character the guard checks.
    this.state.char = c.char;
    if (pair) this.state.control = { char: TWO.char, passes };
    this.state.guard = { predicate: guard, passes: run.passes };
    // Three lines are the whole picture: set large, with what the check returns beside them,
    // the panel and its callout centred together on the stage.
    const GUARD_SIZE = SIZE * 1.5,
      CALLOUT_GAP = 0.35,
      returnsOf = (st: DigitState) => `returns ${TF(field(st, 'guard').passes)}`;
    const program = s.view((st, _shown, drawing) => {
        const { predicate, passes } = field(st, 'guard');
        if (st.control) return card(drawing, [
          [`'${st.control.char}'.${predicate}()`, TF(st.control.passes)],
          [`'${st.char}'.${predicate}()`, TF(passes)],
        ], { size: GUARD_SIZE, width: 11 });
        // The lines that run when the check passes, or the check alone when it fails.
        const block = code(drawing, [`s = "${st.char}"`, `if s.${predicate}():`, '    n = int(s)'], {
          at: [-7.55, -4.0, 7.55, TOP],
          size: GUARD_SIZE,
          lit: { lines: passes ? [1, 2] : 1, as: passes ? 'run' : 'the check that fails' },
        });
        const [x0, , x1] = block.panel.box()!,
          across = x1 - x0 + CALLOUT_GAP + new Text(returnsOf(st), { fontSize: GUARD_SIZE }).width();
        block.shift([-across / 2 - x0, 0]);
        // What the check returns, said at the end of its line, just outside the panel.
        const check = block.code.lines[1]!.box()!;
        const returns = callout(drawing, check, returnsOf(st), {
          side: 'right',
          gap: block.panel.box()![2] - check[2] + CALLOUT_GAP,
          color: passes ? drawing.look.good : drawing.look.bad,
          size: GUARD_SIZE,
        });
        return new Group(block, returns);
      });
    await s.enter(program, { runTime: 0.4 });

    // ------------------------------------------------------------------ int()
    const resultTitle = `int(${q(c)}) ${parsed ? `returns ${int.value}` : 'raises ValueError'}`;
    await this.step('int', {
      title: pair && plainParses ? `int(${q(TWO)}) returns ${plain.value}. ${resultTitle}` : resultTitle,
      line: pair ? `ASCII ${q(TWO)} stays '${asciiFor(TWO)}'. Superscript ${q(c)} becomes '${asciiFor(c)}'.`
        : `${q(c)} becomes '${asciiFor(c)}' before parsing${parsed ? '' : `, and no number contains '?'`}.`,
      // longobject.c:3193 calls _PyUnicode_TransformDecimalAndSpaceToASCII before parsing;
      // unicodeobject.c:9538-9552 rewrites each character; longobject.c:3209 is the error message.
      caption: `Before parsing, int() converts non-ASCII decimal digits to ASCII digits and whitespace to spaces; other non-ASCII characters become '?'. ${c.char} ${
        f.decimal ? `has the decimal digit value ${f.decimal}` : 'has no decimal digit value'
      }, so it becomes '${asciiFor(c)}' and int(${q(c)}) ${parsed ? `returns ${int.value}` : 'raises ValueError'}${run.passes ? '' : ', had the check let it through'}.${run.outcome === 'raised' ? ' Passing the check did not guarantee a successful parse.' : ''}`,
    });
    await s.clear();
    this.state.int = int;
    const answer = (st: DigitState) => {
      const result = field(st, 'int');
      return { parsed: 'value' in result, said: `int('${st.char}')  ${'value' in result ? `returns ${result.value}` : 'raises ValueError'}` };
    };
    // The source is the same in every scenario; the branch this character takes is its state's.
    const transform = s.view((st, _shown, drawing) =>
        code(
          drawing,
          [
            '// unicodeobject.c:9538-9552, abridged',
            'if (ch < 127) out[i] = ch;',
            "else if (Py_UNICODE_ISSPACE(ch)) out[i] = ' ';",
            'else {',
            '    int decimal = Py_UNICODE_TODECIMAL(ch);',
            "    if (decimal < 0) { out[i] = '?'; break; }",
            "    out[i] = '0' + decimal; }",
          ],
          {
            at: [-WIDE, -2.75, WIDE, TOP],
            size: SIZE,
            lit: { lines: answer(st).parsed ? 6 : 5, as: 'the branch this character takes' },
            key: 'transform',
          },
        ));
    await s.enter(transform, { runTime: 0.4 });
    // What int() does with it: a view of the state's answer, where the stage's note went.
    await s.enter(s.view((st, _shown, drawing) =>
      new Text(answer(st).said, { fontSize: SIZE, color: drawing.look.soft, shaping: drawing.shaping }).moveTo([0, -3.55])), { runTime: 0.3 });

    // ------------------------------------------------------------------ the lineup
    // One row in lineup order; a bracket spans the characters each call accepts, which the model
    // must give as a run from the left: the decimals, then the one digit, then the other numerics.
    const span = (ok: (k: CharId) => boolean) => {
      const n = LINEUP.filter(ok).length;
      if (!LINEUP.slice(0, n).every(ok)) throw new Error('The lineup must list accepted characters first');
      return n;
    };
    const lineup = {
      // This scenario's character, circled, and its check, whose bracket is heavier.
      char: c.char,
      guard,
      lineup: LINEUP.map((k) => ({ char: CHARS[k].char, type: numericType(CHARS[k]), int: intOf(CHARS[k]) })),
      // How many of the lineup, from the left, each check returns True for.
      accepted: Object.fromEntries(PREDICATES.map((k) => [k, span((x) => predicates(CHARS[x])[k])])) as Record<Predicate, number>,
    };
    const sup = CHARS.super.char;
    // ------------------------------------------------------------------ the nested sets, and where the check leaves this character
    // One step: the counts, the nesting, and the check's own box drawn heavy with this scenario's character marked.
    const where =
      type === 'Decimal' ? 'in the innermost box' : type === 'Digit' ? 'in the middle box but outside the innermost' : 'in the outer box only';
    const outcome = {
      char: c.char,
      guard,
      counts: COUNTS,
      outcome: run.outcome,
      // Where each of the lineup sits among the sets, by its numeric type.
      lineup: lineup.lineup.map(({ char, type }) => ({ char, type })),
    };
    await s.steps([
      {
        id: 'lineup',
        title: 'Eight numerals; int() accepts only the first four',
        line: `isdigit() is True for the first four and for ${CHARS.super.char} too.`,
        // UnicodeData.txt lines 52, 1598, 2337, 16765, 179, 190, 7719; Unihan_NumericValues.txt line 29.
        caption: `Unicode gives each a numeric value: four ways to write 3, superscript two, one half, Roman twelve and Chinese three. Brackets above show which each string check accepts; below, what int() does. int() and isdecimal() accept only the first four, isdigit() adds ${CHARS.super.char}, and isnumeric() takes all eight. So the answer is ${scriptAnswer[0]!.toLowerCase()}${scriptAnswer.slice(1)}. ${c.char}, circled, is this scenario’s character. All eight have numeric values, so what does each check look up?`,
        state: lineup,
        describe: (st) => {
          const parses = st.lineup.filter((x) => 'value' in x.int).length,
            returned = [...new Set(st.lineup.slice(0, parses).map((x) => (x.int as { value: number }).value))];
          return `Eight characters in a row: ${st.lineup.map((x) => x.char).join(' ')}. Brackets above span what each check accepts: isdecimal() the first ${st.accepted.isdecimal}, isdigit() the first ${st.accepted.isdigit}, isnumeric() all ${st.accepted.isnumeric}; the ${st.guard}() bracket is heavier. Brackets below: int() returns ${returned.join(' or ')} for the first ${parses} and raises ValueError for the rest. ${st.char} is circled. Under them: ${sup} passes isdigit() and int('${sup}') raises ValueError.`;
        },
        draw: drawLineup,
      },
    ]);

    // ------------------------------------------------------------------ its row in the database
    await this.step('ucd', {
      title:
        id === 'han'
          ? '三 gets its value, 3, from Unihan'
          : type === 'Decimal'
            ? `${c.char} has a value in fields 6, 7 and 8`
            : type === 'Digit'
              ? `${c.char} has a value in fields 7 and 8; field 6 is empty`
              : `${c.char} has a value only in field 8: ${valueOf(c)}`,
      line:
        id === 'han'
          ? 'Fields 6, 7 and 8 are empty; Unihan’s kPrimaryNumeric, its main numeric value, gives 3.'
          : `isdigit() follows field 7 and int() follows field 6: ${c.char} fills ${
              type === 'Decimal' ? 'both' : type === 'Digit' ? 'field 7 but not field 6' : 'neither'
            }.`,
      // UAX #44 rev. 38, the UnicodeData.txt field table: field 6 is filled only for Numeric_Type=Decimal,
      // field 7 for Decimal and Digit, field 8 for every numeric character; #Numeric_Type derives the type
      // from which fields are filled, and gives Numeric_Type=Numeric to Unihan's numeric ideographs.
      caption:
        id === 'han'
          ? '三 is covered by UnicodeData.txt’s ideograph range 4E00 to 9FFF, with fields 6, 7 and 8 empty. Unihan supplies kPrimaryNumeric 3, which CPython uses for isnumeric(). There is no decimal or digit value, so int() rejects 三 and isdigit() is False.'
          : `UnicodeData.txt separates decimal digit value (field 6), digit value (7) and numeric value (8). CPython builds the tables used by int()/isdecimal(), isdigit() and isnumeric() from those fields. ${c.char} fills ${
              type === 'Decimal' ? 'all three' : type === 'Digit' ? 'only 7 and 8' : 'only 8'
            }, so its numeric type in Unicode is ${type}${type === 'Digit' ? ', and isdigit() and int() disagree on it' : ''}.`,
    });
    await s.clear();
    this.state.fields = f;
    this.state.numericType = type;
    // The flags step is gone: what each check returns follows from the fields it reads, said in this step.
    this.state.flags = flags(c);
    this.state.predicates = p;
    // `ucd`: the database lines the step quotes, the character's row split where its numeric fields are.
    this.state.ucd =
      id === 'han'
        ? [
            `# UnicodeData.txt:${c.ucdLine}, 4E00 to 9FFF`,
            c.ucd,
            `# Unihan_NumericValues.txt:${c.unihan!.line}`,
            `U+4E09  ${c.unihan!.tag}  ${c.unihan!.value}`,
          ]
        : [`# UnicodeData.txt:${c.ucdLine}`, ...rowLines(c)];
    // The quoted lines, the line with the numeric value or fields in focus.
    const quoted = s.view((st, _shown, drawing) =>
        code(drawing, field(st, 'ucd'), {
          at: [-WIDE, -0.05, WIDE, TOP],
          size: SIZE,
          lit: { lines: id === 'han' ? 3 : 2, as: id === 'han' ? 'the numeric value' : 'the numeric fields' },
        }));
    await s.enter(quoted, { runTime: 0.4 });
    const row = quoted.current;
    // The three fields, a view of the state's: each check's field and what the row puts in it.
    const blank = (v: string) => v || 'empty';
    const fieldRows = (st: DigitState) => {
      const got = field(st, 'fields');
      return [
        ['Field 6: int(), isdecimal()', blank(got.decimal)],
        ['Field 7: isdigit()', blank(got.digit)],
        [id === 'han' ? 'Field 8 (Unihan): isnumeric()' : 'Field 8: isnumeric()', blank(got.numeric)],
      ] as const;
    };
    await s.enter(s.view((st, _shown, drawing) => card(drawing, fieldRows(st), {
      at: [-7.55, BOTTOM, 7.55, row.panel.box()![1] - 0.3],
      align: 'top', size: SIZE, width: 10, direction: 'ltr'
    })), { runTime: 0.35, shift: [0, -0.08] });

    // ------------------------------------------------------------------ the nested sets
    await s.steps([
      {
        id: 'outcome',
        title:
          run.outcome === 'parsed'
            ? `${guard}() and int() agree on ${c.char}`
            : run.outcome === 'raised'
              ? `${guard}() let ${c.char} through to a ValueError`
              : `${guard}() turned ${c.char} away, as int() would`,
        line:
          run.outcome === 'parsed'
            ? `${c.char} is in the innermost box, so every check passes it.`
            : run.outcome === 'raised'
              ? `${c.char} is inside the ${guard}() box but outside the innermost.`
              : `${c.char} is outside the ${guard}() box and has no decimal value.`,
        caption: `A scan of every code point in CPython 3.15.1 (Unicode 17.0.0) finds ${grouped(COUNTS.isdecimal)} characters accepted by isdecimal(), ${grouped(COUNTS.isdigit)} by isdigit() and ${grouped(
          COUNTS.isnumeric,
        )} by isnumeric(). Every decimal also has a digit value, and every digit has a numeric value, so the sets nest. The innermost box holds the only single characters int() accepts. ${c.char} is ${where}. ${
          run.outcome === 'parsed'
            ? `The ${guard}() box is drawn heavy: the check passes ${c.char}, and int() returns ${parsed ? int.value : ''}.`
            : run.outcome === 'raised'
              ? `The ${guard}() box is drawn heavy: the check passes ${c.char}, and int() raises ValueError.`
              : `The check fails on ${c.char}, so int() is never called; it would have raised ValueError too.`
        }`,
        state: outcome,
        describe: (st) => {
          const inside = (t: string) => st.lineup.filter((x) => x.type === t).map((x) => x.char).join(' ');
          const label = (p: Predicate) => `${p}(): ${grouped(st.counts[p])}`;
          const as = st.outcome === 'raised' ? 'marked as passing the check and failing int()' : st.outcome === 'parsed' ? 'marked as parsed' : 'marked as turned away';
          return `Three nested boxes. ${label('isnumeric')} holds ${label('isdigit')}, which holds ${label('isdecimal')}. Inside the innermost: ${inside('Decimal')}. In isdigit() but not isdecimal(): ${inside('Digit')}. Only in isnumeric(): ${inside('Numeric')}. The ${st.guard}() box, the check's, is drawn heavier. ${st.char} is circled, ${as}.`;
        },
        draw: drawSets,
      },
    ]);

    // ------------------------------------------------------------------ the check that matches int()
    await this.step('match', {
      title: 'For one character, only isdecimal() matches int()',
      line: 'To test a whole string, call int() and catch ValueError.',
      // functions.rst:1078-1082: int() takes a sign, surrounding whitespace and single underscores.
      caption: `These counts measure how often the guard lets one invalid character through. Now try the opposite mistake. Would you reject “-7” because the minus sign fails isdecimal()? int("-7") returns -7. For a whole string, let the parser decide and catch ValueError.`,
    });
    await s.clear();
    this.state.accepts = Object.fromEntries(PREDICATES.map((k) => [k, accepts(k)]));
    // The counts, a view of the state's, with this scenario's check marked.
    const countRows = (st: DigitState) =>
      PREDICATES.map((k) => [`${k}() but not int()`, grouped(field(st, 'accepts')[k]!)] as const);
    const MARKED = `${guard}() but not int()`;
    const counts = s.view((st, _shown, drawing) =>
        card(drawing, countRows(st), {
          at: [-7.55, -0.75, 7.55, 2.4], align: 'top', size: SIZE, width: 11, direction: 'ltr', lit: { row: MARKED, as: 'this scenario’s check' },
        }));
    await s.enter(counts, { runTime: 0.35, shift: [0, -0.08] });
    // The answer's code right under the counts, the pair centred down the stage.
    await s.code(['try: n = int(s)', 'except ValueError: n = None'], {
      at: [-7.55, BOTTOM, 7.55, counts.box()![1] - 0.5],
      align: 'top',
      size: SIZE,
    });
  }
}
