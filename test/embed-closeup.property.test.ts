// Property tests for the close-ups a narrow stage opens each step on (app/embed-closeup.ts),
// in Node. The player and `rayner check` both take their phone view from these functions,
// so these contracts are what a phone reader gets: every label near a step's changes at
// 12 px or more, and every change reachable by the overview's tour, with no panning.
// Counts: test/lib/pbt.ts (FULL=1 is 10x).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fc, params } from './lib/pbt.ts';
import { Axes, Group, Rectangle, Scene, Text } from '../src/index.ts';
import { stage, loadProject } from '../explain/testing.ts';
import TokenBucketExplainer from '../scenes/explainers/token-bucket/scene.ts';
import { join } from 'node:path';
import { view } from '../explain/view.ts';
import { Machine, card as cardPicture, code as codePicture, emphasised } from '../explain/drawing.ts';
import type { View } from '../explain/testing.ts';
import { explainer, labelsSaying, restingBox, wordsOutsideCards } from './lib/scenes.ts';
import type { Box } from '../src/index.ts';
import { clampZoom, ZOOM_MAX } from '../app/embed-zoom.ts';
import {
  NARROW_PX,
  NARROW_ASPECT,
  partsOf,
  READ_PX,
  closeUp,
  closeUps,
  focusOf,
  labelsToRead,
  narrowAspect,
  stageScale,
  stepLayouts,
  stressStarts,
  viewBox,
} from '../app/embed-closeup.ts';
import type { StepLayout } from '../app/embed-closeup.ts';

test('phone label bounds include painted stroke halos, not only glyph outlines', async () => {
  let ink: Box[] = [];
  class Halo extends Scene {
    override async construct() {
      await this.step('halo');
      const label = new Text('CDN', {fontSize:.2}).setStroke('#fff', .2);
      ink = label.family().filter(m => !m.children.length && m.hasPoints()).map(m => {
        const b = m.box()!, half = m.style.strokeWidth / 2;
        return [b[0]-half,b[1]-half,b[2]+half,b[3]+half];
      });
      this.add(label);await this.wait(.1);
    }
  }
  const layout=(await stepLayouts(Halo)).get('halo')!;
  assert.equal(layout.labels.length,1);assert.ok(ink.length>0);
  const b=layout.labels[0]!.box;
  assert.ok(ink.every(p=>b[0]<=p[0]&&b[1]<=p[1]&&b[2]>=p[2]&&b[3]>=p[3]),'every painted halo must fit the planned label');
});

test('a large title gets a wider readable stop while small labels keep their detail views', () => {
  const title: Box=[-7,1,7,2], small: Box=[-1,-1,0,-.8];
  const layout: StepLayout={parts:[[-7,-3,7,3]],lead:0,labels:[{box:title,size:.7},{box:small,size:.2}]};
  const w=358,h=250,s=stageScale(w,h).s,tour=closeUps(layout,w,h);
  assert.ok(tour[0]!.k>1,'the small labels retain the detailed opening');
  for(const {box,size} of layout.labels) assert.ok(tour.some(z=>{
    const v=viewBox(z,w,h);
    return v[0]<=box[0]&&v[1]<=box[1]&&v[2]>=box[2]&&v[3]>=box[3]&&size*s*z.k>=READ_PX-1e-6;
  }),'each label must be complete at a readable scale');
  assert.ok(tour.some(z=>z.k<tour[0]!.k),'the title has a wider stop');
});

test('a phone skips a pan over blank margins but keeps a stop that reveals even a thin edge', () => {
  const w = 320, h = 400;
  const layout: StepLayout = {
    parts: [[-6.66, -2, 6.66, 2]], lead: 0,
    labels: [{ box: [-1, 0, 1, 1], size: 0.5 }],
    opening: { box: [-1, 0, 1, 1], labels: [{ box: [-1, 0, 1, 1], size: 0.5 }] },
  };
  const stops = closeUps(layout, w, h);
  assert.equal(stops.length, 1);
  assert.equal(stops[0]!.k, 1.2);
  const first = viewBox(stops[0]!, w, h);
  assert.ok(Math.abs((first[1] + first[3]) / 2 - 0.5) < 1e-9, 'the authored opening wins');
  assert.ok(first[1] < -4.5 && first[3] > 4.5, 'both margins are visible');

  // The same scale and almost the same view, but now the opening cuts off the left edge.
  const shifted = closeUps({ ...layout, opening: { ...layout.opening!, box: [-1, 0, 1.02, 1] } }, w, h);
  assert.equal(shifted.length, 2);
  assert.ok(viewBox(shifted[0]!, w, h)[0] > -6.66);
  assert.ok(viewBox(shifted[1]!, w, h)[0] <= -6.66);
});

test('a wider opening cannot replace the detail stop that makes smaller text readable', () => {
  const stops = closeUps({
    parts: [[-4, -2, 4, 2]], lead: 0,
    labels: [{ box: [3, 0, 4, 1], size: 0.5 }],
    opening: { box: [-1, 0, 1, 1], labels: [{ box: [-1, 0, 1, 1], size: 0.7 }] },
  }, 320, 400);
  assert.deepEqual(stops.map(z => z.k), [1, 1.2]);
});

test('a phone skips a change already visible in the opening and keeps a whole context label across the seam', () => {
  const w = 320, h = 400;
  const subject: Box = [-5, 0, -3, 1];
  const layout: StepLayout = {
    parts: [[-3, 1.5, -1, 2.5], [3, -2, 6, -1]], lead: 0,
    labels: [{ box: [-2, 1.5, -1, 2], size: 0.3 }],
    opening: { box: subject, labels: [{ box: subject, size: 0.3 }] },
  };
  const stops = closeUps(layout, w, h);
  assert.deepEqual(stops.map(z => z.k), [2, 2]);
  const [opening, detail] = stops.map(z => viewBox(z, w, h));
  assert.deepEqual(opening, [-8, -4.5, 0, 5.5], 'the authored opening already shows the left change');
  assert.ok(detail![0] >= 0 && detail![2] >= 6);

  // A label spanning x=0 is outside the changed parts. The old middle stop
  // showed it whole. Dropping that stop without reframing would hide it.
  layout.labels.push({ box: [-0.3, 1, 0.5, 2], size: 0.35 });
  assert.equal(labelsToRead(layout).length, 1, 'the added label is context');
  const reframed = closeUps(layout, w, h);
  assert.deepEqual(reframed.map(z => z.k), [2, 2]);
  assert.deepEqual(reframed[0], stops[0]);
  const box = viewBox(reframed[1]!, w, h);
  assert.ok(box[0] <= -0.3 && box[2] >= 6 && box[1] <= -2 && box[3] >= 2,
    'the second view holds the whole context label and the right change');
});

