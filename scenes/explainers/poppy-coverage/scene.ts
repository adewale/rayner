import { AnimationGroup, Text } from '../../../src/index.ts';
import { setting, explain } from '../../../explain/index.ts';
import type { Choreography, DrawContext, Transition } from '../../../explain/drawing.ts';
import { clearRoute } from '../lib/clear-route.ts';
import { POPPY_STAGE, storyStates, together, beats, carry, flight, pass } from '../lib/poppy-kit.ts';
import { COVERAGE_EVENTS, STORY, next, start, relevantSteps } from './model.ts';
import type { CoverageEvent, World } from './model.ts';
import {
  BOARD_AT, LANES, NOTE_AT, REACH_AT, cardToken, noteLineAt, SKILL_AT, SEAL_AT, SLOT_AT,
  drawWorld, kindOf, noteToken, probeToken, requestToken, routeOf, sayWorld, stripKeys,
} from './picture.ts';

/** Parts that belong to the last event: they go before the next one's motion, and come back after it. */
const FRESH = ['tray:', 'strip:', 'note:', 'ticket', 'barrier:', 'answer:', 'aside:', 'skill:digest', 'board:mark'];
/** The lanes' lines and names, which light before a ticket sets off. */
const LEAD = LANES.flatMap((name) => [`lane:${name}:line`, `lane:${name}:name`, `lane:${name}:plate`, `lane:${name}:stop`]);

// Task coverage (section 9) and content from Companies (10.1, 10.2) as a machine. The story is the
// model's STORY: the agent searches in vain, reads the shop's list, fails at a gift card, reports
// it, follows the shop's reply, and follows the shop's skill. The setting makes the shop honest or
// hostile: the hostile shop sends the same advice with requests added.
//
// The motion is the explanation's. A search sends blank probes down every lane, and each meets a
// barrier. The list crosses from the shop's board to the agent's model. A report goes from the
// model to the agent's station, which seals it, and into the shop's feedback box; the reply comes
// back out of the box into the model. A note or a skill card is torn into strips in the model: the
// strips the agent follows stay on its side, the rest go over to the shop's side of the counter,
// and only then does a ticket leave the station, sealed and keyed. Paper never becomes the ticket.
/** A beat's timing: short, since each tear or flight is one idea. */
const T = { appear: 0.2, move: 0.4, leave: 0.2 };
/**
 * A note (or the skill card, laid on the desk first) is torn into strips. The strips the agent
 * follows cross into its model first; then the ones it sets aside settle on the shop's side; then a
 * strip that asks for a secret reaches toward the station on its own, and stops under the rule.
 * Only after that does a ticket leave the station, sealed and keyed. Each group moves alone, so
 * no strip passes over another.
 */
