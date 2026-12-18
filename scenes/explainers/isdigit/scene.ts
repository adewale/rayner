import { Text } from '../../../src/index.ts';
import { explain, setting } from '../../../explain/index.ts';
import { callout, card, code } from '../../../explain/drawing.ts';
import {
  CHARS,
  TWO,
  LINEUP,
  PREDICATES,
  COUNTS,
  MISSED_BY_GUARD,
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
import type { Char, CharId, Predicate } from './model.ts';
import { SIZE, drawLineup, drawSets } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';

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

export default explain({
  meta: {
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
  },
  settings: [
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
  ] as const,
  style: STYLE, headingSize: 0.6,
  narrative(say, options) {
    const scriptAnswer = this.answer;
    const { char: id, guard } = options;
    const c = CHARS[id];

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
    const checked = {
      char: c.char,
      ...(pair && { control: { char: TWO.char, passes } }),
      guard: { predicate: guard, passes: run.passes },
    };
    say('guard', {
      title: `What did the user paste?`,
      line: pair ? 'Compare ASCII 2 with superscript ².' : `Predict: what happens if you call int(${q(c)}) directly?`,
      predict: pair ? {
        prompt: 'Which characters will int() parse?',
        options: ['Both', 'ASCII 2 only', 'Superscript ² only', 'Neither'],
        answer: plainParses ? (parsed ? 'Both' : 'ASCII 2 only') : (parsed ? 'Superscript ² only' : 'Neither'),
      } : { options: ['A number', 'ValueError'], answer: parsed ? 'A number' : 'ValueError' },
      caption: `You’re reading an integer from a form. You want bad input to leave the field empty instead of crashing the program. Your rule is to call int() only if the check passes.\n\n${pair ? `Typing ${q(TWO)} works. A user pastes ${q(c)} from a document. Python’s isdigit() returns True both times. Will int() read both as two?` : `A user pastes ${q(c)}, whose numeric value is ${valueOf(c)}. Your guard, ${guard}(), returns ${TF(run.passes)}. The program ${run.passes ? "goes ahead with" : "skips"} the conversion. What would int() itself make of that character?`}`,
      example: checked,
      draw(st: typeof checked, drawing) {
        const { predicate, passes } = st.guard;
        const GUARD_SIZE = SIZE * 1.5, CALLOUT_GAP = 0.35;
        const result = `returns ${TF(passes)}`;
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
          across = x1 - x0 + CALLOUT_GAP + new Text(result, { fontSize: GUARD_SIZE }).width();
        block.shift([-across / 2 - x0, 0]);
        // What the check returns, said at the end of its line, just outside the panel.
        const check = block.code.lines[1]!.box()!;
        const returns = callout(drawing, check, result, {
          side: 'right',
          gap: block.panel.box()![2] - check[2] + CALLOUT_GAP,
          color: passes ? drawing.look.good : drawing.look.bad,
          size: GUARD_SIZE,
        });
        return { block, returns };
      },
    });

    // ------------------------------------------------------------------ int()
    const resultTitle = `int(${q(c)}) ${parsed ? `returns ${int.value}` : 'raises ValueError'}`;
    const tested = { ...checked, int };
    say('int', {
      title: pair && plainParses ? `int(${q(TWO)}) returns ${plain.value}. ${resultTitle}` : resultTitle,
      line: pair ? `ASCII ${q(TWO)} stays '${asciiFor(TWO)}'. Superscript ${q(c)} becomes '${asciiFor(c)}'.`
        : `${q(c)} becomes '${asciiFor(c)}' before parsing${parsed ? '' : `, and no number contains '?'`}.`,
      // longobject.c:3193 calls _PyUnicode_TransformDecimalAndSpaceToASCII before parsing;
      // unicodeobject.c:9538-9552 rewrites each character; longobject.c:3209 is the error message.
      caption: `${pair ? "The form crashes on the superscript. How did a digit get through the check and fail the conversion?" : run.passes ? `The guard let ${q(c)} through. ${parsed ? "The conversion succeeds." : "The conversion fails anyway."}` : `The guard stopped ${q(c)}. No exception occurred in the form. To see what the guard prevented, call int() directly.`}\n\nCPython prepares a numeral for its parser by looking for a decimal digit value. Ordinary 2 stays 2. ${c.char} ${f.decimal ? `has the decimal value ${f.decimal}, so it becomes ASCII ${asciiFor(c)} and the parser reads ${parsed ? int.value : ""}.` : `has no decimal digit value. The rewrite produces a question mark, which the parser rejects with ValueError.`}`,
      example: tested,
      draw(st: typeof tested, drawing) {
        const parsed = 'value' in st.int;
        const transform = code(drawing, [
          '// unicodeobject.c:9538-9552, abridged',
          'if (ch < 127) out[i] = ch;',
          "else if (Py_UNICODE_ISSPACE(ch)) out[i] = ' ';",
          'else {',
          '    int decimal = Py_UNICODE_TODECIMAL(ch);',
          "    if (decimal < 0) { out[i] = '?'; break; }",
          "    out[i] = '0' + decimal; }",
        ], {
          at: [-WIDE, -2.75, WIDE, TOP], size: SIZE,
          lit: { lines: parsed ? 6 : 5, as: 'the branch this character takes' },
          key: 'transform',
        });
        const { predicate, passes } = st.guard;
        const result = `${predicate}() ${TF(passes)}    ${passes ? '' : 'Direct call: '}int('${st.char}')  ${'value' in st.int ? `returns ${st.int.value}` : 'raises ValueError'}`;
        const readout = new Text(result, { fontSize: SIZE, color: drawing.look.soft, shaping: drawing.shaping }).moveTo([0, -3.55]);
        return { transform, readout };
      },
    });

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
    say('lineup', {
      title: 'Eight numerals; int() accepts only the first four',
      line: `isdigit() is True for the first four and for ${CHARS.super.char} too.`,
      // UnicodeData.txt lines 52, 1598, 2337, 16765, 179, 190, 7719; Unihan_NumericValues.txt line 29.
      caption: `Perhaps the parser just needs ordinary keyboard digits. Try these eight characters in order. First come 3, ٣, ३ and ３. Then come ², ½, Ⅻ and 三.\n\nHere int() and isdecimal() accept only the first four. Arabic-Indic ٣ becomes ASCII 3 just as readily as fullwidth ３ does. isnumeric() accepts all eight. Can we rely on isdigit()? ${scriptAnswer}.`,
      example: lineup,
      describe: (st: typeof lineup) => {
        const parses = st.lineup.filter((x) => 'value' in x.int).length,
          returned = [...new Set(st.lineup.slice(0, parses).map((x) => (x.int as { value: number }).value))];
        return `Eight characters in a row: ${st.lineup.map((x) => x.char).join(' ')}. Brackets above span what each check accepts: isdecimal() the first ${st.accepted.isdecimal}, isdigit() the first ${st.accepted.isdigit}, isnumeric() all ${st.accepted.isnumeric}; the ${st.guard}() bracket is heavier. Brackets below: int() returns ${returned.join(' or ')} for the first ${parses} and raises ValueError for the rest. ${st.char} is circled. Under them: ${sup} passes isdigit() and int('${sup}') raises ValueError.`;
      },
      draw: drawLineup,
    });

    // ------------------------------------------------------------------ its row in the database
    const ucd =
      id === 'han'
        ? [
            `# UnicodeData.txt:${c.ucdLine}, 4E00 to 9FFF`,
            c.ucd,
            `# Unihan_NumericValues.txt:${c.unihan!.line}`,
            `U+4E09  ${c.unihan!.tag}  ${c.unihan!.value}`,
          ]
        : [`# UnicodeData.txt:${c.ucdLine}`, ...rowLines(c)];
    const record = { ...tested, fields: f, numericType: type, flags: flags(c), predicates: p, ucd, unihan: id === 'han' };
    say('ucd', {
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
        `Unicode keeps separate records for three questions. Can this character occupy a decimal place? Is it a digit in some notation? Does it represent a number at all? In UnicodeData.txt, fields 6, 7 and 8 hold those values.\n\n${id === "han" ? "三 has all three fields empty there. Unihan supplies its numeric value of 3 through kPrimaryNumeric. That makes isnumeric() true, but gives int() no decimal digit to read." : `${c.char} fills ${type === "Decimal" ? "all three" : type === "Digit" ? "only 7 and 8" : "only 8"}. CPython builds its isdigit() test from field 7. For a decimal digit, int() needs field 6. That is why ² can have the digit value two and still fail.`}`,
      example: record,
      draw(st: typeof record, drawing) {
        const quoted = code(drawing, st.ucd, {
          at: [-WIDE, -0.05, WIDE, TOP], size: SIZE,
          lit: { lines: st.unihan ? 3 : 2, as: st.unihan ? 'the numeric value' : 'the numeric fields' },
        });
        const blank = (v: string) => v || 'empty';
        const values = card(drawing, [
          ['Field 6: int(), isdecimal()', blank(st.fields.decimal)],
          ['Field 7: isdigit()', blank(st.fields.digit)],
          [st.unihan ? 'Field 8 (Unihan): isnumeric()' : 'Field 8: isnumeric()', blank(st.fields.numeric)],
        ], {
          at: [-7.55, BOTTOM, 7.55, quoted.panel.box()![1] - 0.3],
          align: 'top', size: SIZE, width: 10, direction: 'ltr',
        });
        return { quoted, values };
      },
    });

    // ------------------------------------------------------------------ the nested sets
    say('outcome', {
      predict: {
        prompt: 'Test isdigit() twice. Which input does it reject even though int() succeeds?',
        options: ['²', '-7', 'Neither'],
        answer: '-7',
      },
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
      caption: `A scan of every code point in CPython 3.15.1 (Unicode 17.0.0), excluding surrogates, finds ${grouped(COUNTS.isdecimal)} characters accepted by isdecimal(), ${grouped(COUNTS.isdigit)} by isdigit() and ${grouped(COUNTS.isnumeric)} by isnumeric(). Every decimal also has a digit value, and every digit has a numeric value.\n\nThink of three nested boxes. The innermost box holds the only single characters int() accepts. ${c.char} is ${where}. The ${guard}() check ${run.outcome === "raised" ? "admits it, but conversion raises ValueError." : run.outcome === "parsed" ? "admits it and conversion succeeds." : "rejects it, so the form never attempts conversion."}`,
      example: outcome,
      describe: (st: typeof outcome) => {
        const inside = (t: string) => st.lineup.filter((x) => x.type === t).map((x) => x.char).join(' ');
        const label = (p: Predicate) => `${p}(): ${grouped(st.counts[p])}`;
        const as = st.outcome === 'raised' ? 'marked as passing the check and failing int()' : st.outcome === 'parsed' ? 'marked as parsed' : 'marked as turned away';
        return `Three nested boxes. ${label('isnumeric')} holds ${label('isdigit')}, which holds ${label('isdecimal')}. Inside the innermost: ${inside('Decimal')}. In isdigit() but not isdecimal(): ${inside('Digit')}. Only in isnumeric(): ${inside('Numeric')}. The ${st.guard}() box, the check's, is drawn heavier. ${st.char} is circled, ${as}.`;
      },
      draw: drawSets,
    });

    // ------------------------------------------------------------------ the check that matches int()
    const scan = { ...record, misses: MISSED_BY_GUARD, accepts: Object.fromEntries(PREDICATES.map(k => [k, accepts(k)])) };
    say('match', {
      title: 'For one character, only isdecimal() matches int()',
      line: 'To test a whole string, call int() and catch ValueError.',
      // functions.rst:1078-1082: int() takes a sign, surrounding whitespace and single underscores.
      caption: `Count the disagreements in both directions. On single characters, isdigit() accepts ${grouped(accepts("isdigit"))} characters that int() rejects. The reverse count is zero. Only isdecimal() has zero mistakes in both directions.\n\nNow paste “-7”. All three checks reject the minus sign. Yet int("-7") returns -7. The underscore in “٣_٤” also fails the digit checks, and int("٣_٤") returns 34.\n\nUse isdecimal() when the field must contain decimal digits alone. If you want exactly the strings int() can read, let int() decide and handle ValueError.`,
      example: scan,
      draw(st: typeof scan, drawing) {
        const label = (k: Predicate) => `${k}()`;
        const counts = card(drawing, PREDICATES.map(k => [label(k), grouped(st.accepts[k]!), grouped(st.misses[k])] as const), {
          at: [-7.55, -1.25, 7.55, 3.05], align: 'top', size: SIZE, width: 14, direction: 'ltr',
          columns: ['Guard alone accepts', 'int() alone accepts'],
          lit: { row: label(st.guard.predicate), as: 'this scenario’s check' },
        });
        const fallback = code(drawing, ['# All reject "-7". int("-7") = -7', 'try: n = int(s)', 'except ValueError: n = None'], {
          at: [-7.55, BOTTOM, 7.55, counts.box()![1] - 0.16],
          align: 'top', size: SIZE,
        });
        return { counts, fallback };
      },
    });
  },
});
