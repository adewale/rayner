# Why does the Sun draw a figure eight?

- **Reader:** someone who knows the Sun rises and sets and expects it to be due south in Greenwich at twelve every day.
- **Answer:** Earth’s tilt makes the eight and its oval orbit makes the loops unequal
- **Changed condition:** keep the same year of clock noons and make the orbit circular. The eight survives with equal loops. Stand the axis upright as well and all the dots coincide.
- **Reader's own work:** compare February with November, return to the same height in May and August on a circular orbit, then go back one step from the single dot to see what tilt alone contributes.
- **Checked against:** Skyfield 1.55 observing the Sun through JPL’s DE440s ephemeris, in the recording the Manhattanhenge example keeps. `model.test.ts` turns its 74 altitudes and azimuths, which cover every month, into declination and sundial error and holds the model to 0.05° and 0.15 minutes. It also compares all 365 Greenwich noons with that example’s own Meeus calculation, and checks the circular orbit’s symmetries and the zero-tilt limit.
- **Grounding:** recorded: Skyfield 1.55 with JPL’s DE440s, at 74 instants from January 2026 to January 2027
- **Leaves out:** a level of precision needed for timekeeping. The model repeats a 365-day year, fixes perihelion on 3 January, approximates the orientation and shape of the orbit and ignores atmospheric refraction, parallax, precession and short-term changes of rotation. The left view uses a fixed camera aimed at the celestial equator and enlarged Sun markers over a schematic roofline. The chart plots declination against the difference between apparent and mean solar time. Its horizontal scale is enlarged. Dates on the circular orbit identify corresponding days in the experiment.

## Check yourself

1. What happens to the sideways spread if you photograph the Sun when it crosses due south each day instead?
   All the centres lie on the middle line. The crossing happens at a different clock time each day.
2. Which changes when you switch to a circular orbit and keep the tilt?
   The loops become equal. The annual rise and fall and the sideways swing remain.
3. Would the clock and sundial agree every day if you stood Earth upright but kept its oval orbit?
   No. The Sun would stay over the equator but the changing orbital speed would still move the dot east and west.
