import { explain, setting } from 'rayner/explain';
import type { Board } from './model.ts';
import { original, rearranged } from './picture.ts';

export default explain({
  style: 'github-light',
  settings: [setting('leg', 'Leg a (b = 4)', [['3', '3'], ['2', '2'], ['4', '4']])],
  model: ({ leg }): Board => ({ a: Number(leg), b: 4, copies: 1, slide: 0 }),
  shown: { areas: false },
  draw: [original, rearranged],
  describe: ({ a, b, copies, slide }) =>
    `Left, four right triangles around a gold square of area c². Each triangle has legs a = ${a} and b = ${b}. ` +
    (copies === 1 ? 'Right, one matching triangle. The side opposite the right angle is c.'
      : slide === 0 ? 'Right, the same four triangles around the same square.'
      : slide < 1 ? 'Right, the top right triangle is sliding toward the bottom left triangle.'
      : slide === 1 ? 'Right, two triangles form a rectangle at bottom left. The gold area wraps around it.'
      : slide < 2 ? 'Right, the two remaining triangles are sliding toward the top right corner.'
      : `Right, two rectangles leave a square of area a² = ${a * a} at top left and one of area b² = ${b * b} at bottom right.`),
  narrative() {
    const { a, b } = this.state;
    const area = a * a + b * b, c = Math.sqrt(area);
    return [
      {
        id: 'triangle', title: 'Why does a² + b² = c²?',
        line: 'A square on a side of length c has area c².',
        caption: 'On the right, sides a and b meet at a right angle. The opposite side, c, is the hypotenuse. On the left, four copies of the triangle surround a gap. Each copy contributes one side of length c.',
      },
      {
        id: 'square', title: 'Is the gap really a square?', change: { copies: 4 },
        line: 'Each outer frame has side a + b.',
        caption: 'Four equal sides alone could make a slanted diamond. Look at the lowest corner of the gap. The angles beside it are the two acute angles of our triangle. They add to 180° − 90° = 90°. That leaves 90° on the straight edge. All four corners work this way.',
      },
      {
        id: 'slide', title: 'How much space is left?', change: { slide: 1 }, runTime: 2,
        line: 'Slide the top right triangle down to the bottom left.',
        caption: 'Drag back through the slide on the right. The moving triangle uncovers exactly as much as it covers. The gap changes shape, but its area stays the same.',
      },
      {
        id: 'pair', title: 'One gap becomes two', change: { slide: 2 }, runTime: 2,
        line: 'The last two pieces fit together at the top right.',
        caption: 'The gap above the bottom left triangle has width a. Its height is the frame height minus b, so (a + b) − b = a. The other gap has height b and width (a + b) − a = b. Both are squares.',
      },
      {
        id: 'equal', title: 'Why the areas add up', shown: { areas: true },
        line: 'The same uncovered area gives a² + b² = c².',
        caption: `Take the same four triangles out of equal frames and the areas left over must match. Here ${a}² + ${b}² = ${a * a} + ${b * b} = ${area}, so c = ${Number.isInteger(c) ? c : '√' + area}. Try another length for a. The proof works for any right triangle.`,
      },
    ] as const;
  },
});
