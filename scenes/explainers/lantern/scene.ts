import { Scene } from '../../../src/index.ts';
import { Rectangle, Dot, FadeIn, Transform, Animation, toSvgString, renderFrame, StringSink } from '../../../src/index.ts';
import type { Box, Mobject, Vec } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { illustrate, measure } from '../lib/production.ts';
import { regionBox, setting } from '../../../explain/index.ts';
import type { Diagram, DiagramPicture } from '../../../explain/index.ts';
import { START, END, tiny, timelinePicture, checkPicture, playedLabel, seekedLabel, playedPicture, seekPicture, rulerPicture, sinkNote } from './picture.ts';
import type { Ink, Motion, TinyFrame, Still, Seek, TimelineState, CheckState } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';
import { field } from '../lib/field.ts';
const STYLE = 'hand-drawn';

/**
 * The box to fit a Mermaid canvas into so that its boxes, not the blank margin Mermaid leaves around
 * them, fill `region`. `canvas` is the captured canvas size and `content` the boxes' extent, both in
 * the snapshot's pixels; `inside` clips the margin back to the region and checks the fit held.
 */
function bleed(region: Box, canvas: [number, number], content: Box): Box {
  const k = Math.min((region[2] - region[0]) / (content[2] - content[0]), (region[3] - region[1]) / (content[3] - content[1]));
  const left = (region[0] + region[2]) / 2 - ((content[0] + content[2]) / 2) * k,
    top = (region[1] + region[3]) / 2 + ((content[1] + content[3]) / 2) * k;
  // The diagram insets its artwork 0.12 from the box it is given.
  return [left - 0.12, top - canvas[1] * k - 0.12, left + canvas[0] * k + 0.12, top + 0.12];
}
function inside(d: Diagram, ids: string[], region: Box, clip: Box) {
  d.root.clipBox = clip;
  for (const id of ids) {
    const b = d.get(id).box()!;
    if (b[0] < region[0] - 0.1 || b[1] < region[1] - 0.1 || b[2] > region[2] + 0.1 || b[3] > region[3] + 0.1)
      throw new Error(`${id} at ${b.map((v) => v.toFixed(2))} is outside ${region}: recapture the canvas and content sizes`);
  }
}
// Tighter spacing than Mermaid's default, so the boxes and their labels fill more of the stage.
const CLASSES =
  '---\nconfig:\n  class:\n    nodeSpacing: 32\n    rankSpacing: 12\n---\nclassDiagram\n direction LR\n class Scene {\n construct()\n play()\n step()\n }\n class Mobject {\n points\n style\n }\n class Animation {\n interpolate()\n }\n class Sink {\n frame()\n }\n Scene --> Mobject : owns\n Scene --> Animation : plays\n Scene --> Sink : emits';
const FLOW =
  '---\nconfig:\n  flowchart:\n    rankSpacing: 24\n    nodeSpacing: 16\n---\ngraph LR\nAuthor[Native Scene] --> Clock[Fixed dt loop]\nClock --> Browser[Browser sink]\nClock --> SVG[SVG frames]\nClock --> Trace[State trace]\nSVG --> PNG[PNG stills]';

/** The still the story asks about: t = 1 s, halfway through the dot's one-second move. */
const SEEK_T = 1;
const MOVE_TIME = 1,
  FPS = 30;

/**
 * The wrong way to move something, as a game loop would: shift the dot a fixed step on every
 * frame the scene computes, ignoring the animation's own time. Played, 30 frames make 30 steps;
 * seeked, the frames before t are only counted, so they make none.
 */
class Nudge extends Animation {
  private live = false;
  private readonly by: Vec;
  moves = 0;
  constructor(mobject: Mobject, by: Vec) {
    super(mobject, { runTime: MOVE_TIME });
    this.by = by;
  }
  protected override doBegin(): void {
    super.doBegin(); // begin() calls interpolate(0) once; that call is not a frame
    this.live = true;
  }
  protected override doInterpolate(_alpha: number): void {
    if (!this.live) return;
    this.mobject.shift(this.by);
    this.moves++;
  }
  // No last step at the end: the frames already made every move there is.
  protected override doFinish(): void {}
}

