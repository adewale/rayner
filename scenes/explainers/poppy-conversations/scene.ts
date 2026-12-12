import { AnimationGroup, Scene, Succession, Text } from '../../../src/index.ts';
import type { Animation } from '../../../src/index.ts';
import { answerOf, stage, Machine, view } from '../../../explain/index.ts';
import type { Choreography, ExplainerMeta, Transition } from '../../../explain/index.ts';
import { storyStates, beats, flight } from '../lib/poppy-kit.ts';
import type { Mobject, Vec } from '../../../src/index.ts';
import { STORY, TABLE_EVENTS, activeOf, bound, next, openDirectOf, start } from './model.ts';
import type { TableEvent, World } from './model.ts';
import { BACK_OFFICE_X, PALETTE, drawWorld, sayWorld, seatsOf, speakerAt } from './picture.ts';
import type { Shown } from './picture.ts';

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
// last step is live. The story is the model's STORY, replayed step by step.
//
// The motion says where things come from: a turn of speech grows out of the mark of whoever wrote
// it and comes to rest on the table; a person who joins walks in from the Company's back office, off
// the right edge; the invitation crosses the table from the Company's end to your agent, not to you;
// and when the Direct Conversation opens, you move from the big table to the small one, and back
// when it closes. Words that change are replaced, never morphed.
export default class Conversations extends Scene {
  static meta = {
    sources: ['https://personalagentprotocol.org/docs/1.0/spec'],
    claims: [
      { says: 'Every message says whether a person or an AI wrote it', test: 'model.test.ts: 8.8 and 8.7: every turn at the table is marked by who wrote it' },
      { says: 'only your own agent can bring you in', test: 'model.test.ts: 8.10: the Company can only ask for the User' },
      { says: 'only your own words count as yours', test: 'model.test.ts: 8.8: author.type is human only for the User’s own words' },
      { says: 'Had nobody been free', test: 'model.test.ts: 8.9: asking for a person makes handoff pending' },
      { says: 'It can only add a user_requested event', test: 'model.test.ts: 8.10: the Company can only ask for the User' },
      { says: 'Only your agent can open it', test: 'model.test.ts: 8.10: the Company can only ask for the User' },
    ],
  } satisfies ExplainerMeta;
  override state: World = start();
  override shown: Shown = {};

