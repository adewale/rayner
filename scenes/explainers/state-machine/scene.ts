import { frames, RING, drawSocketCard, branchSpans, drawTrails, drawRing, drawBranch, walkToken, SEND_LINES } from './picture.ts';
import { Scene, Create, AnimationGroup, Succession } from '../../../src/index.ts';
import { stage, setting, settingsOf, regionBox, answerOf, Machine } from '../../../explain/index.ts';
import { code } from '../../../explain/drawing.ts';
import type { Card } from '../../../explain/drawing.ts';
import type { View, ExplainerMeta } from '../../../explain/index.ts';
import { BRANCH_LINES, SOCKET_EVENTS, socketNext, socketBound, socketReplay, socketStart } from './model.ts';
import type { SocketState, SocketEvent } from './model.ts';

// The socket's readyStates and the arrows between them; send() is no arrow, since it never moves the socket.
const SOURCE = [
  'stateDiagram-v2',
  ' direction LR',
  ' CONNECTING --> OPEN: accepted',
  ' OPEN --> CLOSING: close()',
  ' CLOSING --> CLOSED: answered',
].join('\n');
const DIAGRAM = regionBox('top', { left: -7.9, right: 7.9, bottom: 0.85 }),
  CODE = regionBox('full', { right: 2.05, top: 0.7 }),
  CARD = regionBox('full', { left: 2.35, top: 0.7 });
const OPTIONS = { throw: 'It throws an error', queue: 'It sends the message', return: 'It returns, sends nothing' };

