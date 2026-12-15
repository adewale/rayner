import { AnimationGroup, Scene, Succession, Text } from '../../../src/index.ts';
import type { Animation, Mobject } from '../../../src/index.ts';
import { answerOf, stage, Machine } from '../../../explain/index.ts';
import type { Choreography, ExplainerMeta, Transition } from '../../../explain/index.ts';
import { POPPY_STAGE, storyPlayer, beats, pass, sheet } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { EVENTS, GATE_NAME, STEPS, next, progress, start } from './model.ts';
import type { DiscoveryEvent, Server, World } from './model.ts';
import { BOARD_SHEET, DOORSTEP, STREET_X, drawWorld, sayWorld } from './picture.ts';

/** Parts that belong to one run of the checks: they go when the reader chooses another server. */
const RUN = ['url:', 'sheet', 'board', 'shop:mark', 'out:', 'register:', 'back:', 'verdict:', 'rail:barrier', 'rail:done'];
/** A part drawn the same way in both pictures: its kinds, words, places and styles. */
const sameDrawing = (a: Mobject, b: Mobject) => {
  const drawn = (m: Mobject) => JSON.stringify(m.family().map((x) => [x.constructor.name, (x as { text?: string }).text ?? null, x.box(), x.style]));
  return drawn(a) === drawn(b);
};
/**
 * The last run's parts that the new shop's picture draws differently, or not at all: those go. A part
 * the new picture draws the same way (the padlock, a closed register) stays where it is, rather than
 * blink out and back in a third of a second (rayner check's keyed motion).
 */
const runParts = (c: Choreography) =>
  c.keys('from').filter((k) => RUN.some((f) => k === f || k.startsWith(f.endsWith(':') ? f : `${f}:`)) && !(c.has(k, 'to') && sameDrawing(c.from(k), c.to(k))));

// The sceptic's question about chapter 1's first step, as a machine. The reader (and the story)
// chooses who serves the poppy.json: the real shop, a copy on a lookalike domain, a domain that
// claims the shop's issuer, an upload reached by a redirect, a shop with no issuer, the real shop
// on a day its metadata times out, or the shop's second domain. Then the agent runs its four
// checks in their fixed order, one press each, and the picture shows how far the document got.
//
// The motion is the explanation's: the URL is fetched, then the sheet comes down from the address
// bar to the shop's doorstep; reading sets its letterhead under the fascia, column by column; the
// signpost's arm is drawn out to the issuer it names, and the register opens there; asking the
// issuer fills its rows, and an arrow is drawn back from the row that lists the shop, closing the
// loop. The agent's line extends to each stop a check passes, and a barrier drops before the one
// that refuses. The verdict comes last, once its check has run.
export default class PoppyDiscovery extends Scene {
  static meta = {
    sources: ['https://personalagentprotocol.org/docs/1.0/spec', 'https://www.rfc-editor.org/rfc/rfc9728', 'https://www.rfc-editor.org/rfc/rfc8414'],
    claims: [
      { says: 'never falls back', test: 'model.test.ts: 3.2: after a timeout, another error status or invalid metadata the agent stops, and never falls back to the domain' },
      { says: 'every other check would pass', test: 'model.test.ts: section 3 and 10.3: each forgery is refused by exactly one check, and would be accepted without it' },
      { says: 'signed-out Sessions only', test: 'model.test.ts: 3.2: 404 means no issuer: the Company is its HTTPS domain and offers signed-out Sessions only' },
    ],
  } satisfies ExplainerMeta;
  override state: World = start();

