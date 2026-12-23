import { explain, setting } from '../../../explain/index.ts';
import { card } from '../../../explain/drawing.ts';
import { isRefusal } from '../../../explain/model.ts';
import { breakerNext, breakerStart, type BreakerEvent } from './model.ts';

// The picture is a Mermaid state diagram. Its states are named here as the diagram names them, so the
// drawing can mark the one the breaker is in.
const STATE = { closed: 'Closed', open: 'Open', 'half-open': 'HalfOpen' } as const;
const SOURCE = `stateDiagram-v2
  direction LR
  state "Half-open" as HalfOpen
  [*] --> Closed
  Closed --> Open: trips
  Open --> HalfOpen: timeout over
  HalfOpen --> Closed: trial succeeds
  HalfOpen --> Open: trial fails`;

export default explain({
  meta: { sources: ['https://martinfowler.com/bliki/CircuitBreaker.html'] },
  settings: [setting('threshold', 'Failures that open it', ['2', '3'], '3')],
  // Declared diagrams are captured once (rayner snapshots, or preview) into scene.snapshots/.
  diagrams: { breaker: { source: SOURCE, box: [-7.3, -1.15, 7.3, 3.25] } },
  model: (options) => breakerStart(Number(options.threshold)),
  draw: (b, drawing) => ({
    states: drawing.diagram('breaker', { marks: [STATE[b.phase]] }),
    counts: card(drawing, [
      ['Failures in a row', `${b.failures} of ${b.threshold}`],
      ['Requests the service received', b.reached],
      ['Requests turned away', b.refused],
    ], { at: [0, -2.66], width: 9.4, size: 0.54, key: 'counts' }),
  }),
  describe: (b) => `The breaker is ${b.phase}. ${b.failures} of ${b.threshold} failures in a row. The service received ${b.reached} requests and the breaker turned away ${b.refused}.`,
  narrative(say, options) {
    const threshold = Number(options.threshold);
    const failing = Array<BreakerEvent>(threshold - 1).fill('failure');
    // Each step shows the model after more events. The model decides; the story only reports.
    let breaker = breakerStart(threshold);
    const after = (...events: BreakerEvent[]) => {
      for (const event of events) {
        const next = breakerNext(breaker, event);
        if (isRefusal(next)) throw new Error(`${event}: ${next.reason}`);
        breaker = next;
      }
      return breaker;
    };
    say('closed', {
      title: 'What happens to the next request?',
      line: `The service has failed ${threshold} times in a row.`,
      caption: `Your checkout calls a payment service. Tonight that service is timing out, and every caller that waits for it ties up a thread of your own.\n\nSo a circuit breaker stands in front of the service and counts failures in a row. This one opens after ${threshold}. Suppose it has just counted ${threshold}. What happens to the request that arrives next?`,
      predict: { options: ['The service receives it', 'The breaker turns it away'], answer: 'The breaker turns it away', reveal: 'refused' },
    });
    say('counting', {
      state: after(...failing),
      title: 'Closed, and counting',
      line: `${failing.length} ${failing.length === 1 ? 'failure' : 'failures'} so far, and every request still gets through.`,
      caption: `While the breaker is closed, each request reaches the service. The service fails ${failing.length === 1 ? 'once' : `${failing.length} times`}, and the breaker counts. A success now would put the count back to zero.`,
    });
    say('open', {
      state: after('failure'),
      title: 'The breaker opens',
      line: 'Watch the marked state move.',
      caption: `Failure number ${threshold} reaches the threshold. The breaker opens. The service has now received ${threshold} requests.`,
    });
    say('refused', {
      state: after('success'),
      title: 'The breaker turns the request away',
      line: 'The service would have answered this one.',
      caption: `The next request arrives. The breaker answers it with an error at once, and the service is never called. The count of requests it received stays at ${threshold}.\n\n${this.answer}. Callers stop waiting, and the service gets room to recover.`,
    });
    say('trial', {
      state: after('timeout'),
      title: 'Half-open: one trial',
      line: 'The timeout has run out.',
      caption: 'After a timeout the breaker lets one request through as a trial. It does not trust the service yet. If the trial fails, the breaker opens again and the timeout restarts.',
    });
    say('reset', {
      state: after('success'),
      title: 'A success closes it',
      line: 'The count of failures is back to zero.',
      caption: 'The trial succeeds. The breaker closes and starts counting from zero again.',
    });
  },
});