test('a marked outline inside a large panel stays together even when adjacent views cover the same area', async () => {
  // A detail is 6 2/3 units wide. The second outline fits only to its centre line.
  for (const [width, expected] of [[6, 3.05], [6.6, 3.3]] as const) {
    class Panel extends Scene {
      override async construct() {
        const s = stage(this, { heading: false });
        await this.step('mark');
        const subject = new Rectangle({ width: 1, height: 1 }).moveTo([-1.6, 0]);
        const mark = new Rectangle({ width, height: 1, strokeWidth: 0.1 });
        this.add(new Rectangle({ width: 16, height: 4 }), subject, emphasised(mark, 'outlined range'));
        s.opening(subject, { zoom: 2.4 });
      }
    }
    const layout = (await stepLayouts(Panel)).get('mark')!;
    assert.equal(layout.parts.length, 1, 'the outline belongs to the larger panel');
    const views = closeUps(layout, 320, 400).map(z => viewBox(z, 320, 400));
    assert.ok(views[0]![2] < expected, 'the opening cuts the outline');
    assert.ok(views.some(([left, bottom, right, top]) =>
      left <= -expected && bottom <= -0.55 && right >= expected && top >= 0.55), 'keep the entire stroke where it fits');
  }
});

test('two rows share one detail view only when the complete painted targets fit at reading scale', () => {
  const w = 320, h = 400;
  const parts: Box[] = [[-8, 1, -7.8, 2], [-0.95, 1, 0.05, 2], [6.7, -2, 6.95, -1]];
  const layout: StepLayout = { parts, lead: 0, labels: parts.slice(1).map(box => ({ box, size: 0.3 })) };
  const stops = closeUps(layout, w, h);
  assert.deepEqual(stops.map(z => z.k), [2, 2], '12 px labels in eight-unit views');
  const detail = viewBox(stops[1]!, w, h);
  assert.ok(detail[0] <= -0.95 && detail[2] >= 6.95 && detail[1] <= -2 && detail[3] >= 2);

  // Just the right stroke takes the span over eight units.
  const painted: Box[] = [parts[0]!, parts[1]!, [6.59, -2.11, 7.06, -0.89]];
  const separate = closeUps({ ...layout, painted }, w, h);
  assert.deepEqual(separate.map(z => z.k), [2, 2, 2]);
  assert.deepEqual(separate[0], stops[0]);
  for (const [left, bottom, right, top] of painted) {
    assert.ok(separate.some(z => {
      const box = viewBox(z, w, h);
      return box[0] <= left && box[1] <= bottom && box[2] >= right && box[3] >= top;
    }), 'the full ink of each part fits in one view');
  }
});

test('an opening includes readable sibling labels inside its named box', async () => {
  class SiblingLabel extends Scene {
    override async construct() {
      const s = stage(this, {heading: false});
      await this.step('box');
      const box = new Rectangle({width: 3, height: 2});
      const label = new Text('A sibling label', {fontSize: 0.2});
      this.add(box, label);
      s.opening(box);
    }
  }
  const layout = (await stepLayouts(SiblingLabel)).get('box')!;
  assert.ok(layout.opening!.labels.length > 0);
  const opening = closeUp(layout, 358, 448);
  assert.ok(layout.opening!.labels.every(l => l.size * stageScale(358, 448).s * opening.k >= READ_PX - 1e-6));
});

test('a dot brings its own axes and units, never an unrelated or ambiguous scale', async () => {
  const chart = (ambiguous: boolean) => class Chart extends Scene {
    override async construct() {
      const s = stage(this, {heading: false});
      await this.step('point');
      const axes = new Axes({ width: 4, height: 2, xLabel: 'hours', yLabel: 'miles', axisLabelFontSize: .4 });
      const value = axes.dot(2, 1);
      const plot = new Group(axes, value);
      const other = new Axes({ width: 2, height: 2, xLabel: 'litres', axisLabelFontSize: .15 }).shift([5, 0]);
      if (ambiguous) plot.add(other);
      this.add(...(ambiguous ? [plot] : [plot, other]));
      s.opening(value);
    }
  };
  const layout = (await stepLayouts(chart(false))).get('point')!;
  const context = layout.opening!.chart!;
  assert.equal(context.labels.length, 2);
  const zoom = closeUp(layout, 320, 400);
  const [left, bottom, right, top] = viewBox(zoom, 320, 400);
  assert.ok(context.labels.every(({ size, box: [x,y,u,v] }) =>
    size * stageScale(320, 400).s * zoom.k >= READ_PX - 1e-6 &&
    x >= left && y >= bottom && u <= right && v <= top));
  assert.equal((await stepLayouts(chart(true))).get('point')!.opening!.chart, undefined);
});

test('an author can request a close-up even when the whole picture already reads', async () => {
  class Requested extends Scene {
    override async construct() {
      const s = stage(this, {heading:false});
      await this.step('detail');
      const subject = new Group(new Rectangle({width:3,height:2}),new Text('Large',{fontSize:0.7}));
      this.add(subject);s.opening(subject,{zoom:2});
    }
  }
  const layout=(await stepLayouts(Requested)).get('detail')!;
  assert.equal(layout.opening!.zoom,2);
  assert.ok(closeUps(layout,358,447.5)[0]!.k>=2);
});

test('changed regions include visible stroke width before clipping to the authored viewport', async () => {
  await fc.assert(fc.asyncProperty(
    fc.integer({min: 1, max: 6}), fc.integer({min: 1, max: 6}),
    fc.integer({min: -2, max: 2}), fc.integer({min: -1, max: 1}),
    fc.integer({min: 1, max: 20}), fc.boolean(), fc.boolean(), fc.boolean(),
    async (width, height, x, y, hundredths, stroke, opaque, clipped) => {
      class Outlined extends Scene {
        override async construct() {
          await this.step('rectangle');
          const rectangle = new Rectangle({width, height, fill: '#0099ff', stroke: stroke ? '#ff0000' : 'none',
            strokeOpacity: opaque ? 1 : 0, strokeWidth: hundredths / 100}).moveTo([x, y]);
          if (clipped) rectangle.clipBox = [-1, -1, 1, 1];
          this.add(rectangle);
        }
      }
      const layout = (await stepLayouts(Outlined)).get('rectangle')!;
      // Independent axis-aligned rectangle oracle, including disabled strokes.
      const half = stroke && opaque ? hundredths / 200 : 0;
      const clip = clipped ? [-1, -1, 1, 1] : [-8, -4.5, 8, 4.5];
      const expected = [Math.max(x - width / 2 - half, clip[0]!), Math.max(y - height / 2 - half, clip[1]!),
        Math.min(x + width / 2 + half, clip[2]!), Math.min(y + height / 2 + half, clip[3]!)];
      if (expected[2]! < expected[0]! || expected[3]! < expected[1]!) return assert.equal(layout.parts.length, 0);
      assert.equal(layout.painted?.length, 1);
      for (const [i, edge] of expected.entries()) assert.ok(Math.abs(layout.painted![0]![i]! - edge) < 1e-5,
        `edge ${i}: ${layout.painted![0]} must include the visible stroke and respect its clip ${expected}`);
    }), params(60, {examples: [[6, 6, -2, 0, 20, true, true, false]]}));
});

