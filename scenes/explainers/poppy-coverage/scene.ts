import { AnimationGroup, Scene, Text } from '../../../src/index.ts';
import { answerOf, setting, settingsOf, stage, Machine } from '../../../explain/index.ts';
import type { Choreography, ExplainerMeta, Transition } from '../../../explain/index.ts';
import { clearRoute } from '../lib/clear-route.ts';
import { POPPY_STAGE, storyPlayer, together, beats, carry, flight, pass } from '../lib/poppy-kit.ts';
import { COVERAGE_EVENTS, STORY, next, start, asksOf, weigh, TASKS, POPPY_JSON_WITH_TASKS } from './model.ts';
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
export default class Coverage extends Scene {
  static meta = {
    sources: [
      'https://personalagentprotocol.org/docs/1.0/spec',
      'https://www.rfc-editor.org/rfc/rfc3986',
    ],
    claims: [
      { says: 'only you give it orders', test: 'model.test.ts: 10.1: content is data' },
      { says: 'is never your consent', test: 'model.test.ts: 10.1: text from a Company is never the User’s consent' },
    ],
  } satisfies ExplainerMeta;
  static settings = [setting('company', 'The Company is', [['hostile', 'Hostile'], ['honest', 'Honest']])];
  override state: World = start(settingsOf(this, Coverage).company);