/** A tiny native scene, run inside this one: a box grows, and a dot crosses a track. */
function demoScene({ ink, emphasis, soft }: Ink, motion: Motion) {
  const parts = tiny(ink, emphasis, soft);
  return class SeekDemo extends Scene {
    nudge?: Nudge;
    override async construct() {
      const box = parts.box(3, 2.4, [-4.5, 1.6]);
      const dot = parts.dot(START[0]);
      await this.play(new FadeIn(parts.track()), new FadeIn(box), new FadeIn(dot), { runTime: 0.5 });
      const move =
        motion === 'blend'
          ? dot.animate.moveTo(END)
          : new Nudge(dot, [(END[0] - START[0]) / (MOVE_TIME * FPS), 0]);
      if (move instanceof Nudge) this.nudge = move;
      await this.play(new Transform(box, parts.box(9, 3.6, [1.5, 1.4])), move, {
        runTime: MOVE_TIME,
      });
    }
  };
}
/** What a frame of the tiny scene shows, read from its mobjects: the box's centre and size, and the dot's x. */
function frameOf(mobs: readonly Mobject[]): TinyFrame {
  const box = mobs.find((m) => m instanceof Rectangle),
    dot = mobs.find((m) => m instanceof Dot);
  if (mobs.length !== 3 || !box || !dot) throw new Error('The tiny scene shows a track, a box and a dot');
  const [x0, y0, x1, y1] = box.box()!;
  return { box: { center: [(x0 + x1) / 2, (y0 + y1) / 2], width: x1 - x0, height: y1 - y0 }, dot: dot.center()[0] };
}
/** FNV-1a, so the reader can compare two frames by a short fingerprint. */
function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
// This explainer's model is Rayner's own engine: the tiny scene runs through src/scene.ts and renderFrame.
// Its limits: a still skips the earlier frames only in a scene without updaters and without a Succession
// in play; those take a slower seek that computes every frame before t, and are outside the pictured
// comparison. "Sinks only read the frame" is a promise about Rayner's own sinks, not a caller's custom
// sink. And the two motions give the same played frame at t = 1 s, so the comparison there isolates
// seeking; elsewhere their played paths differ (the blend eases, the nudge moves evenly).
/**
 * Run the tiny scene with one kind of motion: played from zero, frame by frame; seeked straight to
 * SEEK_T's frame, as renderFrame makes a still; and seeked to every other frame, as rayner check seeks, to
 * compare each with the played frame.
 */
async function runDemo(colours: Ink, motion: Motion) {
  const Demo = demoScene(colours, motion);
  const seekAt = Math.round(SEEK_T * FPS);
  const frames: string[] = [], playedX: number[] = [], seekedX: number[] = [], matches: boolean[] = [];
  let playedFrame: TinyFrame | undefined, playedMoves = 0;
  const playback = new Demo({
    async frame(s: Scene) {
      if (s.frameCount === 0) return;
      frames[s.frameCount] = toSvgString(s);
      playedX.push(dotX(s));
      if (s.frameCount === seekAt) {
        playedFrame = frameOf(s.mobjects);
        playedMoves = playback.nudge?.moves ?? 0;
      }
    },
  });
  await playback.run();
  if (!playedFrame) throw new Error('Playback did not reach the requested time');
  // Frame 0 (the empty stage) reaches every sink. Record the first frame the seeker actually computes.
  let firstComputed: number | undefined;
  await new Demo({ skipUntil: SEEK_T, async frame(s: Scene) { if (s.frameCount > 0) firstComputed ??= s.frameCount; } }).run();

  // The highlighted comparison is the very same seek as the corresponding timeline dot and check cell.
  let seekedFrame: TinyFrame | undefined, seekedMoves = 0, seeked = '';
  for (let f = 1; f < frames.length; f++) {
    const sink = new StringSink();
    const still = await renderFrame(Demo, f, sink);
    if (still.frameCount !== f) throw new Error(`Seek landed on frame ${still.frameCount} instead of ${f}`);
    seekedX.push(dotX(still));
    matches.push(sink.last() === frames[f]);
    if (f === seekAt) {
      seeked = sink.last() ?? '';
      seekedFrame = frameOf(still.mobjects);
      seekedMoves = still.nudge?.moves ?? 0;
    }
  }
  if (!seekedFrame || firstComputed !== seekAt) throw new Error('A seek must start at the requested frame');
  return { seekAt, played: frames[seekAt]!, seeked, playedFrame, seekedFrame, playedMoves, seekedMoves, matches, playedX, seekedX };
}
/** The dot's x on a frame of the tiny scene, to three places, with -0 as 0. */
function dotX(s: Scene): number {
  const dot = s.mobjects.find((m) => m instanceof Dot);
  if (!dot) throw new Error(`No dot on frame ${s.frameCount}`);
  return +dot.center()[0].toFixed(3) + 0;
}

