import type { Diagram, CodeBlock, DrawContext, DiagramPicture } from '../../../explain/drawing.ts';
import { Group, Text, diffLines } from '../../../src/index.ts';
import type { Box, MatchKey, Mobject } from '../../../src/index.ts';
import { studio, type View } from '../../../explain/testing.ts';
import { explain, setting } from '../../../explain/index.ts';
import { card, code } from '../../../explain/drawing.ts';
import {
  DTSTART,
  GUEST_MEETING,
  INVITED,
  MOVED_FROM,
  MOVED_TO,
  SERIES,
  SERVER_CASES,
  erSource,
  guestCopy,
  lines,
  long,
  organiserCopy,
  schema,
  short,
  validate,
  weeks,
} from './model.ts';
import type { Change, Copy, Relation } from './model.ts';
import { counted, numberWord, upperFirst } from '../lib/format.ts';
import { RULE_STARTS, week, calendarObject, rows, guestRows, day, copiesPicture } from './picture.ts';
import type { CopiesState, StoredObject } from './picture.ts';
import { field } from '../lib/field.ts';

// Sources: RFC 5545 and RFC 4791 (sections and lines are quoted in model.ts), and
// sabre/vobject 4.5.7 with sabre/dav 4.7.0, the library and server inside Baïkal.
const VOBJECT = 'https://github.com/sabre-io/vobject/blob/ff22611a53782e90c97be0d0bc4a5f98a5c0a12c/lib/';
const DAV = 'https://github.com/sabre-io/dav/blob/074373bcd689a30bcf5aaa6bbb20a3395964ce7a/lib/CalDAV/';
const STYLE = 'github-light';

// Code on the left, the meeting list on the right; the ER diagram takes the whole stage.
const CODE: Box = [-7.55, -4.1, -0.05, 3.1];
const LIST: Box = [0.25, -4.1, 7.55, 3.1];
const FULL: Box = [-7.8, -4.3, 7.8, 3.3];
const CODE_SIZE = 0.28;
const LIST_SIZE = 0.3;
const LIST_WIDTH = 7.3;

/**
 * Code and card parts paired by what they say and where, so a sync keeps an unchanged row still and crossfades a changed
 * value, as Card.set does; the panel and its bar pair by place.
 */
const sameWords: MatchKey = (part, root) => {
  for (let m: Mobject | null = part; m && m !== root; m = m.parent)
    if (m instanceof Text) return `${m.text}|${m.anchorPoint().map((v) => v.toFixed(3)).join(',')}|${m.children.indexOf(part)}`;
  return `${part.constructor.name}|${root.family().indexOf(part)}`;
};

type IcalState = {
  series?: StoredObject;
  invite?: StoredObject;
  change?: StoredObject & { change: Change };
  schema?: { relations: Relation[] };
  copy?: StoredObject & { copy: Copy };
  server?: { relations: Relation[]; refused: Record<string, string[]> };
};