test('stroke outsets do not make an unrelated nearby label determine the reading scale', async () => {
  class Boundary extends Scene {
    override async construct() {
      const rectangle = new Rectangle({width: 2, height: 2, fill: '#0099ff', stroke: '#ff0000', strokeWidth: .2});
      await this.step('before');
      this.add(rectangle, new Text('A', {fontSize: .7}), new Text('Tiny context', {fontSize: .1}).moveTo([1.21, 0], [-1, 0]));
      await this.step('recolour');
      rectangle.setFill('#ff9900');
    }
  }
  const layout = (await stepLayouts(Boundary)).get('recolour')!;
  assert.ok(layout.painted![0]![2] > 1.09, 'the outer stroke remains part of the tour coverage');
  assert.equal(labelsToRead(layout).length, 1, 'the nearby context is outside the changed subject');
  assert.ok(Math.abs(labelsToRead(layout)[0]!.size - .7) < 1e-6);
  assert.equal(closeUps(layout, 357, 201)[0]!.k, 1, 'readable content keeps its complete opening');
});

/** A box inside the 16 × 9 frame, at least `min` units on a side. */
const boxIn = (min = 0) =>
  fc
    .tuple(
      fc.double({ min: -8, max: 8 - min, noNaN: true }),
      fc.double({ min: -4.5, max: 4.5 - min, noNaN: true }),
      fc.double({ min, max: 16, noNaN: true }),
      fc.double({ min, max: 9, noNaN: true }),
    )
    .map(([x, y, w, h]): Box => [x, y, Math.min(8, x + w), Math.min(4.5, y + h)]);
const layoutArb: fc.Arbitrary<StepLayout> = fc.array(boxIn(), { minLength: 1, maxLength: 6 }).chain((parts) =>
  fc.record(
    {
      parts: fc.constant(parts),
      lead: fc.nat({ max: parts.length - 1 }),
      labels: fc.array(fc.record({ box: boxIn(), size: fc.double({ min: 0.05, max: 0.8, noNaN: true }) }), { maxLength: 12 }),
      // What the step emphasised: often nothing, else a few boxes, some inside a part.
      stress: fc.array(fc.oneof(boxIn(), fc.constantFrom(...parts)), { maxLength: 4 }),
    },
    { requiredKeys: ['parts', 'lead', 'labels'] },
  ),
);
const holds = (v: Box, [x, y]: readonly [number, number]) => x >= v[0] - 1e-6 && x <= v[2] + 1e-6 && y >= v[1] - 1e-6 && y <= v[3] + 1e-6;
// Contract oracle: a nonzero span must share an interval, rather than merely
// touch an edge. A genuinely zero-length emphasised span is a line/point and
// belongs wherever its coordinate lies in the part. No fuzzy size cutoff turns
// a positive-width box into a line or removes a positive-area intersection.
function expectedStressStarts(layout: StepLayout): [number, number][] {
  const crosses = (lo: number, hi: number, pLo: number, pHi: number) =>
    lo === hi ? pLo <= lo && lo <= pHi : Math.max(lo, pLo) < Math.min(hi, pHi);
  const points: [number, number][] = [];
  for (const stress of layout.stress ?? [])
    for (const part of layout.parts)
      if (crosses(stress[0], stress[2], part[0], part[2]) && crosses(stress[1], stress[3], part[1], part[3]))
        points.push([Math.max(stress[0], part[0]), Math.min(stress[3], part[3])]);
  return points;
}
/** A stage: a phone's or a laptop's, mostly 16:9 as the player's is, sometimes not. */
const stageArb = fc.oneof(
  fc.integer({ min: 120, max: 1600 }).map((w) => ({ w, h: Math.round((w * 9) / 16) })),
  fc.record({ w: fc.integer({ min: 120, max: 1600 }), h: fc.integer({ min: 60, max: 1200 }) }),
);

test('the scenario height matches the largest zoom in its tours, including authored openings and capped detail', () => {
  fc.assert(fc.property(
    fc.array(layoutArb, { maxLength: 4 }), fc.integer({ min: 120, max: 700 }),
    fc.double({ min: 1, max: ZOOM_MAX, noNaN: true }), fc.boolean(),
    (steps, w, max, request) => {
      const layouts = request ? steps.map(l => ({ ...l, opening: { box: l.parts[l.lead]!, labels: l.labels, zoom: 2 } })) : steps;
      const flat = 9 / 16;
      const k = Math.max(1, ...layouts.flatMap(l => closeUps(l, w, w * flat, max).map(z => z.k)));
      const expected = k <= 1 + 1e-9 ? flat : Math.min(NARROW_ASPECT, k * flat + 2 / w);
      assert.equal(narrowAspect(layouts, w, max), expected);
    }), params(300));
});

test('a stage NARROW_PX wide or wider keeps the whole picture: one close-up, the identity', () => {
  fc.assert(
    fc.property(layoutArb, fc.integer({ min: NARROW_PX, max: 4000 }), fc.integer({ min: 1, max: 3000 }), (layout, w, h) => {
      assert.deepEqual(closeUps(layout, w, h), [{ k: 1, x: 0, y: 0 }]);
    }),
    params(300),
  );
});

test('every close-up is clamped, and labels at one type size share a scale in [1, max]', () => {
  fc.assert(
    fc.property(layoutArb, stageArb, (layout, { w, h }) => {
      const tour = closeUps(layout, w, h);
      assert.ok(tour.length >= 1);
      for (const z of tour) {
        assert.deepEqual(clampZoom(z, w, h), z);
        assert.ok(z.k >= 1 && z.k <= ZOOM_MAX);
      }
      assert.deepEqual(closeUp(layout, w, h), tour[0]);
      // Keeper for the common-scale assertion: mixed type sizes may now need
      // wider title stops. Uniform type retains the original single scale.
      const size = Math.min(...layout.labels.map(l => l.size));
      const uniform = closeUps({...layout, labels:layout.labels.map(l=>({...l,size}))},w,h);
      for (const z of uniform) assert.equal(z.k, uniform[0]!.k);
    }),
    params(500),
  );
});

