# Why do buses bunch up?

- **Reader:** A passenger who suspects the driver behind is speeding.
- **Answer:** A late bus picks up more people and loses time while the bus behind picks up fewer and catches up
- **Changed condition:** At three seconds per rider the sixth gap is 45 seconds. Cut boarding to one second and it grows to 193 seconds.
- **Reader's own work:** Compare both waits to the five-minute ticks, count riders, subtract boarding times and carry the gap to the next stop.
- **Checked against:** Nothing external. Hand calculations and an independent clock that assigns individual arrivals to buses for delays from zero through sixty seconds. See `model.test.ts`.
- **Grounding:** none
- **Leaves out:** Real traffic observations, variable demand, riders joining during boarding, alighting, overtaking, holding and capacity limits. The calculation ends at the sixth arrival before another boarding could put two buses in one berth.

## Check yourself

1. What would happen if the light let both buses through on time?
   Both gaps would stay at five minutes. Each bus would pick up 20 riders and spend the same time boarding.
2. At another stop A boards twelve people and B boards nine. Each takes two seconds. How much does B gain?
   Six seconds. The three extra riders on A each cost two seconds.

## Why this explainer

The stopwatch at stop six measures a puzzle. Rewinding shows where one minute went. At stop one hold the bars still while people and boarding times appear underneath. The last row gives the history of the wait a passenger measures.
