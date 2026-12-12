# Reader history cost

These bounded inputs investigate the audit's resource observation; they do not establish a production latency failure or a universal press budget. No history or URL limit is introduced.

`replay.ts` isolates model validation in Node. For identical event lists it compares `acceptedLog` (the diagnostic API, which intentionally returns every intermediate state) with `acceptedLogEnd` (the reader's endpoint-only fold). Both keep the longest accepted prefix and the exact first stop. The growing input appends one array entry per event, making repeated full replay quadratic in reducer work and intermediate retained array elements. Its retained-result measurement is **not a player leak measurement**: the old player discarded the intermediate array after reading its endpoint.

`browser.ts` builds and serves the same small synthetic scene from either checkout. It opens histories of 64, 512 and 2,048 events, then measures 25 sequential appends after one warmup, at 1180 × 900 with each motion preference. The counter is constant-size model state; the deliberately adversarial growing model copies its entire array on every event. The script verifies the final count and full URL log. It measures click to completed DOM picture, reducer calls, and post-GC V8 used heap at the loaded link, after all 26 appends and after Reset. It waits for outgoing SVG fades before heap collection. This excludes paint latency, native browser memory and operating-system memory. There is no CPU throttling.

```sh
node --expose-gc bench/live-history/replay.ts
node bench/live-history/browser.ts
node bench/live-history/browser.ts --root /path/to/baseline-checkout
EXPLAIN_BROWSER=1 node --test test/browser/explain-live-keyboard.test.ts
```

For the recorded comparison, the baseline was an isolated `git archive c11eb99b395fb60883f32e1961234e81be798db5` checkout with the same installed dependencies. The repaired reader used this branch. The fixture, log lengths, sample order and browser were identical. Measurements ran sequentially on the same shared Linux x64 container with Node 24.22.1; normal shared-host timing and GC noise remain. `results-2026-12-11.json` preserves both browser runs and the paired helper run.

## Recorded measurements

Chromium 156.0.8078.79, before → repaired, median / p95 milliseconds to the completed DOM picture:

| Model | Initial history | Motion | Before | Repaired |
| --- | ---: | --- | ---: | ---: |
| counter | 64 | reduce | 4.8 / 7.4 | 4.2 / 11.4 |
| counter | 64 | no-preference | 9.7 / 13.9 | 10.2 / 14.3 |
| counter | 512 | reduce | 7.1 / 12.5 | 5.6 / 9.6 |
| counter | 512 | no-preference | 9.0 / 14.7 | 6.4 / 16.3 |
| counter | 2048 | reduce | 10.4 / 16.5 | 6.7 / 9.2 |
| counter | 2048 | no-preference | 11.0 / 16.2 | 17.1 / 27.0 |
| growing | 64 | reduce | 4.3 / 10.8 | 6.2 / 15.1 |
| growing | 64 | no-preference | 13.5 / 40.0 | 10.6 / 17.9 |
| growing | 512 | reduce | 15.0 / 31.2 | 11.2 / 21.4 |
| growing | 512 | no-preference | 10.9 / 23.0 | 8.0 / 20.7 |
| growing | 2048 | reduce | 22.2 / 88.5 | 10.8 / 27.9 |
| growing | 2048 | no-preference | 21.4 / 28.5 | 13.2 / 30.1 |

All repaired appends called the reducer four times, independent of the initial history length. Baseline measured appends called it 136–184, 1,032–1,080 and 4,104–4,152 times respectively. The latency results vary: the long growing input improves in median, while the long counter's normal-motion row is slower. The stable conclusion is avoided reducer work; these timings do not establish a general speed multiplier.

Post-GC browser JS heap stays similar. For the 2,048-event growing model, before/repaired heap was 7.56/7.57 MB at the link, 8.13–8.15/8.14–8.17 MB after 26 appends, and 7.39/7.39–7.40 MB after Reset (decimal MB, range over motion preferences). This run establishes neither a retained-memory leak nor an overall-memory improvement.

The separate Node helper comparison retained a 2,048-event growing diagnostic result at 25,664,616 bytes and its endpoint-only result at 48,616 bytes. Two full replays took median/p95 26.82/36.22 ms with intermediate states and 10.30/12.91 ms with endpoints. Both still perform every reducer transition; the browser's append path avoids that replay altogether. Small retained-byte deltas are sensitive to GC noise.

## Why the reader carries an endpoint

The old reader replayed the whole model history in both `sendEvent` and `drawLive`, even when a held rendering session could play only the new event. The reader now retains one validated endpoint, associated with its live origin and immutable current log. A send validates against that endpoint, then carries the accepted next state into the new log. The row still asks every offered event for its current outcome. Undo, Reset, navigation and links invalidate or replace the endpoint; links still validate their full prefix and report refused, beyond-story and unknown suffixes. Animation-session reuse remains a separate decision.

The browser regression asserts bounded reducer calls for appends at two different history lengths and compares actual pictures with fresh full replays for both state shapes. It also covers normalized suffixes, Back, Undo and Reset. A deliberate change restoring full-prefix validation rejected at a 16-event counter history with 37 reducer calls, while production passes with constant validation work. Native Enter and Space tests separately prove focus, actual state changes, refusal announcements and event order at both reader widths and both motion preferences. Replacing all event children again rejected the original focus regression on its first Enter.

The full history contract is preserved. Copying/encoding logs, writing browser history, comparing a rendering-session prefix, and forming picture-cache keys still take work proportional to history length. A cache of eight pictures bounds the picture count, not the bytes of its keys or the current model. Fresh links and nonappend actions still replay; arbitrary author reducers, model sizes, scene execution and browser history have no general latency or total-memory bound. The new reader avoids replaying old reducer transitions on an ordinary append and avoids retaining intermediate replay states when it needs only the endpoint.
