// Evidence: model.test.ts checks rigid disjoint pieces and the two complementary areas, including legs 3 and 4.
import { page } from '../page.ts';
import { pieces } from '../../../scenes/tutorial/pythagoras/model.ts';
const a = 3, b = 4, side = a + b;
function board(slide: number) {
  const tiles = pieces({a, b, slide});
  return `<svg style="width:100%" viewBox="-0.1 -0.1 7.2 7.2" role="img" aria-label="${slide ? 'Two square gaps' : 'One tilted square gap'}">
  <rect width="7" height="7" fill="#ffe1ac"/>
  ${tiles.map(t => `<polygon fill="#267370" points="${t.join(' ')}" stroke="white" stroke-width=".05"/>`).join('')}
  <g text-anchor="middle" dominant-baseline="central" font-size=".84" font-weight="bold" fill="#762307">
  ${slide ? '<text x="1.5" y="5.5">a²</text><text x="5" y="2">b²</text>' : '<text x="3.5" y="3.5">c²</text>'}</g></svg>`;
}
export default page("Why does Pythagoras’s theorem work?", `
<p>Take four identical right triangles. Call the two short sides <i>a</i> and <i>b</i>, and the long side <i>c</i>. We can find the area of a square on <i>c</i> without ever measuring it.</p>
<figure><div style="display:grid;grid-template-columns:1fr 1fr;gap:3%">${board(0)}${board(2)}</div>
<figcaption>Each frame has side <i>a + b</i>. The four green pieces cover exactly the same area in both. Compare what’s left in gold.</figcaption></figure>
<p><b>On the left</b> each gold edge is the long side of a triangle. Four equal sides could still make a leaning diamond. Look at the top point of the gap. The two green angles beside it are the two acute angles of our triangle, so together they take up 90° of the straight 180° edge. That leaves 90° for the gold corner. Repeat at each corner. We have a square of area <i>c²</i>.</p>
<p><b>On the right</b> the triangles pair up along their long sides to make two rectangles. Each measures <i>a</i> by <i>b</i>. The gaps are now squares with sides <i>a</i> and <i>b</i>.</p>
<aside>Same frame, same four triangles, no overlap. Subtracting the same covered area leaves <strong>c² = a² + b²</strong> for any positive leg lengths.</aside>
<p>For a ladder reaching ${b} m up a wall from ${a} m away, the frame covers ${side**2} m². The four triangles cover ${2*a*b} m². The gap is ${a*a} + ${b*b} = ${side**2-2*a*b} m². The ladder’s length is the side of that square, <b>5 m</b>.</p>
`, 'en');
