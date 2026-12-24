# What does a circuit breaker do with the next request?

- **Reader:** A developer whose service calls another service that can fail.
- **Answer:** Once failures in a row reach the threshold, the breaker turns requests away without calling the service
- **Changed condition:** Open the breaker after two failures in a row, or after three.
- **Reader's own work:** Predict what happens to the request after the last failure. Then follow the marked state through open, half-open and closed.
- **Checked against:** Martin Fowler's description of the pattern. `model.test.ts` holds its sentences one by one: the trip at the threshold, the reset on success, the error without a call while open, and the trial call after the timeout.
- **Grounding:** read: Martin Fowler's Circuit Breaker article (2014)
- **Leaves out:** Real timeouts, concurrent requests, and what counts as a failure. The timeout here is an event, not a clock.

## Check yourself

1. The threshold is three. The service fails twice, succeeds once and fails twice more. Is the breaker open?
   No. The success put the count back to zero, so the breaker has counted two failures in a row.
2. The breaker is half-open and the trial request fails. How many more failures does it take to open the breaker?
   None. A failed trial opens the breaker at once and restarts the timeout, whatever the threshold.
3. While the breaker is open, ten requests arrive. How many does the service receive?
   None. The breaker answers each one with an error and never calls the service.

## Why this explainer

A breaker that is open and a breaker that is closed look the same from outside until a request arrives. The diagram marks the state, and the counts show which requests the service never saw.
