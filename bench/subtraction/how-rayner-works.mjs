import {pieces} from '../../scenes/tutorial/pythagoras/model.ts';
import {rect,path,label,svg,paper,red,navy} from './ink.mjs';

function tile(x,slide){
  const triangles=pieces({a:3,b:4,slide});
  return rect(x,48,252,252,red)+triangles.map(points=>
    `<polygon points="${points.map(([u,v])=>[x+36*u,48+36*v].join(',')).join(' ')}" fill="${navy}" stroke="${paper}" stroke-width="2"/>`).join('');
}
function proof(slide){
  const done=slide===2;
  return svg(done?'The same four triangles surround a red square on c at left and squares on a and b at right.':'Two identical frames. The four triangles move only in the right frame.',
    tile(28,0)+tile(320,slide)+label(154,188,'c²',42,paper)+label(82,36,'a')+label(14,124,'b')+
    `<text transform="translate(62 127) rotate(-53.13)" font-size="26" fill="${paper}">c</text>`+
    (done?label(501,129,'b²',37,paper)+label(374,260,'a²',34,paper):''));
}
export function story(tell){
  tell('What is the red area?','Take four copies of any right triangle. Its short sides a and b make each outside edge a + b long. Its longest side c borders the red hole. At each corner of the hole the two acute angles add to 90°, leaving a right angle. The hole is a square of area c².',()=>proof(0));
  tell('Keep the frame fixed','Watch the bottom right triangle slide across the red square on the right. The frame on the left keeps our starting point in sight. None of the four triangles changes size.',t=>proof(t),1.6);
  tell('The same red, in two squares','Slide the upper right triangle down and the lower left one across. The red gaps now have sides a and b. We subtracted the same four triangles from equal frames, so the red areas must agree. For every right triangle, a² + b² = c².',t=>proof(1+t),1.6);
}
