import { explain, setting } from 'rayner/explain';
import type { Board } from './model.ts';
import { triangleSquares, calculation, angles, original, rearranged, type Focus } from './picture.ts';

function describe({ a, b, slide }: Board, { focus }: Focus) {
  const total = a * a + b * b;
  if (focus === 'question' || focus === 'answer') {
    return `A right triangle with a square on each side. The legs are ${a} and ${b}. Their squares have areas ${a * a} and ${b * b}. The side opposite the right angle is c. On it stands the third square. ` +
      (focus === 'question' ? `Its label is c². The two calculations give ${total} or ${(a + b) ** 2}, depending on what we add first.` : `Its area is ${total}.`);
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
  draw: [triangleSquares, calculation], describe,
  narrative() {
    const { a, b } = this.state;
    const total = a * a + b * b, frame = (a + b) ** 2;
    return [
      {
        id: 'triangle', title: 'Three squares on one triangle',
        caption: `A square grows out of each side of a right triangle. The two short sides, a and b, measure ${a} and ${b}. Their squares cover ${a * a} and ${b * b} square units. Together that makes ${total}. The square on the sloping side c covers c². Adding the lengths first gives a much larger square of area ${frame}. We can find both areas in one picture.`,
      },
      {
        id: 'square', draw: [original, angles], title: 'Four copies frame the tilted square', shown: { focus: 'angles' },
        caption: 'Our triangle sits at bottom left. Four copies put their sloping sides around a gap. Each edge of the gap has length c. The two marked angles on the right add to 90° because the third angle is a right angle. On the left they share a straight edge with the bottom corner of the gap. That leaves 90° for the corner. The same holds at all four corners.',
      },
      {
        id: 'frame', draw: [original, rearranged], title: `The whole frame covers ${frame}`, shown: { focus: 'pieces' },
        caption: `Each edge of the frame measures ${a} + ${b}. So ${frame} counts the four triangles as well as the tilted square. To measure just the gap, we’ll keep the original on the left and rearrange the triangles in a copy on the right.`,
      },
      {
        id: 'slide', title: 'One pair makes a rectangle', change: { slide: 1 }, runTime: 2,
        caption: 'The top right triangle slides down to meet its twin. Together they fill a rectangle at bottom left. The gap bends around it. Throughout the slide the triangle uncovers exactly as much as it covers, so even this crooked gap has area c².',
      },
      {
        id: 'pair', title: 'The second pair splits the gap', change: { slide: 2 }, runTime: 2,
        caption: 'The other two triangles meet at top right. Two uncovered patches remain. The upper patch is as wide as the first rectangle, a. That rectangle uses b of the frame’s height a + b, leaving a above it. The upper patch is a square.',
      },
      {
        id: 'equal', title: 'Two squares fill the same area', shown: { focus: 'areas' },
        caption: 'The lower patch is b high. The first rectangle takes a of the width a + b, leaving b beside it. So this patch is a square too. Both frames contain the same four triangles without overlap. The same uncovered area gives a² + b² = c².',
      },
      {
        id: 'result', draw: [triangleSquares, calculation], title: `${a}² + ${b}² = ${total}`, shown: { focus: 'answer' },
        caption: `Back on our triangle, the square on the sloping side, the hypotenuse, covers ${total} square units. The other ${2 * a * b} in the frame belonged to the triangles. ` +
          (a === b ? 'Here doubling the area of one small square gives a side of √32. Doubling the side would quadruple the area. ' : '') +
          'Only the right angle mattered to the construction. Every right triangle fits the same proof.',
      },
    ] as const;
  },
});
