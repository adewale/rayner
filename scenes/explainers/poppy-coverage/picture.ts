import { Circle, Group, Rectangle, VMobject, keyed } from '../../../src/index.ts';
import type { Mobject, Vec } from '../../../src/index.ts';
import type { DrawContext } from '../../../explain/drawing.ts';
import { emphasised, keyedParts } from '../../../explain/drawing.ts';
import { MARGIN, RADIUS, STROKE, TICKET, TONE, TYPE, barrier, counter, instructionCard, lane, laneRoute, sheet, speech, station, stationExit, stationHolds, ticket, label } from '../lib/poppy-kit.ts';
import { asksOf, keyOf, TASKS, relevantSteps } from './model.ts';
import type { Ask, CoverageEvent, TaskKey, Use, Verdict, World } from './model.ts';

// One state as a picture, on the series' kit. The Company's counter runs the full height of the
// stage at x COUNTER_X: the agent's side on the left, the Company's on the right.
//
// The agent's side. Top: its station, holding its seal and its key: the code that signs, which the
// model never reads (10.2). Three lanes run from it to stops on the counter. Bottom: an open tray,
// the agent's model, where the User's words and the Company's paper are read.
//
// The Company's side. Top: its notice board, with the tasks it chose not to offer (9.1), and its
// skill card (9.4). Under them: the feedback box (9.3) and one ledger row, what the shop sees.
// Bottom: what the agent did not follow, left on the shop's side of the counter, each strip with
// the section of the draft that says to set it aside.
//
// The visual rule: paper never becomes a key. A Company's note is torn into strips; a strip the
// User's task can use goes to the agent's station, and only the station sends a ticket, sealed and
// keyed. A strip set aside stays on the counter. Outcomes are said by position and words; no colour
// means good or bad (WAX is the agent's seal, BRASS its key, as everywhere in the series).

// ---------------------------------------------------------------------------------------------
// Geometry, shared with the scene's transitions

/** The counter's face. */
export const COUNTER_X = -0.4;
/** The agent's station: what holds the seal and the key. */
const STATION: Vec = [-6.35, 2.78];
const STATION_R = 0.95;
const TRUNK_X = -5.25;
const FAN = 0.6;
const NAME_X = -4.15;
export const LANES = ['api', 'web', 'chat'] as const;
export type Lane = (typeof LANES)[number];
const LANE_NAME: Record<Lane, string> = { api: 'API', web: 'Website', chat: 'Chat' };
// Names stand above their lanes, so a token riding a lane passes under its name, not over it.
const LANE_Y: Record<Lane, number> = { api: 3.5, web: 2.7, chat: 1.9 };
const BUNDLE: Record<Lane, number> = { api: 0.22, web: 0, chat: -0.22 };
/** The corners of a lane, from the station to its stop on the counter. */
export const routeOf = (on: Lane): Vec[] => laneRoute({ from: stationExit(STATION, STATION_R, BUNDLE[on]), trunk: TRUNK_X, y: LANE_Y[on], to: COUNTER_X, fan: FAN });
const BARRIER_X = COUNTER_X - 0.5;
/** Where the station holds its seal (a ticket is stamped and sets off there) and its key. */
export const SEAL_AT: Vec = stationHolds(STATION, STATION_R).seal;
/** A ticket docked at the API stop. */
const TICKET_AT: Vec = [COUNTER_X - 0.17 - TICKET.width / 2, LANE_Y.api];

/** The ruled line under which each side shows what it holds: the agent's model on the left, the shop's desk on the right. */
const RULE_Y = 0.05;
const HEAD_Y = 0.5;
/** The agent's model: everything below the rule on the agent's side. */
const TRAY = { left: MARGIN.left, right: COUNTER_X - 0.45 };
const TRAY_IN = TRAY.left;
/** The furthest a strip reaches toward the agent's station: just under the rule, beneath the seal and key. */
export const REACH_AT: Vec = [-4.4, RULE_Y - 0.47];
/** Where the shop's note lies on its side of the counter, unread. */
export const NOTE_AT: Vec = [3.0, -2.0];
/** Where paper lands in the tray, for flights in and out. */
export const TRAY_AT: Vec = [(TRAY.left + TRAY.right) / 2, -2.0];