export default explain({
  meta: {
    sources: [
      'https://www.rfc-editor.org/rfc/rfc5545#section-3.6.1',
      'https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10',
      'https://www.rfc-editor.org/rfc/rfc5545#section-3.8.4.4',
      'https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.1',
      'https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.3',
      'https://www.rfc-editor.org/rfc/rfc4791#section-4.1',
      VOBJECT + 'Component/VEvent.php#L106-L138',
      VOBJECT + 'Component.php#L626-L647',
      VOBJECT + 'Component/VCalendar.php#L448-L485',
      VOBJECT + 'ITip/Broker.php#L269-L317',
      VOBJECT + 'ITip/Broker.php#L459-L620',
      DAV + 'Plugin.php#L843-L874',
      DAV + 'Schedule/Plugin.php#L407-L530',
    ],
    // Sentences that reach past the scenarios on screen, and the test that holds each.
    claims: [
      { says: 'invites Bob to the third meeting only', shown: true as const },
      { says: 'keeps only the meetings it was sent', test: 'model.test.ts: the guest’s messages and copy are the ones sabre/vobject’s Broker produces' },
      { says: 'only the VEVENTs', test: 'model.test.ts: property: a guest gets exactly the overrides they attend' },
      { says: 'only the override Bob attends', test: 'model.test.ts: the guest’s messages and copy are the ones sabre/vobject’s Broker produces' },
      { says: 'never appears in it', test: 'model.test.ts: each copy holds what Baïkal stored' },
      { says: 'Bob has no rule, only that meeting', test: 'model.test.ts: the copies view' },
      { says: 'puts every VEVENT with one UID in one calendar object', test: 'model.test.ts: every marker in the ER source says what the model allows' },
    ],
  },
  settings: [
    setting('change', 'Alice’s change', [['none', 'No other change'], ['move', 'Move the second meeting'], ['skip', 'Skip Bob’s meeting']], 'skip'),
    setting('copy', 'Whose copy', [['organiser', 'Alice’s, the organiser'], ['guest', 'Bob’s, a guest at one meeting']], 'guest'),
  ],
  style: STYLE, headingSize: 0.6,
  model: (): IcalState => ({}),
  shown: {} as DiagramPicture,
  narrative(say, options) {
    const answer = this.answer;
    const { change, copy } = options;

    const delivery = guestCopy(change);
    const alice = calendarObject(organiserCopy(change)), bob = calendarObject(delivery.copy);
    const sent = delivery.messages.map(m => m.method);

    // ------------------------------------------------------------------ series
    say('series', {
      render: paintSeries,
      title: `Six Mondays for Alice, one for Bob`,
      line: 'DTSTART is the first meeting; RRULE with COUNT=6 makes six.',
      // RFC 5545 §3.3.10, lines 2272–2274: COUNT; DTSTART counts as the first occurrence.
      caption: `Alice runs a weekly stand-up. She invites Bob to the third meeting only. ${change === "skip" ? "Then she cancels it. If his app hides cancellations, Bob sees two empty weeks in a row. Can he tell which Monday he was once expected to attend?" : change === "move" ? "Then she moves the second meeting. Why would Bob receive another invitation?" : "How can Bob save his one date without also booking the other five?"}\n\nAlice starts with one iCalendar record, called a VEVENT. DTSTART sets the first meeting on ${long(DTSTART)} 2026 at 09:00 UTC. A recurrence rule, RRULE, repeats it weekly. COUNT=6 includes that first Monday.`,
    });

    // ------------------------------------------------------------------ invite
    say('invite', {
      render: paintInvite,
      title: `A second record without a seventh meeting`,
      line: `RECURRENCE-ID ${GUEST_MEETING} ties Bob’s invitation to an existing date.`,
      // RFC 5545 §3.8.4.4, lines 6294–6306: UID names the set, RECURRENCE-ID one instance, by its original start.
      caption: `Alice keeps the repeating record, called the master. Her app writes a second VEVENT for ${day(GUEST_MEETING)}, naming Bob as a guest. Both records have the same series identifier, UID standup.\n\nA field called RECURRENCE-ID gives the original start of week three, ${GUEST_MEETING}. It tells the calendar which occurrence to replace. This replacement is an override. Alice’s app sends him the override. Bob has no rule, only that meeting.`,
    });

    // ------------------------------------------------------------------ change
    const guestMeeting = bob.meetings.find(m => m.slot === GUEST_MEETING);
    say('change', {
      render: paintChange,
      predict: {
        prompt: 'Rebuild week three using only what Bob received. What remains on this server?',
        options: ['Meeting', 'Cancelled meeting', 'No entry'],
        answer: !guestMeeting ? 'No entry' : guestMeeting.cancelled ? 'Cancelled meeting' : 'Meeting',
      },
      title:
        change === 'move'
          ? 'Moving the second meeting stores a third VEVENT'
          : change === 'skip'
            ? `Skipping Bob’s meeting adds an EXDATE; ${numberWord(alice.meetings.length)} meetings remain`
            : 'Five meetings come from the rule, one from the override',
      line:
        copy === 'guest'
          ? 'Which change to Alice’s list reaches Bob’s copy of week three?'
          : change === 'move'
            ? 'RECURRENCE-ID keeps the rule’s start; DTSTART holds the new one.'
            : change === 'skip'
              ? 'COUNT=6 still counts the excluded start; the override is deleted.'
              : 'The override replaces the start that equals its RECURRENCE-ID.',
      caption:
        change === 'move'
          ? `Alice moves the second meeting to ${long(MOVED_TO)} at 14:00. The rule still generates ${long(MOVED_FROM)}. The override keeps RECURRENCE-ID ${MOVED_FROM} to say which Monday it replaces. Its DTSTART gives the new time on Tuesday. Alice still has six meetings.`
          : change === 'skip'
            ? // RFC 5545 §3.8.5.1, lines 6630–6634: the set is the rule's starts with the EXDATEs taken out.
              `Alice cancels week three. Her app deletes the override that invited Bob. That alone would bring back the original week three from the rule. So it also adds EXDATE:${GUEST_MEETING} to the master. The rule generates six starts before the calendar removes the excluded date. That leaves ${numberWord(alice.meetings.length)} meetings. No seventh week takes its place.`
            : 'Alice changes nothing else, so the object keeps two VEVENTs. A calendar takes all six starts from the rule, then puts the override in place of the start that equals its RECURRENCE-ID. Five meetings come from the first VEVENT and one from the second.',
    });

    // ------------------------------------------------------------------ copies
    // Keep both timelines aligned to the organiser’s six slots, even when a copy has no rule.
    const copiesStep = () => {
      const na = alice.stored, nb = bob.stored;
      const wa = weeks(alice.components), wb = weeks(bob.components);
      if (nb.masters || nb.rrules || na.masters !== 1 || na.rrules !== 1)
        throw new Error('Alice’s copy must hold one master with its RRULE, Bob’s none');
      if (wa.some((w, i) => w.slot !== RULE_STARTS[i]) || wb.some((w, i) => w.slot !== RULE_STARTS[i]))
        throw new Error('Each copy’s weeks must be the six weeks of Alice’s rule, in order');
      // `change` and `components`: the edit the subtitle names and the VEVENTs each column lists and each strip dates.
      const state: { copies: CopiesState } = {
        copies: {
          alice: { ...alice, weeks: wa.map((w) => w.week) },
          bob: { ...bob, weeks: wb.map((w) => w.week), sent },
          change,
        },
      };
      say('copies', {
        title:
          change === 'skip'
            ? 'Alice excludes week three and Bob’s server keeps the cancellation'
            : change === 'move'
              ? 'Alice’s object gains an override for the move; Bob’s keeps its one meeting'
              : 'Alice’s object holds the rule; Bob’s holds one meeting and no rule',
        line: 'Each row is one calendar, over the six weeks of Alice’s rule.',
        caption:
          change === 'skip'
            ? `Bob has no meeting to attend in weeks three or four. His stored calendar can tell those weeks apart. Week four is blank because he received no invitation. Week three still has a record with RECURRENCE-ID ${GUEST_MEETING}. Its STATUS:CANCELLED tells him that he once had an invitation for ${day(GUEST_MEETING)}.`
            : change === 'move'
              ? `Alice moves week two to ${short(MOVED_TO)}. Her calendar now has ${counted(na.overrides, 'override', { words: true })}, one for the move and one for Bob’s invitation. Bob does receive a fresh scheduling message, an iTIP ${sent.at(-1)}. It carries his week three invitation again. He gets exactly the same meeting despite the change on Alice’s calendar.`
              : `Alice’s object holds the master, whose RRULE gives all six weeks, and the override that puts Bob in the third. Bob’s holds that override and no master, so his calendar shows the third week and no other.`,
        example: state,
        draw: copiesPicture,
        opening: ['copies-weeks'],
      });
    };
    const schemaStep = () => {
      say('schema', {
        render: paintSchema,
        kind: 'detail' as const,
        title: `Can an override live alone?`,
        line: 'At a line’s end, a bar is one, a circle zero, a crow’s foot many.',
        // RFC 4791 §4.1, lines 479–487.
        caption:
          `Yes. Within a calendar, RFC 4791 puts every VEVENT with one UID in one calendar object. There can be at most one master, the record without a RECURRENCE-ID. There may be many overrides, each tied to an original start.\n\nThe master is optional. That’s how Bob can keep his record of the third Monday without storing Alice’s rule.`,
      });
    };

    // ------------------------------------------------------------------ copy
    // The prediction's answer, and the end of the story: the copy the reader chose to inspect.
    const mine = copy === 'guest' ? bob : alice, n = mine.stored;
    const parts = `${n.masters ? `one master with ${counted(n.rrules, 'RRULE', { words: true })} and ${counted(n.exdates, 'EXDATE', { words: true })}` : 'no master'}, and ${counted(n.overrides, 'override', { words: true })}`;
    // `components`: the VEVENTs the copy holds, which Bob's stored object lists.
    const copyState = { copy, ...mine };
    if (copy === 'organiser') {
      copiesStep();
      schemaStep();
      say('copy', {
        render: paintCopy,
        title: `Alice’s copy: ${counted(n.vevents, 'VEVENT', { words: true })}, one UID`,
        line: `${n.masters ? 'One master' : 'No master'} and ${counted(n.overrides, 'override', { words: true })}; her calendar shows ${numberWord(copyState.meetings.length)} meetings.`,
        caption: `The server stores ${parts}, ${n.vevents > 1 ? 'all ' : ''}with UID standup. That gives Alice ${numberWord(copyState.meetings.length)} meetings.\n\nBob’s copy follows a different rule. ${upperFirst(answer)}.`,
      });
    } else {
      const cancellation = delivery.messages.find(m => m.method === 'CANCEL')?.components[0] ?? null;
      if (change === 'skip' && (!cancellation || cancellation.recurrenceId !== null || cancellation.uid !== bob.components[0]?.uid))
        throw new Error('Bob’s cancellation must name his series without selecting a date');
      const example = { copy: copyState, messages: sent, cancellation };
      const bobsCopy = (st: typeof example, s: DrawContext) => {
        const incoming = st.cancellation;
        return new Group(
          code(s, lines(st.copy.components), {
            at: CODE,
            align: 'top',
            size: CODE_SIZE,
            title: 'Bob’s stored object, some lines left out',
          }),
          card(s, incoming ? [
            ['UID', incoming.uid],
            ['DTSTART', short(incoming.dtstart)],
            ['RECURRENCE-ID', incoming.recurrenceId ?? 'absent'],
          ] : guestRows(st.copy.meetings), {
            at: LIST,
            align: 'top',
            width: LIST_WIDTH,
            size: LIST_SIZE,
            title: incoming ? 'Incoming CANCEL' : 'On Bob’s server',
          }),
        );
      };
      say('copy', {
        title:
          change === 'skip'
            ? 'The cancellation reaches Bob'
            : change === 'move'
              ? 'Bob gets the same invitation again'
              : 'Bob’s copy is one override and no master',
        line:
          change === 'skip'
            ? 'Delivering the CANCEL sets STATUS:CANCELLED and deletes nothing.'
            : change === 'move'
              ? 'The iTIP REQUEST holds only the override Bob attends.'
              : 'It came as an iTIP REQUEST, and the server stored it as it came.',
        // Broker.php:459–620 (what each attendee is sent), :269–317 (how it is stored).
        caption:
          change === 'skip'
            ? `Bob has no rule for Alice’s EXDATE to change. He receives an iTIP CANCEL, a scheduling message for UID ${cancellation!.uid}. Its DTSTART is the series start, ${day(cancellation!.dtstart)}. It has no RECURRENCE-ID, so the server cancels Bob’s whole copy of the series. He has just one invitation, for ${day(GUEST_MEETING)}.\n\n${upperFirst(answer)}.`
            : change === 'move'
              ? `${upperFirst(answer)}. Saving the move sends Bob an iTIP REQUEST, a scheduling message carrying a meeting’s details, but the server, Baïkal running sabre/dav, puts in it only the VEVENTs Bob attends: the third meeting’s override again. His copy still holds that one VEVENT, and the moved Tuesday meeting never appears in it.`
              : `${upperFirst(answer)}. The invitation reached Bob as an iTIP REQUEST, a scheduling message carrying a meeting’s details, holding only the VEVENTs he attends. The server stored it as it came: the third meeting’s override, with RECURRENCE-ID and no master, which RFC 4791 allows. His stored copy contains ${counted(copyState.meetings.length, 'meeting', { words: true })} and no rule to generate the others.`,
        example,
        draw: bobsCopy,
      });
      copiesStep();
      schemaStep();
    }

    say('server', {
      render: paintServer,
      kind: 'detail' as const,
      title: `Which calendar can answer the question?`,
      line: 'It answers 415, though RFC 5545 says just that RRULE SHOULD NOT repeat.',
      // sabre/dav Plugin.php:843–874; sabre/vobject VCalendar.php:448–455, Component.php:626–647.
      // RFC 5545 §3.8.5.3, lines 6808–6812: RRULE SHOULD NOT repeat; the set is then undefined.
      caption:
        `Baïkal, running sabre/dav, accepts Bob’s copy with no master. Try to save two masters together, or put two RRULEs in one VEVENT, and this server answers 415. RFC 5545 recommends against repeating RRULE. This server goes further and rejects it.\n\nTo reconstruct the series, read Alice’s rule and its exceptions. For Bob, follow messages with the same UID. A CANCEL without a RECURRENCE-ID applies to his whole copy. ${change === "skip" ? "His app can hide a cancellation. His server kept it. Two empty Mondays can have different histories." : "On this server a guest can hold one date without learning what happened to any of the others."}`,
    });

    const { scene: canvas, stage: s } = studio(this);
    let masterLength: number;
    let codeView: View<CodeBlock, IcalState, DiagramPicture>;
    let updateCalendar: (state: IcalState, runTime: number) => PromiseLike<void>;
    let drawn: Diagram;

    async function paintSeries() {
      canvas.state.series = calendarObject(SERIES);
      masterLength = lines(SERIES).length;
      // Only the latest edit contributes added lines.
      codeView = await s.code(st => {
        const history = [field(st, 'series'), st.invite, st.change].filter(v => v !== undefined);
        const versions = history.map(v => lines(v.components));
        const current = versions.at(-1)!;
        const previous = versions.at(-2) ?? current;
        const added = diffLines(previous, current).flatMap(h => Array.from({ length: h.newLines }, (_, k) => h.newStart - 1 + k));
        return {
          at: CODE, align: 'top', size: CODE_SIZE, width: 6, fitHeight: true,
          title: 'Alice’s stored object, some lines left out',
          lines: current,
          added,
          lit: st.change?.change === 'none' ? { lines: [masterLength, current.length - 1], as: 'the override' } : null,
          key: 'stored',
        };
      });
      const calendar = await s.card(st => {
        const current = st.change ?? st.invite ?? field(st, 'series');
        const edit = st.change?.change;
        return {
          rows: rows(current),
          at: LIST, align: 'top', width: LIST_WIDTH, size: LIST_SIZE,
          title: 'Meetings Alice’s calendar shows',
          lit: !st.invite || edit === 'none' ? null : edit === 'move'
            ? { row: week(MOVED_FROM), as: 'moved' }
            : { row: week(GUEST_MEETING), as: edit === 'skip' ? 'skipped' : 'the override' },
        };
      });
      s.opening(calendar.current);
      // A single edit changes both the stored object and the six-week projection.
      updateCalendar = (state: IcalState, runTime: number) =>
        s.action({ state, runTime, match: sameWords, staged: false });
    }

    async function paintInvite() {
      await updateCalendar({ ...canvas.state, invite: calendarObject(INVITED) }, 0.45);
    }

    async function paintChange() {
      await updateCalendar({ ...canvas.state, change: { ...alice, change } }, change === 'none' ? 0.3 : 0.45);
      if (change === 'none') s.opening(...codeView.current.code.lines.slice(0, masterLength));
    }

    async function paintSchema() {
      drawn = await s.action({ draw: s.show({ source: erSource('rfc') }, { box: FULL }) });
      canvas.state.schema = { relations: schema('rfc') };
      s.diagramView(drawn, (_st, shown) => shown);
      // Trace the membership question first. The rule and exceptions matter in the server check.
      await s.action({ shown: { dim: ['entity:CALENDAR_OBJECT', 'entity:MASTER', 'entity:OVERRIDE'] } });
      s.opening('entity:MASTER');
    }

    async function paintCopy() {
        canvas.state.copy = copyState;
        const entities = [
          ['MASTER', n.masters, 'master'], ['OVERRIDE', n.overrides, 'override'],
          ['RRULE', n.rrules, 'RRULE'], ['EXDATE', n.exdates, 'EXDATE'],
        ] as const;
        await s.action({ shown: {
          dim: ['entity:CALENDAR_OBJECT', ...entities.flatMap(([id, k]) => k ? ['entity:' + id] : [])],
          notes: entities.map(([id, k, word]) => ({
            id: 'entity:' + id, text: k ? counted(k, word) : `no ${word}`, side: 'above' as const,
          })),
        } });
        s.opening('entity:MASTER');
    }

    async function paintServer() {
      const refused = Object.fromEntries(
        (['two masters', 'two RRULEs', 'override only'] as const).map((k) => [
          k,
          validate(SERVER_CASES[k]).map((r) => r.message),
        ]),
      );
      // The edit, replayed on the schema: the RRULE relationship is removed and added back as zero or one.
      const relations = schema('sabre');
      const rule = relations.find(r => r.to === 'RRULE')!;
      const ops = [
        // erSource puts the RRULE relationship last.
        { kind: 'remove_relation', index: field(canvas.state, 'schema').relations.length - 1 },
        { kind: 'add_relation', from: rule.from, to: rule.to, leftCard: rule.left, rightCard: rule.right, label: rule.label },
      ] as const;
      // The notes and dimming go first, since the live schema the morph moves shows neither; it takes the edit, then its view shows it again.
      await s.action({ shown: {} });
      await s.liveDiagram(drawn, () => drawn.morph({ source: erSource('sabre') }, { ops }));
      await s.action({ shown: {
        notes: [
          { id: 'entity:MASTER', text: 'a second one: 415', side: 'above' as const },
          { id: 'entity:RRULE', text: 'a second one: 415', side: 'above' as const },
        ],
      } });
      s.opening('entity:RRULE');
      canvas.state.server = { relations, refused };
    }
  },
});