  override async construct() {
    const after = storyStates(this.state, STORY, next);

    const s = stage(this, { palette: { ...PALETTE }, heading: false });
    const world = view(this, (w, sh, drawing) => drawWorld(w, drawing, sh), { drawing: s.drawing, place: false });

    /**
     * What a turn brings with it: the turn, and changed values under "On the table" that say who
     * wrote it, which wait for it to land. Unchanged values, the heading, rules and labels stay,
     * rather than blink out and back for a second at every message.
     */
    const SAID = ['turn'];
    // These are context, not new information brought by a message. Name each subject so a
    // missing rule or row label cannot be excused by the heading still being visible.
    const WRITTEN_CONTEXT = ['written:title:0', 'written:rule', 'written:author.type:label', 'written:author.type:rule', 'written:role:label', 'written:role:rule'];
    /** A turn of speech grows out of its writer's mark and comes to rest on the table. */
    const spoken = (t: Transition<World, TableEvent>) => {
      const c = t.choreograph(world), seat = speakerAt(t.after);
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
    };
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
    const machine = new Machine<World, TableEvent>(this, {
      start: start(),
      events: TABLE_EVENTS,
      labels: {
        ask: 'Agent writes', you: 'You write', read: 'Read replies', person: 'Ask for a person',
        joins: 'A person joins', invite: 'Company asks for you', direct: 'Open Direct Conversation', close: 'Close',
      },
      next,
      bound,
      views: [world],
      motion: ({event, before, after}) => {
        if (['ask', 'you', 'read'].includes(event) && after.said?.at === activeOf(after) && !sameTurn(before, after))
          return [{view: world, during: 'turn:flight', present: WRITTEN_CONTEXT}];
        if (event === 'joins') return [{view: world, during: openDirectOf(before)?.handoff === 'pending' ? 'specialist:mark:flight' : 'person:mark:flight', present: WRITTEN_CONTEXT}];
        return [];
      },
      runTime: ({event}) => event === 'joins' ? 2 : event === 'invite' ? 1.75 : 1.8,
      transition: {
        ask: spoken,
        you: spoken,
        read: spoken,
        // The person comes from the Company's back office, off the right edge, to the seat where they will sit.
        joins: (t) => {
          const c = t.choreograph(world), key = c.has('specialist:mark', 'to') && !c.has('specialist:mark', 'from') ? 'specialist:mark' : 'person:mark';
          const seats = seatsOf(t.after), seatAt = key === 'person:mark' ? seats.person : seats.directCompany;
          // Under the ledger, along the stage's foot, then up to the seat.
          return beats(c, arrives(c, key, [BACK_OFFICE_X, -3.95], [seatAt[0] + 1.5, -3.95]), { fresh: ['turn'] });
        },
        // The invitation crosses the table from the Company's end, under the turn on the table, and stops in front of your agent.
        invite: (t) => {
          const c = t.choreograph(world);
          const from = seatsOf(t.after).company;
          return beats(c, arrives(c, 'invite', from, [from[0] - 1.2, c.to('invite').center()[1]!]), { fresh: [] });
        },
        person: (t) => beats(t.choreograph(world), () => [], { fresh: [] }),
        // The first table steps back and the small one is set below it; you and your agent move to it.
        direct: (t) => reflow(t.choreograph(world)),
        // The small table is cleared away; you and your agent come back to the first, which wakes.
        close: (t) => reflow(t.choreograph(world)),
      },
    });

    await this.step('open', {
      title: 'Two agents are talking about your jacket',
      line: 'Who actually wrote the reply?',
      caption: 'Your agent asks the shop to exchange the jacket on order 1042. The shop returns 201 and Conversation ID cnv_8f3Kd2. It has accepted the message. The reply will arrive separately. Look for two clues in the next event. Which side sent it? Was the writer human?',
    });
    await s.enter(world, { describe: () => sayWorld(this.state, this.shown) });
    await this.play(machine.sendSequence(STORY.slice(0, 1)));

    await this.step('read', {
      title: 'Replies are read, not returned',
      line: 'The first reply comes from the shop’s AI.',
      caption: `Your agent reads events from its last cursor until working is false. Check the role and author.type on each turn. ${answerOf(this)}. Ask for a person here, or follow the handoff.`,
    });
    await this.play(machine.sendSequence(STORY.slice(1, 2)));
    machine.offer();

    await this.step('person', {
      title: 'Alex takes over at the shop',
      line: 'The shop stays on the same side. The writer changes.',
      caption: 'While handoff is pending the shop’s AI can still reply. Had nobody been free, it would explain why. When Alex joins, responder changes to human. Now Alex wants to speak directly to you.',
      predict: {
        prompt: 'Will that invitation alone open a Direct Conversation?',
        options: ['Yes', 'No'], answer: openDirectOf(after[STORY.indexOf('invite') + 1]!) ? 'Yes' : 'No',
      },
    });
    await this.play(machine.sendSequence(STORY.slice(2, 5)));

    await this.step('invite', {
      title: 'Alex can ask. You can decline.',
      line: 'The invitation lands with your agent.',
      caption: 'The shop cannot seat you at the table. It can only add a user_requested event with a reason. The four conversation fields stay unchanged. Your agent asks whether you want to talk and can decline on your behalf.',
    });
    await this.play(machine.sendSequence(STORY.slice(5, 6)));

    await this.step('direct', {
      title: 'You agree to a second conversation',
      line: 'Only your agent can open it.',
      caption: 'The smaller table is a Direct Conversation linked to the first. You speak for yourself and your agent can observe. The shop keeps the earlier history. A new message at the first table now gets 409 direct_conversation_open.',
    });
    await this.play(machine.sendSequence(STORY.slice(6, 9)));

    await this.step('words', {
      title: '“Medium, please.” Who wrote that?',
      line: 'You and your agent can send identical text.',
      caption: 'You typed those words, so the message carries the human mark. A summary written by your agent carries the agent mark, even if it says exactly the same thing. In this protocol only your own words count as yours. An unknown author type is treated as AI.',
    });
    await this.play(machine.sendSequence(STORY.slice(9, 11)));

    await this.step('owner', {
      title: 'Who may continue this conversation',
      line: 'A mismatch looks like no conversation at all.',
      caption:
        'Suppose the Company Agent had needed your account. It adds an authorization event; your agent signs you in and carries on in the same conversation with an access token. From then on the conversation belongs to agent.example, User ID usr_Q7c1vK and account A, whatever Session asks. Signed out, the agent gets a challenge to sign in again. Another User ID, or account B, gets 404, as if it did not exist.',
    });
    this.shown = { owner: true };
    await this.play(world.sync({ runTime: 0.8, match: { by: 'key', text: 'whole' } }));

    await this.step('close', {
      title: 'The original conversation resumes',
      line: 'A closed chat can still have an exchange in progress.',
      caption: 'Your agent waits for the reply before closing the small table, since a close can drop an unprocessed message. Closing the chat leaves the exchange intact. Return to “Replies are read, not returned” and try declining the invitation. Who speaks next?',
    });
    this.shown = {};
    await this.play(world.sync({ runTime: 0.6, match: { by: 'key', text: 'whole' } }));
    await this.play(machine.sendSequence(STORY.slice(11, 12)));
    machine.offer();
  }
}