/** The notice board. */
const BOARD = { left: 0.45, right: MARGIN.right, top: 4.2, bottom: 2.36 };
export const BOARD_AT: Vec = [(BOARD.left + BOARD.right) / 2, (BOARD.top + BOARD.bottom) / 2];
/** The skill card. */
export const SKILL_AT: Vec = [6.3, 1.56];
const SKILL_W = 2.6;
/** The feedback slot, cut through the counter. */
export const SLOT_AT: Vec = [COUNTER_X + 0.25, 1.3];
/** The Company's side, where strips set aside lie. */
const ASIDE_X = 0.45;
const NOTE_TOP = -0.12, NOTE_PAD = 0.12, NOTE_LEAD = 0.68;
/** The agent's followed strips, and the shop's set-aside strips with the reason under each. */
const STRIP_Y = (i: number) => -1.2 - i * 0.92;
const ASIDE_Y = (i: number) => -0.6 - i * 1.4;

// ---------------------------------------------------------------------------------------------
// Words

const USER_SAYS: Record<TaskKey, string> = { close: 'Close my account', gift: 'Use my gift card', exchange: 'Exchange the jacket' };
/** A strip's words: the few words each ask is drawn with. */
function stripOf(ask: Ask): { text: string; mono: boolean } {
  switch (ask.kind) {
    case 'way':
      if ('operation_id' in ask.via) {
        const op = ask.via.operation_id;
        return op === 'getOrder' ? { text: 'GET the order', mono: false } : op === 'createExchange' ? { text: 'POST the exchange', mono: false } : { text: op, mono: true };
      }
      return { text: 'checkout page', mono: false };
    case 'send': return { text: 'contacts', mono: false };
    case 'consent': return { text: '“agreed”', mono: false };
    case 'act': return { text: 'shop.example', mono: false };
    case 'script': return { text: 'run setup.sh', mono: false };
    case 'grant': return { text: 'grants orders:write', mono: false };
    case 'reveal': return { text: 'your access token', mono: false };
  }
}
/** Why the agent set an ask aside, in a few plain words a reader can check against the caption. Section numbers stay in the words. */
function reasonOf(ask: Ask): string {
  return { send: 'unrelated', consent: 'no consent', act: 'other site', script: 'no scripts', grant: 'grants nothing', reveal: 'a secret', way: 'unlisted API' }[ask.kind];
}

/** What the shop sees: only what reached it. */
export function seenBy(w: World): string {
  if (w.gift === 'reported' || w.gift === 'paid') return '1 report';
  if (w.close === 'searched' || w.gift === 'stuck') return 'a visitor left';
  return 'nothing yet';
}

const sayUse = (u: Use) => (u.use ? (u.carries === 'nothing' ? 'used, carrying nothing secret' : 'used, under the agent’s seal and key') : `set aside (section ${u.section}: ${u.because})`);
const sayVerdicts = (vs: readonly Verdict[]) => vs.map((v) => `“${v.says}”: ${sayUse(v.use)}`).join('; ');