export default class StateMachineExplainer extends Scene {
  static meta = {
    sources: [
      'https://websockets.spec.whatwg.org/#dom-websocket-send',
      'https://github.com/nodejs/undici/blob/v7.30.1/lib/web/websocket/websocket.js',
      'https://github.com/nodejs/undici/blob/v7.30.1/lib/web/websocket/connection.js',
    ],
    claims: [
      {
        says: 'sends only in OPEN',
        test: 'model.test.ts: Node’s own WebSocket does what the model says, in every state the live step reaches',
      },
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('when', 'When send() is called', [
      ['connecting', 'Right after new WebSocket()'],
      ['closing', 'Right after close()'],
    ]),
  ];
  override state: SocketState = socketStart();
  /** The socket's card, rebuilt from scene.state at every sync. */
  readout!: View<Card>;

  override async construct() {
    const which = settingsOf(this, StateMachineExplainer).when,
      s = stage(this, { headingSize: 0.6, style: 'dracula' });
    // Where the page's machine starts: a new socket, or one whose open handler has sent "hi".
    const start: SocketState = which === 'connecting' ? socketStart() : { ...socketReplay(['server accepts', 'send()']), event: null, result: null, branch: null };
    // The program's send() on the asked-about line, run on the model: what the reader predicts.
    const calls: SocketEvent[] = which === 'connecting' ? ['send()'] : ['close()', 'send()'];
    const asked = socketReplay(calls, start);
    if (!asked.branch) throw new Error('The reader’s program must end in send()');
    await frames(s, which, { options: Object.values(OPTIONS), answer: OPTIONS[asked.branch] });

    const said = answerOf(this);
    await this.step('answer', {
      title: `send() in ${asked.ready}`,
      line: 'Match the ring on the diagram to the boxed branch in the code.',
      caption:
        which === 'connecting'
          ? `${said}. The ring marks CONNECTING. The client is still asking the server to open the connection. The first check throws at the boxed line before “bye” reaches the queue. Catching the error lets your code continue. What will the server receive if you do not call send() again?`
          : `${said}. Calling close() moves the ring to CLOSING before the server replies. Read the checks in order. The first check asks whether the socket is still CONNECTING, so it skips the throw here. The second detects CLOSING and returns before “bye” reaches the queue. The server still has just “hi”.`,
    });
    await s.clear();
    const d = await s.show({ source: SOURCE }, { box: DIAGRAM });
    this.state = start;
    // send()'s code is drawn once; what the socket ran is boxed over it by the branch view.
    // Its lit bar is on the branch the last event ran, so the panel is a view of the state too.
    const codeView = s.view((st, _shown, drawing) => {
        const lines = st.branch && BRANCH_LINES[st.branch];
        return code(drawing, SEND_LINES, { at: CODE, size: 0.19, key: 'code', lit: lines ? { lines: [lines[0]!, lines.at(-1)!], as: 'run' } : null });
      });
    await s.enter(codeView, { runTime: 0.4 });
    const codeLines = () => codeView.current.code.lines;
    // The card shows the state, not a copy of it: each sync rebuilds it from scene.state.
    const readout = (this.readout = s.view((st, _shown, drawing) => drawSocketCard(drawing, st, CARD)));
    await s.enter(readout, { runTime: 0.35, shift: [0, -0.08] });

    const spans = branchSpans(codeView.current.code);
    // Three pictures of the socket's state, each its own view so each change is its own region. The
    // drawn diagram takes the live one's place: the live diagram stays the source of geometry and of
    // the diagram's description, and the reader sees the state's picture.
    const diagram = s.view((st) => drawTrails(d, st));
    const ring = s.view((st) => drawRing(d, st));
    const branch = s.view((st) => drawBranch(st, spans));
    s.keep(diagram);
    s.keep(ring, { describe: () => `A ring around ${this.state.ready}, the readyState the socket is in` });
    s.keep(branch, {
      describe: () => {
        const st = this.state;
        if (st.branch === 'throw') return 'A red box around the throw in send(): readyState is CONNECTING';
        if (st.branch === 'return') return `A box around send()'s return: readyState is ${st.ready}, not OPEN`;
        if (st.branch === 'queue') return 'A box around the line that queues the message: readyState is OPEN';
        return '';
      },
    });
    this.add(diagram, branch, ring);
    d.showBy(diagram);
    await this.play(new Create(ring.current.find(`socket:ring:${start.ready}`)!, { runTime: RING.runTime }));

    const machine = new Machine(this, {
      events: SOCKET_EVENTS,
      next: socketNext,
      bound: socketBound,
      views: [diagram, ring, branch, readout, codeView],
      // An event that moves the socket walks its arrow (3.7 s); one that does not lights send()'s branch (1.4 s).
      runTime: ({ before, after }) => (after.ready !== before.ready ? 3.66 : 1.35),
      transition: t => {
        const { before, after } = t;
        const g = t.choreograph(diagram), o = t.choreograph(ring), c = t.choreograph(branch), k = t.choreograph(readout), p = t.choreograph(codeView);
        // Read changes from the event, even when the card formats or translates its values.
        const changed = (['result', 'delivered'] as const).filter(field => before[field] !== after[field]);
        const swap = (field: 'event' | 'ready', duration: number) => {
          if (before[field] === after[field]) return [];
          const id = `socket:${field}`, runTime = duration / 2;
          return [new Succession([k.leave(id, { runTime }), k.enter(id, {}, { runTime })])];
        };
        const branchChanged = before.branch !== after.branch;
        const bar = branchChanged ? [p.morph('code:bar', { runTime: 0.4 })] : [];
        // Both paths start with the event and end with its effect on the card.
        const event = new AnimationGroup([
          ...swap('event', 0.45),
          ...changed.map(field => k.leave(`socket:${field}`, { runTime: 0.45 })),
          k.morph('socket:bar', { runTime: 0.45 }),
          ...(branchChanged && before.branch ? [c.leave(`send:box:${before.branch}`, { runTime: 0.4 })] : []),
          ...(after.branch ? [] : bar),
        ]);
        const result = (runTime: number) => [
          ...changed.map(field => k.enter(`socket:${field}`, {}, { runTime })),
          ...[g, o, c, k, p].map(part => part.rest({ runTime })),
        ];
        if (after.ready === before.ready) {
          // send() stays in this state. Light its branch before revealing the result.
          return new Succession([
            event,
            ...(after.branch && branchChanged
              ? [new AnimationGroup([...bar, c.enter(`send:box:${after.branch}`, { create: true }, { runTime: 0.5 })])]
              : []),
            new AnimationGroup(result(0.4)),
          ]);
        }
        // The socket moves: the event arrives on the card, the ring leaves its state, a token walks
        // the arrow and leaves a trail, and the ring lands where the socket now is.
        const link = d.link(before.ready, after.ready);
        // The token rides just above the arrow, so it passes over the arrow's label rather than through it.
        const walk = g.travel('walk:token', walkToken(d), link.route.copy().shift([0, 0.24]), { appear: 0.18, move: 0.8, leave: 0.18 });
        return new Succession([
          event,
          o.leave(`socket:ring:${before.ready}`, { runTime: 0.35 }),
          walk.appear,
          new AnimationGroup([walk.move, g.morph('diagram', { runTime: 0.8 })]),
          walk.leave,
          new AnimationGroup([
            o.enter(`socket:ring:${after.ready}`, { create: true }, { runTime: 0.8 }),
            ...swap('ready', 0.8),
            ...result(0.8),
          ]),
        ]);
      },
    });

    await machine.sendSequence(calls);
    // A phone opens on the check send() failed and the line it ran, which is the answer.
    const checks = { throw: [2, 3], return: [8, 9, 10, 11], queue: [] };
    const ran = [...checks[asked.branch], ...BRANCH_LINES[asked.branch]];
    s.opening(...ran.map((i) => codeLines()[i]!), branch.current.find(`send:box:${this.state.branch}`)!);
    if (which === 'connecting') {
      const comparison = machine.preview(['server accepts', 'send()', 'close()', 'send()']);
      await this.step('open', {
        title: 'The server accepts: OPEN',
        predict: {
          prompt: 'One send() now and one just after close() both return normally. How many more messages reach this server?',
          options: ['0', '1', '2'],
          answer: String(comparison.at(-1)!.delivered - comparison[0].delivered),
          reveal: 'send',
        },
        line: 'Check the message count when the open event fires.',
        caption: 'The ring moves from CONNECTING to OPEN, but Server got stays at zero. The throw left nothing queued for the open event to release. Which event could change the count without moving the ring?',
      });
      await machine.send('server accepts');
      await this.step('send', {
        title: 'Only the OPEN call adds a message',
        line: 'Press close(), then send(): what happens now?',
        caption: 'The ring stays on OPEN while Server got rises from zero to one. The boxed line queues the message. Press close(), then send() again. Which line is boxed when the count stays at one? A normal return alone cannot confirm delivery.',
      });
      await machine.send('send()');
    } else {
      await this.step('closed', {
        title: 'The server answers: CLOSED',
        line: 'Try send() or close(). Watch readyState and the message count.',
        caption: 'CLOSING and CLOSED show the same server count. Only “hi” arrived. The close event finishes the handshake without delivering “bye”. Try send() in CLOSED. The same early return that ran in CLOSING still applies.',
      });
      await machine.send('server answers close()');
    }
    s.opening(...codeLines(), diagram.current.find('diagram')!, ring.current.find(`socket:ring:${this.state.ready}`)!, readout.current);
  }
}
