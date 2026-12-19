import type { Card, DrawContext } from '../../../explain/drawing.ts';
import { programExample, RING, drawSocketCard, drawTrails, drawRing, drawBranch, walkToken } from './picture.ts';
import { Create, AnimationGroup, Succession, keyed } from '../../../src/index.ts';
import { studio, type View } from '../../../explain/testing.ts';
import { explain, setting } from '../../../explain/index.ts';
import { regionBox, Machine } from '../../../explain/drawing.ts';
import { SOCKET_EVENTS, socketNext, socketBound, socketReplay, socketStart } from './model.ts';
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
  CODE = regionBox('full', { right: 0.55, top: 0.7 }),
  CARD = regionBox('full', { left: 0.8, top: 0.7 });
const OPTIONS = { throw: 'It throws an error', queue: 'It queues the message', return: 'It returns, sends nothing' };

export default explain({
  meta: {
    sources: [
      'https://websockets.spec.whatwg.org/#dom-websocket-send',
      'https://github.com/nodejs/undici/blob/v7.30.1/lib/web/websocket/websocket.js',
      'https://github.com/nodejs/undici/blob/v7.30.1/lib/web/websocket/connection.js',
    ],
    claims: [
      {
        says: 'queues only in OPEN',
        test: 'model.test.ts: Node’s own WebSocket does what the model says, in every state the live step reaches',
      },
    ],
  },
  settings: [
    setting('when', 'When send() is called', [
      ['connecting', 'Right after new WebSocket()'],
      ['closing', 'Right after close()'],
    ]),
  ],
  headingSize: 0.6, style: 'dracula',
  model: (): SocketState => socketStart(),
  narrative(say, options) {
    const which = options.when;
    // Where the page's machine starts: a new socket, or one whose open handler has sent "hi".
    const start: SocketState = which === 'connecting' ? socketStart() : { ...socketReplay(['server accepts', 'send()']), event: null, result: null, branch: null };
    // The program's send() on the asked-about line, run on the model: what the reader predicts.
    const calls: SocketEvent[] = which === 'connecting' ? ['send()'] : ['close()', 'send()'];
    const asked = socketReplay(calls, start);
    if (!asked.branch) throw new Error('The reader’s program must end in send()');
    const branch = asked.branch;
    say('ask', {
      ...programExample(which),
      title: `Where did “bye” go?`,
      line: 'Predict what happens to "bye", then try the other timing.',
      caption:
        which === 'connecting'
          ? 'Your chat client has one last word for the server. You create a WebSocket and immediately call ws.send("bye"). The program has a socket object. The server hasn’t even answered yet.\n\nWill the socket hold on to that word until the connection is ready?'
          : 'Your chat client waits for the WebSocket to open, sends “hi” and calls close(). Then, in the very same handler, it calls send("bye"). Neither send throws.\n\nThe server receives just “hi”. How could the second message go missing before the server even answered the close request?',
      predict: { options: Object.values(OPTIONS), answer: OPTIONS[branch] },
    });

    const said = this.answer;
    say('answer', {
      render: paintAnswer,
      title: `What send() finds in ${asked.ready}`,
      line: 'Check the result and server count, then read the boxed code.',
      caption:
        which === 'connecting'
          ? `${said}.\n\nThe socket’s readyState still reads CONNECTING. The first check in Node’s send() throws before it can put “bye” in the outgoing queue. You can catch the exception and let the program keep running. What happens to “bye” when the server finally answers?`
          : `${said}.\n\nCalling close() changes readyState from OPEN to CLOSING immediately. “hi” reached the queue while the socket was OPEN. “bye” gets past the check for CONNECTING, then a second check returns before it reaches the queue. Both sends look successful to the caller.`,
    });
    if (which === 'connecting') {
      const comparison = socketReplay(['server accepts', 'send()', 'close()', 'send()'], asked);
      say('open', {
        render: paintOpen,
        title: `The server accepts the connection`,
        predict: {
          prompt: 'One send() now and one just after close() both return normally. How many more messages reach this server?',
          options: ['0', '1', '2'],
          answer: String(comparison.delivered - asked.delivered),
          reveal: 'send',
        },
        line: 'Check the message count when the open event fires.',
        caption: `The open event fires. The test server’s count is still zero. The exception left nothing in the queue for the socket to send.\n\nYou can keep the word yourself and call send() again now. Consider two new calls, one just before close() and one just after it. Both will return normally.`,
      });
      say('send', {
        render: paintSend,
        title: `One line makes the difference`,
        line: 'Press close(), then send(): what happens now?',
        caption: `The boxed line queues the message while the socket is OPEN. The server count stays at zero until the test server receives it. Try close() and then send() again. In CLOSING, send() returns without queueing another message. The count stays at one.\n\nTo send a farewell, wait for open and put send("bye") before close(). Even then the network can fail after queueing. If you need to know the server got that particular message, have it send back an acknowledgement.`,
      });
    } else {
      say('closed', {
        render: paintClosed,
        title: `The last chance was before close()`,
        line: 'Try send() or close(). Watch readyState and the message count.',
        caption: `The closing handshake finishes. The socket is CLOSED. A send here takes the same early return as in CLOSING. The test server’s entire conversation was “hi”.\n\nMove send("bye") up one line, before close(), and both words enter the queue. A network failure could still lose a queued message. If you need evidence of receipt, ask the server to acknowledge that message before you close.`,
      });
    }

    const { scene: canvas, stage: s } = studio(this);
    let readout: View<Card, SocketState, object>;
    let machine: Machine<SocketState, "send()" | "close()" | "server accepts" | "server answers close()">;

    async function paintAnswer() {
      const d = await s.action({ draw: s.show({ source: SOURCE }, { box: DIAGRAM }) });
      canvas.state = start;
      await s.action({ add: keyed((st: SocketState, drawing: DrawContext) => drawBranch(st, drawing, CODE), 'send:branch'), runTime: 0.3 });
      readout = await s.action({ add: (st, drawing) => drawSocketCard(drawing, st, CARD), runTime: 0.35, shift: [0, -0.08] });

      Object.assign(canvas, { readout });
      // Keep the diagram’s geometry while the socket traces its path, moves
      // its ring and highlights the branch of send() that ran.
      const diagram = await s.action({ add: st => drawTrails(d, st), runTime: 0 });
      await s.action({ add: st => drawRing(d, st), runTime: 0, describe: () => {
          const st = canvas.state;
          const ring = `A ring around ${st.ready}, the readyState the socket is in`;
          if (st.branch === 'throw') return ring + '. A red box around the throw in send(): readyState is CONNECTING';
          if (st.branch === 'return') return `${ring}. A box around send()'s return: readyState is ${st.ready}, not OPEN`;
          if (st.branch === 'queue') return ring + '. A box around the line that queues the message: readyState is OPEN';
          return ring;
        },
      });
      d.showBy(diagram);
      await canvas.play(new Create(canvas.find(`socket:ring:${start.ready}`)!, { runTime: RING.runTime }));

      machine = new Machine(canvas, {
        events: SOCKET_EVENTS,
        next: socketNext,
        bound: socketBound,
        // Receipt gets its own beat after queueing, including on a repeated send().
        runTime: ({ before, after }) => (after.ready !== before.ready ? 3.66 : after.delivered !== before.delivered ? 2.4 : 1.35),
        transition: t => {
          const { before, after } = t;
          const g = t.choreograph('diagram'), o = t.choreograph(`socket:ring:${before.ready}`),
            c = t.choreograph('send:branch'), k = t.choreograph('socket:ready');
          // Read changes from the event, even when the card formats or translates its values.
          const resultChanged = before.result !== after.result;
          const swap = (field: 'event' | 'ready', duration: number) => {
            if (before[field] === after[field]) return [];
            const id = `socket:${field}`, runTime = duration / 2;
            return [new Succession([k.leave(id, { runTime }), k.enter(id, {}, { runTime })])];
          };
          const branchChanged = before.branch !== after.branch;
          // The early return survives CLOSING → CLOSED. Keep its panel and text
          // still, changing only the tint and outline when send() actually runs.
          const keepSource = c.has('send:source', 'from') && c.has('send:source', 'to');
          const receipt = before.delivered === after.delivered ? [] : [
            new AnimationGroup([], { runTime: 0.4 }),
            k.leave('socket:delivered', { runTime: 0.3 }),
            k.enter('socket:delivered', {}, { runTime: 0.35 }),
          ];
          // Both paths start with the event and end with its effect on the card.
          const event = new AnimationGroup([
            ...swap('event', 0.45),
            ...(resultChanged ? [k.leave('socket:result', { runTime: 0.45 })] : []),
            k.morph('socket:bar', { runTime: 0.45 }),
            ...(branchChanged || after.ready !== before.ready
              ? c.keys('from').filter(key => !c.has(key, 'to')).map(key => c.leave(key, { runTime: 0.4 })) : []),
          ]);
          const result = (runTime: number) => [
            ...(resultChanged ? [k.enter('socket:result', {}, { runTime })] : []),
            ...[g, o, c, k].map(part => part.rest({ runTime })),
          ];
          if (after.ready === before.ready) {
            // send() stays in this state. Light its branch before revealing the result.
            return new Succession([
              event,
              ...(after.branch && branchChanged
                ? [new AnimationGroup([
                    keepSource ? c.morph('send:source', { runTime: 0.35 }) : c.enter('send:source', {}, { runTime: 0.35 }),
                    c.enter(`send:box:${after.branch}`, { create: true }, { runTime: 0.5 }),
                  ])]
                : []),
              new AnimationGroup(result(0.4)),
              ...receipt,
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
      s.opening(readout.current);
    }

    async function paintOpen() {
      await machine.send('server accepts');
      focusSocket();
    }

    async function paintSend() {
      await machine.send('send()');
      focusSocket();
    }

    async function paintClosed() {
      await machine.send('server answers close()');
      focusSocket();
    }

    function focusSocket() {
      if (canvas.state.event === 'server accepts') s.opening(readout.current);
      else s.opening('diagram', 'send:branch', readout.current);
    }
  },
});
