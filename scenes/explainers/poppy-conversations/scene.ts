import { AnimationGroup, Succession, Text } from '../../../src/index.ts';
import type { Animation } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import type { Choreography } from '../../../explain/drawing.ts';
import { POPPY_STAGE, storyStates, beats, flight } from '../lib/poppy-kit.ts';
import type { Mobject, Vec } from '../../../src/index.ts';
import { STEPS, TABLE_EVENTS, LINES, activeOf, authorOf, roleOf, bound, next, openDirectOf, start } from './model.ts';
import type { World } from './model.ts';
import { BACK_OFFICE_X, drawWorld, sayWorld, seatsOf, speakerAt } from './picture.ts';
import type { Shown } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';

/** The resting bubble includes a tail towards its writer. Translating that complete footprint
 * towards the seat must stop before the tail or panel reaches the writer's actual mark. */
function clearLaunch(turn: Mobject, writer: Mobject, seat: Vec): Vec {
  const at = turn.center(), bubble = turn.box()!, mark = writer.box()!, dx = seat[0] - at[0], dy = seat[1] - at[1];
  const gap = 0.1, separation: number[] = [];
  if (dx < 0 && bubble[0] > mark[2] + gap) separation.push((bubble[0] - mark[2] - gap) / -dx);
  if (dx > 0 && bubble[2] < mark[0] - gap) separation.push((mark[0] - gap - bubble[2]) / dx);
  if (dy < 0 && bubble[1] > mark[3] + gap) separation.push((bubble[1] - mark[3] - gap) / -dy);
  if (dy > 0 && bubble[3] < mark[1] - gap) separation.push((mark[1] - gap - bubble[3]) / dy);
  // One separated axis suffices. Along this straight segment its gap only increases on landing.
  const fraction = Math.min(0.3, Math.max(0, ...separation));
  return [at[0] + fraction * dx, at[1] + fraction * dy];
}

/** Repeating the already displayed message changes no pictured turn. */
function sameTurn(before: World, after: World): boolean {
  return !!before.said && !!after.said && before.said.at === after.said.at && before.said.speaker === after.said.speaker && before.said.line === after.said.line;
}

// A conversation between your agent and a Company, as a table with four seats, driven as a machine:
// each message, read, request for a person, a person joining, the Company's invitation, the Direct
// Conversation and its close is an event of the model, the picture is a view of its state, and the
// last step is live. The story is the model's STEPS, replayed step by step.
//
// The motion says where things come from: a turn of speech grows out of the mark of whoever wrote
// it and comes to rest on the table; a person who joins walks in from the Company's back office, off
// the right edge; the invitation crosses the table from the Company's end to your agent, not to you;
// and when the Direct Conversation opens, you move from the big table to the small one, and back
// when it closes. Words that change are replaced, never morphed.
/**
 * What a turn brings with it: the turn, and changed values under "On the table" that say who
 * wrote it, which wait for it to land. Unchanged values, the heading, rules and labels stay,
 * rather than blink out and back for a second at every message.
 */
const SAID = ['turn'];
// These are context, not new information brought by a message. Name each subject so a
// missing rule or row label cannot be excused by the heading still being visible.
const WRITTEN_CONTEXT = ['written:title:0', 'written:rule', 'written:author.type:label', 'written:author.type:rule', 'written:role:label', 'written:role:rule'];
/** A part comes in from a point and stops where it rests. */
const arrives = (c: Choreography, key: string, ...via: Vec[]) => (c.has(key, 'to') ? flight(c, key, via, { appear: 0.2, move: 0.9, leave: 0.2 }) : () => []);

/**
 * Who travels when the Direct Conversation opens or closes, because the travel means something:
 * you and your agent go to the small table and come back; the first table steps back and its
 * seats with it. Everything else that only changes place for the composition is cross-faded.
 */