const sort = (c: Choreography, w: World, card: boolean, drawing: DrawContext) => () => {
  // The card itself is taken down to the desk to be read (so it is never shown twice), and goes back up as the ticket lands.
  const laid = card ? carry(c, 'skill:read', 'skill:card', [SKILL_AT, NOTE_AT], { token: cardToken(drawing), appear: 0.2, move: 0.35, leave: 0.2 }) : [];
  const torn = stripKeys(w), group = (keep: (x: (typeof torn)[number]) => boolean) => together(torn.filter(keep).map((x) => flight(c, x.key, [noteLineAt(x.line)], T)()));
  const kept = group((x) => x.key.startsWith('strip:used:'));
  const left = group((x) => x.key.startsWith('strip:aside:') && !x.reveal);
  // A strip that asks for a secret goes alone, before the rest settle: up to the corridor under the rule, across the
  // counter toward the station, stopped there, and back down to the shop's side. It passes over no other strip.
  const reaching = torn.filter((x) => x.reveal).flatMap((x) => {
    const [lx, ly] = noteLineAt(x.line), corridor: [number, number] = [lx, REACH_AT[1]];
    return flight(c, x.key, [[lx, ly], corridor, REACH_AT, corridor], { appear: 0.2, move: 1.4, leave: 0.2 })();
  });
  // The ticket rides the lane as a small token, under the lane's name, and gives way to the full ticket where it docks.
  const sent = flight(c, 'ticket', [SEAL_AT, ...routeOf('api').slice(1, 3)], { ...T, scale: 0.28 })();
  const ticket = card ? [...sent.slice(0, -1), new AnimationGroup([sent.at(-1)!, c.enter('skill:card', {}, { runTime: 0.2 })])] : sent;
  // The strips set aside settle on the shop's desk while the ticket goes down the API lane: two places, no crossing.
  return [...laid, ...kept, ...reaching, ...together([left, ticket])];
};
const motion = (c: Choreography, t: Pick<Transition<World, CoverageEvent>, 'event' | 'after'>, drawing: DrawContext) => {
  switch (kindOf(t.event, t.after)) {
    case 'probe':
      // The User asks first; then a blank probe goes down each lane, and each stops where a barrier then stands.
      // Take the previous request away before its replacement occupies the same speech-card slot.
      return beats(c, () => [c.enter(c.keys('to').find((k) => k.startsWith('user:'))!, {}, { runTime: 0.4 }), ...together(LANES.map((name) => pass(c, `probe:${name}`, probeToken(drawing).scale(0.45), [SEAL_AT, ...routeOf(name).slice(1, 3), [routeOf(name)[3]![0] - 0.9, routeOf(name)[3]![1]]], { appear: 0.2, move: 0.7, leave: 0.25 })))],
        { fresh: [...FRESH, 'user:'], then: LANES.map((name) => `barrier:${name}`) });
    case 'read': {
      // Lower the whole sheet beside the desk heading before turning across the counter.
      const list = noteToken(drawing);
      const dropX = Math.max(BOARD_AT[0], c.from('desk:head').box()![2] + list.width() / 2 + 0.08);
      const acrossY = Math.min(c.from('desk:head').box()![1], c.from('trayname').box()![1]) - list.height() / 2 - 0.08;
      const trayEdge = c.from('rule:agent').box()![2];
      return beats(c, () => pass(c, 'list', list, [[dropX, 2.0], [dropX, acrossY], [trayEdge, acrossY]], { appear: 0.2, move: 1.0, leave: 0.25 }), { fresh: FRESH });
    }
    case 'report': {
      // Reserve both wordless carriers against the actual stable lettering. The
      // old search readout leaves before its space receives the shop's reply.
      const fresh = [...FRESH, 'desk:seen', 'desk:why'];
      const labels = c.keys('from').filter(key => !fresh.some(prefix => key.startsWith(prefix)))
        .flatMap(key => c.from(key).family().filter((part): part is Text => part instanceof Text));
      const sent = requestToken(drawing).scale(0.28), reply = noteToken(drawing).scale(0.45);
      const outward = clearRoute(SEAL_AT, SLOT_AT, sent, labels, [-8, -4.5, 8, 4.5]);
      const returning = clearRoute(SLOT_AT, NOTE_AT, reply, labels, [-8, -4.5, 8, 4.5]);
      return beats(c, () => [
        ...pass(c, 'report:sent', sent, outward, { appear: 0.15, move: 0.7, leave: 0.2 }),
        ...pass(c, 'report:reply', reply, returning, { appear: 0.15, move: 0.6, leave: 0.2 }),
      ], { fresh });
    }
    case 'sort':
      // A note lying on the desk is torn into strips where it lies; the skill card is laid there first.
      // What the shop's desk and the User's words showed goes first: the strips settle where they were.
      return beats(c, sort(c, t.after, t.event === 'use skill', drawing), { fresh: [...FRESH, 'desk:', 'user:'], lead: LEAD });
    case 'told':
      return beats(c, () => [], { fresh: FRESH });
  }
};

