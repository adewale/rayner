import { pieces } from '../../../scenes/tutorial/pythagoras/model.ts';

export const title = 'A square in disguise';
export const narrative = [
  { id: 'gap', at: 0, say: 'Four copies of a right triangle fit inside a square. Each leg a meets a leg b along the frame. All four edges of the gold gap are hypotenuses of length c. Could the gap be a slanting diamond?' },
  { id: 'corner', at: 0, say: 'Look at the top point of the gap. The two marked angles are the acute angles of one right triangle. Together they take 90° of the straight edge. The remaining 90° belongs to the gold corner. The same goes for every corner, so the gap is a square of area c².' },
  { id: 'pair', at: 1, seconds: 2.4, say: 'Slide one triangle until two hypotenuses meet. The pair makes an a by b rectangle. The frame stays fixed and nothing overlaps, so the uncovered area stays exactly the same.' },
  { id: 'squares', at: 2, seconds: 2.4, say: 'Pair the other two. Below the first rectangle the height left over is (a + b) − b = a. Beside it the width left over is (a + b) − a = b. Those gold squares fill exactly the area we started with. So a² + b² = c².' },
];

const a = 3, b = 4, side = a + b;
export function model(slide: number) {
  return { slide, tiles: pieces({a,b,slide}), uncovered: side ** 2 - 2*a*b };
}
type State = ReturnType<typeof model>;
function board({tiles, slide}: State) {
  const r = .12 * side, h = Math.hypot(a,b), ink = '#522709';
  return `<svg viewBox="0 0 ${side} ${side}" role="img" aria-label="Four triangles in a square of side ${side}. ${slide===0?'One tilted square gap.':slide===2?'Square gaps of sides '+a+' and '+b+'.':'Pieces in transit.'}">
    <rect width="${side}" height="${side}" fill="#ffd480"/>
    ${tiles.map((points,i)=>`<polygon points="${points.join(' ')}" fill="${['#155c60','#317775','#12565a','#397775'][i]}" stroke="#fcfaf0" stroke-width=".035"/>`).join('')}
    <g opacity="${slide===0?1:0}" fill="none" stroke="white" stroke-width=".055">
      <path d="M${a-r} 0 a${r} ${r} 0 0 0 ${r-r*a/h} ${r*b/h}"/>
      <path d="M${a+r} 0 a${r} ${r} 0 0 1 ${r*b/h-r} ${r*a/h}"/>
    </g>
    <g fill="${ink}" font-size="${side/9}" text-anchor="middle" dominant-baseline="central">
      <text opacity="${slide===0?1:0}" x="${side/2}" y="${side/2}">c²</text>
      <text opacity="${slide===2?1:0}" x="${a/2}" y="${b+a/2}">a²</text>
      <text opacity="${slide===2?1:0}" x="${a+b/2}" y="${b/2}">b²</text>
    </g></svg>`;
}
const original = board(model(0));
export const representations = [
  (s:State) => `<div class="pair">${original}${board(s)}</div>`,
  (s:State) => `<p>In this example a = ${a} and b = ${b}. Frame ${side**2} − triangles ${2*a*b} = <b>${s.uncovered} square units</b> left over.</p>`,
];