const TRAVELS = new Set(['agent:mark', 'you:mark', 'main:table', 'seat:agent', 'seat:you', 'seat:company', 'seat:person', 'company:mark', 'person:mark']);
// These captions identify their seat at either resting layout. They are replaced at those
// two places while the actual participant travels. Ledger context instead stays readable
// throughout its adjustment; its role does not depend on a shared distance threshold.
const RELOCATED_CAPTIONS = new Set(['agent:name', 'agent:kind', 'you:name', 'you:kind']);
/**
 * A change of layout in three beats: what goes, goes (with words that change and parts that
 * only move for the layout); then the travellers move to their new places; only then do the new
 * things come in, so nothing arrives where something is still moving.
 */
const reflow = (c: Choreography): Succession => {
  const out: Animation[] = [], back: Animation[] = [];
  const moved = (k: string) => {
    const a = c.from(k), b = c.to(k);
    if (a instanceof Text && b instanceof Text && a.text !== b.text) return true;
    const [ax, ay] = a.center(), [bx, by] = b.center();
    return !TRAVELS.has(k) && RELOCATED_CAPTIONS.has(k) && Math.hypot(ax - bx, ay - by) > 1e-6;
  };
  for (const k of c.keys('from')) if (!c.has(k, 'to') || moved(k) || k === 'turn') out.push(c.leave(k, { runTime: 0.25 }));
  for (const k of c.keys('to')) if (!c.has(k, 'from') || moved(k) || k === 'turn') back.push(c.enter(k, {}, { runTime: 0.4 }));
  return new Succession([...(out.length ? [new AnimationGroup(out)] : []), c.rest({ runTime: 0.7 }), ...(back.length ? [new AnimationGroup(back)] : [])]);
};

