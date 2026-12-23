import { AnimationGroup, Succession, Text } from '../../../src/index.ts';
import type { Animation, Mobject } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import type { Choreography, DrawContext } from '../../../explain/drawing.ts';
import { POPPY_STAGE, storyStates, beats, pass, sheet } from '../lib/poppy-kit.ts';
import type { Beat } from '../lib/poppy-kit.ts';
import { EVENTS, GATE_NAME, STEPS, next, progress, start } from './model.ts';
import type { Server, World } from './model.ts';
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
/** Parts only the new picture has, brought in one after another in this order, where present. */
const bring = (c: Choreography, keys: readonly string[], create: readonly string[] = []): Beat[] =>
  keys.filter((k) => c.has(k, 'to') && !c.has(k, 'from')).map((k) => c.enter(k, create.includes(k) ? { create: true } : {}, { runTime: create.includes(k) ? 0.5 : 0.3 }));
const together = (list: Animation[]): Beat[] => (list.length ? [new AnimationGroup(list)] : []);

/** One check: what it found arrives where it really comes from, then the agent's line moves on. */
const check = (c: Choreography, gate: number, drawing: DrawContext) => {
  const g = (keys: readonly string[], create: readonly string[] = []) => bring(c, keys, create) as Animation[];
  const thunk = (): Beat[] => {
    if (gate === 2) return [...together(g(['sheet:head'])), ...together(g(['shop:mark', 'sheet:mark']))];
    // The closed register gives way as the arm is drawn out to it; then it stands open at its page.
    const shut = c.has('register:closed', 'from') && !c.has('register:closed', 'to') ? [c.leave('register:closed', { runTime: 0.3 })] : [];
    if (gate === 3) return [...together([...g(['out:line'], ['out:line']), ...shut]), ...together(g(['out:head', 'out:plate', 'out:label', 'out:file', 'out:metadata', 'out:code', 'out:note', 'register:title', 'register:page', 'register:none']))];
    // The issuer's rows; then either the arrow back to the shop, or the empty slot and the ghost of an arrow that never arrives.
    return [...together(g(['register:row:0', 'register:row:1'])), ...together(g(['register:slot', 'register:slot:text', 'back:ghost', 'back:line'], ['back:line', 'back:ghost']))];
  };
  return gate === 1 ? fetchMotion(c, drawing) : beats(c, thunk, { fresh: ['verdict:'], then: ['rail:barrier'] });
};

/**
 * The fetch, in its real order. The address bar changes first: the URL the agent ends on (after a
 * redirect, the first URL above it and the bracket between), and the fascia of the shop it has
 * arrived at. Then a document travels down from the address bar, beside the shop, to the doorstep
 * (or to the noticeboard, for a file found at another path), and the sheet is there. Then the
 * agent's line moves on, or the barrier drops.
 */
const fetchMotion = (c: Choreography, drawing: DrawContext): Succession => {
  // Words that change are replaced; so is the whole URL, whose path would otherwise slide when a redirect shortens the host.
  const changed = c.keys('to').filter((k) => c.has(k, 'from') && c.from(k) instanceof Text && c.to(k) instanceof Text && ((c.from(k) as Text).text !== (c.to(k) as Text).text || k === 'url:host' || k === 'url:path'));
  const out = changed.map((k) => c.leave(k, { runTime: 0.2 }));
  const arrive = [...changed.filter((k) => k.startsWith('url:') || k === 'shop:name').map((k) => c.enter(k, {}, { runTime: 0.3 })), ...(bring(c, ['url:first', 'url:redirect', 'url:under', 'board']) as Animation[])];
  const path = c.to('url:path'), from: [number, number] = [path.center()[0]!, 2.55];
  const onBoard = c.has('board', 'to'), to = onBoard ? BOARD_SHEET : DOORSTEP;
  const route: [number, number][] = onBoard ? [from, to] : [from, [STREET_X, from[1]], [STREET_X, to[1]], to];
  const token = pass(c, 'sheet:token', sheet(drawing, { width: 0.7, height: 0.9, lines: 2 }), route, { appear: 0.25, move: 0.6, leave: 0.25 });
  return new Succession([
    ...(out.length ? [new AnimationGroup(out)] : []),
    ...together(arrive),
    ...token,
    c.rest({ runTime: 0.35 }),
  ]);
};

