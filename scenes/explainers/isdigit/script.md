# Does isdigit guarantee int can parse it?

- **Reader:** a Python programmer who uses isdigit() to decide whether int() will succeed.
- **Answer:** No: isdigit() is True for ², and int('²') raises ValueError
- **Changed condition:** the character (٣, ², ½, Ⅻ or 三) and the check guarding `int()` (isdecimal(), isdigit() or isnumeric()). Whether the guard lets the character through to a ValueError, passes it to a successful parse, or turns it away changes with both: ² gets through isdigit() and isnumeric() to a ValueError, ½, Ⅻ and 三 get through isnumeric() alone, and ٣ parses whichever check guards it. isdecimal() never lets a character through to a ValueError.
- **Reader's own work:** predict whether int() accepts 2 and ² after both pass isdigit(). Change the guard, then the character. Find a false positive and a false negative.
- **Checked against:** CPython 3.15.1 and Unicode 17.0.0. `model.test.ts` holds the eight lineup rows to UnicodeData.txt and Unihan lines verbatim, its answers for the eight-character lineup and the check questions' cases to CPython 3.15.1's frozen answers (rerun when a python3 is on PATH: one with Unicode 17.0.0 for the lineup, any for the 2 and ² comparison and the check cases), the counts to a scan of every code point in that version, and the 128 characters isdigit() accepts beyond isdecimal() to the list, with their Unicode ages, in `fixtures/isdigit-digit-ages.json`; `answers.ts` computes the answer and check answers from the model.
- **Grounding:** recorded: CPython 3.15.1’s answers and Unicode 17.0.0’s data files
- **Leaves out:** whole strings: signs, underscores, surrounding whitespace, other bases and the rest of `int()`'s grammar are not selectable scenarios, which is why the ending recommends calling `int()` and catching ValueError. Other Python and Unicode versions, whose counts may differ. UAX #44's rule that no character encoded since Unicode 6.3.0 gets a digit value without a decimal value qualifies the data but is not shown.

## Check yourself

1. s is two characters: U+3000, IDEOGRAPHIC SPACE, then an ASCII 7. Its line in UnicodeData.txt is 3000;IDEOGRAPHIC SPACE;Zs;0;WS;<wide> 0020;;;;N;;;;;. Does the isdigit() guard let s through, and what would int(s) do?
   The guard turns s away: U+3000 has nothing in field 7, so s.isdigit() is False. Yet int(s) returns 7. Its category Zs makes it whitespace to Python, so the rewrite turns it into a space, ' 7', and int() ignores surrounding spaces. The isdigit() guard also refuses text that int() can parse.
2. float() runs the same rewrite as int() before it parses. What do float('٣.5') and float('2.²') do?
   float('٣.5') returns 3.5: ٣ has a decimal digit value, so the text becomes '3.5'. float('2.²') raises ValueError: ² has none, so the text becomes '2.?', for the same reason int('²') fails.

## Why this explainer

Superscript two passes the digit test and fails the parser. A signed integer illustrates the reverse. Inspect the individual Unicode fields to understand the single-character rule before testing its limits on whole strings.
