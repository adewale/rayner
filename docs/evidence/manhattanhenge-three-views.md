# A sunset is wide enough to miss

**Manhattanhenge · 42nd Street, 27 May 2026**

Stand at Tudor City and look west. The Sun hangs in the middle of the street, completely above the horizon. Stay put. Two minutes and fourteen seconds later, its centre reaches the horizon. Part of the disc has slipped behind the wall on the right. Which moment would you put on a map?

## How to watch

Open **Watch the Sun enter the gap** and choose **Replay motion**. Look at the street first. At the pause, the orange ray points straight along the street in the little map. The dot on the graph has crossed the vertical line. It still has some way to fall.

Go to **The Sun keeps going**. The ray swings right as the dot reaches the horizontal line. The graph is a trace of the Sun in the sky. Time passes as the dot moves. Its horizontal position tells you how far to look left or right. With reduced motion, the two resting pictures preserve the comparison.

## What each explanation lets you do

| Start here | What it makes easy | What remains hard |
| --- | --- | --- |
| [Wikipedia](https://en.wikipedia.org/wiki/Manhattanhenge) | Recognise the event in photographs. On the satellite view at Park Avenue and 34th Street, compare the solid sunset arrows with the dotted sunrise arrows. The 1811 grid is about 29° off east–west, so look towards 299° for sunset. The opposite view works on winter mornings. | The text distinguishes a full disc from the last edge disappearing. Moving between the seasonal map and a photograph, you have to imagine where the Sun went in the intervening minutes. |
| [Zeke Sikelianos’s Anyhenge](https://zeke.sikelianos.com/anyhenge/) | Start with a street you know. Pan the map and slide through the year until the line fits. That freedom makes a personal question easy to ask, including whether the line ever gets there. | The line gives a direction. It cannot tell you how much of the disc clears the buildings. The choice of instant is hard to discover. |
| Rayner before this iteration | Compare the same evening at street centre and at half Sun, then go forward a day or switch seasons. See why the sequence reverses in July. | Two stills leave the reader to supply the motion. The definition of sunset is fixed in each picture. |
| Rayner now | Follow one descent in three views. Stop at a different part of the disc or raise the skyline. See what stayed fixed. | Two modelled streets, Manhattan and Chicago. The schematic map magnifies sideways movement. Wikipedia gives a better sense of the real place and Anyhenge lets you investigate your own street. |

## What does “sunset” mean?

Under **When is sunset?** keep the street and date fixed and switch between four instants. These numbers come from one Rayner calculation, using a street bearing of 299.026° and a flat horizon. They are model estimates, rounded to show the differences.

| Stop the clock | Elapsed | Centre relative to street | Centre above horizon |
| --- | ---: | ---: | ---: |
| Street centre | 0 s | centred | +0.370° |
| Sunset start, using Anyhenge’s threshold | 37 s | 0.102° right | +0.267° |
| Half Sun | 134 s | 0.367° right | 0.000° |
| Last edge, as described by Wikipedia | 230 s | 0.629° right | −0.263° |

**In the 193 seconds between the two outside sources’ stopping rules, the centre moves 0.527° sideways. The disc is about 0.526° wide.** Two people can agree on the street, the date and the orbit, yet point a whole Sun apart.

I checked [the deployed Anyhenge page](https://anyhenge.ziki.boo/) and [its SunCalc 1.9.0 dependency](https://cdnjs.cloudflare.com/ajax/libs/suncalc/1.9.0/suncalc.min.js) alongside Zeke’s article. Its `sunsetForDoy` uses `sunsetStart`, at a geometric centre altitude of −0.3°. With Rayner’s constant 34 arcminutes of refraction that is close to first contact. The lower edge actually touches in this model at about 39 seconds. Wikipedia describes the last edge going below the horizon. The table applies these conventions to one observer and orbit. It does not reproduce timings measured on either site. I inspected Anyhenge’s source without testing its live map.

## A skyline you can change

In **One evening, two moments**, advance two days from 25 May and toggle the skyline. Hide the lowest 0.5° of sky. The Sun that was 0.37° above the horizon at alignment now has its centre **0.13° below** the visible edge. The trajectory, direction, observer and clock readings all stay put. Undo restores the original view.

The raised skyline is an experiment. Real obstructions depend on where you stand, and atmospheric refraction varies. Use [Hayden Planetarium’s viewing guidance](https://www.amnh.org/research/hayden-planetarium/manhattanhenge) to plan a visit.

## What Rayner should own

The author chooses the interesting instants and how to draw each view. A single `stateAt(t)` gives Rayner the physical state for any fraction of the interval. Rayner samples it, updates all three drawings together and handles pause, resume, replay and reduced motion. The same mechanism now carries the annual sweep and the move from the sky dome to the observer’s view.

The comparison reuses those drawings. A link records the chosen stop, so each browser derives the coordinates locally. This also fixed a failure where tiny numerical differences between the build and browser made the controls disappear. A pause during playback is temporary. Links restore named moments and exploration choices.