test('on a narrow stage every label near the changes reads at READ_PX whenever the zoom cap allows, by the least zoom that does it', () => {
  fc.assert(
    fc.property(layoutArb, stageArb, (layout, { w, h }) => {
      fc.pre(w < NARROW_PX);
      const { k } = closeUp(layout, w, h),
        { s } = stageScale(w, h),
        read = layout.labels.filter((label) => layout.parts.some((part) =>
          label.box[0] <= part[2] + 0.2 && label.box[2] >= part[0] - 0.2 &&
          label.box[1] <= part[3] + 0.2 && label.box[3] >= part[1] - 0.2));
      // With no nearby label the reader uses all labels. This oracle derives
      // relevance from the documented padding, without calling its selector.
      if (!read.length) read.push(...layout.labels);
      assert.deepEqual(labelsToRead(layout), read);
      if (!read.length) return void assert.equal(k, 1);
      const drawn = read.map((l) => l.size * s * k);
      // No nearby label under READ_PX after the close-up when the cap leaves room to reach it.
      const possible = READ_PX / (Math.min(...read.map((l) => l.size)) * s) <= ZOOM_MAX;
      if (possible) for (const px of drawn) assert.ok(px >= READ_PX - 1e-9, `${px} px at k=${k}`);
      // Least: no zoom at all, the cap, or the smallest label lands exactly on READ_PX.
      assert.ok(k === 1 || k === ZOOM_MAX || Math.abs(Math.min(...drawn) - READ_PX) < 1e-9, `k=${k} is more than reading needs`);
    }),
    params(500),
  );
});

test('a label a few percent under READ_PX is enlarged, not left on the whole picture', () => {
  // A phone's stage, 358 × 201: a 0.5-unit label draws at 11.2 px and needs 1.07×.
  const [w, h] = [358, 201],
    { s } = stageScale(w, h);
  for (const size of [0.488, 0.5, 0.536]) {
    const layout: StepLayout = { parts: [[-1, -0.5, 1, 0.5]], lead: 0, labels: [{ box: [-0.8, -0.2, 0.8, 0.2], size }] };
    const { k } = closeUp(layout, w, h);
    assert.ok(k > 1, `${size}: k=${k}`);
    assert.ok(size * s * k >= READ_PX - 1e-9, `${size}: ${size * s * k} px`);
  }
  // One already at READ_PX keeps the whole picture.
  const read: StepLayout = { parts: [[-1, -0.5, 1, 0.5]], lead: 0, labels: [{ box: [-0.8, -0.2, 0.8, 0.2], size: READ_PX / s }] };
  assert.deepEqual(closeUps(read, w, h), [{ k: 1, x: 0, y: 0 }]);
});

test('the tour of close-ups covers every changed part: each point of a change is inside some close-up', () => {
  fc.assert(
    fc.property(layoutArb, stageArb, (layout, { w, h }) => {
      const views = closeUps(layout, w, h).map((z) => viewBox(z, w, h));
      // A view's edge may round by a hair of a unit; compare with that slack.
      const slack = 1e-6;
      for (const p of layout.parts) {
        // Rectangle membership is constant between adjacent view boundaries.
        // Check those cells AND boundaries, including zero-area changed boxes.
        const cuts = (lo: number, hi: number, axis: 0 | 1) => {
          const edges = [lo, hi, ...views.flatMap((v) => [v[axis]! - slack, v[axis + 2]! + slack])]
            .filter((x) => x >= lo && x <= hi).sort((a, b) => a - b);
          return [...edges, ...edges.slice(1).map((x, i) => edges[i]! + (x - edges[i]!) / 2)];
        };
        for (const x of cuts(p[0], p[2], 0))
          for (const y of cuts(p[1], p[3], 1))
            assert.ok(views.some((v) => x >= v[0] - slack && x <= v[2] + slack && y >= v[1] - slack && y <= v[3] + slack),
              `(${x}, ${y}) of part ${JSON.stringify(p)} is in no close-up: ${JSON.stringify(views)}`);
      }
    }),
    params(500),
  );
});

test('a part padded to exactly one view wide gets one view, not none', () => {
  // fast-check found it: the padding makes the span a rounding wider than the view, which split it into one view over 0.
  const layout: StepLayout = { parts: [[0, 0, 2.4018880411591708, 0], [0, 0, 0, 0]], lead: 0, labels: [{ box: [0, 0, 0, 0], size: 0.05 }] };
  const tour = closeUps(layout, 120, 66);
  for (const z of tour) assert.ok(Number.isFinite(z.x) && Number.isFinite(z.y), JSON.stringify(z));
  const views = tour.map((z) => viewBox(z, 120, 66));
  assert.ok(views.some((v) => v[0] <= 1e-6 && v[2] >= 2.4018880411591708 - 1e-6), JSON.stringify(views));
});

test('a step opens on its lead part: whole when it fits the view, else from its top-left corner', () => {
  fc.assert(
    fc.property(layoutArb, stageArb, (layout, { w, h }) => {
      fc.pre(w < NARROW_PX);
      const z = closeUp(layout, w, h);
      fc.pre(z.k > 1);
      const v = viewBox(z, w, h),
        first = layout.parts[layout.lead]!,
        slack = 1e-6;
      const fits = first[2] - first[0] <= v[2] - v[0] && first[3] - first[1] <= v[3] - v[1];
      const corners: [number, number][] = fits
        ? [[first[0], first[1]], [first[2], first[3]]]
        : [[first[0], first[3]]];
      for (const [x, y] of corners)
        assert.ok(x >= v[0] - slack && x <= v[2] + slack && y >= v[1] - slack && y <= v[3] + slack, `${x},${y} not in ${v}`);
    }),
    params<[StepLayout, {w:number;h:number}]>(500, {examples: [[{parts:[[0,4.5,0,4.5],[0,0,0,0]],lead:0,labels:[{box:[0,0,0,.922222222222223],size:.05}]},{w:120,h:161}]]}),
  );
});