export default explain({
  meta: {
    sources: ['https://personalagentprotocol.org/docs/1.0/spec'],
    claims: [
      { says: 'Every message says whether a person or an AI wrote it', test: 'model.test.ts: 8.8 and 8.7: every turn at the table is marked by who wrote it' },
      { says: 'only your own agent can bring you in', test: 'model.test.ts: 8.10: the Company can only ask for the User' },
      { says: 'only your own words count as yours', test: 'model.test.ts: 8.8: author.type is human only for the User’s own words' },
      { says: 'Had nobody been free', test: 'model.test.ts: 8.9: asking for a person makes handoff pending' },
      ...checkedBy(
        'model.test.ts: 8.10: the Company can only ask for the User',
        'It can only add a user_requested event',
        'Only your agent can open it',
      ),
    ],
  },
  ...POPPY_STAGE,
  model: (): World => start(),
  shown: {} as Shown,
  draw: drawWorld, describe: sayWorld,
  events: TABLE_EVENTS,
  labels: {
    ask: 'Agent writes', you: 'You write', read: 'Read replies', person: 'Ask for a person',
    joins: 'A person joins', invite: 'Company asks for you', direct: 'Open Direct Conversation', close: 'Close',
  },
  next,
  bound,
  motion: ({event, before, after}) => {
    if (['ask', 'you', 'read'].includes(event) && after.said?.at === activeOf(after) && !sameTurn(before, after))
      return [{during: 'turn:flight', present: WRITTEN_CONTEXT}];
    if (event === 'joins') return [{during: openDirectOf(before)?.handoff === 'pending' ? 'specialist:mark:flight' : 'person:mark:flight', present: WRITTEN_CONTEXT}];
    return [];
  },
  runTime: ({event}) => event === 'joins' ? 2 : event === 'invite' ? 1.75 : 1.8,
  transition: (c, t) => {
    if (t.event === 'direct' || t.event === 'close') return reflow(c);
    if (t.event === 'person') return beats(c, () => [], { fresh: [] });
    // The person comes from the Company's back office, off the right edge, to the seat where they will sit.
    if (t.event === 'joins') {
      const key = c.has('specialist:mark', 'to') && !c.has('specialist:mark', 'from') ? 'specialist:mark' : 'person:mark';
      const seats = seatsOf(t.after), seatAt = key === 'person:mark' ? seats.person : seats.directCompany;
      // Under the ledger, along the stage's foot, then up to the seat.
      return beats(c, arrives(c, key, [BACK_OFFICE_X, -3.95], [seatAt[0] + 1.5, -3.95]), { fresh: ['turn'] });
    }
    // The invitation crosses the table from the Company's end, under the turn on the table, and stops in front of your agent.
    if (t.event === 'invite') {
      const from = seatsOf(t.after).company;
      return beats(c, arrives(c, 'invite', from, [from[0] - 1.2, c.to('invite').center()[1]!]), { fresh: [] });
    }
    // The remaining actions put a turn of speech on the table.
    const seat = speakerAt(t.after);
    // The model can accept a repeated send without changing the pictured message. Its
    // existing turn and ledger values remain: there is no new visible information to carry.
    if (sameTurn(t.before, t.after)) return beats(c, () => [], { fresh: [] });
    if (!seat || !c.has('turn', 'to')) return beats(c, () => [], { fresh: SAID });
    // Start inside the table, towards the writer. The protected subject is the seat's mark;
    // the historical seat-name claim was not reproduced on these speaking routes.
    const said = t.after.said!;
    const writerKey = said.speaker === 'company agent' ? (said.at === 'direct' ? 'direct:agent:mark' : 'company:mark')
      : said.speaker === 'person' ? (said.at === 'direct' ? 'specialist:mark' : 'person:mark') : `${said.speaker}:mark`;
    const from: Vec = clearLaunch(c.to('turn'), c.to(writerKey), seat);
    // The agent's answer takes up the Company's invitation: the envelope goes before the turn comes down over it.
    const answered = c.has('invite', 'from') && !c.has('invite', 'to') ? [c.leave('invite', { runTime: 0.2 }), c.leave('invite:type', { runTime: 0.2 })] : [];
    const fly = flight(c, 'turn', [from], { appear: 0.2, move: 0.5, leave: 0.2 });
    return beats(c, () => [...(answered.length ? [new AnimationGroup(answered)] : []), ...fly()], { fresh: SAID });
  },
  narrative(say) {
    const after = storyStates(this.state, STEPS.flat(), next);
    const changed = [
      ...(roleOf('agent') !== roleOf('you') ? ['role'] : []),
      ...(authorOf('agent') !== authorOf('you') ? ['author.type'] : []),
    ];
    say('open', { send: [STEPS[0]],
      title: `Who started the return?`,
      line: 'Compare two ways to open the same conversation.',
      caption: `“${LINES.cold}” That’s the first line in the shop’s chat history. Did you type it yourself, or did an AI ask on your behalf? The words could be identical. Either way, the shop would send back 201 to say it created the conversation.\n\nIn this exchange your agent wrote the opening line. The 13 November 2026 draft of Poppy, the Personal Agent Protocol, gives the shop a way to tell.`,
      predict: {
        prompt: 'Which field changes when the writer switches from your agent to you?',
        options: ['role', 'author.type', 'Both'],
        answer: changed.length === 2 ? 'Both' : changed[0]!,
      },
    });

    const offer = after.find(w => w.said?.line === 'offer')!.said!;
    const question = after.find(w => w.said?.line === 'size')!.said!;
    const confirmation = after.find(w => w.said?.line === 'confirm')!.said!;
    const shopChanged = [
      ...(roleOf('company agent') !== roleOf('person') ? ['role'] : []),
      ...(authorOf('company agent') !== authorOf('person') ? ['author.type'] : []),
    ];
    say('read', { send: [STEPS[1]], live: true,
      title: 'Same side, different writer',
      line: `The offer has role ${roleOf(offer.speaker)} and author.type ${authorOf(offer.speaker)}.`,
      predict: {
        prompt: 'A person at the shop takes over from its AI. Which field changes?',
        options: ['role', 'author.type', 'Both'],
        answer: shopChanged.length === 2 ? 'Both' : shopChanged[0]!,
      },
      caption: `The first message has role ${roleOf("you")}. That means it came from your side. If you had typed it yourself, author.type would say ${authorOf("you")}. Here it says ${authorOf("agent")}.\n\nThe shop replies “${LINES[offer.line]}” Both writers are AIs, so both messages have author.type agent. This time the role is company. Role names the side. The author type names the kind of writer.`,
    });

    say('person', { send: STEPS[2],
      title: 'Alex takes over at the shop',
      line: `“${LINES[question.line]}” has role ${roleOf(question.speaker)} and author.type ${authorOf(question.speaker)}.`,
      caption: `Faced with a $70 upgrade, your agent asks for a person. While the shop looks for someone, the conversation’s handoff field reads pending and its AI can still reply. Had nobody been free, it would have explained why.\n\nAlex joins. Handoff goes back to none and responder changes to human. “${LINES[question.line]}” The message still has role company. Alex would like you to answer in person.`,
      predict: {
        prompt: 'Will that invitation alone open a Direct Conversation?',
        options: ['Yes', 'No'], answer: openDirectOf(after.find(w => w.invited)!) ? 'Yes' : 'No',
      },
    });

    say('invite', { send: [STEPS[3]],
      title: 'Alex can ask. You can decline.',
      line: 'The invitation lands with your agent.',
      caption: 'Can the shop put you straight through to Alex? It can only add a user_requested event with Alex’s reason for wanting to speak to you. You’re still out of the chat. Your agent can carry on without you, or ask if you want to join.',
    });

    say('direct', { send: STEPS[4],
      title: 'You agree to a second conversation',
      line: 'Only your agent can open it.',
      caption: `You say yes. Your agent opens a Direct Conversation linked to the original. A specialist joins and asks you the question Alex asked your agent. Your agent can follow along. The original conversation waits. A message sent there now gets 409 direct_conversation_open.\n\n${this.answer}.`,
    });

    say('words', { send: [STEPS[5][0]],
      title: '“Medium, please.”',
      line: 'Which field distinguishes you from your agent?',
      caption: 'You type the answer yourself. Your agent forwards it unchanged, with role user and author.type human. In Poppy only your own words count as yours. A translation or summary by the agent would carry the agent mark.\n\nThe opening line was your agent’s, marked agent. This one is yours, marked human. Both have role user. Identical words could carry either mark, so each message needs its own record of who wrote it.',
    });

    // What follows tours the rest of section 8: details, off the reading path.
    say('confirmation', { send: [STEPS[5][1]],
      title: 'Two humans, one on each side',
      kind: 'detail',
      line: `The specialist replies “${LINES[confirmation.line]}” Whose role is company?`,
      caption: `“${LINES[confirmation.line]}” The specialist wrote that confirmation. Both your message and the reply carry the human mark. The change from role user to role company tells us who asked for the medium and who confirmed it. An unfamiliar author type gives the reader no such assurance of a human writer. Poppy treats it as AI.`,
    });

    say('owner', {
      title: 'Could someone else pick up the chat?',
      kind: 'detail',
      line: 'A mismatch looks like no conversation at all.',
      caption:
        'Suppose the shop had needed your account. It could request authorization in the same conversation. Once your agent presents a token for account A, the chat belongs to that agent (agent.example), your User ID (usr_Q7c1vK) and account A.\n\nYour agent can return on a new visit, called a Session. If signed out, it gets a request to sign in again. A different User ID or account B gets 404, as though the chat didn’t exist.',
      shown: { owner: true },
    });

    say('close', { send: [STEPS[6]], live: true,
      title: 'The original conversation resumes',
      kind: 'detail',
      line: 'A closed chat can still have an exchange in progress.',
      caption: 'Closing too soon could drop a message before the shop handles it. Your agent waits for the reply to finish, then closes the Direct Conversation. The original chat resumes. The exchange can still be in progress.',
      shown: {},
    });
  },
});