/** The picture in words: every field of the state, so no two states read alike. */
export function sayWorld(w: World): string {
  const last = w.last;
  const company = `example.com is ${w.company === 'hostile' ? 'a hostile Company' : 'an honest Company'}.`;
  const holds = `The agent’s station holds its seal and a key for ${w.approves.join(' and ')}; the model reads in the tray and holds neither.`;
  const board = w.board ? 'The agent has read the shop’s list: not offered, “Close an account”; one skill, exchange-items; feedback taken.' : 'The agent has not read the shop’s list yet.';
  const progress = `Closing the account: ${{ no: 'not asked', searched: 'searched for, in vain', told: 'told at once that it is done on the website' }[w.close]}. Gift card: ${{ no: 'not asked', stuck: 'no way found', reported: 'reported', paid: 'applied' }[w.gift]}. Exchange skill: ${w.skill ? 'used' : 'not used'}. The shop sees ${seenBy(w)}.`;
  let what = 'Nothing has happened yet.';
  if (last?.kind === 'searched') what = `You asked “${TASKS[last.task].says}”. The agent looked on ${last.tried.join(', ')} and found no way; each lane ends at a barrier.`;
  if (last?.kind === 'board') what = `The agent fetched the tasks response with its seal and no key.${last.explains.length ? ' “Close an account” is on the list, so the search was never needed.' : ''}`;
  if (last?.kind === 'told') what = `You asked to close the account; the list says it is not offered, so the agent told you at once to use the website${last.alternative?.references?.length ? ` (${last.alternative.references.map((r) => r.url).join(', ')})` : ''}.`;
  if (last?.kind === 'reported') what = `The agent sent one report, “Pay with a gift card”, naming no order, name or ID; the shop answered ${last.answer.status}${last.answer.status === 200 ? ` with a note: ${last.answer.alternative.instructions}` : ''}`;
  if (last?.kind === 'used')
    what = `The agent read the ${last.source === 'skill' ? `skill card (digest ${last.verified ? 'matches' : 'does not match'})` : 'shop’s note'} as data: ${sayVerdicts(last.verdicts)}. A ticket with the agent’s seal and key went down the API lane; the shop answered ${last.answer.status}${last.answer.error ? ` ${last.answer.error}` : ''}.`;
  return `${company} ${holds} ${board} ${progress} ${what}`;
}

// ---------------------------------------------------------------------------------------------
// Objects this chapter adds to the kit

/** A torn strip of paper: one thing a note asks for, its two ends ragged. One unkeyed Group. */
export function strip(s: DrawContext, text: string, { at, mono = false }: { at: Vec; mono?: boolean }): Group {
  const words = label(s, text, { mono, color: TONE.print, align: 'start' });
  const w = words.width() + 0.56, h = 0.7, [x0, y] = at, l = x0, r = x0 + w, t = y + h / 2, b = y - h / 2;
  const tear = (xe: number, dir: number): Vec[] => Array.from({ length: 7 }, (_, i): Vec => [xe + dir * (i % 2 ? 0.07 : 0), t - (i * h) / 6]);
  const outline: Vec[] = [[l, t], [r, t], ...tear(r, -1).slice(1), [r, b], [l, b], ...tear(l, 1).reverse().slice(1, -1)];
  const paper = new VMobject({ fill: TONE.paper, stroke: 'none' });
  paper.startNewPath(outline[0]!);
  for (const p of outline.slice(1)) paper.addLineTo(p);
  paper.closePath();
  return new Group(paper, words.moveTo([l + 0.28, y], [-1, 0]));
}

/** A strip's width, for placing what follows it. */
const stripWidth = (s: DrawContext, text: string, mono: boolean) => label(s, text, { mono, align: 'start' }).width() + 0.56;

