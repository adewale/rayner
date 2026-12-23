# Why does Pythagoras’s theorem work?

- **Reader:** Someone who can find the area of a square and knows the angles of a triangle add to 180°.
- **Answer:** The same uncovered area gives a² + b² = c²
- **Changed condition:** Arrange four copies of a right triangle into two rectangles while keeping the outer square fixed.
- **Reader's own work:** Follow the uncovered area as it changes shape. Account for the difference between adding lengths and adding areas.
- **Checked against:** The geometry checks in model.test.ts measure pieces, gaps and intermediate positions. scene.test.ts checks the three outward squares and the return to the opening picture.
- **Grounding:** none
- **Leaves out:** The drawings use a few lengths. The argument works for any positive leg lengths in a Euclidean plane.

## Check yourself

1. Why would four equal edges alone be insufficient?
   A rhombus can lean. Here the two acute angles alongside each corner of the gap add to 90°, leaving a right angle.
2. Suppose two triangles overlap halfway through the slide but end in the right places. Which comparison survives?
   The overlap exposes that much extra area at that instant. The two finished frames still have equal gaps because each contains four whole triangles with disjoint interiors.
3. A ladder reaches 4 metres up a wall from a point 3 metres away on level ground. How long is it?
   The wall and ground meet at a right angle. The square on the ladder has area 9 + 16 = 25 square metres, so the ladder is 5 metres long.

## Why this explainer

Keep the original gap visible so a reader can compare areas without remembering a vanished shape. Sliding each piece preserves its size. The two final arrangements alone suffice to check the proof.