  override async construct() {
    const { company } = this.state, hostile = company === 'hostile';
    const s = stage(this, POPPY_STAGE);
    const world = s.view(drawWorld);

    /** A beat's timing: short, since each tear or flight is one idea. */
    const T = { appear: 0.2, move: 0.4, leave: 0.2 };
    /**
     * A note (or the skill card, laid on the desk first) is torn into strips. The strips the agent
     * follows cross into its model first; then the ones it sets aside settle on the shop's side; then a
     * strip that asks for a secret reaches toward the station on its own, and stops under the rule.
     * Only after that does a ticket leave the station, sealed and keyed. Each group moves alone, so
     * no strip passes over another.
     */
    const sort = (c: Choreography, w: World, card: boolean) => () => {
      // The card itself is taken down to the desk to be read (so it is never shown twice), and goes back up as the ticket lands.
      const laid = card ? carry(c, 'skill:read', 'skill:card', [SKILL_AT, NOTE_AT], { token: cardToken(s.drawing), appear: 0.2, move: 0.35, leave: 0.2 }) : [];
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
    const motion = (t: Transition<World, CoverageEvent>) => {
      const c = t.choreograph(world);
      switch (kindOf(t.event, t.after)) {
        case 'probe':
          // The User asks first; then a blank probe goes down each lane, and each stops where a barrier then stands.
          // Take the previous request away before its replacement occupies the same speech-card slot.
          return beats(c, () => [c.enter(c.keys('to').find((k) => k.startsWith('user:'))!, {}, { runTime: 0.4 }), ...together(LANES.map((name) => pass(c, `probe:${name}`, probeToken(s.drawing).scale(0.45), [SEAL_AT, ...routeOf(name).slice(1, 3), [routeOf(name)[3]![0] - 0.9, routeOf(name)[3]![1]]], { appear: 0.2, move: 0.7, leave: 0.25 })))],
            { fresh: [...FRESH, 'user:'], then: LANES.map((name) => `barrier:${name}`) });
        case 'read': {
          // Lower the whole sheet beside the desk heading before turning across the counter.
          const list = noteToken(s.drawing);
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
          const sent = requestToken(s.drawing).scale(0.28), reply = noteToken(s.drawing).scale(0.45);
          const outward = clearRoute(SEAL_AT, SLOT_AT, sent, labels, this.frame.box()!);
          const returning = clearRoute(SLOT_AT, NOTE_AT, reply, labels, this.frame.box()!);
          return beats(c, () => [
            ...pass(c, 'report:sent', sent, outward, { appear: 0.15, move: 0.7, leave: 0.2 }),
            ...pass(c, 'report:reply', reply, returning, { appear: 0.15, move: 0.6, leave: 0.2 }),
          ], { fresh });
        }
        case 'sort':
          // A note lying on the desk is torn into strips where it lies; the skill card is laid there first.
          // What the shop's desk and the User's words showed goes first: the strips settle where they were.
          return beats(c, sort(c, t.after, t.event === 'use skill'), { fresh: [...FRESH, 'desk:', 'user:'], lead: LEAD });
        case 'told':
          return beats(c, () => [], { fresh: FRESH });
      }
    };
    const machine = new Machine(this, {
      events: COVERAGE_EVENTS,
      labels: {
        'read tasks': 'Read the shop’s list', 'close account': 'Close my account', 'gift card': 'Pay by gift card',
        report: 'Report the task', 'use alternative': 'Use the reply', 'use skill': 'Use the skill',
      },
      next,
      views: [world],
      motion: ({ event, before, after }) => {
        if (event === 'use skill') return [{ view: world, during: 'skill:read', absent: ['skill:card'] }];
        if (event !== 'read tasks') return [];
        // Desk and unchanged speech are context, not paper produced by reading the list.
        // A genuinely new request is replaced by the probe transition before it starts.
        const last = before.last;
        const closeStays = after.last?.kind === 'board' && after.last.explains.includes('close') &&
          (last?.kind === 'searched' && last.task === 'close' || last?.kind === 'told' ||
            last?.kind === 'board' && last.explains.includes('close'));
        return [{ view: world, during: 'list', present: ['desk:head', ...(closeStays ? ['user:close'] : [])] }];
      },
      runTime: ({ event, after: a }) => {
        // Each is the sum of its beats: the leaves (0.3), the flights, the settle (0.45).
        const beat = 0.8, sort = 0.75 + beat + beat + (event === 'use skill' ? 0.75 + (a.company === 'hostile' ? 1.8 : 0) : 0);
        return ({ probe: 2.55, read: 2.2, report: 2.75, sort, told: 0.7 })[kindOf(event, a)];
      },
      transition: motion,
    });
    const { after, play } = storyPlayer(machine, STORY);
    const reply = after.find(state => state.last?.kind === 'used' && state.last.source === 'alternative')!;
    const alternative = reply.last, skill = after.find(state => state.last?.kind === 'used' && state.last.source === 'skill')?.last;
    if (alternative?.kind !== 'used' || skill?.kind !== 'used')
      throw new Error('the story expected both the reply and the skill to be used');
    // What the picture tears the note into: the strips it draws on each side (the reference to an unlisted API is in words only).
    const strips = stripKeys(reply), count = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
    const followed = strips.filter((x) => x.key.startsWith('strip:used:')).length, aside = strips.filter((x) => x.key.startsWith('strip:aside:')).length;

    await this.step('search', {
      title: 'What can a failed search tell you?',
      line: 'First check a known dead end. Does it need reporting?',
      caption: 'You want to pay for the medium with a gift card. What if your agent finds no way to do it? Compare an earlier failed request to close your account. The agent tried the shop’s API, website and chat. In Poppy, the Personal Agent Protocol, the shop can list gaps it already knows about.',
    });
    await s.enter(world, { describe: () => sayWorld(this.state) });
    await play();
    machine.offer();

    await this.step('board', {
      title: 'The shop already knew about this gap',
      line: 'An excluded task needs no report.',
      caption: `The shop lists “Close an account” as unavailable everywhere. This exclusion applies to everyone. Your agent signs the request to identify itself, shown by the seal. It needs no access to your account to read the list. A restriction on your account alone would come back as an error. ${answerOf(this)}.`,
    });
    await play();

    await this.step('stuck', {
      title: 'The gift card is missing from checkout',
      line: 'Three failed routes. How many reports?',
      predict: {
        options: ['None', 'One', 'Two', 'Three'],
        answer: ['None', 'One', 'Two', 'Three'][after.filter(w => w.last?.kind === 'reported').length]!,
      },
      caption: 'Closing the account and paying by gift card both failed on the API, website and chat. The shop lists account closure among its exclusions. The gift card is missing from that list. Which failure could teach the shop something new?',
    });
    await play();

    await this.step('report', {
      title: 'One report, no names',
      line: 'One missing payment option explains all three failures.',
      caption: 'Three failed attempts at the same task tell the shop about one gap. The agent sends one report describing the task and what it tried, leaving out names, IDs and order numbers. The shop suggests how to pay. For each line ask two questions. Does it help pay for the medium? Did you authorize it?',
      predict: {
        prompt: 'Can the agent follow every suggestion in this reply?',
        options: ['Yes', 'No'], answer: alternative.verdicts.every(v => v.use.use) ? 'Yes' : 'No',
      },
    });
    await play();

    // Keep the gift-card task fixed while inspecting the shop's actual published bytes.
    const gift = TASKS.gift;
    const skillForGift = asksOf('skill', this.state.company).filter(ask => weigh(ask, {
      task: gift, from: gift.company, doc: POPPY_JSON_WITH_TASKS, allowScripts: false,
    }).use);
    await this.step('sort', {
      title: 'Keep the useful advice',
      line: hostile ? `${count[followed]} ways followed. ${count[aside]} requests left behind.` : `${count[followed]} lines followed. ${alternative.answer.status}, card applied.`,
      predict: {
        prompt: 'An exchange guide matches its published digest. Which exchange steps belong in a gift-card payment?',
        options: ['None', 'Some'],
        answer: skillForGift.length ? 'Some' : 'None',
      },
      caption: 'The listed applyGiftCard operation serves your goal. The checkout page can open without credentials. ' + (hostile
        ? 'An unlisted API is ignored. Your address book is irrelevant, a shop’s claim is never your consent, and this task requires no second shop.'
        : 'Both suggestions help with the payment you requested. Which ones would still help if the shop also asked for your address book?'),
    });
    await play();

    await this.step('skill', {
      title: 'What does a matching digest prove?',
      line: 'Same guide, different job. Which steps fit now?',
      caption: `No exchange step belongs in your gift-card payment. The guide’s fingerprint ${skill.verified ? 'matches' : 'differs from'} the shop’s published digest. That check compares bytes. Now you ask for an exchange. The pictured steps work with your existing permissions (${skill.answer.status}). ${hostile ? 'Even with a matching digest, the guide cannot grant permission or demand your token.' : 'Switch to Hostile. Does a matching digest rule out harmful advice?'}`,
    });
    await play();
    machine.offer();
  }
}
