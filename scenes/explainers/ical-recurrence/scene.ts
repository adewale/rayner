import { Scene, Group, Text, diffLines } from '../../../src/index.ts';
import type { Box, MatchKey, Mobject } from '../../../src/index.ts';
import { stage, setting, settingsOf, answerOf } from '../../../explain/index.ts';
import { card, code } from '../../../explain/drawing.ts';
import type { DrawContext, DiagramPicture, ExplainerMeta } from '../../../explain/index.ts';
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
 * A card's parts paired by what they say and where, so a sync keeps an unchanged row still and crossfades a changed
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

export default class IcalRecurrenceExplainer extends Scene {
  override state: IcalState = {};
  override shown: DiagramPicture = {};

  static meta = {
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
  } satisfies ExplainerMeta;
  static settings = [
    setting('change', 'Alice’s change', [['none', 'No other change'], ['move', 'Move the second meeting'], ['skip', 'Skip Bob’s meeting']], 'skip'),
    setting('copy', 'Whose copy', [['organiser', 'Alice’s, the organiser'], ['guest', 'Bob’s, a guest at one meeting']], 'guest'),
  ];

  override async construct() {
    const answer = answerOf(this);
    const { change, copy } = settingsOf(this, IcalRecurrenceExplainer);
    const s = stage(this, { style: STYLE, headingSize: 0.6 });
    const delivery = guestCopy(change);
    const alice = calendarObject(organiserCopy(change)), bob = calendarObject(delivery.copy);
    const sent = delivery.messages.map(m => m.method);

    // ------------------------------------------------------------------ series
    await this.step('series', {
      title: 'A weekly stand-up is stored as one VEVENT',
      line: 'DTSTART is the first meeting; RRULE with COUNT=6 makes six.',
      // RFC 5545 §3.3.10, lines 2272–2274: COUNT; DTSTART counts as the first occurrence.
      caption: `Alice has six weekly meetings. She plans to invite Bob to just one. How much of her calendar will he get? Start with Alice’s copy. One VEVENT stores the series. DTSTART gives the first meeting, ${long(DTSTART)} 2026 at 09:00 UTC. RRULE repeats it weekly. COUNT=6 includes that first meeting.`,
    });
    await s.clear();
    this.state.series = calendarObject(SERIES);
    // Keep the title in view at the code’s reading size when the master is highlighted.
    const [left, bottom, right, top] = CODE, titleHeight = 1.5 * CODE_SIZE;
    const heading = new Text('Alice’s stored object, some lines left out', { fontSize: CODE_SIZE, color: s.look.soft })
      .moveTo([(left + right) / 2, top - titleHeight / 2]);
    await s.enter(heading, { runTime: 0.3, describe: heading.text });
    // Only the latest edit contributes added lines.
    const codeView = await s.code(st => {
      const history = [field(st, 'series'), st.invite, st.change].filter(v => v !== undefined);
      const versions = history.map(v => lines(v.components));
      const current = versions.at(-1)!;
      const previous = versions.at(-2) ?? current;
      const added = diffLines(previous, current).flatMap(h => Array.from({ length: h.newLines }, (_, k) => h.newStart - 1 + k));
      return {
        at: [left, bottom, right, top - titleHeight], align: 'top',
        width: 6, size: CODE_SIZE, fitHeight: true,
        lines: current,
        added,
        lit: st.change?.change === 'none' ? { lines: [0, versions[0]!.length - 1], as: 'the master' } : null,
        key: 'stored',
      };
    });
    const list = await s.card(st => {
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
    const updateCalendar = async (runTime: number) => {
      await codeView.sync();
      await list.sync({ runTime, match: sameWords, staged: false });
    };

    // ------------------------------------------------------------------ invite
    await this.step('invite', {
      title: 'Inviting Bob to one meeting stores a second VEVENT',
      line: `Same UID, and RECURRENCE-ID ${GUEST_MEETING} names the third meeting.`,
      // RFC 5545 §3.8.4.4, lines 6294–6306: UID names the set, RECURRENCE-ID one instance, by its original start.
      caption: `Alice invites Bob to the third meeting only. The app keeps the first VEVENT as it was and adds a second with the same UID, an override. Its RECURRENCE-ID, ${GUEST_MEETING}, is the start the rule gave that meeting, kept even if the meeting moves. Bob is sent this override and nothing else. His copy has one occurrence, not the master rule that generates Alice’s whole series.`,
    });
    this.state.invite = calendarObject(INVITED);
    await updateCalendar(0.45);

    // ------------------------------------------------------------------ change
    const guestMeeting = bob.meetings.find(m => m.slot === GUEST_MEETING);
    await this.step('change', {
      predict: {
        prompt: 'What will Bob find for week three on this server?',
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
          ? 'Predict: what does Bob’s calendar show now?'
          : change === 'move'
            ? 'RECURRENCE-ID keeps the rule’s start; DTSTART holds the new one.'
            : change === 'skip'
              ? 'COUNT=6 still counts the excluded start; the override is deleted.'
              : 'The override replaces the start that equals its RECURRENCE-ID.',
      caption:
        change === 'move'
          ? `Alice moves the second meeting to ${long(MOVED_TO)} at 14:00. The first VEVENT does not change, and its rule still gives ${long(MOVED_FROM)}. A third VEVENT, an override with RECURRENCE-ID ${MOVED_FROM}, that original start, carries the new DTSTART, and calendars show it in the Monday’s place.`
          : change === 'skip'
            ? // RFC 5545 §3.8.5.1, lines 6630–6634: the set is the rule's starts with the EXDATEs taken out.
              `Alice cancels the third meeting. Her app adds EXDATE:${GUEST_MEETING} to the first VEVENT and deletes the override that invited Bob. COUNT=6 still counts the excluded start, because RFC 5545 generates the rule’s starts first and then removes EXDATEs, so ${numberWord(alice.meetings.length)} meetings remain.`
            : 'Alice changes nothing else, so the object keeps two VEVENTs. A calendar takes all six starts from the rule, then puts the override in place of the start that equals its RECURRENCE-ID. Five meetings come from the first VEVENT and one from the second.',
    });
    this.state.change = { ...alice, change };
    await updateCalendar(change === 'none' ? 0.3 : 0.45);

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
      return {
        id: 'copies',
        title:
          change === 'skip'
            ? 'Alice’s rule loses a week to EXDATE; Bob has no rule, only that meeting'
            : change === 'move'
              ? 'Alice’s object gains an override for the move; Bob’s keeps its one meeting'
              : 'Alice’s object holds the rule; Bob’s holds one meeting and no rule',
        line: 'Each row is one calendar, over the six weeks of Alice’s rule.',
        caption:
          change === 'skip'
            ? `The same cancellation reaches two different objects. Alice’s holds the master, whose RRULE gives six weeks, so her app takes the third out with EXDATE:${GUEST_MEETING}, leaving ${numberWord(alice.meetings.length)} meetings. Bob’s holds the override for ${day(GUEST_MEETING)} and no master. His other five weeks are empty because nothing in his copy generates them, and the iTIP ${sent.at(-1)} marks the one VEVENT he has STATUS:CANCELLED.`
            : change === 'move'
              ? `Alice’s object now holds the master and ${counted(na.overrides, 'override', { words: true })}: the one that invited Bob, and a new one that moves the second meeting to ${short(MOVED_TO)}. Bob’s holds the one override he attends and no master. The iTIP ${sent.at(-1)} the server sends him carries that override again, so his calendar shows the third week and nothing of the move.`
              : `Alice’s object holds the master, whose RRULE gives all six weeks, and the override that puts Bob in the third. Bob’s holds that override and no master, so his calendar shows the third week and no other.`,
        state,
        draw: copiesPicture,
        opening: ['copies-weeks'],
      };
    };
    if (copy === 'organiser') await s.steps([copiesStep()]);

    // ------------------------------------------------------------------ schema
    // A detail step: before Alice's copy, which counts its parts on the schema, or after Bob's.
    const schemaStep = async () => {
      await this.step('schema', {
        kind: 'detail',
        title: 'One UID: at most one master, any number of overrides',
        line: 'At a line’s end, a bar is one, a circle zero, a crow’s foot many.',
        // RFC 4791 §4.1, lines 479–487.
        caption:
          'The storage rules explain why Bob can keep one occurrence without Alice’s master rule. Marks at a line’s ends say how many: a bar is one, a circle zero, a crow’s foot many. RFC 4791 puts every VEVENT with one UID in one calendar object: the master, which it defines as the one without RECURRENCE-ID, and the overrides, which may be stored without it, as Bob’s is.',
      });
      await s.clear();
      const drawn = await s.show({ source: erSource('rfc') }, { box: FULL });
      this.state.schema = { relations: schema('rfc') };
      return { drawn, view: s.diagramView(drawn, (_st, shown) => shown) };
    };

    // ------------------------------------------------------------------ copy
    // The prediction's answer, and the end of the story: the copy the reader chose to inspect.
    const mine = copy === 'guest' ? bob : alice, n = mine.stored;
    const parts = `${n.masters ? `one master with ${counted(n.rrules, 'RRULE', { words: true })} and ${counted(n.exdates, 'EXDATE', { words: true })}` : 'no master'}, and ${counted(n.overrides, 'override', { words: true })}`;
    // `components`: the VEVENTs the copy holds, which Bob's stored object lists.
    const copyState = { copy, ...mine };
    const schemaView = copy === 'organiser' ? await schemaStep() : undefined;
    if (schemaView) {
      await this.step('copy', {
        title: `Alice’s copy: ${counted(n.vevents, 'VEVENT', { words: true })}, one UID`,
        line: `${n.masters ? 'One master' : 'No master'} and ${counted(n.overrides, 'override', { words: true })}; her calendar shows ${numberWord(copyState.meetings.length)} meetings.`,
        caption: `The server stores Alice’s object as her app saved it: ${parts}, ${n.vevents > 1 ? 'all ' : ''}with UID standup. The notes on the schema count each part, and parts her copy lacks are dimmed. Bob’s copy is different: ${answer}.`,
      });
      this.state.copy = copyState;
      const entities = [
        ['MASTER', n.masters, 'master'], ['OVERRIDE', n.overrides, 'override'],
        ['RRULE', n.rrules, 'RRULE'], ['EXDATE', n.exdates, 'EXDATE'],
      ] as const;
      this.shown = {
        dim: ['entity:CALENDAR_OBJECT', ...entities.flatMap(([id, k]) => k ? ['entity:' + id] : [])],
        notes: entities.map(([id, k, word]) => ({
          id: 'entity:' + id, text: k ? counted(k, word) : `no ${word}`, side: 'above',
        })),
      };
      await schemaView.view.sync();
    } else {
      /** Bob's stored object and the meetings his calendar shows, drawn from the step's state alone. */
      const bobsCopy = (st: { copy: typeof copyState }, s: DrawContext) =>
        new Group(
          code(s, lines(st.copy.components), {
            at: CODE,
            align: 'top',
            size: CODE_SIZE,
            title: 'Bob’s stored object, some lines left out',
          }),
          card(s, guestRows(st.copy.meetings), {
            at: LIST,
            align: 'top',
            width: LIST_WIDTH,
            size: LIST_SIZE,
            title: 'Meetings Bob’s calendar shows',
          }),
        );
      // A staged step: the stage is cleared and Bob's copy drawn from its VEVENTs and meetings.
      const copyStep = {
        id: 'copy',
        title:
          change === 'skip'
            ? 'Answer: Bob’s copy keeps the meeting, marked cancelled'
            : change === 'move'
              ? 'Answer: Alice’s move leaves Bob’s copy as it was'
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
            ? `${upperFirst(answer)}. Bob is now in no meeting, so the server, Baïkal running sabre/dav, sends him an iTIP CANCEL, which sets STATUS:CANCELLED on the one VEVENT he holds. Alice excluded the third meeting’s start from her rule; Bob had no rule to exclude it from, so his copy still contains ${long(GUEST_MEETING)}, marked cancelled.`
            : change === 'move'
              ? `${upperFirst(answer)}. Saving the move sends Bob an iTIP REQUEST, a scheduling message carrying a meeting’s details, but the server, Baïkal running sabre/dav, puts in it only the VEVENTs Bob attends: the third meeting’s override again. His copy still holds that one VEVENT, and the moved Tuesday meeting never appears in it.`
              : `${upperFirst(answer)}. The invitation reached Bob as an iTIP REQUEST, a scheduling message carrying a meeting’s details, holding only the VEVENTs he attends. The server stored it as it came: the third meeting’s override, with RECURRENCE-ID and no master, which RFC 4791 allows. His stored copy contains ${counted(copyState.meetings.length, 'meeting', { words: true })} and no rule to generate the others.`,
        state: { copy: copyState, messages: sent },
        draw: bobsCopy,
      };
      await s.steps([copyStep]);
    }
    // Bob's copy comes first, then the two copies side by side, then the schema as a detail; Alice's copy was drawn on it.
    if (copy === 'guest') await s.steps([copiesStep()]);
    const { drawn: er, view } = schemaView ?? await schemaStep();

    // ------------------------------------------------------------------ server
    const refused = Object.fromEntries(
      (['two masters', 'two RRULEs', 'override only'] as const).map((k) => [
        k,
        validate(SERVER_CASES[k]).map((r) => r.message),
      ]),
    );
    await this.step('server', {
      kind: 'detail',
      title: 'The server refuses a second master or a second RRULE',
      line: 'It answers 415, though RFC 5545 says just that RRULE SHOULD NOT repeat.',
      // sabre/dav Plugin.php:843–874; sabre/vobject VCalendar.php:448–455, Component.php:626–647.
      // RFC 5545 §3.8.5.3, lines 6808–6812: RRULE SHOULD NOT repeat; the set is then undefined.
      caption:
        'Baïkal, running sabre/dav, checks each object saved to it and answers 415 to two VEVENTs without RECURRENCE-ID or to two RRULEs in one VEVENT. RFC 5545 recommends against a repeated RRULE, saying it SHOULD NOT occur, but does not forbid it; sabre is stricter, so the RRULE line now allows at most one. Bob’s copy, with no master, is accepted.',
    });
    // The edit, replayed on the schema: the RRULE relationship is removed and added back as zero or one.
    const relations = schema('sabre');
    const rule = relations.find(r => r.to === 'RRULE')!;
    const ops = [
      // erSource puts the RRULE relationship last.
      { kind: 'remove_relation', index: field(this.state, 'schema').relations.length - 1 },
      { kind: 'add_relation', from: rule.from, to: rule.to, leftCard: rule.left, rightCard: rule.right, label: rule.label },
    ] as const;
    // The notes and dimming go first, since the live schema the morph moves shows neither; it takes the edit, then its view shows it again.
    if (schemaView) {
      this.shown = {};
      await view.sync();
    }
    await s.liveDiagram(er, () => er.morph({ source: erSource('sabre') }, { ops }));
    this.shown = {
      notes: [
        { id: 'entity:MASTER', text: 'a second one: 415', side: 'above' },
        { id: 'entity:RRULE', text: 'a second one: 415', side: 'above' },
      ],
    };
    await view.sync();
    this.state.server = { relations, refused };
  }
}