  override async construct() {
    const s = stage(this, POPPY_STAGE);
    const world = s.view(drawWorld);

    /** Parts only the new picture has, brought in one after another in this order, where present. */
    const bring = (c: Choreography, keys: readonly string[], create: readonly string[] = []): Beat[] =>
      keys.filter((k) => c.has(k, 'to') && !c.has(k, 'from')).map((k) => c.enter(k, create.includes(k) ? { create: true } : {}, { runTime: create.includes(k) ? 0.5 : 0.3 }));
    const together = (list: Animation[]): Beat[] => (list.length ? [new AnimationGroup(list)] : []);

    /** One check: what it found arrives where it really comes from, then the agent's line moves on. */
    const check = (t: Transition<World, DiscoveryEvent>) => {
      const c = t.choreograph(world), gate = t.after.ran;
      const g = (keys: readonly string[], create: readonly string[] = []) => bring(c, keys, create) as Animation[];
      const thunk = (): Beat[] => {
        if (gate === 2) return [...together(g(['sheet:head'])), ...together(g(['shop:mark', 'sheet:mark']))];
        // The closed register gives way as the arm is drawn out to it; then it stands open at its page.
        const shut = c.has('register:closed', 'from') && !c.has('register:closed', 'to') ? [c.leave('register:closed', { runTime: 0.3 })] : [];
        if (gate === 3) return [...together([...g(['out:line'], ['out:line']), ...shut]), ...together(g(['out:head', 'out:plate', 'out:label', 'out:code', 'out:note', 'register:title', 'register:page', 'register:none']))];
        // The issuer's rows; then either the arrow back to the shop, or the empty slot and the ghost of an arrow that never arrives.
        return [...together(g(['register:row:0', 'register:row:1'])), ...together(g(['register:slot', 'register:slot:text', 'back:ghost', 'back:line'], ['back:line', 'back:ghost']))];
      };
      return gate === 1 ? fetchMotion(c) : beats(c, thunk, { fresh: ['verdict:'], then: ['rail:barrier'] });
    };

    /**
     * The fetch, in its real order. The address bar changes first: the URL the agent ends on (after a
     * redirect, the first URL above it and the bracket between), and the fascia of the shop it has
     * arrived at. Then a document travels down from the address bar, beside the shop, to the doorstep
     * (or to the noticeboard, for a file found at another path), and the sheet is there. Then the
     * agent's line moves on, or the barrier drops.
     */
    const fetchMotion = (c: Choreography): Succession => {
      // Words that change are replaced; so is the whole URL, whose path would otherwise slide when a redirect shortens the host.
      const changed = c.keys('to').filter((k) => c.has(k, 'from') && c.from(k) instanceof Text && c.to(k) instanceof Text && ((c.from(k) as Text).text !== (c.to(k) as Text).text || k === 'url:host' || k === 'url:path'));
      const out = changed.map((k) => c.leave(k, { runTime: 0.2 }));
      const arrive = [...changed.filter((k) => k.startsWith('url:') || k === 'shop:name').map((k) => c.enter(k, {}, { runTime: 0.3 })), ...(bring(c, ['url:first', 'url:redirect', 'url:under', 'board']) as Animation[])];
      const path = c.to('url:path'), from: [number, number] = [path.center()[0]!, 2.55];
      const onBoard = c.has('board', 'to'), to = onBoard ? BOARD_SHEET : DOORSTEP;
      const route: [number, number][] = onBoard ? [from, to] : [from, [STREET_X, from[1]], [STREET_X, to[1]], to];
      const token = pass(c, 'sheet:token', sheet(s.drawing, { width: 0.7, height: 0.9, lines: 2 }), route, { appear: 0.25, move: 0.6, leave: 0.25 });
      return new Succession([
        ...(out.length ? [new AnimationGroup(out)] : []),
        ...together(arrive),
        ...token,
        c.rest({ runTime: 0.35 }),
      ]);
    };

    const machine = new Machine(this, {
      events: EVENTS,
      labels: {
        shop: 'Real shop', copy: 'Copy on examp1e.com', claim: 'evil.example claims the issuer', upload: 'Upload via redirect',
        small: 'Shop with no issuer', outage: 'Metadata times out', uk: 'example.co.uk', check: 'Run the next check',
      },
      next,
      views: [world],
      // Fetching reads this address and this shop. The settled document is a result of
      // the trip, so it must not already be on the pavement (or board) in transit.
      motion: ({ event, after }) => event === 'check' && after.ran === 1 ? [{
        view: world, during: 'sheet:token', present: ['url:host', 'url:path', 'shop:name', 'shop:door'], absent: ['sheet'],
      }] : [],
      runTime: ({ event, after }) => (event !== 'check' ? 0.7 : after.ran === 1 ? 1.95 : after.ran === 2 ? 1.35 : 1.55),
      transition: (t) => {
        if (t.event === 'check') return check(t);
        // Choosing a server is a cut to another shop: the last run's parts go, the fascia's name is replaced.
        const c = t.choreograph(world);
        return beats(c, () => [], { fresh: runParts(c) });
      },
    });
    const { after, play } = storyPlayer(machine, STEPS);

    const verdict = (server: Server) => {
      const result = progress(after.findLast(w => w.server === server)!).verdict;
      if (!result) throw new Error(`The story stops before the verdict for ${server}`);
      return result;
    };

    await this.step('stranger', {
      title: 'Anyone can copy the shop’s file',
      line: 'Which claim checks out, which fails and which is still open?',
      caption: 'Compare three visits. The sign-in service lists example.com and leaves evil.example off its list. On a later visit to example.com, the shop’s own metadata request times out before the agent can check the service. Which visits give the agent enough evidence to proceed? Poppy, the Personal Agent Protocol, starts with the shop’s own file.',
    });
    await s.enter(world, { describe: () => sayWorld(this.state) });

    await this.step('read', {
      title: 'Who served the file?',
      line: 'Compare the final address with the letterhead.',
      caption: 'Your agent asks www.example.com for /.well-known/poppy.json over HTTPS. A redirect takes it to the same path on example.com. The file lists ways into the shop and names example.com in organization.domain. That matches the final host.',
    });
    await play();

    await this.step('handshake', {
      title: 'Ask the issuer too',
      line: 'The return arrow confirms example.com.',
      predict: {
        prompt: 'The same service leaves evil.example off its list. Accept its claim?',
        options: ['Yes', 'No'], answer: verdict('claim').accepted ? 'Yes' : 'No', reveal: 'claim',
      },
      caption: `The shop publishes a second document naming auth.example.com as its issuer, the service that issues access tokens. Any site could name that issuer. So the agent asks the issuer which sites it serves. Its list includes example.com. ${answerOf(this)}. A matching host establishes who served the file. The issuer’s reply establishes who can use its sign-in service.`,
    });
    await play();

    const copy = verdict('copy');
    if (copy.accepted) throw new Error('A copied file passed discovery');
    await this.step('copy', {
      title: 'A copy on a lookalike domain',
      line: 'Compare the letter l with the digit 1.',
      caption: `The copy still says example.com, but examp1e.com served it. It fails the ${GATE_NAME[copy.gate]} check. A lookalike naming itself could pass under the same logo. It would speak for examp1e.com alone. A familiar logo proves nothing about the domain.`,
    });
    await play();

    await this.step('claim', {
      title: 'A claim with no return arrow',
      line: 'Does the issuer list evil.example?',
      caption: 'evil.example names itself and points at the real shop’s issuer. Poppy gives you a separate nickname, called a User ID, at each Company. If the agent trusted that first arrow alone, it could send your shop nickname and tokens to the wrong site. The returned list omits evil.example. The agent stops. A new entry from the issuer could change that verdict. Editing the shop’s own file cannot supply it.',
    });
    await play();

    await this.step('upload', {
      title: 'Right host, wrong path',
      line: 'Could an uploaded file speak for the whole shop?',
      caption: 'deals.example redirects the agent to example.com/uploads/poppy.json. The host, letterhead and register all agree. Here every other check would pass. The exact path rule catches it. The final path must be exactly /.well-known/poppy.json with no query. Control of an uploads folder does not imply control of the shop’s configuration.',
    });
    await play();

    await this.step('no-issuer', {
      title: 'A shop with no issuer',
      line: 'No known issuer and a 404 let this shop use its domain.',
      caption: 'At corner.example, the metadata request returns 404. This shop offers signed-out Sessions only. The agent uses the domain itself as the Company identifier. Suppose the metadata request at example.com times out instead.',
      predict: {
        prompt: 'May the agent use the domain alone after a timeout?',
        options: ['Yes', 'No'], answer: verdict('outage').accepted ? 'Yes' : 'No',
      },
    });
    await play();

    await this.step('outage', {
      title: 'Silence leaves the issuer unknown',
      line: 'Changing the Company identifier would change the User ID.',
      caption: 'Both visits end at the issuer check. At corner.example a 404 confirmed the absence of an issuer. At example.com the agent already knows the issuer and a timeout says nothing about whether it changed. Falling back to example.com would silently change the Company from https://auth.example.com to https://example.com. After a timeout, an error status other than 404 or invalid metadata, the agent never falls back to the domain.',
    });
    await play();

    await this.step('one-company', {
      title: 'Two domains, one Company',
      line: 'Compare example.co.uk with evil.example.',
      caption: 'Both point to auth.example.com. Only example.co.uk appears in its register, so it shares the Company and User ID of example.com. Try each server and run the checks. At which arrow do the results diverge?',
    });
    await play();
  }
}
