# Why does sunset line up with Manhattan’s streets?

- **Reader:** someone who has heard of Manhattanhenge, or stood on a cross-street at sunset, and believes the Sun sets "in the west"; no astronomy assumed.
- **Answer:** The street stays fixed while Earth’s tilt moves the sunset direction across it and back
- **Changed condition:** the place. Moving from the Tudor City overpass on 42nd Street, which points 29.0° north of west, to Randolph Street at Michigan Avenue in Chicago, which points 0.2° south of west from 1.1° farther north, moves the 2026 alignments from 25–27 May and 15–16 July to 18–19 March and 23 September. The sky barely changes between the two cities: on 25 May the half Sun sets 29.7° to the right of Randolph Street, almost where it sets down 42nd Street. The street decides the dates.
- **Reader's own work:** Follow one Sun from the middle of the street to the horizon. Match the direction on the map to the dot on the graph at both stops. Find the two crossings on the year chart and switch Place to see how their spacing changes.
- **Checked against:** Skyfield 1.55 observing the Sun through JPL’s DE440s ephemeris, recorded by `oracle/sun.py` into `fixtures/henge-sun.json`: the model’s solar position at 74 instants, day and night, to 0.015°; its half- and full-Sun moments on every evening of 2026 at both places to 5 seconds and 0.01°; and its alignment evenings, exactly. The places are OpenStreetMap nodes and each street’s bearing GeographicLib 2.1’s WGS84 geodesic between two of them, recorded in the same fixture. The Hayden Planetarium’s published 2026 minutes are a cross-check: at each the ephemeris puts the Sun 0.12°–0.20° north of 42nd Street, and its dates fall two to four days nearer the solstice than a flat horizon gives. The idealised sky is checked against 48 vectors from ERFA’s `hd2ae` (pyerfa 2.0.1.5, `oracle/henge.py`, `fixtures/henge-erfa.json`) and USNO’s altitude formula. All in `model.test.ts`; `scene.test.ts` checks the pictures against the model.
- **Grounding:** recorded: Skyfield 1.55 with JPL’s DE440s, and ERFA’s horizon coordinates (pyerfa 2.0.1.5)
- **Leaves out:** the day’s weather, since refraction is the standard 34′ at the horizon; anything above the flat horizon, such as buildings beyond the street, the far shore or terrain, and the observer’s height above the street. The dashed discs below the horizon extend the constant refraction correction to show geometry only. UT1 − UTC and the drift of ΔT, held at 69.2 s. The moving street view uses a small-angle scale. The map faces along the street and magnifies the lateral component, so its slope is schematic. Both draw the same horizontal offset as the graph. The street views draw both streets as 42nd Street’s 30.5 m between two walls 60 m high; the overhead grid is schematic. The dome and the year’s turn use an idealised orbit (a fixed 23.44° tilt, circular), not the ephemeris.

## Check yourself

1. Another city’s streets point 10° north of west, between Manhattan’s 29° and due west. Are its two alignment seasons nearer the June solstice than Manhattan’s, or farther from it?
   Farther from it. The sunset direction sweeps north from December to June and back; it passes 10° north of west before it reaches 29° on the way north, and after it on the way back, so the two seasons sit nearer the equinoxes.
2. Suppose another street points farther north than the northernmost sunset at its latitude. How many low-Sun alignments does it get?
   None. The annual curve must cross the street’s direction. Moving the street beyond its northern turning point removes both crossings.
3. In May the Sun sets just right of centre. At the moment it passed through the middle of the street was it above the horizon?
   Yes. Facing west, the Sun descends to the right. It went through the middle earlier, when it was higher. In July the evening motion is the same. What reverses is the shift from one night to the next.

## Why this explainer

Keep the street fixed. During an evening the Sun moves down and right. Between evenings the sunset shifts right in May and left in July. The two timescales explain why the order of the named events reverses. Chicago makes a useful comparison because its street lies almost due west. Distinguish the two crossings from the four half- and full-Sun events.

The small globe keeps north up and follows the evening side of Earth from the equator. The arrows give the direction of sunlight. Watch the city turn toward darkness in one afternoon, then compare only sunsets as the boundary swings through a year. Day 0 is the closest half-Sun evening of the first pass, with refraction. The sky dome uses a geometric horizon.

Use the checked 2026 ephemeris for dates. The ideal orbit shows geometry only. From outside the dome north is on the left. From the centre facing west, north is on the right. Check depth order through the year’s turn and straight horizons in the street views.
