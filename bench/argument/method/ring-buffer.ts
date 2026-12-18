import { page } from '../page.ts'
// Evidence: scenes/explainers/ring-buffer/model.test.ts checks wrap and Full against a reference queue.
import { ringStory, queueOrder, RingBuffer } from '../../../scenes/explainers/ring-buffer/model.ts'
const wrap=ringStory('wrap')
const refused=ringStory('full')[5]!
const empty=new RingBuffer<number>(5).snapshot()
const last=wrap.at(-1)!.result
const rows=[{operation:'empty',result:empty},...wrap.slice(4)]
export default page('How does a ring buffer reuse storage?',`
<p>When the first person leaves a queue, you can move everyone forward one place. Or you can point to the next person and call that the front. A ring buffer moves the pointer.</p>
<p><b>Head</b> marks the next value to pop. <b>Tail</b> marks where the next successful push will write. In five slots, advancing either marker from 4 takes it back to 0.</p>
<figure style="padding:.6em">
<table style="font-size:.83em"><tr><th>After</th><th>Slots 0 → 4</th><th>Head</th><th>Tail</th></tr>
${rows.map(({operation,result:r})=>`<tr><th>${operation==='push 5'?'push 1–5':operation}</th><td style="white-space:nowrap"><code>${r.data.map((v,i)=>i===r.head&&r.length?`<b>${v}</b>`:v??'·').join(' ')}</code></td><td>${r.head}</td><td>${r.tail}</td></tr>`).join('')}</table>
<figcaption>Dots are free slots. The bold value is first in line. Follow the 3 down its column. It becomes first without moving.</figcaption></figure>
<p>Popping twice frees slots 0 and 1. Push 6 and 7 into those two slots. Start at head, slot ${last.head}, and read ${last.length} values, wrapping after slot 4.</p>
<aside>The queue comes out in this order<br><b>${queueOrder(last).join(' → ')}</b>.</aside>
<h2>Why keep a length?</h2>
<p>Head and tail coincide both before the first push and after five pushes. The length distinguishes empty (0) from full (5). Skip the two pops and push 6. This design returns a <b>${refused.error}</b> error and preserves ${queueOrder(refused.result).join(', ')}. Some rings overwrite instead.</p>
<p>Draining five elements by shifting an array describes 4 + 3 + 2 + 1 = 10 moves of surviving values. The ring makes zero such moves. This counts logical moves. Actual performance depends on how the array is implemented.</p>`)