test('changes merge into parts in reading order, and the part with the most new lettering leads, then the most moved', () => {
  fc.assert(
    fc.property(
      fc.array(fc.record({ box: boxIn(), text: fc.boolean(), moved: fc.boolean() }), { minLength: 1, maxLength: 10 }),
      (changes) => {
        const { parts, lead } = partsOf(changes);
        // Every change lies in exactly one part, and the parts keep apart.
        for (const c of changes) {
          const holding = parts.filter((p) => p[0] <= c.box[0] && p[1] <= c.box[1] && p[2] >= c.box[2] && p[3] >= c.box[3]);
          assert.equal(holding.length, 1, 'each change belongs to exactly one part');
        }
        for (let i = 1; i < parts.length; i++) {
          const a = parts[i - 1]!, b = parts[i]!;
          const rowA = Math.floor(-a[3]), rowB = Math.floor(-b[3]);
          assert.ok(rowA < rowB || (rowA === rowB && a[0] <= b[0]), 'parts follow rows top to bottom, then left to right');
        }
        const count = (p: Box, moved: boolean) =>
          changes.filter((c) => c.text && c.moved === moved && p[0] <= c.box[0] && p[1] <= c.box[1] && p[2] >= c.box[2] && p[3] >= c.box[3]).length;
        // New lettering first, moved lettering to break ties: one number that orders both.
        const rank = parts.map((p) => count(p, false) * 1000 + count(p, true));
        // Parts are disjoint, so a change inside one is counted there alone.
        assert.equal(parts.reduce((n, p) => n + count(p, false) + count(p, true), 0), changes.filter((c) => c.text).length);
        assert.equal(rank[lead], Math.max(...rank));
        assert.equal(lead, rank.indexOf(Math.max(...rank)), 'ties go to the earlier part in reading order');
      },
    ),
    params(500),
  );
});

/** A scene of `n` rectangles in one group; the second step recolours `marked` and dims `dimmed`. */
function sceneOf(rects: Box[], marked: Set<number>, dimmed: Set<number>, labelled: boolean) {
  return class extends Scene {
    override async construct() {
      const shapes = rects.map(
        (b) =>
          new Rectangle({ width: b[2] - b[0], height: b[3] - b[1], fill: '#336699', stroke: '#000000' }).moveTo([
            (b[0] + b[2]) / 2,
            (b[1] + b[3]) / 2,
          ]),
      );
      const group = new Group(...shapes);
      await this.step('first');
      this.add(group);
      // A label of its own, outside the group: not dimmed, so not part of what a dim points at.
      if (labelled) this.add(new Text('a label', { fontSize: 0.25 }).moveTo([0, -4]));
      await this.wait(0.1);
      await this.step('second');
      shapes.forEach((s, i) => {
        if (marked.has(i)) s.setFill('#cc3300');
        if (dimmed.has(i)) s.setStyle({ opacity: 0.3 });
      });
      await this.wait(0.1);
    }
  };
}
const union = (boxes: Box[]): Box | null =>
  boxes.reduce<Box | null>(
    (a, b) => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : [...b]),
    null,
  );
const near = (a: Box | null, b: Box | null) => !!a && !!b && a.every((v, i) => Math.abs(v - b[i]!) < 1e-3);

test('a step changes where it recolours; a step that only dims points at what it left bright', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(boxIn(0.1), { minLength: 1, maxLength: 6 }).chain((rects) =>
        fc.record({
          rects: fc.constant(rects),
          roles: fc.array(fc.constantFrom('mark', 'dim', 'none'), { minLength: rects.length, maxLength: rects.length }),
          labelled: fc.boolean(),
        }),
      ),
      async ({ rects, roles, labelled }) => {
        const marked = new Set(roles.flatMap((r, i) => (r === 'mark' ? [i] : []))),
          dimmed = new Set(roles.flatMap((r, i) => (r === 'dim' ? [i] : [])));
        const layouts = await stepLayouts(sceneOf(rects, marked, dimmed, labelled));
        const first = layouts.get('first')!,
          second = layouts.get('second')!;
        // The first step brings everything in, so all of it changed.
        assert.ok(first.parts.length >= 1);
        for (const r of rects) assert.ok(first.parts.some((p) => p[0] <= r[0] + 1e-3 && p[2] >= r[2] - 1e-3 && p[1] <= r[1] + 1e-3 && p[3] >= r[3] - 1e-3));
        const pick = (keep: (i: number) => boolean) => rects.filter((_, i) => keep(i));
        const expected = marked.size
          ? union(pick((i) => marked.has(i)))
          : dimmed.size && dimmed.size < rects.length
            ? union(pick((i) => !dimmed.has(i)))
            : null;
        if (expected) assert.ok(near(focusOf(second), expected), `${JSON.stringify(focusOf(second))} != ${JSON.stringify(expected)}`);
        // Parts never touch: any two are more than the merging gap apart.
        for (const [i, a] of second.parts.entries())
          for (const b of second.parts.slice(i + 1))
            assert.ok(a[0] - 0.5 > b[2] || b[0] - 0.5 > a[2] || a[1] - 0.5 > b[3] || b[1] - 0.5 > a[3]);
        assert.equal(second.labels.length, labelled ? 1 : 0);
      },
    ),
    params(60),
  );
});

test('emphasis orders the tour and changes nothing else: the same close-ups, the same first one', () => {
  fc.assert(
    fc.property(layoutArb, stageArb, (layout, { w, h }) => {
      const tour = closeUps(layout, w, h),
        plain = closeUps({ ...layout, stress: undefined }, w, h);
      assert.deepEqual(tour[0], plain[0]);
      const key = (z: { k: number; x: number; y: number }) => `${z.k.toFixed(6)} ${z.x.toFixed(4)} ${z.y.toFixed(4)}`;
      assert.deepEqual(tour.map(key).sort(), plain.map(key).sort());
    }),
    params(500),
  );
});

test('where emphasis starts is exactly the top-left of each box-part intersection, including thin spans and lines', () => {
  fc.assert(
    fc.property(layoutArb, (layout) => {
      assert.deepEqual(stressStarts(layout), expectedStressStarts(layout));
    }),
    { ...params(500), examples: [[{
      parts: [[0.9999995, 0, 2, 1]], lead: 0, labels: [], stress: [[0, 0, 1, 1]],
    }], [{ parts: [[1, 0, 2, 1]], lead: 0, labels: [], stress: [[0, 0, 1, 1]] }],
      [{ parts: [[1, 0, 2, 1]], lead: 0, labels: [], stress: [[0.9999995, 0, 1, 1]] }],
      [{ parts: [[0, 0, 2, 1]], lead: 0, labels: [], stress: [[1, 0, 1, 1]] }]] },
  );
});

