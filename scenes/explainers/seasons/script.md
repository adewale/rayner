# Why does the north have summer when Earth is farthest from the Sun?

- **Reader:** knows Earth orbits the Sun and spins once a day, and half-believes that summer comes when Earth is nearest the Sun.
- **Answer:** Earth’s tilt changes both the hours of daylight and the angle of the noon Sun
- **Changed condition:** the place observed from (Tromsø, London, Quito or Sydney). The swing between June and December grows with latitude: Tromsø goes from all-day to all-night, Quito stays at 12 hours, and Sydney swaps the other way from London, while the distance effect is the same for all of them.
- **Reader's own work:** Compare daylight at opposite latitudes on the same day. Predict June daylight, compare two noon beams and find the opening day lengths again on the annual chart.
- **Checked against:** Nothing external: the model computes the cited formulas (the sunrise equation, a cosine approximation of the declination, and Wikipedia's Position of the Sun distance formula), and its own tests in `model.test.ts` check them by property (hemisphere symmetry, opposite seasons summing to 24 h, polar day and night, the equator at 12 h) and by hand-worked values (London 16.4 h and 7.6 h, perihelion 0.98329 AU); `fidelity.ts` holds each step's state and printed arithmetic to the model.
- **Grounding:** none
- **Leaves out:** refraction, the Sun's disc, hills and buildings. Daylight here is the time the Sun's centre is above a flat horizon in the model, so it is not a record: almanac days are longer (the model's 8.0 h for London on 15 January is about 8 h 20 min in published sunrise tables) and polar nights shorter. Also left out: absorption by the atmosphere; weather and temperature; variable tilt on the yearly chart (the question about zero tilt uses the daylight formula alone); places beyond the four cities and their mirrored latitudes; and an almanac check of every date on the yearly curve, which comes from the approximation.

## Check yourself

1. At the December solstice London’s noon Sun gives 26% of overhead sunlight at Earth’s average distance. Earth is then near its nearest point. Taking the distance into account, what share does London’s ground actually get?
   About 27%. On the solstice Earth is about 0.984 of its average distance, so sunlight is about 3% stronger than average, and 26% × 1.03 is just under 27%: the distance adds one point to a share the tilt has cut from 88%.
2. Suppose Earth’s axis kept its 23.44° tilt but swung round each year so that its north end always leaned toward the Sun. What would London get at the December solstice?
   The same as in June: 16.4 h of daylight and 88% of overhead sunlight at noon. The real seasons swap because the axis keeps pointing the same way while Earth moves to the far side of the Sun; an axis that followed the Sun would keep London at its June values all year.

## Why this explainer

Opposite seasons on the same date challenge the distance theory. Track day length and the concentration of one beam separately. Tromsø exposes the polar limit, Quito the equator, and London and Sydney opposite seasonal changes. Zero tilt sets declination to zero all year. Distance still changes incoming light. The model does not forecast temperature.