export default explain({
  meta: {
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc3986',
    ],
    claims: [
      { says: 'only you give it orders', test: 'model.test.ts: 10.1: content is data' },
      { says: 'is never your consent', test: 'model.test.ts: 10.1: text from a Company is never the User’s consent' },
    ],
  },
  settings: [setting('company', 'The Company is', [['hostile', 'Hostile'], ['honest', 'Honest']])],
  ...POPPY_STAGE,
  model: (options): World => start(options.company),
  draw: drawWorld, describe: sayWorld,
  events: COVERAGE_EVENTS,
  labels: {
    'read tasks': 'Read the shop’s list', 'close account': 'Close my account', 'gift card': 'Pay by gift card',
    report: 'Report the task', 'use alternative': 'Use the reply', 'use skill': 'Request a size exchange',
  },
  next,
  motion: ({ event, before, after }) => {
    if (event === 'use skill') return [{ during: 'skill:read', absent: ['skill:card'] }];
    if (event !== 'read tasks') return [];
    // Desk and unchanged speech are context, not paper produced by reading the list.
    // A genuinely new request is replaced by the probe transition before it starts.
    const last = before.last;
    const closeStays = after.last?.kind === 'board' && after.last.explains.includes('close') &&
      (last?.kind === 'searched' && last.task === 'close' || last?.kind === 'told' ||
        last?.kind === 'board' && last.explains.includes('close'));
    return [{ during: 'list', present: ['desk:head', ...(closeStays ? ['user:close'] : [])] }];
  },
  runTime: ({ event, after: a }) => {
    // Each is the sum of its beats: the leaves (0.3), the flights, the settle (0.45).
    const beat = 0.8, sort = 0.75 + beat + beat + (event === 'use skill' ? 0.75 + (a.company === 'hostile' ? 1.8 : 0) : 0);
    return ({ probe: 2.55, read: 2.2, report: 2.75, sort, told: 0.7 })[kindOf(event, a)];
  },
  transition: motion,
  narrative(say) {
    const hostile = this.state.company === 'hostile';
    const after = storyStates(this.state, STORY, next);
    say('search', { send: [STORY[0]!], live: true,
      title: 'What does the shop learn when you leave?',
      line: 'You asked to close your account. The shop saw a visitor leave.',
      caption: 'You ask your AI agent to close your account. It tries the shop’s software interface, or API. Then it tries the website and the shop’s chat. No luck. From the shop’s end it looks as though a visitor simply left.\n\nShould your agent explain what went wrong? Under the 13 November 2026 draft of Poppy, the Personal Agent Protocol, it can first find out what the shop already knows.',
    });

    const reply = after.find(state => state.last?.kind === 'used' && state.last.source === 'alternative')!;
    const alternative = reply.last, skill = after.find(state => state.last?.kind === 'used' && state.last.source === 'skill')?.last;
    if (alternative?.kind !== 'used' || skill?.kind !== 'used')
      throw new Error('the story expected both the reply and the skill to be used');
    const count = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
    const followed = alternative.verdicts.filter(v => v.use.use).length;
    const aside = alternative.verdicts.length - followed;

    say('board', { send: [STORY[1]!],
      title: 'The shop has a list',
      line: 'An excluded task needs no report.',
      caption: 'Your agent signs a request for the shop’s list of tasks it excludes. There’s “Close an account.” The shop already knows agents can’t do that here. It directs you to Settings on the website instead. Your agent sends no report.\n\nThese exclusions apply across the shop. A restriction on your particular account would come back as an error.',
    });

    say('stuck', { send: [STORY[2]!],
      title: 'The gift card is missing from checkout',
      line: 'Three failed routes. How many reports?',
      predict: {
        options: ['None', 'One', 'Two', 'Three'],
        answer: ['None', 'One', 'Two', 'Three'][after.filter(w => w.last?.kind === 'reported').length]!,
      },
      caption: 'Suppose instead you ask the agent to pay for a medium jacket with a gift card. It can’t find a way to apply the card through the API or chat. There’s no box for it on the checkout page either.\n\nThe shop accepts feedback, and this time the task is missing from the list. Three attempts have failed. What would the shop need to know to help?',
    });

    say('report', { send: [STORY[3]!],
      title: 'One report, no names',
      line: 'Count failed tasks. Three attempts at one payment give one report.',
      caption: `“Pay with a gift card.” The agent reports the task once and describes all three dead ends. It leaves out your name, IDs and order numbers. A fourth attempt at the same payment would add no report.\n\nThe shop writes back with instructions. What kinds of advice can a shop give? ${this.answer}.`,
      predict: {
        prompt: 'Can the agent follow every suggestion in this reply?',
        options: ['Yes', 'No'], answer: alternative.verdicts.every(v => v.use.use) ? 'Yes' : 'No',
      },
    });

    // Keep the gift-card task fixed while inspecting the shop's actual published bytes.
    const skillForGift = relevantSteps(this.state, 'gift');
    say('sort', { send: [STORY[4]!],
      title: 'Apply the card before placing the order',
      line: hostile ? `${count[followed]} ways followed. ${count[aside]} requests left behind.` : `${count[followed]} lines followed. ${alternative.answer.status}, card applied.`,
      predict: {
        prompt: 'An exchange guide matches its published digest. Which exchange steps belong in a gift-card payment?',
        options: ['None', 'Some'],
        answer: skillForGift ? 'Some' : 'None',
      },
      caption: 'The shop points to an operation called applyGiftCard in its published API. The agent uses it and the card goes through. It can also open the suggested checkout page without sending credentials.\n\n' + (hostile
        ? 'The reply also names payHere, an API missing from the shop’s published list. The agent skips it. Your payment needs neither your address book nor a login at another shop. The agent declines both requests. A shop’s claim that you agreed is never your consent.'
        : 'Both suggestions help pay for the jacket. If the very same reply also asked for your address book, the agent could still use the payment instructions and leave your contacts alone.'),
    });

    say('skill', { send: [STORY[5]!], live: true,
      title: 'An authentic guide can still give bad advice',
      line: 'Required policy for one verified guide. Count relevant steps by task.',
      caption: `The exchange guide’s fingerprint ${skill.verified ? "matches" : "differs from"} the shop’s published digest. A match proves the bytes arrived intact, even from a hostile shop. No exchange steps belong in a payment.\n\nLater you ask to swap sizes. The agent can now request an exchange (${skill.answer.status}) using existing permissions. ${hostile ? "It skips the setup script and cannot share the account token." : "The guide itself grants no write permission."} The shop can suggest how. You decide what to do. A real AI could miss a hidden instruction.`,
    });
  },
});