test('after the first close-up, every close-up that shows where an emphasised thing starts comes before any that does not', () => {
  fc.assert(
    fc.property(layoutArb, stageArb, (layout, { w, h }) => {
      const marks = expectedStressStarts(layout);
      const plain = closeUps({ ...layout, stress: undefined }, w, h);
      const prioritised = (z: { k: number; x: number; y: number }) => marks.some((m) => holds(viewBox(z, w, h), m));
      const following = plain.slice(1);
      const expected = [plain[0]!, ...following.filter(prioritised), ...following.filter((z) => !prioritised(z))];
      assert.deepEqual(closeUps(layout, w, h), expected,
        'emphasis stably partitions the same exact views after the opening view');
    }),
    params(500),
  );
});

test('a step records what it emphasised with the helpers, and only that step', async () => {
  class Marks extends Scene {
    override state = { first: 1 };
    override shown: { lit: string | null; focus: number | null } = { lit: null, focus: null };
    override async construct() {
      const s = stage(this, { heading: false });
      // The card's values are the model; the lit row and the lit line are how the step shows it.
      const sync = (v: View) => this.play(v.sync());
      await this.step('card');
      this.shown.lit = 'third';
      const card = view(this, (st, sh) =>
        cardPicture(s.drawing, [['first', st.first], ['second', 2], ['third', 3]], { at: [4, -2], lit: sh.lit == null ? null : { row: sh.lit as string }, key: 'card' }), { place: false });
      await s.present({ add: card });
      await this.step('code');
      this.shown.focus = 1;
      const code = view(this, (_st, sh) =>
        codePicture(s.drawing, ['let a = 1;', 'let b = 2;'], { at: [-4, 2], lit: sh.focus == null ? null : { lines: sh.focus as number }, key: 'code' }), { place: false });
      await s.present({ add: code });
      await this.step('quiet');
      this.state.first = 10;
      await sync(card);
      await this.step('unlit');
      this.shown.lit = 'first';
      await sync(card);
      this.shown.lit = null;
      await sync(card);
      await this.step('moved');
      this.shown.focus = 0;
      await sync(code);
    }
  }
  const layouts = await stepLayouts(Marks);
  // Each emphasised box is the lit bar: inside its card, a row high.
  const [card] = layouts.get('card')!.stress!;
  assert.ok(card && card[0] > 2 && card[1] < -2 && card[3] - card[1] < 0.6, JSON.stringify(card));
  const [code] = layouts.get('code')!.stress!;
  assert.ok(code && code[2] < 0 && code[1] > 0, JSON.stringify(code));
  assert.equal(layouts.get('code')!.stress!.length, 1, 'the card row lit a step earlier is not this step\'s emphasis');
  assert.equal(layouts.get('quiet')!.stress, undefined, 'a step that marks nothing emphasised nothing');
  assert.equal(layouts.get('unlit')!.stress, undefined, 'a mark taken back in the step is no emphasis');
  // The same focus bar on another line is new emphasis, where that line is.
  const [moved] = layouts.get('moved')!.stress!;
  assert.ok(moved && moved[1] > code[3] - 1e-6, `${JSON.stringify(moved)} is the first line, above ${JSON.stringify(code)}`);
});

// Issue #21: on a phone, PKCE's `authorize` caption says the verifier stays with the client
// and is not sent, as the note under the request says, and the first step's caption describes deriving the
// challenge from the verifier. Both are in a close-up the overview reaches in one press: the
// card was the 7th of 7 close-ups, and the derivation the 4th of 6.
test('PKCE on a phone: what each caption points at is in the first close-up or the next (issue #21)', async () => {
  const Scene = await explainer('oauth-pkce'),
    layouts = await stepLayouts(Scene);
  // The 358 × 201 stage of a 390 px page, the one `rayner check` measures.
  const [w, h] = [358, 201];
  const within = (b: Box, v: Box) => b[0] >= v[0] - 1e-6 && b[2] <= v[2] + 1e-6 && b[1] >= v[1] - 1e-6 && b[3] <= v[3] + 1e-6;
  const evidence: [string, Box][] = [
    ['authorize', await restingBox(Scene, 'authorize', (scene) => labelsSaying(scene, 'verifier not sent'))],
    ['secret', await restingBox(Scene, 'secret', (scene) => wordsOutsideCards(scene, 'code_verifier', 'SHA-256'))],
  ];
  for (const [step, box] of evidence) {
    const views = closeUps(layouts.get(step), w, h).map((z) => viewBox(z, w, h));
    assert.ok(views.length > 1, `${step} needs a tour on a phone`);
    const at = views.findIndex((v) => within(box, v));
    assert.ok(at === 0 || at === 1, `${step}: ${JSON.stringify(box)} first whole in close-up ${at + 1} of ${views.length}`);
  }
});

/** A layout under a heading: the heading's bottom edge somewhere in the top half. */
const headedArb: fc.Arbitrary<StepLayout> = fc
  .tuple(layoutArb, fc.double({ min: 0.5, max: 4.4, noNaN: true }))
  .map(([layout, top]) => ({ ...layout, top }));

test('a readable label that fits a permitted view is whole in some close-up', () => {
  fc.assert(
    fc.property(fc.oneof(layoutArb, headedArb), stageArb,
      fc.double({ min: 1, max: ZOOM_MAX, noNaN: true }), (layout, { w, h }, max) => {
        const tour = closeUps(layout, w, h, max),
          k = tour[0]!.k,
          scale = Math.min(w / 16, h / 9),
          offsetX = (w - 16 * scale) / 2,
          offsetY = (h - 9 * scale) / 2,
          ceiling = 4.5;
        // Relevance is the documented 0.2-unit padding, not the production selector.
        const near = layout.labels.filter((label) => layout.parts.some((part) =>
          label.box[0] <= part[2] + 0.2 && label.box[2] >= part[0] - 0.2 &&
          label.box[1] <= part[3] + 0.2 && label.box[3] >= part[1] - 0.2));
        const read = near.length ? near : layout.labels;
        for (const { box, size } of read) {
          const ownScale = Math.min(k, Math.max(1, READ_PX / (size * scale)));
          const ownWidth = w / (ownScale * scale), ownHeight = h / (ownScale * scale);
          if (box[2] - box[0] > ownWidth || box[3] - box[1] > ownHeight ||
              box[0] < -8 || box[2] > 8 || box[1] < -4.5 || box[3] > ceiling) continue;
          // Forward project authored corners into CSS pixels. Do not use the
          // production inverse (viewBox) to decide whether the whole label is shown.
          const complete = tour.some((z) => {
            const left = ((box[0] + 8) * scale + offsetX) * z.k + z.x,
              right = ((box[2] + 8) * scale + offsetX) * z.k + z.x,
              top = ((4.5 - box[3]) * scale + offsetY) * z.k + z.y,
              bottom = ((4.5 - box[1]) * scale + offsetY) * z.k + z.y,
              slack = 1e-6 * scale * z.k; // existing scene-unit serialization allowance
            return z.k >= ownScale - 1e-6 && left >= -slack && right <= w + slack && top >= -slack && bottom <= h + slack;
          });
          assert.ok(complete, `label ${JSON.stringify(box)} is split across every view at ${w} × ${h}, max ${max}`);
        }
      }),
    params<[StepLayout, { w: number; h: number }, number]>(500, { examples: [[{
      parts: [[-4, -3, 4, 3]], lead: 0,
      labels: [{ box: [-2.6, -0.2, 2.6, 0.2], size: 0.2 }],
    }, { w: 320, h: 180 }, ZOOM_MAX]] }),
  );
});

