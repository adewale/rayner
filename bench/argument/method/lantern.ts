import { page } from '../page.ts'
import { Scene, Dot, Animation, FadeIn, renderFrame } from '../../../src/index.ts'

// Evidence: No model.ts. Exercise the engine as lantern/model.test.ts does, checking the 45 positions in lantern/fidelity.ts.
class Nudge extends Animation {
  protected override doInterpolate(alpha: number) {
    if (alpha > 0) this.mobject.shift([.4,0])
  }
  protected override doFinish() {}
}
async function measure(nudge:boolean) {
  class Trial extends Scene {
    dot = new Dot().moveTo([-6,0])
    override async construct() {
      await this.play(new FadeIn(this.dot), {runTime:.5})
      const motion = nudge ? new Nudge(this.dot) : this.dot.animate.moveTo([6,0])
      await this.play(motion, {runTime:1})
    }
    x() { return +this.dot.center()[0].toFixed(3) }
  }
  const frames:number[] = []
  const full = new Trial({async frame(s: Scene) {frames[s.frameCount]=(s as Trial).x()}})
  await full.run()
  const results = []
  for (let i=1;i<=45;i++) {
    const played = frames[i], still = (await renderFrame(Trial,i)).x()
    results.push({played,still,same:played===still})
  }
  return results
}
const blend = await measure(false), nudged = await measure(true)
if (blend.some(r=>!r.same) || nudged.some((r,i)=>r.same !== (i<16))) throw Error('Unexpected seek results')

export default page('How can a still skip the frames before it?',`
<p>Rayner can start the scene again and jump its fixed clock to a requested frame. If the animation can calculate its position from time, it needs no intermediate positions.</p>
<p>At 30 frames a second, frame 30 always means one second. A dot spends the first 15 frames fading in at x = −6. It has the next 30 frames to reach +6. Frame 30 is halfway through that move.</p>
<figure><b>Dot position at frame 30</b>
<table><tr><th>Motion rule</th><th>Playback</th><th>Direct still</th></tr>
${[blend,nudged].map((rows,i)=>`<tr><td>${i?'Nudge +0.4':'Blend endpoints'}</td><td>${rows[29]!.played}</td><td>${rows[29]!.still}</td></tr>`).join('')}</table>
<figcaption>Two runs of the same timing in Rayner. Each direct still starts fresh. The nudge here is a custom animation.</figcaption></figure>
<p>A blend saves its endpoints when the move begins. At halfway, its easing curve gives half the distance, whether the engine calculated the previous frames or skipped them.</p>
<p>A nudge adds 0.4 each time a move frame runs. Playback has done that 15 times. The still runs just one move frame, so it barely leaves the start.</p>
<details><summary>Which is the first frame that disagrees?</summary>
<p>Frame ${nudged.findIndex(r=>!r.same)+1}. Both runs take their first step at 16. One frame later playback takes a second step while another fresh still has only one. The nudge positions agree on ${nudged.filter(r=>r.same).length} of 45 frames. Blended positions agree on all ${blend.length}.</p></details>
<h2>Author for a jump</h2>
<p>For a typing effect, show the first <code>round(length × elapsedFraction)</code> letters. Appending one per computed frame suffers the same error as nudging. Rayner takes a slower path when updaters or a Succession require earlier frames. Checking three sample frames per step can still miss a mismatch between samples.</p>
`)
