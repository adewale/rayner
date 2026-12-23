# Why can an older search replace the latest result?

- **Reader:** writes front-end code that starts a request whenever the query changes and shows its result, and knows promises resolve asynchronously; has not asked what happens when responses land out of order.
- **Answer:** An older search can finish last, and an unguarded handler publishes whatever finishes last
- **Changed condition:** which search answers first. If the latest search answers first, the unguarded page ends on the older result. With First reply set to Oldest search, both pages end on the latest result. Look one reply earlier to catch the stale result that briefly appeared on the unguarded page.
- **Reader's own work:** find the reply that distinguishes two pages with identical final results, choose which search answers first, compare the counts kept by a text check and a ticket check when the query repeats, then try landing A before and after launching B in the page-only experiment; then the two check questions, a repeated query (tickets, not text) and a failed newest request (the guard is no fallback policy).
- **Checked against:** real JavaScript promises resolved in chosen orders through the same `createSearch` handler the code panel prints: `model.test.ts` runs both completion orders, three requests resolved in reverse order with distinct hit counts, and the check questions' cases (repeated query text, a failing newest request) through it, checks the printed ticket check against the executed handler, and runs every state the race machines explore (10 per rule) through real promises to get the same page; `scene.test.ts` checks the chart scenarios of `fixtures/latest-search-view.ts` and the public story, and `fidelity.ts` holds each step's state to an independent expectation. No network latency is measured.
- **Grounding:** live: JavaScript promises resolved in chosen orders, through the handler the page prints
- **Leaves out:** network timing; debounce, cancellation, retries, loading states, error display and fallback policy; an application that keeps earlier results on the page; failed requests in the drawn scenarios.

## Check yourself

1. The user enters a query, changes it, then restores the first query. Those requests take tickets 1, 2 and 3. Request 3 finishes first; request 1 finishes last. Should request 1 be published because its query text matches the current input?
   No. The current request is ticket 3. Ticket 1 is an older request with the same text. It may contain older data. Compare request tickets, not query strings, and leave request 3’s result on the page.
2. Suppose the newest request fails, then an older successful request arrives. Does the ticket guard publish the older result as a fallback?
   No. Its ticket is still stale. The guard enforces which request may publish; it does not choose a fallback or handle the newest request’s error. An application needs an explicit error or fallback policy.

## Why this explainer

The bug is common and hard to see: both requests succeed, and the page simply shows whichever finished last. The explainer makes the difference between request order and completion order visible as a timeline, a bar per search from the edit to the reply and a page track beneath that changes at each landing, so the reader sees the page follow the order the bars end while what the user wants follows the order they start.

The fix is a ticket per request and the latest ticket kept beside the handler; a response publishes only if its ticket is still the latest. The guarded track is drawn under the unguarded one so the reader sees the stale landing crossed out. The ticket belongs to the request, not its query text, which is why the table repeats a query and the first question returns to the original search. The counts are example data. The repeated query returns different counts so an outdated answer is visible.

The timeline counts events. The page replays a chosen order synchronously. The tests resolve real promises in the same order, and the fidelity check compares the writes and each displayed decision against those promise results. The two timelines are machines over the same handler, one per rule, so `rayner check` explores every interleaving, including A landing before B starts, which no drawn scenario shows. The older-first scenario is kept because its final displays match: comparing whole publication histories shows the guard still matters there.

Try a map instead. Pan north, south, then north again. A reply from the first view matches the current coordinates. Only a request identifier distinguishes the two visits.

The last experiment removes the timeline. Two blank pages can hide different requests in flight. Try the same landing on both and the difference becomes visible.