test('hidden stage headings do not change a narrow close-up or add zoom beyond reading', () => {
  fc.assert(
    fc.property(headedArb, stageArb, (layout, { w, h }) => {
      const { top: ignoredTop, heading: ignoredHeading, ...plain } = layout as StepLayout & {top?: number; heading?: Box};
      assert.deepEqual(closeUps(layout, w, h), closeUps(plain, w, h));
      if (w >= NARROW_PX) return;
      const { k } = closeUp(layout, w, h), { s } = stageScale(w, h), read = labelsToRead(layout);
      if (!read.length) return;
      const reading = Math.min(ZOOM_MAX, Math.max(1, READ_PX / (Math.min(...read.map(l => l.size)) * s)));
      assert.ok(Math.abs(k - reading) < 1e-9, `k=${k}, reading ${reading}`);
    }), params(500),
  );
});

test('a complete comparison fits the opening across hidden stage heading metadata', () => {
  const box: Box = [-7.075, -3.884, 7.075, 2.547];
  const layout = {
    parts: [box], lead: 0, labels: [{box, size: 0.62}],
    reading: {box, labels: [{box, size: 0.62}]},
    top: 3.174, heading: [-6.3, 3.174, 6.3, 4.352] as Box,
  };
  const w = 288, h = 162, opening = closeUp(layout, w, h), shown = viewBox(opening, w, h);
  assert.ok(shown[0] <= box[0] && shown[1] <= box[1] && shown[2] >= box[2] && shown[3] >= box[3],
    `comparison ${box} is cropped by opening ${shown}`);
  assert.ok(0.62 * stageScale(w, h).s * opening.k >= READ_PX - 1e-9);
});

test('stepLayouts leaves the undrawn stage heading out of narrow framing metadata', async () => {
  class Headed extends Scene {
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'A title over the picture', line: 'A line under the title.' });
      await s.present({ add: new Text('a small label near the top', { fontSize: 0.2 }).moveTo([-4, 2.9]), describe: 'a label' });
    }
  }
  const layout = (await stepLayouts(Headed)).get('one')!;
  assert.ok(!('heading' in layout) && !('top' in layout));
  assert.equal(layout.labels.length, 1, 'only the picture label sets the reading floor');
  for (const [w, h] of [[358, 201], [358, Math.round(358 * NARROW_ASPECT)]] as const) {
    const opening = closeUp(layout, w, h);
    assert.ok(layout.labels[0]!.size * stageScale(w, h).s * opening.k >= READ_PX - 1e-9);
    const shown = viewBox(opening, w, h), box = layout.labels[0]!.box;
    assert.ok(shown[0] <= box[0] && shown[1] <= box[1] && shown[2] >= box[2] && shown[3] >= box[3]);
  }
});

test('a taller phone stage shows the full picture height when it fits, with no extra zoom and fewer views than a 16:9 stage needs', async () => {
  const { stage } = await import('../explain/testing.ts');
  class Wide extends Scene {
    override async construct() {
      const s = stage(this);
      await this.step('one', { title: 'A row of small labels', line: 'Each label sits low in the picture.' });
      const row = [-6, -3, 0, 3, 6].map((x) => new Text('a small label', { fontSize: 0.26 }).moveTo([x, -1]));
      await s.present({ add: row, describe: 'five labels' });
    }
  }
  const layout = (await stepLayouts(Wide)).get('one')!;
  const tall = closeUps(layout, 358, Math.round(358 * NARROW_ASPECT)),
    flat = closeUps(layout, 358, 201);
  assert.ok(tall.length > 0 && tall.length <= flat.length, `tall ${tall.length} views, 16:9 ${flat.length}`);
  for (const z of tall) {
    const v = viewBox(z, 358, Math.round(358 * NARROW_ASPECT));
    assert.ok(v[3] >= 4.5 - 1e-6 && v[1] <= -4.5 + 1e-6, `view ${v} should show the full frame height`);
  }
  // The taller stage shows more without shrinking anything: every label near the change still reads at READ_PX.
  const { s } = stageScale(358, Math.round(358 * NARROW_ASPECT));
  for (const z of tall) for (const l of labelsToRead(layout)) assert.ok(l.size * s * z.k >= READ_PX - 1e-9, `${l.size} at k=${z.k}`);
});

test('a block of text carried aside is a moved part, and the step opens on what it brought new', async () => {
  for (const scale of [1, 0.5]) {
    class Carry extends Scene {
      override async construct() {
        const block = new Group(
          ...['five lines of code that', 'the previous step showed', 'and this step only moves', 'into the corner, out of', 'the way of the new part'].map((t, i) =>
            new Text(t, { fontSize: 0.3 }).moveTo([0, 1 - i * 0.45]),
          ),
        );
        await this.step('show');
        this.add(block);
        await this.wait(0.1);
        await this.step('carry');
        await this.play(block.animate.scale(scale).moveTo([-5, 3]));
        this.add(new Text('2.96 units', { fontSize: 0.25 }).moveTo([3, -3]));
        await this.wait(0.1);
      }
    }
    const layout = (await stepLayouts(Carry)).get('carry')!;
    assert.equal(layout.parts.length, 2, JSON.stringify(layout.parts));
    const lead = layout.parts[layout.lead]!;
    assert.ok(lead[0] > 2 && lead[3] < -2, `scale ${scale}: opens on the new label, not the carried block: ${JSON.stringify(lead)}`);
  }
});