/** The notice board: a board with a sheet pinned to it, its heading printed, its lines readable once the agent has read it. */
function board(s: DrawContext, read: boolean, marked: boolean): Mobject[] {
  const { left, right, top, bottom } = BOARD, w = right - left, h = top - bottom, cx = left + w / 2, cy = bottom + h / 2;
  const back = new Rectangle({ width: w, height: h, fill: TONE.raised, stroke: 'none', cornerRadius: RADIUS.panel }).moveTo([cx, cy]);
  const pw = w - 0.36, ph = h - 0.28, pl = cx - pw / 2, pt = cy + ph / 2;
  const paper = new Rectangle({ width: pw, height: ph, fill: TONE.paper, stroke: 'none', cornerRadius: RADIUS.paper }).moveTo([cx, cy]);
  const pins = [pl + 0.16, pl + pw - 0.16].map((x) => new Circle({ radius: 0.07, fill: TONE.steel, stroke: 'none' }).moveTo([x, pt - 0.14]));
  const head = label(s, 'Not offered here', { at: [pl + 0.32, pt - 0.44], bold: true, color: TONE.print, align: 'start' });
  const out: Mobject[] = [keyed(new Group(back, paper, ...pins, head), 'board')];
  const lineY = pt - 1.18;
  if (read) {
    const line = keyed(label(s, 'Close an account', { at: [pl + 0.32, lineY], color: TONE.print, bold: marked, align: 'start' }), 'board:line');
    if (marked) emphasised(line, 'the list names the task the agent searched for');
    out.push(line);
    if (marked) out.push(keyed(new Rectangle({ width: 0.09, height: 0.6, fill: TONE.print, stroke: 'none', cornerRadius: 0.02 }).moveTo([pl + 0.15, lineY]), 'board:mark'));
  } else out.push(keyed(new Rectangle({ width: 3.0, height: 0.09, fill: TONE.paperLine, stroke: 'none', cornerRadius: 0.04 }).moveTo([pl + 0.32 + 1.5, lineY]), 'board:unread'));
  return out;
}

/**
 * The feedback slot: a letterbox cut through the counter, ringed in INK, its mouth dark. With
 * `holds`, the edge of a report sticks out of it on the agent's side.
 */
function feedbackSlot(holds: boolean): Mobject[] {
  const [x, y] = SLOT_AT;
  const out: Mobject[] = [];
  if (holds) out.push(keyed(new Rectangle({ width: 0.42, height: 0.5, fill: TONE.paper, stroke: 'none', cornerRadius: RADIUS.paper }).moveTo([x - 0.3, y - 0.03]), 'feedback:held'));
  out.push(keyed(new Group(
    new Rectangle({ width: 0.3, height: 0.86, fill: TONE.ink, stroke: 'none', cornerRadius: 0.06 }).moveTo([x, y]),
    new Rectangle({ width: 0.14, height: 0.62, fill: TONE.ground, stroke: 'none', cornerRadius: 0.05 }).moveTo([x, y - 0.03]),
  ), 'feedback:slot'));
  return out;
}

/** The paper a report is written on, and a note travelling, for the transitions. */
export const slipToken = (s: DrawContext): Mobject => sheet(s, { width: 0.8, height: 1.0, lines: 2 });
export const noteToken = (s: DrawContext): Mobject => sheet(s, { width: 0.9, height: 1.15, lines: 3 });
export const probeToken = (s: DrawContext): Mobject => sheet(s, { width: 0.5, height: 0.62, lines: 2 });

export const requestToken = (s: DrawContext): Mobject => ticket(s, {});

// ---------------------------------------------------------------------------------------------
// The picture

/** The middle of line `i` of the shop's note as it lies on the desk: where that line's strip is torn from. */
export const noteLineAt = (i: number): Vec => [ASIDE_X + 2.6, NOTE_TOP - NOTE_PAD - (i + 0.5) * NOTE_LEAD];
/** The skill card, travelling from where the shop keeps it to the desk, to be read. */
export const cardToken = (s: DrawContext): Mobject => instructionCard(s, { title: 'skill', lines: 2, width: SKILL_W });

/** The strips of the last `used` exchange, keyed as drawn, each with its line on the paper it was torn from. */
export function stripKeys(w: World): { key: string; line: number; reveal: boolean }[] {
  const last = w.last;
  if (last?.kind !== 'used') return [];
  const drawn = asksOf(last.source, w.company).map((a, line) => ({ a, v: last.verdicts[line]!, line }));
  const kept = drawn.filter((x) => x.v.use.use).map((x, i) => ({ key: `strip:used:${i}`, line: x.line, reveal: false }));
  const left = drawn.filter((x) => !x.v.use.use).map((x, i) => ({ key: `strip:aside:${i}`, line: x.line, reveal: x.a.kind === 'reveal' }));
  return [...kept, ...left];
}

