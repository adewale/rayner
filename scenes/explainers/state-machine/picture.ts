import { Group, Dot, Line, SurroundingRectangle, keyed } from '../../../src/index.ts';
import type { CodeSpan, Box } from '../../../src/index.ts';
import { SEND_CODE, BRANCH_LINES } from './model.ts';
import type { SocketState, Branch } from './model.ts';
import { label, emphasised, card, code } from '../../../explain/drawing.ts';
import type { Card, DrawContext, Diagram } from '../../../explain/drawing.ts';

/** The reader's program for each scenario, and the line whose send() the page asks about. */
export const PROGRAMS = {
  connecting: { lines: ['const ws = new WebSocket(url);', 'ws.send("bye");'], ask: 1, server: 'The server has not answered yet' },
  closing: { lines: ['const ws = new WebSocket(url);', 'ws.onopen = () => {', '  ws.send("hi");', '  ws.close();', '  ws.send("bye");', '};'], ask: 4, server: 'The server accepted, so open fired' },
} as const;
export type When = keyof typeof PROGRAMS;

/** The opening step: the reader's program, the line asked about lit, and what the server has done. */
export function programExample(which: When) {
  const program = PROGRAMS[which];
  const programListing = { lines: [...program.lines], ask: program.ask, server: program.server };
  return {
    example: programListing,
    draw: (st: typeof programListing, s: DrawContext) => {
      // The program, and right under it what the server has done, so a phone's opening holds both.
      const program = code(s, st.lines, { at: [0, 0.9], size: 0.42, lit: { lines: st.ask, as: 'asked about' }, key: 'program' });
      return new Group(program, label(s, st.server, { at: [0, program.box()![1] - 0.55], size: 0.56 }));
    },
  };
}

// One colour says "the socket is here": the ring on the diagram and the branch of send() it ran.
export const NOW = '#f1fa8c',
  REJECT = '#ff5555';
export const RING = { keep: true, color: NOW, buff: 0.07, cornerRadius: 0.08, strokeWidth: 0.03, runTime: 0.8 };

/** The card row the bar lights: what the last event did, or the readyState before the first event. */
const litRow = (st: SocketState) => (st.result ? 'Result' : 'readyState');
const messages = (n: number) => `${n} message${n === 1 ? '' : 's'}`;

/** The socket's card: readyState, the last event, what it did and what the server has received. */
export function drawSocketCard(s: DrawContext, st: SocketState, at: Box): Card {
  const row = litRow(st);
  const drawn = card(
    s,
    [
      ['readyState', st.ready],
      ['Event', st.event ?? '–'],
      ['Result', st.result ?? '–'],
      ['Test server got', messages(st.delivered)],
    ],
    { at, title: 'send() queues only in OPEN', size: 0.36, panel: false, width: at[2] - at[0], lit: { row } },
  );
  for (const [field, key] of [['readyState', 'ready'], ['Event', 'event'], ['Result', 'result'], ['Test server got', 'delivered']] as const)
    keyed(drawn.values.get(field)!, `socket:${key}`);
  // The return belongs to the client. Leave a physical gap before the
  // independent receipt, even when send() returns normally on both sides.
  const count = drawn.values.get('Test server got')!;
  count.shift([0, -0.42]);
  drawn.labels.get('Test server got')!.shift([0, -0.42]);
  const y = count.anchorPoint()[1] + 0.58;
  drawn.add(keyed(new Line([at[0], y], [at[2], y], { stroke: s.look.rule, strokeWidth: 0.025 }), 'socket:boundary'));
  keyed(drawn.bar, 'socket:bar');
  return drawn;
}

// Show just the executed guard and its consequence from the verified Node source.
const excerpts: Record<Branch, readonly number[]> = {
  throw: [2, 3, ...BRANCH_LINES.throw, 7],
  return: [8, 9, 10, 11, ...BRANCH_LINES.return, 13],
  queue: BRANCH_LINES.queue,
};

/** The box around every span: from the leftmost glyph to the rightmost, the top line to the bottom. */
const around = (spans: CodeSpan[]): Box => {
  const boxes = spans.map((span) => span.box()!);
  return [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
};
const boxOf = (spans: CodeSpan[], color: string) =>
  new SurroundingRectangle(around(spans), { buff: 0.035, cornerRadius: 0.04, stroke: color, strokeWidth: 0.02 });

/** The diagram with the links the socket travelled in the trail's colour. */
export const drawTrails = (d: Diagram, st: SocketState) =>
  new Group(keyed(d.picture(d.trail(st.travelled)), 'diagram'));
// What the views mark is emphasis the phone's close-ups visit first and review holds to the caption:
// the ring and the branch of send() run, each tagged where it is drawn; the travelled links are the
// diagram picture's marks, which report themselves.
/** The ring on the readyState the socket is in. */
export const drawRing = (d: Diagram, st: SocketState) => {
  // The location is the same, but the new fact to inspect is that send()
  // left the socket there. Keep that stationary ring in the detail tour.
  const meaning = st.event === 'send()' ? `send() leaves the socket in ${st.ready}` : `ring: ${st.ready}`;
  const ring = new SurroundingRectangle(d.get(st.ready), { buff: RING.buff, cornerRadius: RING.cornerRadius, stroke: NOW, strokeWidth: RING.strokeWidth });
  return new Group(keyed(emphasised(ring, meaning), `socket:ring:${st.ready}`));
};
const nextSend = ({ ready }: SocketState) =>
  ready === 'OPEN' ? 'send() would queue' : ready === 'CONNECTING' ? 'send() would throw' : 'send() would send nothing';

/** Keep the source and its outline in the same view so both use the fitted line positions. */
export function drawBranch(st: SocketState, s: DrawContext, at: Box) {
  const { ready } = st;
  // After the handshake, leave the same return in view for the next send().
  // Only an actual send lights the executed lines or gets a result box.
  const branch = st.branch ?? (ready === 'CLOSED' ? 'return' : null);
  if (!branch) {
    return new Group(keyed(label(s, nextSend(st), {
      at: [(at[0] + at[2]) / 2, (at[1] + at[3]) / 2], size: 0.56,
    }), `send:next:${ready}`));
  }
  const rows = excerpts[branch], lines = rows.map(i => {
    const line = SEND_CODE[i]!.text;
    // Keep the same 35-column measure for each excerpt so all three read at the same scale.
    return line.slice(branch === 'queue' ? 4 : 1);
  });
  const ran = BRANCH_LINES[branch].map(i => rows.indexOf(i));
  const source = code(s, lines, {
    at, size: 0.36, fitHeight: true, key: 'send:source',
    lit: st.branch ? { lines: [ran[0]!, ran.at(-1)!], as: 'run' } : null,
  });
  if (!st.branch) return new Group(source);
  const spans = ran.map(i => {
    const line = lines[i]!;
    return source.code.span(i, line.length - line.trimStart().length, line.length);
  });
  const outline = boxOf(spans, branch === 'throw' ? REJECT : NOW);
  return new Group(source, keyed(emphasised(outline, `${branch}: ${st.result}`), `send:box:${branch}`));
}
/** The token that walks a link. */
export const walkToken = (d: Diagram) => new Dot({ radius: 0.08, color: d.emphasis });
