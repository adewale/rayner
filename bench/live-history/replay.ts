// Run with node --expose-gc bench/live-history/replay.ts. No browser or scene rendering is measured.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { Scene } from '../../src/scene.ts';
import { NullSink } from '../../src/timeline.ts';
import { Machine } from '../../explain/machine.ts';
import { acceptedLog, acceptedLogEnd } from '../../tools/lib/explain-event-log.ts';

if (!global.gc) throw new Error('run with --expose-gc');
const gc = () => { for (let i = 0; i < 3; i++) global.gc!(); };
const percentile = (ns: number[], q: number) => ns.toSorted((a, b) => a - b)[Math.floor((ns.length - 1) * q)]!;
const rows = [];
for (const shape of ['counter', 'growing'] as const) for (const length of [64, 512, 2048]) for (const mode of ['intermediate', 'endpoint'] as const) {
  const start: { n: number; values?: number[] } = shape === 'counter' ? { n: 0 } : { n: 0, values: [] };
  const machine = new Machine<typeof start, string>(Object.assign(new Scene(new NullSink()), { state: start }), {
    start, events: ['again'], views: [], next: st => ({ n: st.n + 1, ...('values' in st ? { values: [...st.values!, st.n] } : {}) }),
  });
  const log = Array<string>(length).fill('again');
  const read = mode === 'intermediate' ? (log: string[]) => { const result = acceptedLog(machine as unknown as Machine<object, string>, start, log); return { result, state: result.states.at(-1)! }; }
    : (log: string[]) => { const result = acceptedLogEnd(machine as unknown as Machine<object, string>, start, log); return { result, state: result.state }; };
  for (let i = 0; i < 5; i++) read(log);
  const times = [];
  for (let i = 0; i < 25; i++) {
    const began = performance.now();
    // Isolate two full replays, as the original reader's sendEvent and drawLive did.
    // The updated reader carries the endpoint on append instead; browser.ts measures that path.
    const before = read(log).state;
    const after = read([...log, 'again']).state;
    times.push(performance.now() - began);
    assert.equal((before as typeof start).n, length);
    assert.equal((after as typeof start).n, length + 1);
  }
  gc();
  const bytesBefore = process.memoryUsage().heapUsed;
  let held: ReturnType<typeof read> | null = read(log);
  gc();
  const retainedBytes = process.memoryUsage().heapUsed - bytesBefore;
  assert.equal((held.state as typeof start).n, length);
  held = null;
  gc();
  rows.push({ shape, length, mode, medianMs: percentile(times, .5), p95Ms: percentile(times, .95), retainedBytes });
}
console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch, samples: 25, rows }, null, 2));