export default explain({
  meta: {
    sources: ['https://personalagentprotocol.org/docs/1.0/spec', 'https://www.rfc-editor.org/rfc/rfc9728', 'https://www.rfc-editor.org/rfc/rfc8414'],
    claims: [
      { says: 'never falls back', test: 'model.test.ts: 3.2: after a timeout, another error status or invalid metadata the agent stops, and never falls back to the domain' },
      { says: 'every other check would pass', test: 'model.test.ts: section 3 and 10.3: each forgery is refused by exactly one check, and would be accepted without it' },
      { says: 'signed-out Sessions only', test: 'model.test.ts: 3.2: 404 means no issuer: the Company is its HTTPS domain and offers signed-out Sessions only' },
    ],
  },
  ...POPPY_STAGE,
  model: (): World => start(),
  draw: drawWorld, describe: sayWorld,
  events: EVENTS,
  labels: {
    shop: 'Real shop', copy: 'Copy on examp1e.com', claim: 'evil.example claims the issuer', upload: 'Upload via redirect',
    small: 'Shop with no issuer', outage: 'Metadata times out', uk: 'example.co.uk', check: 'Run the next check',
  },
  next,
  // Fetching reads this address and this shop. The settled document is a result of
  // the trip, so it must not already be on the pavement (or board) in transit.
  motion: ({ event, after }) => event === 'check' && after.ran === 1 ? [{
    during: 'sheet:token', present: ['url:host', 'url:path', 'shop:name', 'shop:door'], absent: ['sheet'],
  }] : [],
  runTime: ({ event, after }) => (event !== 'check' ? 0.7 : after.ran === 1 ? 1.95 : after.ran === 2 ? 1.35 : 1.55),
  transition: (c, t, drawing) => {
    if (t.event === 'check') return check(c, t.after.ran, drawing);
    // Choosing a server is a cut to another shop: the last run's parts go, the fascia's name is replaced.
    return beats(c, () => [], { fresh: runParts(c) });
  },
  narrative(say) {
    const after = storyStates(this.state, STEPS.flat(), next);
    say('stranger', {
      title: 'Which sites belong to the same shop?',
      line: 'Which claim checks out, which fails and which is still open?',
      caption: 'You’ve shopped at example.com before. Now you visit example.co.uk. Your agent could save you a second introduction by using the same User ID, your nickname at the shop. But what if the new site is a stranger asking for your identity and your account tokens?\n\nUnder the 13 November 2026 draft of Poppy, the Personal Agent Protocol, several sites can belong to one Company. Start with the shop you know.',
    });

    const verdict = (server: Server) => {
      const result = progress(after.findLast(w => w.server === server)!).verdict;
      if (!result) throw new Error(`The story stops before the verdict for ${server}`);
      return result;
    };

    say('read', { send: STEPS[0]!,
      title: 'Who served the file?',
      line: 'Compare the final address with the letterhead.',
      caption: 'Your agent asks for the shop’s directory at https://www.example.com/.well-known/poppy.json. The site redirects it to the same path on example.com.\n\nThe agent checks the final address. The file names its publisher in a field called organization.domain. That name and the host that actually served the file agree. Both say example.com.',
    });

    say('handshake', { send: STEPS[1]!,
      title: 'Ask the issuer too',
      line: 'The return arrow confirms example.com.',
      predict: {
        prompt: 'The same service leaves evil.example off its list. Accept its claim?',
        options: ['Yes', 'No'], answer: verdict('claim').accepted ? 'Yes' : 'No', reveal: 'claim',
      },
      caption: `A second document from the shop, its protected resource metadata, names auth.example.com as its issuer. That’s the service that hands out account access tokens. Anyone could name that service.\n\nSo the agent asks the issuer which sites it serves. Its own list includes https://example.com. ${this.answer}.`,
    });

    const copy = verdict('copy');
    if (copy.accepted) throw new Error('A copied file passed discovery');
    say('copy', { send: STEPS[2]!,
      title: 'A copy on a lookalike domain',
      line: 'Compare the letter l with the digit 1.',
      caption: `A site at examp1e.com serves an exact copy of the real directory. Look closely. The host uses the digit 1 where the file says the letter l. That tiny difference trips the ${GATE_NAME[copy.gate]} check.\n\nCould a stranger simply write its own name in its own file?`,
    });

    say('claim', { send: STEPS[3]!,
      title: 'Who can put a site on the list?',
      line: 'Does the issuer list evil.example?',
      caption: 'That’s exactly what evil.example does. It names itself in the directory and points to the real shop’s sign-in service. So far, everything checks out.\n\nBut https://evil.example is missing from the issuer’s list. Adding it takes control of the issuer’s list. The agent stops before sending your shop nickname or tokens there.',
    });

    say('upload', { send: STEPS[4]!,
      title: 'Right host, wrong path',
      line: 'Could an uploaded file speak for the whole shop?',
      caption: 'Suppose someone uploads a directory to example.com/uploads/poppy.json and makes deals.example redirect there. The file names example.com. The host agrees. Even the issuer vouches for that host.\n\nAn ordinary customer might be allowed to upload files. That hardly gives them the right to speak for the shop. The final address must use exactly /.well-known/poppy.json with no query. At the uploads address that rule fails, though every other check would pass.',
    });

    say('no-issuer', { send: STEPS[5]!,
      title: 'A shop with no issuer',
      line: 'No issuer on file and a 404 let this shop use its domain.',
      caption: 'Your agent visits corner.example for the first time and finds its directory. The request for protected resource metadata gets 404, not found. With no issuer on file, the agent can use the domain as the Company identifier. Poppy calls a visit a Session. This shop offers signed-out Sessions only.\n\nIn this explainer an agent with an issuer on file stops instead. One missing document is thin evidence that a shop has changed its identity.',
      predict: {
        prompt: 'May the agent use the domain alone after a timeout?',
        options: ['Yes', 'No'], answer: verdict('outage').accepted ? 'Yes' : 'No',
      },
    });

    say('outage', { send: STEPS[6]!,
      title: 'The shop goes quiet',
      line: 'Changing the Company identifier would change the User ID.',
      caption: 'Back at example.com, the metadata request times out. There’s no answer at all. If the agent guessed that this shop too had no issuer, it would change the Company identifier from https://auth.example.com to https://example.com. Suddenly you’d have a different User ID at your usual shop.\n\nOnly a 404 means no issuer. After a timeout, another error status or invalid metadata, the agent never falls back to the domain.',
    });

    say('one-company', { send: STEPS[7]!,
      title: 'Two domains, one Company',
      line: 'Compare example.co.uk with evil.example.',
      caption: 'So what about the UK shop? Both example.co.uk and evil.example name auth.example.com. The issuer lists example.co.uk alongside example.com. It leaves out evil.example.\n\nYour agent can use your familiar nickname at the UK branch. The decisive evidence came from the one place the stranger couldn’t edit, the issuer’s own list.',
    });
  },
});
