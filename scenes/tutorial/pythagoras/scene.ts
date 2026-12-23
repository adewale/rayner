import { explain, setting } from '../../../explain/index.ts';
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
  return left + `Right, two rectangles leave a square of area a² = ${a * a} at top left and one of area b² = ${b * b} at bottom right. Each frame leaves ${(a+b)**2} minus ${2*a*b}, or ${total}.`;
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
  narrative(say) {
    const { a, b } = this.state;
    const total = a * a + b * b, frame = (a + b) ** 2;
    say('triangle', {
      title: 'A shortcut across the courtyard',
      caption: `Walk ${a} metres along one edge of a rectangular courtyard. Turn a right angle and walk ${b} metres along the next. You’ve gone ${a + b} metres. How far would you walk if you cut straight across?\n\nThe two walks trace a right triangle. Call the short sides a and b. The shortcut c is the hypotenuse. There’s a way to measure c without walking it. First find the area of a square with side c.`,
    });
    say('square', {
      draw: [original, angles], title: 'A square made of empty space', shown: { focus: 'angles' },
      caption: 'Cut out four copies of the triangle. Arrange them a quarter turn apart, right angles in the corners of a square frame of side a + b. The gap has four edges of length c.\n\nCould it lean? At each corner of the gap, the two sharp angles of our triangle and the gap’s angle make a straight line. Since the third angle of the triangle is 90°, the two sharp angles total 90°. That leaves 90° for the gap.',
    });
    say('frame', {
      draw: [original, rearranged], title: `Where the ${frame} square metres go`, shown: { focus: 'pieces' },
      caption: `The frame measures ${a + b} metres each way. It covers ${frame} square metres. Each triangle takes up half a ${a} by ${b} rectangle. Together the four cover ${2 * a * b}. That leaves ${frame} − ${2 * a * b} = ${total} square metres for our tilted square.\n\nThere’s something curious about ${total}. It’s also what we get if we square the two shorter lengths separately and add the areas, ${a * a} + ${b * b}. Why should those agree?`,
    });
    say('slide', {
      title: 'Put two triangles back together', change: { slide: 1 }, runTime: 2,
      caption: 'Make a second copy of the whole frame so we can keep the tilted square for comparison.\n\nIn the new frame, slide the top right triangle down and to the left. Its long side meets the long side of its twin. Together they fill a rectangle of width a and height b in the bottom left corner.',
    });
    say('pair', {
      title: 'A square above and a square beside', change: { slide: 2 }, runTime: 2,
      caption: 'Join the other two triangles at the top right. Their rectangle has width b and height a. Two gaps remain.\n\nThe gap above the first rectangle shares its width, a. Its height is what’s left after taking b from a + b. That’s a again. Beside the first rectangle, the gap shares its height, b. Take a from the frame’s width and we have b again. Two squares.',
    });
    say('equal', {
      predict: {
        prompt: 'Suppose two pieces overlap briefly during the slide. Which area claim fails?',
        options: ['The gaps match at the end', 'The gaps match during the overlap', 'Both claims'],
        answer: 1,
      },
      title: 'Subtract the same four pieces', shown: { focus: 'areas' },
      caption: 'Forget the slides. In each finished frame the same four triangles fit inside the same outer square, without overlap. Subtract them.\n\nIn one frame the uncovered area is a single square on the shortcut. In the other it’s a square on each of the two shorter sides. The same uncovered area gives a² + b² = c². That’s Pythagoras’s theorem.',
    });
    say('result', {
      draw: [triangleSquares, calculation], title: `${a}² + ${b}² = ${total}`, shown: { focus: 'answer' },
      caption: `If two pieces overlapped on the way, they’d expose that much extra area for a moment. The finished frames would still prove the theorem.\n\nThe square on our shortcut covers ${total} square metres, so the shortcut is ${Number.isInteger(Math.sqrt(total)) ? Math.sqrt(total) : '√' + total} metres long. ` +
        (a === b ? 'Here doubling the area of one small square gives a side of √32. Doubling the side would quadruple the area. ' : '') +
        'Change the lengths and the pieces still fit. Change the right angle and they no longer fit the corners.',
    });
  },
});