test('the token bucket opens and spends its burst in one phone view at every refill rate', async () => {
  const project = await loadProject(TokenBucketExplainer, join(import.meta.dirname, '../scenes/explainers/token-bucket'));
  assert.equal(project.scenarios.length, 3);
  for (const { Scene } of project.scenarios) {
    const layouts = await stepLayouts(Scene);
    for (const width of [288, 358]) {
      const height = width * narrowAspect([...layouts.values()], width);
      for (const step of ['balance', 'burst']) {
        const layout = layouts.get(step);
        assert.ok(layout);
        assert.equal(closeUps(layout, width, height).length, 1, `${step} fits one view at ${width}px`);
      }
    }
  }
});

test('a tiny diagram label does not split a neighbouring readout that fits at its own scale', () => {
  const diagram: Box = [-7, 2, -6, 3], readout: Box = [0, -3, 7, 0];
  const name: Box = [.25, -1, 2, -.5], value: Box = [5, -1, 6.8, -.5];
  const layout: StepLayout = {
    parts: [diagram, readout], lead: 0,
    labels: [{box: diagram, size: .15}, {box: name, size: .4}, {box: value, size: .4}],
  };
  const plan = closeUps(layout, 320, 240);
  assert.deepEqual(plan.map(z => z.k), [4, 1.5]);
  // Independent projection into a 320 × 240 stage.
  function whole(box: Box, z: typeof plan[number]) {
    const x = (u: number) => (u + 8) * 20 * z.k + z.x;
    const y = (v: number) => (120 - v * 20) * z.k + z.y;
    return x(box[0]) >= 0 && x(box[2]) <= 320 && y(box[3]) >= 0 && y(box[1]) <= 240;
  }
  assert.ok(whole(diagram, plan[0]!));
  assert.ok(whole(readout, plan[1]!));
  assert.ok(whole(name, plan[1]!) && whole(value, plan[1]!));
  // The wider crop would accidentally show small print above the readout
  // at 4.5px. Neither of the narrow detail views exposes that line.
  const small: Box = [3, 1, 4, 1.5];
  assert.ok(whole(small, plan[1]!));
  const guarded = closeUps({ ...layout, labels: [...layout.labels, {box: small, size: .15}] }, 320, 240);
  assert.ok(guarded.every(z => !whole(small, z) || z.k === 4));
  assert.ok(guarded.some(z => whole(name, z)) && guarded.some(z => whole(value, z)));
  const large = layout.labels.map(l => l.box === diagram ? l : { ...l, size: .8 });
  assert.ok(closeUps({ ...layout, labels: large }, 320, 240).every(z => z.k > 1),
    'a whole-picture reset is not a detail view');
  // A mark needs the original detail. A smaller last value does too.
  for (const variant of [
    { ...layout, markedParts: [value] },
    { ...layout, labels: [...layout.labels.slice(0, 2), { box: value, size: .15 }] },
  ]) {
    const detail = closeUps(variant, 320, 240);
    assert.deepEqual(detail[0], plan[0]);
    assert.ok(detail.some(z => z.k === 4 && whole(value, z)));
  }
});

test('a new message opens on its own without touring the earlier messages again', async () => {
  const { default: PKCE } = await import('../scenes/explainers/oauth-pkce/scene.ts');
  const project = await loadProject(PKCE, join(import.meta.dirname, '../scenes/explainers/oauth-pkce'));
  const { Scene } = project.scenarios.find(s => s.values.attacker === 'yes')!;
  const layouts = await stepLayouts(Scene);
  const attack = layouts.get('attack')!;
  assert.ok(labelsToRead(attack).length < attack.labels.length);
  for (const w of [288, 358]) {
    const tour = closeUps(attack, w, w * narrowAspect(layouts.values(), w));
    assert.equal(tour.length, 1);
    assert.ok(tour[0]!.k > 1);
  }
});

test('WebSocket steps keep the unchanged rules available beside the result', async () => {
  const { default: Socket } = await import('../scenes/explainers/state-machine/scene.ts');
  const project = await loadProject(Socket, join(import.meta.dirname, '../scenes/explainers/state-machine'));
  const offered = [];
  for (const { Scene } of project.scenarios) {
    const layouts = await stepLayouts(Scene);
    for (const [step, layout] of layouts) {
      if (step !== 'send' && step !== 'closed') continue;
      offered.push(step);
      const changed = labelsToRead(layout);
      const rules = layout.labels.filter(label => !changed.includes(label));
      assert.ok(rules.length, 'there must be unchanged labels outside the last edit');
      const width = 288, height = width * narrowAspect(layouts.values(), width);
      const views = closeUps(layout, width, height);
      for (const label of rules) {
        assert.ok(views.some(z => {
          const [left, bottom, right, top] = viewBox(z, width, height);
          const [x, y, u, v] = label.box;
          return left <= x + 1e-6 && bottom <= y + 1e-6 && right >= u - 1e-6 && top >= v - 1e-6
            && label.size * stageScale(width, height).s * z.k >= READ_PX - 1e-6;
        }), step + ' should let a reader inspect the whole rule at reading size');
      }
    }
  }
  assert.deepEqual(offered.sort(), ['closed', 'send']);
});

test('a still rule is readable with or without a model probe', async () => {
  const rule = (probe: boolean) => class Rule extends Scene {
    override state = { value: 0 };
    override async construct() {
      await this.step('show');
      this.add(new Text('Rule', { fontSize: .2 }).moveTo([5.5, 2.5]));
      await this.wait(.1);
      await this.step('pause');
      if (probe) new Machine(this, { start: this.state, events: ['up'], views: [], next: s => ({ value: s.value + 1 }) }).offer();
      await this.wait(.1);
    }
  };
  const plain = await stepLayouts(rule(false));
  assert.deepEqual(await stepLayouts(rule(true)), plain);
  const first = closeUps(plain.get('pause'), 320, 240)[0]!;
  assert.ok(first.k >= 3);
  const [, bottom, right, top] = viewBox(first, 320, 240);
  assert.ok(bottom <= 2 && top >= 3 && right >= 6);
});

test('Hanoi keeps all three pegs beside the map throughout the solution on a small phone', async () => {
  const { default: Hanoi } = await import('../scenes/tutorial/hanoi/scene.ts');
  const project = await loadProject(Hanoi, join(import.meta.dirname, '../scenes/tutorial/hanoi'));
  for (const { Scene } of project.scenarios) {
    const layouts = await stepLayouts(Scene);
    const width = 288, height = width * narrowAspect(layouts.values(), width);
    for (const step of ['clear', 'largest', 'solved']) {
      const layout = layouts.get(step)!;
      assert.ok(layout.labels.length >= 6);
      assert.deepEqual(closeUps(layout, width, height), [{ k: 1, x: 0, y: 0 }], step);
      for (const label of layout.labels) assert.ok(label.size * stageScale(width, height).s >= READ_PX);
    }
  }
});
