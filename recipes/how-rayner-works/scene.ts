import { explain, setting } from 'rayner/explain';
import type { Board } from './model.ts';
import { original, rearranged, type Focus } from './picture.ts';

function describe({ a, b, slide }: Board, { focus }: Focus) {
  const total = a * a + b * b;
  if (focus === 'question' || focus === 'answer') {
    return `A right triangle with a square on each side. The legs are ${a} and ${b}. Their squares have areas ${a * a} and ${b * b}. The side opposite the right angle is c. ` +
      (focus === 'question' ? `Is the square on c of area ${total} or ${(a + b) ** 2}?` : `Its area is ${total}.`);
  }
  const left = 'Left, four identical right triangles around a tilted square of area c². ';
  if (focus === 'angles') return left + 'Right, one triangle enlarged. Its two acute angles, marked with one and two arcs, flank the bottom corner of the gap on the left.';
  if (slide === 0) return left + 'Right, the same four triangles around the same square.';
  if (slide < 1) return left + 'Right, the top right triangle is sliding toward the bottom left triangle.';
  if (slide === 1) return left + 'Right, two triangles form a rectangle at bottom left. The gap wraps around it.';
  if (slide < 2) return left + 'Right, the remaining triangles are sliding toward the top right corner.';
  if (focus === 'pieces') return left + 'Right, a rectangle of width a and height b at bottom left and one of width b and height a at top right. Two gaps remain.';
  return left + `Right, two rectangles leave a square of area a² = ${a * a} at top left and one of area b² = ${b * b} at bottom right.`;
}

export default explain({
  meta: { sources: [
    'https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html',
    'https://en.wikipedia.org/wiki/Pythagorean_theorem#Rearrangement_proofs',
    'https://www.cut-the-knot.org/pythagoras/index.shtml#9',
    'https://mathigon.org/course/triangles/pythagoras',
    'https://www.mathsisfun.com/pythagoras.html',
  ] },
  style: 'github-light', heading: false,
  settings: [setting('leg', 'Leg a (b = 4)', [['3', '3'], ['2', '2'], ['4', '4']])],
  model: ({ leg }): Board => ({ a: Number(leg), b: 4, slide: 0 }),
  shown: { focus: 'question' } as Focus,
  draw: [original, rearranged], describe,
  narrative() {
    const { a, b } = this.state;
    const total = a * a + b * b, frame = (a + b) ** 2;
    return [
      {
        id: 'triangle', title: `Which area fits the tilted square, ${total} or ${frame}?`,
        line: 'Try adding the areas. Then try adding the lengths first.',
        caption: `The legs of this right triangle have lengths a = ${a} and b = ${b}. The squares on them cover ${a * a} and ${b * b} square units. How much does the square on the sloping side c cover? We can find out without measuring c.`,
      },
      {
        id: 'square', title: 'Why is the gap a square?', shown: { focus: 'angles' },
        line: 'Find the two marked angles on the right, then together on the left.',
        caption: 'Follow c. Our triangle now sits at bottom left. Three more copies give the gap four sides of length c. Could the gap be a slanted diamond instead? The two marked angles add to 90° because the third angle is 90°. That leaves 90° for the gap along the straight bottom edge. The same holds at each corner.',
      },
      {
        id: 'frame', title: `What does ${frame} measure?`, shown: { focus: 'pieces' },
        line: `Each outer square measures ${a} + ${b} along its base.`,
        caption: `Adding the lengths and then squaring counts the four triangles too. The tilted square occupies only the gap. Keep the left frame as a reference. Can we make the gap easier to measure by moving the triangles on the right?`,
      },
      {
        id: 'slide', title: 'Follow the gap', change: { slide: 1 }, runTime: 2,
        line: 'The top right triangle slides down to meet the bottom left one.',
        caption: 'Drag back through the slide. The moving triangle uncovers exactly as much as it covers. No pieces overlap or leave the frame. Even halfway through, the gap still has area c².',
      },
      {
        id: 'pair', title: 'One gap becomes two', change: { slide: 2 }, runTime: 2,
        line: 'The other two triangles meet at the top right.',
        caption: 'Look at the gap above the first rectangle. Its width is a. The rectangle takes up b of the height a + b, leaving a again. What are the dimensions of the other gap? Follow the edges before revealing the labels.',
      },
      {
        id: 'equal', title: 'Equal frames, equal areas left over', shown: { focus: 'areas' },
        line: 'The same uncovered area gives a² + b² = c².',
        caption: 'The lower gap has height b and width (a + b) − a = b. Subtract the same four triangles from equal frames and the areas left over must match. That works for any right triangle. How much of our original frame did the four triangles cover?',
      },
      {
        id: 'result', title: `${a}² + ${b}² = ${total}`, shown: { focus: 'answer' },
        line: `The whole frame covers ${frame}. Its triangles cover ${2 * a * b}. The gap covers ${total}.`,
        caption: `The sloping side is called the hypotenuse. Its square covers ${total} square units, so its length is √${total}. ` +
          (a === b ? 'Twice the area gives a side shorter than 8. A side of 8 would cover 64 square units, four times 16.'
            : 'Try setting a to 4. Both legs will be equal. Will the tilted square have twice the area or twice the side length of either small square?'),
      },
    ] as const;
  },
});