/** After the staged steps: the frame the still seeks to, and the scene time of each frame. */
type LanternState = { frameAtSeek?: number; ruler?: { fps: number; times: number[] } };

export default explain({
  meta: {
    sources: [
      'https://github.com/ivarvong/lantern',
      'https://github.com/ivarvong/lantern/blob/2c7bad5/src/scene.ts',
      'https://github.com/adewale/rayner/blob/main/src/scene.ts',
      'https://github.com/adewale/rayner/blob/main/src/animation.ts',
    ],
    // Each rule the steps state about every run, frame, sink or page, and the test that holds it.
    claims: [
      ...checkedBy(
        'model.test.ts: seek: unless the scene has updaters, a still computes no frame before t',
        'unless the scene has updaters or is playing a Succession, skips computing the frames before t',
        'counts frames 1–29 without computing them',
      ),
      {
        says: 'the nudged dot never passes its first step',
        test: "test/explain-fidelity.test.ts: every authored scenario exposes the program's answers at step boundaries",
      },
      {
        says: 'Frame 30 is t = 1.00 s in every run',
        test: 'model.test.ts: clock: frame k is t = k / fps in every run, whatever the sink’s pace',
      },
      {
        says: 'Rayner’s sinks only read the frame',
        test: 'test/timeline.test.ts: sinks only read a frame: after each of Rayner’s sinks takes it',
      },
      {
        says: 'by an amount set only by how far through its run time the animation is',
        test: 'model.test.ts: an animation blends its start and end by its elapsed share of its run time alone',
      },
      {
        says: 'in every step of every scenario it seeks three frames: one midway, then its second-last and its last',
        test: 'test/explain-gates.test.ts: rayner check seeks three frames in each step of every scenario',
      },
      {
        says: 'in a scene with updaters, a still computes every frame before t',
        test: 'model.test.ts: seek: in a scene with updaters a still computes every frame before t',
      },
    ],
  },
  settings: [
    setting('motion', 'The dot moves by', [
      ['blend', 'Blending fixed endpoints'],
      ['nudge', 'A nudge each frame'],
    ], 'nudge'),
  ],
  headingSize: 0.6, style: STYLE,
  model: (): LanternState => ({}),
  shown: {} as DiagramPicture,
  narrative(say, options) {
    const answer = this.answer;
    const motion = options.motion;
    const c = this.drawing.look;
    measure(this, async () => ({
      blend: await runDemo(c, 'blend'),
      nudge: await runDemo(c, 'nudge'),
    }), runs => {
      const run = runs[motion];
      const match = run.played === run.seeked;
      const still = (frame: TinyFrame, svg: string): Still => ({ frame, svg: fingerprint(svg), chars: svg.length });
      const played = still(run.playedFrame, run.played),
        seeked = still(run.seekedFrame, run.seeked);
      const print = played.svg, seekPrint = seeked.svg;
      const t = SEEK_T.toFixed(2);
      const how =
        motion === 'blend'
          ? 'Rayner’s animate.moveTo moves the dot by blending its start and end.'
          : `A nudge, as a game loop would make it, shifts the dot 1/${FPS} of the track per computed frame.`;
      // The dot's position at every frame, played and seeked, for both kinds of motion side by side.
      const firstMiss = runs.nudge.matches.indexOf(false) + 1;
      const total = run.matches.length,
        moveStarts = runs.nudge.playedX.findIndex((x) => x !== START[0]) + 1;
      say('played', {
        title: `Played, the dot is halfway at t = ${t} s`,
        line: `A still at t = ${SEEK_T} s skips computing frames 1–${run.seekAt - 1}. Where is its dot?`,
        caption: `You ask Rayner for a still at the instant the dot reaches halfway. ${how} To reach frame ${run.seekAt}, Rayner counts frames 1–${run.seekAt - 1} without computing them. The shortcut depends on how the dot got there. A position calculated from the clock can survive a skipped frame. A position built from the previous one may need that frame.`,
        // Where the seeked dot lands, from the two runs: as played when they match, else short of it.
        predict: { options: ['Halfway, as played', 'Short of halfway', 'Past halfway'], answer: seeked.frame.dot === played.frame.dot ? 0 : seeked.frame.dot < played.frame.dot ? 1 : 2 } });
      say('seek', {
        predict: {
          prompt: `The fade ends at frame ${moveStarts - 1}. Which frame first exposes the nudge bug?`,
          options: [moveStarts - 1, moveStarts, moveStarts + 1, run.seekAt].map(String),
          answer: String(firstMiss),
        },
        title: match
          ? `The still matches: the same SVG, fingerprint ${print}`
          : `The still differs: SVG ${seekPrint}, the dot ${run.seekedMoves} nudge along`,
        line: match
          ? `At frame ${run.seekAt}, the dot and box both match playback.`
          : `Played, the dot made ${run.playedMoves} nudges by t = ${SEEK_T} s; seeked, it made ${run.seekedMoves}.`,
        caption: match ? `The pictures match because animate.moveTo calculates position from elapsed time and fixed endpoints. It does not need the earlier dot positions. ${answer}.` : `After ${moveStarts - 1} fade-in frames, playback adds ${run.playedMoves} nudges. Jump to frame ${run.seekAt} and the dot gets just ${run.seekedMoves}. The box grows from fixed endpoints. ${answer}.` });
      say('timeline', {
        title: 'Seeked frame by frame, the nudged dot never passes its first step',
        line: 'Line: where playback has the dot. Dots: a still taken at each frame.',
        caption: `The vertical line marks frame ${run.seekAt}. On the right, playback has ${runs.nudge.playedMoves} nudges there and a fresh still has ${runs.nudge.seekedMoves}. At frame ${moveStarts}, playback and the still each make one nudge. At ${firstMiss}, playback makes its second. Seek straight to ${firstMiss} and the dot makes its first nudge there. The gap is exactly one nudge. On the left, blending uses elapsed time, so each dot sits on the playback line.` });
      say('clock', {
        title: `Frame ${run.seekAt} is t = ${t} s in every run`,
        line: `Scene time is the frame number × 1/${FPS} s, however fast the frames are taken.`,
        caption: `The receiver of a frame is called a sink. A browser sink waits between frames; a trace sink can take them immediately. That changes how fast the output arrives, not the scene’s clock: both reach t = ${SEEK_T} s at frame ${run.seekAt}. The target time therefore identifies the same frame even when earlier pictures are skipped.` });
      say('objects', {
        title: 'A frame is the shapes on stage, as the playing animations left them',
        line: `Once the still reaches frame ${run.seekAt}, the playing animation decides where the dot is.`,
        caption: `A Scene owns the shapes and text, called mobjects, and its animations change them. Rayner’s sinks only read the frame. The output cannot reconstruct missing nudges: the dot’s position must already be right when the animation hands over that frame.` });
      say('begin', {
        title: 'An animation fixes its endpoints when it begins',
        line: `At t = ${SEEK_T} s the blend is halfway, however many frames ran before.`,
        caption: `begin() copies the starting object. Each frame blends that copy with a fixed end by an amount set only by how far through its run time the animation is. Here rateFunc maps half the duration to half the distance. Try asking for that frame twice. Blending from the saved start gives the same position twice. Calling dot.shift(step) twice adds two steps.` });
      // Every frame of the tiny scene, seeked and compared with playback, for both kinds of motion.
      const count = (m: Motion) => runs[m].matches.filter(Boolean).length;
      say('check', {
          title: `Seeked frame by frame: ${count('blend')} of ${total} match with blending, ${count('nudge')} with the nudge`,
          line: 'Would a three-frame sample catch a glitch that lasts one frame?',
          caption: `The strips compare each of those ${total} stills with its played frame, the whole SVG. Blending agrees throughout. The nudge first differs at frame ${firstMiss}. Rayner checks a sample. In every step of every scenario it seeks three frames: one midway, then its second-last and its last. A glitch between samples can escape. In a scene with updaters, a still computes every frame before t, so it keeps the history.` });

      illustrate(this, async function (s, showStep) {
        // The captions below say which way each scenario comes out; refuse to say it if the engine disagrees.
        if (runs.blend.played !== runs.blend.seeked || runs.nudge.played === runs.nudge.seeked)
          throw new Error('Blending must match playback and the nudge must not; the seek step would be false');
        if (runs.blend.played !== runs.nudge.played)
          throw new Error('Played, both scenes must give the same frame at t; the first step says so');
        if (run.seekAt !== Math.round(SEEK_T * this.fps)) throw new Error('The demonstration and ruler need the same clock');
        /** Where the story takes its still: frame 30, t = 1 s. */
        const at: Seek = { frame: run.seekAt, t: SEEK_T };

        const playedFrame = { at, played };
        await showStep('played', {
          // The played frame, and where the still will be taken; what the still shows is not yet known.
          example: playedFrame,
          describe: (st: typeof playedFrame) =>
            `Left: the tiny scene ${playedLabel(st.at)}, the dot halfway along its track, fingerprint ${st.played.svg}. Right: an empty frame marked with a question mark, ${seekedLabel(st.at)}.`,
          draw: (st: typeof playedFrame) => playedPicture(st, c) });
        const pairedFrames = {
          seek: { motion, match, played: print, seeked: seekPrint, playedMoves: run.playedMoves, seekedMoves: run.seekedMoves },
          at,
          stills: { played, seeked },
        };
        await showStep('seek', {
          example: pairedFrames,
          describe: (st: typeof pairedFrames) =>
            st.seek.match
              ? `Two frames of the tiny scene at t = ${st.at.t.toFixed(2)} s, played and seeked, both with the dot halfway and the fingerprint ${st.seek.played}.`
              : `Two frames of the tiny scene at t = ${st.at.t.toFixed(2)} s: played, with the dot halfway (${st.seek.played}); seeked, with the dot near the start of its track and an outline where playback has it (${st.seek.seeked}).`,
          // The two frames, the still's with an outline where playback has the dot when they differ.
          draw: (st: typeof pairedFrames) => seekPicture(st, c) });
        await showStep('timeline', {
          example: {
            timeline: {
              frames: total,
              moveStarts,
              played: { blend: runs.blend.playedX, nudge: runs.nudge.playedX },
              seeked: { blend: runs.blend.seekedX, nudge: runs.nudge.seekedX },
            },
            // This scenario's panel has the bold title; the nudge's two runs at the still are counted beside it.
            motion,
            seek: at,
            nudges: { played: runs.nudge.playedMoves, seeked: runs.nudge.seekedMoves },
          } satisfies TimelineState,
          describe: (st: TimelineState) =>
            `Two plots of the dot’s place on its track, start to end, against frames 1 to ${st.timeline.frames}. Each has a line for playback and a dot for a still seeked to each frame. Blending fixed endpoints: every dot sits on the line. A nudge each frame: the dots follow the line through frame ${st.timeline.moveStarts}, then stay one nudge from the start while the line climbs to the end; at frame ${st.seek.frame} playback has made ${st.nudges.played} nudges and the still ${st.nudges.seeked}.`,
          draw: (st: TimelineState) => timelinePicture(st, c),
          opening: ['lantern-timeline-nudge-played', 'lantern-timeline-nudge-seeked'] });

        // The pipeline spans the stage above the timeline, which starts at RULER_TOP. Canvas and box
        // extents in pixels are the snapshot's.
        const RULER_TOP = -1.55;
        const flowAt: Box = [-7.35, RULER_TOP + 0.2, 7.35, 2.95];
        await showStep('clock');
        const flow = await s.action({ draw: s.show({ source: FLOW }, { box: bleed(flowAt, [606.6, 222.7], [40, 40, 566.6, 182.7]) }) });
        inside(flow, ['Author', 'Browser', 'Trace', 'PNG'], flowAt, regionBox('top', { bottom: RULER_TOP }));
        s.diagramView(flow, (_, shown) => shown);
        const paced: [string, string][] = [
          ['Clock', 'Browser'],
          ['Clock', 'Trace'],
        ];
        await flow.walk(paced, { parallel: true });
        await s.action({ shown: { ...this.shown, marks: flow.trail(paced) } });
        // Frame times from the scene's own fps; two sinks pace the same frames differently.
        this.state.frameAtSeek = run.seekAt;
        this.state.ruler = { fps: this.fps, times: Array.from({ length: 9 }, (_, n) => (n * 1000) / this.fps) };
        // The scene time of each frame the state records, and when each sink takes it.
        await s.action({ add: (st) => rulerPicture(field(st, 'ruler').times, RULER_TOP, c) });

        // The classes fill the stage's height, left of centre, with the sink's note beside them.
        const classesAt: Box = [-6.1, -3.55, 1.0, 2.95];
        await showStep('objects');
        const classes = await s.action({ draw: s.show({ source: CLASSES }, { box: bleed(classesAt, [397.786, 370.7], [40, 40, 358, 331]) }) });
        inside(classes, ['Scene', 'Mobject', 'Animation', 'Sink'], classesAt, regionBox('full', { right: classesAt[2] + 0.3 }));
        this.shown = {};
        s.diagramView(classes, (_, shown) => shown);
        for (const to of ['Mobject', 'Animation', 'Sink']) {
          const hop = [['Scene', to]] as const;
          await classes.walk(hop);
          await s.action({ shown: { ...this.shown, marks: { ...this.shown.marks, ...classes.trail(hop) } } });
        }
        // What the sink does with a frame, beside it: it reads; it never changes a mobject.
        const sinkBox = classes.get('Sink').box()!;
        const reads = sinkNote(sinkBox, c.soft);
        await s.action({ add: reads, describe: 'Beside Sink: it reads each frame and changes nothing.' });
        // src/animation.ts:1-3 and 79-83: begin() copies the starting mobject; every frame blends two fixed endpoints.
        await showStep('begin');
        await s.action({ draw: classes });
        await s.action({ shown: {} });
        await s.action({ shown: { ...this.shown, notes: [{ id: 'Animation', text: 'endpoints fixed at begin()', side: 'below' as const }] } });
        const anim = classes.get('Animation').box()!,
          mob = classes.get('Mobject').box()!;
        // Beside the two boxes it is about: begin() copies a mobject, and the frames blend from that copy.
        await s.code(
          [
            '// src/animation.ts',
            'begin():',
            '  start = mobject.copy()',
            'each frame:',
            '  blend(start, end,',
            '    rateFunc(t / runTime))',
            '',
            '// the nudge, each frame:',
            '  dot.shift(step)',
          ],
          { at: [anim[2] + 0.25, anim[1], anim[2] + 4.2, mob[3]], size: 0.19 },
        );
        // Scene and Sink stay as dimmed context around the two classes this step explains.
        await s.action({ shown: { ...this.shown, dim: ['Mobject', 'Animation'] } });
        // Keep all four classes whole. The framed reader removes the stage heading, so it cannot
        // conceal context cut by an authored close-up; phone tours provide the closer reading views.
        await s.focus([-8, -4.5, 8, 4.5], { exact: true });
        await showStep('check', {
            example: {
              check: { frames: total, matched: { blend: count('blend'), nudge: count('nudge') } },
              // Whether each frame's still is the played frame, for both kinds of motion: the cells.
              matches: { blend: runs.blend.matches, nudge: runs.nudge.matches },
              seek: at,
            } satisfies CheckState,
            describe: (st: CheckState) => {
              const { frames, matched } = st.check,
                miss = st.matches.nudge.indexOf(false) + 1;
              return `Two rows of ${frames} cells, one per frame of the tiny scene, each comparing the seeked frame with the played one. Blending: ${matched.blend === frames ? `all ${frames}` : `${matched.blend} of ${frames}`} match. A nudge each frame: frames 1 to ${miss - 1} match, frames ${miss} to ${frames} differ. A line marks frame ${st.seek.frame}, the still at t = ${st.seek.t.toFixed(2)} s.`;
            },
            draw: (st: CheckState) => checkPicture(st, c) });
      });
    });
  },
});
