# What is a statechart, and why use one instead of a state machine?

- **Reader:** a programmer who can read a box-and-arrow state machine, or will after the first step, and has heard of statecharts (perhaps through XState) without knowing what they add.
- **Answer:** A statechart is a state machine whose states can contain other states, active one at a time or several at once
- **Changed condition:** no setting changes the outcome. The explainer compares instead: each machine drawn flat and as a statechart, with their counts of boxes and transitions, and the same events sent through the media player's statechart and its flattened version, which end in the same states.
- **Reader's own work:** predict how many arrows a power button adds, how many states a flat machine with the frother needs, and what a third feature costs the flat player; trace STOP and POWER_OFF from the same starting point, then compare both players after each event in Details; replay the events that reach brewing and the frothing frother; answer the check questions.
- **Checked against:** XState 5.33.3. `oracle/statecharts.ts` explores each drawn chart (the coffee machine, the media player, the player boxed inside on, and the coffee machine with the frother) with XState alone, recorded in `fixtures/statecharts-xstate.json`; `model.test.ts` compares the model's reachable configurations, transitions, handled events, the scripted runs and generated event sequences with it. The player with three to five features and the check questions' frother charts are checked by the model's own tests and `answers.ts`, not by XState.
- **Grounding:** recorded: XState 5.33.3
- **Leaves out:** guards, actions, history, final states and delays; Statemate's transition priorities, which differ from the inner-state-first rule of XState and SCXML used here; more than two independent features drawn (the count tests go to five); the frother charts the check questions ask about, which no step draws. The missing POWER_OFF is a deliberately incomplete hand copy, not a real appliance's behaviour.

## Check yourself

1. Suppose the frother had its own power, so FROTH and STOP work whether the coffee machine is on or off. Where does the frother region go now, and how many states does the flat machine need?
   Outside on, beside the whole machine: since the frother works whether the machine is off or on, it becomes a region next to the off-and-on machine, and the statechart’s top level splits in two. Flat, every one of the machine’s 5 states pairs with still or frothing, off included: 10 states where the frother inside on needed 9.
2. Now the frother runs on the brewing steam, so it can be still or frothing only while brewing, and leaving brewing stops it. What are the flat machine’s state names? Do their two words still vary independently, and where does the frother go?
   The names are off, idle, grinding, brewing · still, brewing · frothing and ready: 6 states. Only the brewing states have two words, so the words are not independent and a region does not fit. The frother goes inside brewing as a box of two states, which makes brewing a parent: nesting again. The statechart draws 8 transitions where the flat machine draws 13.
3. In the frother step the machine is grinding while the frother is frothing. Imagine switching the power off and on again. Is the frother still frothing?
   No. POWER_OFF is taken by on, which leaves both regions; POWER_ON enters on again, and each region starts at its start dot: idle and still. Nothing in the chart remembers where a region was when the machine went off.

## Why this explainer

The missing POWER_OFF arrow and the frother test different design decisions on one machine. Put a shared exit on the parent. Give the frother a region of its own because it can run at any stage. STOP tests that independence. POWER_OFF tests the shared exit.

Details uses a player to check whether changing the drawing changes the behaviour. Each row compares the same event on the flat machine and the chart. The answers in `answers.ts` check how the counts change when a feature depends on a particular state.