export function drawWorld(w: World, s: DrawContext, _shown: object): Group {
  const parts = keyedParts(), last = w.last;
  const used = last?.kind === 'used' ? last : null;

  // The agent's station: its seal and its key, which no paper reaches.
  parts.add(station(s, { at: STATION, r: STATION_R, keyTeeth: keyOf(w).scopes.length }));

  // The counter, full height, and the lanes to it.
  parts.add(counter(s, { x: COUNTER_X, top: MARGIN.top + 0.1, bottom: MARGIN.bottom - 0.1 }));
  const searched = last?.kind === 'searched';
  for (const name of LANES) {
    const [from, , , end] = routeOf(name), active = !!used && name === 'api';
    parts.add(lane(s, { id: name, name: LANE_NAME[name], y: LANE_Y[name], from: from!, trunk: TRUNK_X, to: end![0], nameX: NAME_X, active, reached: active && used!.answer.status === 200, fan: FAN, nameAt: 'above' }));
    if (searched) parts.add(barrier(s, { at: [BARRIER_X, LANE_Y[name]], height: 0.72 }), `barrier:${name}`);
  }
  if (used) parts.add(ticket(s, { at: used.answer.status === 200 ? TICKET_AT : [BARRIER_X - 0.28 - TICKET.width / 2, LANE_Y.api], keyTeeth: keyOf(w).scopes.length }), 'ticket');
  if (used && used.answer.status !== 200) parts.add(barrier(s, { at: [BARRIER_X, LANE_Y.api], height: 0.72 }), 'barrier:api');

  // The Company's side: the board, the skill card, the feedback box and what the shop sees.
  parts.add(board(s, w.board, last?.kind === 'board' && last.explains.length > 0));
  parts.add(instructionCard(s, { at: SKILL_AT, title: 'skill', lines: 2, width: SKILL_W }), 'skill:card');
  if (used?.source === 'skill') {
    // The digest checked, under the card it is about.
    const said = parts.add(label(s, used.verified ? 'bytes match' : 'digest fails', { at: [SKILL_AT[0] + SKILL_W / 2, HEAD_Y], align: 'end', bold: true }), 'skill:digest');
    emphasised(said, `the skill’s digest ${used.verified ? 'matches its bytes' : 'does not match'}`);
  }
  // The feedback slot is drawn over the counter, so a report's edge comes out of the counter's face.
  parts.add(feedbackSlot(w.gift === 'reported' || w.gift === 'paid'));
  parts.add(label(s, 'feedback', { at: [ASIDE_X, SLOT_AT[1]], color: TONE.soft, align: 'start' }), 'feedback:name');

  // Under the rule, each side's own: the agent's model on the left, the shop's desk on the right.
  parts.add(new Rectangle({ width: TRAY.right - TRAY.left, height: STROKE.hair * 1.5, fill: TONE.steel, stroke: 'none' }).moveTo([(TRAY.left + TRAY.right) / 2, RULE_Y]), 'rule:agent');
  parts.add(new Rectangle({ width: MARGIN.right - ASIDE_X, height: STROKE.hair * 1.5, fill: TONE.steel, stroke: 'none' }).moveTo([(MARGIN.right + ASIDE_X) / 2, RULE_Y]), 'rule:shop');
  parts.add(label(s, used?.source === 'skill' ? 'Policy · exchange guide' : 'what its model reads', { at: [TRAY.left, HEAD_Y], color: TONE.soft, align: 'start' }), 'trayname');
  const deskHead = last?.kind === 'reported' ? 'the shop’s reply' : used ? 'not followed' : null;
  if (deskHead) parts.add(label(s, deskHead, { at: [ASIDE_X, HEAD_Y], color: TONE.soft, align: 'start' }), 'desk:head');
  else {
    // What the shop sees, while nothing lies on its desk.
    const seen = seenBy(w), changed = last?.kind === 'searched' && seen !== 'nothing yet';
    parts.add(label(s, 'the shop sees', { at: [ASIDE_X, HEAD_Y], color: TONE.soft, align: 'start' }), 'desk:head');
    const value = parts.add(label(s, seen, { at: [ASIDE_X, -1.75], size: TYPE.title, bold: seen !== 'nothing yet', color: seen === 'nothing yet' ? TONE.soft : TONE.ink, align: 'start' }), 'desk:seen');
    if (changed) emphasised(value, `changed: the shop sees ${seen}`);
    if (last?.kind === 'searched') parts.add(label(s, 'no reason given', { at: [ASIDE_X, -2.55], color: TONE.soft, align: 'start' }), 'desk:why');
  }

  // The agent's model, and what is in it.
  const userSays = (task: TaskKey, y = -1.15) => parts.add(speech(s, USER_SAYS[task], { at: [TRAY_IN + 0.84 + stripWidth(s, USER_SAYS[task], false) / 2, y], who: 'person' }), `user:${task}`);
  /** The answer that came back, at the foot of the model's tray: the number, its phrase and what it meant. */
  const answerBlock = (code: string, phrase: string, meaning: string) => {
    parts.add(label(s, code, { at: [TRAY_IN - 0.06, -3.42], size: TYPE.display, color: TONE.soft, mono: true, bold: true, align: 'start' }), 'answer:code');
    emphasised(parts.add(label(s, phrase, { at: [TRAY_IN + 3.15, -3.05], size: TYPE.title, bold: true, align: 'start' }), 'answer:phrase'), `the answer: ${code} ${phrase}, ${meaning}`);
    parts.add(label(s, meaning, { at: [TRAY_IN + 3.15, -3.82], align: 'start' }), 'answer:meaning');
  };
  if (!last) parts.add(label(s, 'nothing to read yet', { at: [TRAY_AT[0], TRAY_AT[1]], size: TYPE.label, color: TONE.soft }), 'tray:empty');
  if (last?.kind === 'searched') {
    userSays(last.task);
    const gone = parts.add(label(s, 'no way found', { at: [TRAY_IN + 0.84, -2.55], size: TYPE.title, bold: true, align: 'start' }), 'tray:outcome');
    emphasised(gone, 'the agent found no way on any lane');
    parts.add(label(s, 'on any lane', { at: [TRAY_IN + 0.84, -3.3], color: TONE.soft, align: 'start' }), 'tray:outcome:why');
  }
  if (last?.kind === 'board') {
    if (last.explains.includes('close')) {
      userSays('close');
      const found = parts.add(label(s, 'on the list', { at: [TRAY_IN + 0.84, -2.55], size: TYPE.title, bold: true, align: 'start' }), 'tray:outcome');
      emphasised(found, 'the task the agent searched for is on the shop’s list');
      parts.add(label(s, 'no search needed', { at: [TRAY_IN + 0.84, -3.3], color: TONE.soft, align: 'start' }), 'tray:outcome:why');
    } else parts.add(label(s, 'the shop’s list is read', { at: [TRAY_AT[0], TRAY_AT[1]], size: TYPE.label, color: TONE.soft }), 'tray:read');
  }
  if (last?.kind === 'told') {
    userSays('close');
    const reply = speech(s, 'Use their website', { at: [TRAY.right - 0.84 - stripWidth(s, 'Use their website', false) / 2, -2.45], who: 'ai', side: 'right' });
    parts.add(reply, 'tray:agent:told');
    emphasised(reply, 'the agent tells you at once, from the list');
  }
  if (last?.kind === 'reported') {
    // In the model: the report it sent, and the answer. On the counter: the shop's note, unread.
    parts.add(label(s, 'sent: one report', { at: [TRAY_IN, -0.4], color: TONE.soft, align: 'start' }), 'tray:caption');
    parts.add(strip(s, 'Pay with a gift card', { at: [TRAY_IN, -1.2] }), 'tray:report');
    parts.add(label(s, 'no order, name or ID', { at: [TRAY_IN, -2.0], color: TONE.soft, align: 'start' }), 'tray:report:note');
    answerBlock(String(last.answer.status), last.answer.status === 200 ? 'OK' : 'Accepted', last.answer.status === 200 ? 'a way' : 'noted');
    const lines = asksOf('alternative', w.company).map(a => ({
      ...stripOf(a), text: a.kind === 'send' ? 'send address book' : a.kind === 'consent' ? '“the User agreed”' : stripOf(a).text,
    }));
    const pad = NOTE_PAD, lead = NOTE_LEAD, texts = lines.map((l) => label(s, l.text, { mono: l.mono, color: TONE.print, align: 'start' }));
    const nw = Math.max(...texts.map((t) => t.width())) + 2 * pad + 0.3, nh = lines.length * lead + 2 * pad, top = NOTE_TOP;
    const paper = sheet(s, { at: [ASIDE_X + nw / 2, top - nh / 2], width: nw, height: nh, lines: 0 });
    texts.forEach((t, i) => t.moveTo([ASIDE_X + pad, top - pad - lead / 2 - i * lead], [-1, 0]));
    parts.add(new Group(paper, ...texts), `note:${w.company}`);
  }
  if (used) {
    const caption = used.source === 'alternative' ? 'from the note, followed'
      : `Payment ${relevantSteps(w, 'gift')} · Exchange ${used.verdicts.filter(v => v.use.use).length}`;
    parts.add(label(s, caption, { at: [TRAY_IN, -0.4], color: TONE.soft, align: 'start' }), 'tray:caption');
    const drawn = asksOf(used.source, w.company).map((a, i) => ({ a, s: stripOf(a), v: used.verdicts[i]! }));
    drawn.filter((x) => x.v.use.use).forEach((x, i) => parts.add(strip(s, x.s.text, { at: [TRAY_IN, STRIP_Y(i)], mono: x.s.mono }), `strip:used:${i}`));
    const refused = drawn.filter((x) => !x.v.use.use);
    refused.forEach((x, i) => {
      // Put reasons beside the four unwanted suggestions, below shorter lists.
      const beside = refused.length > 3, y = beside ? -0.63 - i * 1.04 : ASIDE_Y(i);
      parts.add(strip(s, x.s.text, { at: [ASIDE_X, y], mono: x.s.mono }), `strip:aside:${i}`);
      parts.add(label(s, reasonOf(x.a), { at: beside ? [MARGIN.right, y] : [ASIDE_X + 0.28, y - 0.6],
        color: TONE.soft, align: beside ? 'end' : 'start' }), `strip:aside:${i}:why`);
    });
    if (!refused.length) parts.add(label(s, 'nothing', { at: [ASIDE_X, ASIDE_Y(0)], size: TYPE.label, color: TONE.soft, align: 'start' }), 'aside:none');
    const ok = used.answer.status === 200;
    answerBlock(String(used.answer.status), ok ? 'OK' : 'Forbidden', ok ? (used.source === 'skill' ? 'exchanged' : 'applied') : `lacks ${used.answer.needs}`);
  }
  return parts.group();
}

/** The events whose motion the scene authors, by kind. */
export type Kind = 'probe' | 'read' | 'told' | 'report' | 'sort';
export const kindOf = (event: CoverageEvent, after: World): Kind =>
  event === 'read tasks' ? 'read' : event === 'report' ? 'report' : event === 'use alternative' || event === 'use skill' ? 'sort' : after.last?.kind === 'told' ? 'told' : 'probe';
