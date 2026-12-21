import { chromeFor } from '../../app/embed-strings.ts';
import { midplayFrames, reviewContactSheet } from './explain-film.ts';
import { openReviewReader } from './review-reader.ts';
import { readerShellProblems, cropTest } from './explain-reader-shell.ts';
import type { ReaderShell } from './explain-reader-shell.ts';
// Served-story evidence: Node declares the expected objects; native SVG geometry
// establishes which of their actual painted paths the reader can see.
import assert from 'node:assert/strict';
import type { Frame, Page } from 'playwright-core';
import { VMobject } from '../../src/index.ts';
import { renderElements } from '../../src/internal.ts';
import { clipPathOf, serializeElement, userBox, UNITS, dryRun, intersect, nonempty, pad, pointsBox, unionBoxes, paints, mobjectId } from '../../src/internal.ts';
import { emphasisOf, newlyEmphasised, labelOf, readingLabelSize, isFurniture, isHeading, stepWords, offPath, stepQuery } from '../../explain/internal.ts';
import type { Box } from '../../src/index.ts';
import type { Scene, SceneClass, Mobject } from '../../src/index.ts';
import type { ElementRecord } from '../../src/internal.ts';
import { STEP_TYPE } from '../../app/embed-protocol.ts';
import type { Project } from './explain-project.ts';
import { join } from 'node:path';
import { byCodeUnit } from './hash.ts';
import { rasterize } from './explain-raster.ts';
import { readableOpeningLabel, type NarrowOpeningReview, type NarrowOpeningObligation } from './explain-review-plan.ts';
import { DESKTOP_VIEWPORT, PHONE_VIEWPORT, REVIEW_VIEWPORTS, REVIEW_WIDTHS } from './review-sizes.ts';

export interface StorySubject {
  step: string;
  settings?: Record<string, string>;
  opening?: boolean;
  targets: readonly (({ key: string } | { text: string }) & { paint?: 'stroke' })[];
}
interface Target {
  name: string;
  indices: number[];
  opening: boolean;
  camera?: boolean;
  partial?: number[];
  required?: boolean;
}
export interface StoryFrame {
  records: ElementRecord[];
  targets: Target[];
  camera: number[];
  labels: { text: string; size: number; indices: number[] }[];
  /**
   * The records that draw the stage's heading. The player leaves them out
   * (ReaderSink in app/embed-zoom.ts), so its elements skip them.
   */
  chrome: number[];
  /** Coincident interchangeable carriers, bound from source geometry and ownership. */
  alternatives?: number[][];
  /** Geometry-only context measurements; these never add narrative paint obligations. */
  measure?: number[];
}
/** Where each record's element is on the player stage: its index among the painted elements, or -1 when that stage leaves it out. */
export function elementSlots(frame: Pick<StoryFrame, 'records' | 'chrome'>): number[] {
  const skip = new Set(frame.chrome);
  let next = 0;
  return frame.records.map((_, i) => (skip.has(i) ? -1 : next++));
}

export interface StoryPaint {
  id: number;
  signature: string;
  bounds: Rect | null;
  record: ElementRecord;
}
const paintBoundsCache = new WeakMap<ElementRecord, Rect | null>();
/** Bounds of emitted integer path coordinates, not a Text's advance rectangle. */
function paintBounds(record: ElementRecord): Rect | null {
  if (paintBoundsCache.has(record)) return paintBoundsCache.get(record)!;
  const coords = record.attrs.d?.match(/-?\d+/g)?.map(Number) ?? [];
  const path = pointsBox([coords]);
  const half =
    record.attrs.stroke !== 'none' && Number(record.attrs['stroke-opacity'] ?? 1) > 0
      ? Number(record.attrs['stroke-width'] ?? 0) / 2
      : 0;
  // An acute miter can reach half-width times the SVG miter limit; a
  // diagonal square cap can reach sqrt(2) times half-width on either axis.
  const limit = Number(record.attrs['stroke-miterlimit'] ?? 4);
  const miter = record.attrs['stroke-linejoin'] === 'miter' ? (Number.isFinite(limit) && limit >= 1 ? limit : 4) : 1;
  const extent = half * Math.max(miter, record.attrs['stroke-linecap'] === 'square' ? Math.SQRT2 : 1);
  const tx = record.tx ?? 0,
    ty = record.ty ?? 0;
  const bounds: Rect | null = path && pad([path[0] + tx, path[1] + ty, path[2] + tx, path[3] + ty], extent);
  let result = bounds && nonempty(bounds) ? bounds : null;
  if (bounds && record.clipBox) result = intersect(bounds, userBox(record.clipBox));
  paintBoundsCache.set(record, result);
  return result;
}


/** Bounds identify possible changes, not ink: holes, caps and later opaque
 * layers can make a permutation invisible. Probe only the affected patch with
 * the same native renderer used for PNG output, at at most 1280 × 720 pixels.
 * Changes below that spatial/8-bit resolution supply no automatic evidence;
 * authors must name an explicit subject if no other artwork establishes one. */
async function changedComposite(
  current: readonly StoryPaint[], reference: readonly StoryPaint[], candidates: Set<number>, camera: Rect,
): Promise<Set<number>> {
  const boxes = [...candidates].flatMap(i => current[i]!.bounds ? [current[i]!.bounds!] : []);
  if (!boxes.length) return new Set();
  const bounds = intersect(unionBoxes(boxes)!, camera);
  if (!bounds) return new Set();
  const scale = Math.min(1280 / (camera[2] - camera[0]), 720 / (camera[3] - camera[1]));
  const width = Math.max(1, Math.ceil((bounds[2] - bounds[0]) * scale));
  const height = Math.max(1, Math.ceil((bounds[3] - bounds[1]) * scale));
  const svg = (paints: readonly StoryPaint[]) => {
    const paths: string[] = [], clips = new Map<string, string>();
    for (const { record: r, bounds: b } of paints) {
      if (!b || !intersect(b, bounds)) continue;
      if (r.clipBox) {
        const clip = clipPathOf(r.clipBox);
        clips.set(clip.id, clip.svg);
      }
      paths.push(serializeElement(r));
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds[0]} ${bounds[1]} ${bounds[2] - bounds[0]} ${bounds[3] - bounds[1]}"><defs>${[...clips.values()].join('')}</defs>${paths.join('')}</svg>`;
  };
  const [actual, restored] = await Promise.all([rasterize(svg(current)), rasterize(svg(reference))]);
  const a = actual.pixels, b = restored.pixels, differences: number[] = [];
  for (let p = 0; p < a.length; p += 4)
    if (a[p] !== b[p] || a[p + 1] !== b[p + 1] || a[p + 2] !== b[p + 2] || a[p + 3] !== b[p + 3]) differences.push(p);
  const changed = new Set<number>(), occurrences = new Map<string, number[]>();
  for (const index of differences.length ? candidates : []) {
    const signature = current[index]!.signature, indices = occurrences.get(signature) ?? [];
    indices.push(index); occurrences.set(signature, indices);
  }
  for (const indices of occurrences.values()) {
    const mask = (await rasterize(svg([current[indices[0]!]!]))).pixels;
    if (differences.some(p => mask[p + 3]! > 0)) for (const index of indices) changed.add(index);
  }
  return changed;
}

/** Redraws can replace ids without changing ink. Match occurrences before
 * using native paint to establish order/count changes and revealed subjects. */
async function changedPaint(previous: readonly StoryPaint[], current: readonly StoryPaint[], camera: Rect): Promise<Set<number>> {
  const positions = new Map<string, number[]>(), counts = new Map<string, number>();
  previous.forEach((paint, index) => {
    const indices = positions.get(paint.signature) ?? [];
    indices.push(index); positions.set(paint.signature, indices);
  });
  current.forEach(paint => counts.set(paint.signature, (counts.get(paint.signature) ?? 0) + 1));
  const byId = new Map(previous.map((paint, index) => [paint.id, index]));
  const used = new Set<number>();
  const matched = current.map(paint => {
    const index = byId.get(paint.id);
    if (index === undefined || used.has(index) || previous[index]!.signature !== paint.signature) return -1;
    used.add(index); return index;
  });
  const cursors = new Map<string, number>();
  current.forEach((paint, index) => {
    if (matched[index]! >= 0) return;
    const indices = positions.get(paint.signature) ?? [];
    let cursor = cursors.get(paint.signature) ?? 0;
    while (cursor < indices.length && used.has(indices[cursor]!)) cursor++;
    if (cursor < indices.length) { matched[index] = indices[cursor]!; used.add(indices[cursor]!); }
    cursors.set(paint.signature, cursor + 1);
  });
  // Equal-looking copies are interchangeable when their count is unchanged.
  // Exchanging their ids must not invent order changes around another layer.
  const occurrence = new Map<string, number>();
  current.forEach((paint, index) => {
    const indices = positions.get(paint.signature);
    if (!indices || indices.length !== counts.get(paint.signature)) return;
    const nth = occurrence.get(paint.signature) ?? 0;
    matched[index] = indices[nth]!; occurrence.set(paint.signature, nth + 1);
  });
  const changed = new Set<number>(), candidates = new Set<number>(), countChanges = new Set<string>();
  current.forEach((paint, index) => {
    const oldCount = positions.get(paint.signature)?.length ?? 0;
    if (!oldCount) changed.add(index);
    else if (oldCount !== counts.get(paint.signature)) {
      candidates.add(index); countChanges.add(paint.signature);
    }
  });
  // A vanished signature has no current occurrence to visit above, but its
  // removal can reveal a differently painted subject underneath it.
  for (const [signature, indices] of positions)
    if (indices.length !== (counts.get(signature) ?? 0)) countChanges.add(signature);
  const reordered = new Set<number>();
  let highest = -1;
  matched.forEach((previousIndex, index) => {
    if (previousIndex >= 0 && previousIndex < highest) reordered.add(index);
    highest = Math.max(highest, previousIndex);
  });
  let lowest = Infinity;
  for (let index = matched.length - 1; index >= 0; index--) {
    const previousIndex = matched[index]!;
    if (previousIndex < 0) continue;
    if (previousIndex > lowest) reordered.add(index);
    lowest = Math.min(lowest, previousIndex);
  }
  // Only inversion participants need spatial checks. Sort these by the left
  // edge so unrelated columns do not incur an all-records pairwise scan.
  const spatial = current.flatMap((paint, index) => paint.bounds && reordered.has(index)
    ? [{ index, bounds: paint.bounds }] : []).sort((a, b) => a.bounds[0] - b.bounds[0]);
  for (let i = 0; i < spatial.length; i++) {
    const a = spatial[i]!;
    for (let j = i + 1; j < spatial.length && spatial[j]!.bounds[0] < a.bounds[2]; j++) {
      const b = spatial[j]!;
      if (a.bounds[1] >= b.bounds[3] || b.bounds[1] >= a.bounds[3]) continue;
      if ((a.index - b.index) * (matched[a.index]! - matched[b.index]!) < 0 &&
          current[a.index]!.signature !== current[b.index]!.signature) {
        candidates.add(a.index); candidates.add(b.index);
      }
    }
  }
  if (candidates.size || countChanges.size) {
    // Restore only the synthetic changes. Current new/edited artwork stays the
    // same on both sides, so an incidental new label cannot prove a reordering.
    const reference = current.flatMap((paint, i) => matched[i]! >= 0 || !countChanges.has(paint.signature)
      ? [{ paint, previousIndex: matched[i]! }] : []);
    const ordered = reference.filter(p => p.previousIndex >= 0).sort((a, b) => a.previousIndex - b.previousIndex);
    let cursor = 0;
    for (let i = 0; i < reference.length; i++) if (reference[i]!.previousIndex >= 0) reference[i] = ordered[cursor++]!;
    for (const [previousIndex, paint] of previous.entries()) {
      if (used.has(previousIndex) || !countChanges.has(paint.signature)) continue;
      const before = reference.findIndex(p => p.previousIndex > previousIndex);
      reference.splice(before < 0 ? reference.length : before, 0, { paint, previousIndex });
      // Removing a layer changes the visible contribution of the artwork below
      // it too. Binding only an identical surviving copy misses that revelation.
      current.forEach((other, i) => {
        if (matched[i]! >= 0 && matched[i]! < previousIndex && paint.bounds && other.bounds &&
            intersect(paint.bounds, other.bounds)) candidates.add(i);
      });
    }
    for (const i of await changedComposite(current, reference.map(p => p.paint), candidates, camera)) changed.add(i);
  }
  return changed;
}

/** Whether a record paints anything a reader can see, for the scene's members by id. */
function inkTest(byId: Map<number, Mobject>) {
  return (r: ElementRecord) => {
    if (!r.attrs.d || Number(r.attrs.opacity ?? 1) <= 0.01) return false;
    if (
      r.attrs.stroke !== 'none' &&
      Number(r.attrs['stroke-width'] ?? 0) > 0 &&
      Number(r.attrs['stroke-opacity'] ?? 1) > 0
    )
      return true;
    if (r.attrs.fill === 'none' || Number(r.attrs['fill-opacity'] ?? 1) === 0) return false;
    const m = byId.get(r.id),
      b = m?.box();
    if (!b || b[2] <= b[0] || b[3] <= b[1]) return false;
    // SVG closes open paths for fill. A straight carrier with its stroke
    // disabled has zero filled area; a curved open fill may still paint.
    if (m instanceof VMobject && !m.closed.some(Boolean)) {
      const points = m.subpaths.flatMap((p) =>
        Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i]!, p[2 * i + 1]!]),
      );
      const a = points[0],
        z = points.find((p) => a && (p[0] !== a[0] || p[1] !== a[1]));
      if (
        !a ||
        !z ||
        points.every((p) => (p[0]! - a[0]!) * (z[1]! - a[1]!) - (p[1]! - a[1]!) * (z[0]! - a[0]!) === 0)
      )
        return false;
    }
    return true;
  };
}

const paintOf = (records: ElementRecord[], realInk: (r: ElementRecord) => boolean): StoryPaint[] =>
  records.map((r) => ({ id: r.id, signature: JSON.stringify([r.attrs, r.transform]), record: r, bounds: realInk(r) ? paintBounds(r) : null }));

/** What `scene` shows now, as the memory `storyFrame` compares the next picture with. */
export function storyMemory(scene: Scene): StoryMemory {
  const byId = new Map([...new Set(scene.familyMembers())].map((m) => [mobjectId(m), m]));
  return { emphasis: emphasisOf(scene), paint: paintOf(renderElements(scene, { relative: false }), inkTest(byId)) };
}

/** What a picture showed, for telling what the next one changed: its emphasis, and its paint in order. */
export interface StoryMemory {
  emphasis: Map<Mobject, string>;
  paint: StoryPaint[];
}

export async function storyFrames(
  Source: SceneClass,
  declared: readonly StorySubject[] = [],
): Promise<Map<string, StoryFrame>> {
  const frames = new Map<string, StoryFrame>();
  // Keep ordered occurrences: redraws may change ids without changing the picture,
  // but a reordered layer or another copy can change what the reader sees.
  let memory: StoryMemory = { emphasis: new Map(), paint: [] };
  await dryRun(Source, {
    async frame() {},
    async stepEnd(scene, step) {
      const next = await storyFrame(scene, step.name, memory, declared.filter((c) => c.step === step.name));
      memory = next.memory;
      frames.set(step.name, next.frame);
    },
  });
  for (const c of declared) assert.ok(frames.has(c.step), `story entry names missing step ${c.step}`);
  return frames;
}

/**
 * One resting picture as the review reads it: its painted records, what a reader must be shown
 * (what it newly emphasises compared with `previous`, else the artwork it changed, then the
 * subjects `declared` for it), its labels and the records of the stage's heading. `unchanged`
 * names subjects for a picture that neither emphasises nor changes anything (a live state whose
 * event leaves the stage as it was); a resting step instead needs a declared subject.
 */
export async function storyFrame(
  scene: Scene,
  name: string,
  previous: StoryMemory,
  declared: readonly StorySubject[],
  unchanged?: { name: string; objects: Mobject[] }[],
): Promise<{ frame: StoryFrame; memory: StoryMemory }> {
  const records = renderElements(scene, { relative: false });
  const members = [...new Set(scene.familyMembers())];
  const byId = new Map(members.map((m) => [mobjectId(m), m]));
  const realInk = inkTest(byId);
  const now = emphasisOf(scene),
    targets: Target[] = [];
  const add = (
    name: string,
    objects: Mobject[],
    opening: boolean,
    context = false,
    stroke = false,
    clipShapes = false,
  ) => {
    assert.ok(objects.length, `${name}: story target ${name} is missing`);
    // A surviving half-word cannot stand in for the complete named label.
    // renderElements legitimately drops invisible/clipped leaves, so inspect
    // the logical glyphs before accepting only the surviving records.
    const logicalLabels = new Set<Mobject>();
    for (const object of objects) {
      for (const label of object.family().filter(member => labelOf(member)?.text.trim())) logicalLabels.add(label);
      for (let ancestor = object.parent; ancestor; ancestor = ancestor.parent)
        if (labelOf(ancestor)?.text.trim()) {logicalLabels.add(ancestor); break;}
    }
    for (const label of logicalLabels)
      for (const glyph of label.family().filter((m): m is VMobject => m instanceof VMobject && m.hasPoints())) {
        assert.ok(
          glyph.style.opacity > 0.01 &&
            (glyph.style.drawFraction ?? 1) >= 0.95 &&
            paints(glyph.style),
          `${name}: ${name} has missing glyph ink`,
        );
        const b = glyph.box()!;
        for (let a: Mobject | null = glyph; a; a = a.parent)
          if (a.clipBox && !context)
            assert.ok(
              b[0] >= a.clipBox[0] - 0.001 &&
                b[1] >= a.clipBox[1] - 0.001 &&
                b[2] <= a.clipBox[2] + 0.001 &&
                b[3] <= a.clipBox[3] + 0.001,
              `${name}: ${name} has clipped glyph ink`,
            );
      }
    const ids = new Set(objects.flatMap((m) => m.family().map((f) => mobjectId(f))));
    const geometry = new Set(records.filter((r) => ids.has(r.id)).map((r) => r.attrs.d));
    // Marks/trails can replace a carrier with a separately painted copy.
    // Bind that actual ink too, rather than crediting the invisible carrier.
    const indices = records.flatMap((r, i) =>
      (ids.has(r.id) || geometry.has(r.attrs.d)) && realInk(r) ? [i] : [],
    );
    assert.ok(indices.length, `${name}: story target ${name} has no painted paths`);
    if (stroke)
      assert.ok(
        indices.some((i) => {
          const a = records[i]!.attrs;
          return (
            a.stroke !== 'none' && Number(a['stroke-width'] ?? 0) > 0 && Number(a['stroke-opacity'] ?? 1) > 0
          );
        }),
        `${name}: ${name} needs painted stroke ink, not only its label`,
      );
    const partial = clipShapes
      ? indices.filter((i) => {
          for (let a = byId.get(records[i]!.id); a; a = a.parent ?? undefined) if (labelOf(a)) return false;
          return true;
        })
      : undefined;
    targets.push({
      name,
      indices,
      opening,
      ...(context ? { camera: true } : {}),
      ...(clipShapes ? { partial, required: true } : {}),
    });
  };
  for (const [m, what] of newlyEmphasised(now, previous.emphasis)) {
    assert.ok(members.includes(m), `${name}: newly emphasised ${m.key ?? what} is absent from the stage`);
    add(`emphasis: ${m.key ?? what}`, [m], false, false, false, true);
  }
  const paint = paintOf(records, realInk);
  const added = new Set<Mobject>();
  // Declared intent takes priority over unrelated context that a rebuild
  // happens to replace or move. With no primary subject, inspect new art.
  const hasPrimary = targets.length > 0 || declared.length > 0;
  const changed = hasPrimary ? new Set<number>() : await changedPaint(previous.paint, paint, userBox(scene.frame.box()!));
  for (const [index, r] of (hasPrimary ? [] : records).entries()) {
    if (!changed.has(index) || Number(r.attrs.opacity ?? 1) < 0.95) continue;
    const m = byId.get(r.id);
    // Protective annotation paper can be indistinguishable from the stage paper.
    // It is still rendered, can occlude other subjects, and remains mandatory when named.
    if (!m || m.role === 'backing') continue;
    let subject = m;
    for (let a: Mobject | null = m; a; a = a.parent) if (labelOf(a)) subject = a;
    if (isFurniture(m, { frame: true }) || added.has(subject)) continue;
    // Invisible route helpers are not narrative artwork.
    if (!realInk(r)) continue;
    add(`changed: ${labelOf(subject)?.text ?? subject.key ?? 'drawing'}`, [subject], false, true);
    added.add(subject);
  }
  for (const entry of declared)
    for (const target of entry.targets) {
      const targetName = 'key' in target ? target.key : target.text;
      add(
        targetName,
        members.filter((m) => ('key' in target ? m.key === target.key : labelOf(m)?.text === target.text)),
        !!entry.opening,
        false,
        target.paint === 'stroke',
      );
    }
  // A live state whose event changed nothing on the stage is reviewed on what its caller names.
  if (!targets.length) for (const subject of unchanged ?? []) add(subject.name, subject.objects, false, true);
  assert.ok(targets.length, `${name}: unchanged artwork needs a declared story subject`);
  const labels = members.flatMap((m) => {
    const label = labelOf(m);
    if (!label?.text.trim() || isHeading(m)) return [];
    const ids = new Set(m.family().map((child) => mobjectId(child)));
    const indices = records.flatMap((r, index) => (ids.has(r.id) && realInk(r) ? [index] : []));
    return indices.length
      ? [{ text: label.text, size: readingLabelSize(m)!, indices }]
      : [];
  });
  const chrome = records.flatMap((r, index) => {
    const m = byId.get(r.id);
    return m && isHeading(m) ? [index] : [];
  });
  // Geometry aliases are replacement carriers, not independent obligations.
  // Keep different owner keys and different/partial logical labels separate.
  const canonical = (r: ElementRecord, route = false) => {
    const attrs = {...r.attrs};
    delete attrs.opacity;
    for (const channel of ['fill-opacity', 'stroke-opacity'])
      if (Number(attrs[channel] ?? 1) > 0) delete attrs[channel];
    if (route && attrs.fill === 'none') delete attrs['stroke-width'];
    return [r.tag, Object.entries(attrs).sort(([a], [b]) => byCodeUnit(a, b)), r.transform ?? null, r.tx ?? 0, r.ty ?? 0, r.clipBox ?? null];
  };
  const labelIdentity = new Map<number, number>(), logicalLabels = new Map<string, number>();
  for (const label of labels) {
    const fingerprint = JSON.stringify([label.text, label.size, label.indices.map(index => canonical(records[index]!))]);
    if (!logicalLabels.has(fingerprint)) logicalLabels.set(fingerprint, logicalLabels.size);
    const identity = logicalLabels.get(fingerprint)!;
    for (const index of label.indices) labelIdentity.set(index, identity);
  }
  const coincident = new Map<string, number[]>();
  records.forEach((record, index) => {
    const member = byId.get(record.id);
    if (!realInk(record) || !member || isFurniture(member, {frame: true})) return;
    const identity = JSON.stringify([canonical(record, !labelIdentity.has(index)), labelIdentity.get(index) ?? null]);
    const indices = coincident.get(identity) ?? [];
    indices.push(index); coincident.set(identity, indices);
  });
  const alternatives = [...coincident.values()].filter(indices => {
    if (indices.length < 2) return false;
    const owners = new Set<string>();
    for (const index of indices) {
      const path: string[] = [];
      for (let member = byId.get(records[index]!.id); member; member = member.parent ?? undefined)
        if (member.key) path.unshift(member.key);
      if (path.length) owners.add(JSON.stringify(path));
    }
    return owners.size <= 1;
  });
  return { frame: { records, targets, camera: [...scene.frame.box()!], labels, chrome,
    ...(alternatives.length ? {alternatives} : {}) }, memory: { emphasis: now, paint } };
}

type Rect = [number, number, number, number];
/** Conservative support for a deliberately small source path language. Unknown
 * geometry retains the ordinary whole-box obligation. */
export function orthogonalStrokeSupport(record: ElementRecord): Rect[] | null {
  const a = record.attrs, width = Number(a['stroke-width']), tx = record.tx ?? 0, ty = record.ty ?? 0;
  if (record.tag !== 'path' || a.fill !== 'none' || !a.stroke || a.stroke === 'none' ||
      !Number.isFinite(width) || width <= 0 || !Number.isFinite(tx) || !Number.isFinite(ty) ||
      record.transform !== null || tx !== 0 || ty !== 0 ||
      a['stroke-dasharray'] && a['stroke-dasharray'] !== 'none') return null;
  const cap = a['stroke-linecap'] ?? 'butt', join = a['stroke-linejoin'] ?? 'miter', limit = Number(a['stroke-miterlimit'] ?? 4);
  if (!['butt', 'round', 'square'].includes(cap) || !['miter', 'round', 'bevel'].includes(join) || !Number.isFinite(limit) || limit < 1) return null;
  const d = a.d ?? '', tokens = d.match(/[MLZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  if (d.replace(/[MLZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[\s,]+/g, '') || !tokens.length) return null;
  const extent = width / 2 * Math.max(join === 'miter' ? limit : 1, cap === 'square' ? Math.SQRT2 : 1);
  if (!Number.isFinite(extent)) return null;
  const support: Rect[] = [];
  let point: [number, number] | null = null, start: [number, number] | null = null;
  for (let i = 0; i < tokens.length;) {
    const command = tokens[i++];
    let next: [number, number];
    if (command === 'Z') { if (!point || !start) return null; next = start; }
    else if (command === 'M' || command === 'L') {
      const x = Number(tokens[i++]), y = Number(tokens[i++]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      next = [x, y];
      if (command === 'M') { point = next; start = next; continue; }
    } else return null;
    if (!point || point[0] !== next[0] && point[1] !== next[1]) return null;
    const rect = pad([Math.min(point[0], next[0]) + tx, Math.min(point[1], next[1]) + ty,
      Math.max(point[0], next[0]) + tx, Math.max(point[1], next[1]) + ty], extent);
    if (!rect.every(Number.isFinite)) return null;
    support.push(rect);
    point = next;
  }
  return support.length ? support : null;
}
/** Whether actual viewport rectangles cover a target; supports targets spanning several views. */
export function covered(target: Rect, views: readonly Rect[]): boolean {
  let left = [target];
  for (const v of views)
    left = left.flatMap((r): Rect[] => {
      const shared = intersect(r, v);
      if (!shared) return [r];
      const [x, y, right, bottom] = shared;
      return ([
        [r[0], r[1], x, r[3]],
        [right, r[1], r[2], r[3]],
        [x, r[1], right, y],
        [x, bottom, right, r[3]],
      ] as Rect[]).filter((b) => nonempty(b));
    });
  return left.length === 0;
}

/** A partial reference to a logical label still obliges its complete ink. */
function storyIndices(frame: StoryFrame, targets = frame.targets): number[] {
  const indices = new Set(targets.flatMap(target => target.indices));
  const labels = frame.labels.filter(label => label.indices.some(index => indices.has(index)));
  return [...new Set([...indices, ...labels.flatMap(label => label.indices)])];
}

/** Inspect actual DOM paths, rather than projecting an expected box over potentially absent artwork. */
export async function inspectStoryFrame(page: Page | Frame, frame: StoryFrame, composite = true) {
  const slots = elementSlots(frame),
    required = new Set(storyIndices(frame).flatMap(index => frame.alternatives?.find(group => group.includes(index)) ?? [index])),
    indices = [...new Set([...required, ...(frame.measure ?? [])])];
  const strokeRecords = indices.filter(index => !frame.labels.some(label => label.indices.includes(index)) && orthogonalStrokeSupport(frame.records[index]!));
  const view = await page.locator('.stage svg:not(.leaving)').evaluate((node, { expected, slots, indices, authorBox, units, strokeRecords }) => {
    const svg = node as SVGSVGElement,
      stage = svg.parentElement!.getBoundingClientRect();
    const painted = [...svg.children].filter((e) => e.tagName.toLowerCase() !== 'defs') as SVGGraphicsElement[];
    const strokeRecordSet = new Set(strokeRecords);
    const drawn = slots.filter((s) => s >= 0).length;
    if (painted.length !== drawn)
      throw new Error(`painted record count: ${painted.length}, expected ${drawn}`);
    // Each record's element, by record index; a record the stage leaves out (its heading) has none, and no story subject may name one.
    const elements = slots.map((s, i) => {
      if (s >= 0) return painted[s]!;
      return new Proxy({} as SVGGraphicsElement, { get() { throw new Error(`record ${i} is not drawn on this stage`); } });
    });
    for (const [i, r] of expected.records.entries()) {
      if (slots[i]! < 0) continue;
      const e = elements[i]!;
      if (
        e.tagName.toLowerCase() !== r.tag ||
        Object.entries(r.attrs).some(([k, v]) => e.getAttribute(k) !== v) ||
        (e.getAttribute('transform') ?? null) !== r.transform
      )
        throw new Error(`painted record ${i} differs from the resting scene`);
    }
    const rect = (r: DOMRect): [number, number, number, number] => [r.left, r.top, r.right, r.bottom];
    const author = authorBox;
    const points = (b: number[], matrix: DOMMatrix) => [
      new DOMPoint(b[0], b[1]).matrixTransform(matrix),
      new DOMPoint(b[2], b[3]).matrixTransform(matrix),
    ];
    // Overflow clips to the client box (padding included, borders and scrollbars
    // excluded). Measure it in screen space before undoing the SVG transform.
    const screen = rect(stage);
    let aligned = true;
    for (let a = svg.parentElement; a; a = a.parentElement) {
      const style = getComputedStyle(a);
      if (style.transform !== 'none') {
        const m = new DOMMatrix(style.transform);
        aligned &&= m.is2D && m.a > 0 && m.d > 0 && m.b === 0 && m.c === 0;
      }
      aligned &&= (!style.rotate || style.rotate === 'none' || style.rotate === '0deg') &&
        style.perspective === 'none' &&
        (!style.scale || style.scale === 'none' || style.scale.split(/\s+/).every(n => parseFloat(n) > 0));
      // The document may scroll to reveal below-fold ink. Its viewport is not a
      // permanent clip; an element scrollport, including fullscreen, still is.
      if (a !== document.body && a !== document.documentElement) {
        const x = style.overflowX !== 'visible', y = style.overflowY !== 'visible';
        if (x || y) {
          const box = a.getBoundingClientRect();
          const sx = a.offsetWidth ? box.width / a.offsetWidth : 1,
            sy = a.offsetHeight ? box.height / a.offsetHeight : 1;
          const left = box.left + a.clientLeft * sx, top = box.top + a.clientTop * sy;
          if (x) { screen[0] = Math.max(screen[0], left); screen[2] = Math.min(screen[2], left + a.clientWidth * sx); }
          if (y) { screen[1] = Math.max(screen[1], top); screen[3] = Math.min(screen[3], top + a.clientHeight * sy); }
        }
      }
      // Fullscreen is in the top layer: its DOM ancestors cannot clip it.
      if (a === document.fullscreenElement) break;
    }
    if (!document.fullscreenElement) {
      const root = getComputedStyle(document.documentElement), body = getComputedStyle(document.body);
      const x = root.overflowX === 'visible' ? body.overflowX : root.overflowX,
        y = root.overflowY === 'visible' ? body.overflowY : root.overflowY;
      if (x === 'hidden' || x === 'clip') { screen[0] = Math.max(screen[0], 0); screen[2] = Math.min(screen[2], innerWidth); }
      if (y === 'hidden' || y === 'clip') { screen[1] = Math.max(screen[1], 0); screen[3] = Math.min(screen[3], innerHeight); }
    }
    // Rotated/perspective clips need polygon geometry; do not credit their
    // bounding rectangles as proof. Allow one screen pixel at supported edges.
    const open = aligned && screen[2] > screen[0] && screen[3] > screen[1];
    const visiblePoints = points(screen, svg.getScreenCTM()!.inverse());
    const visibleViewport = [visiblePoints[0]!.x, visiblePoints[0]!.y, visiblePoints[1]!.x, visiblePoints[1]!.y] as [number, number, number, number];
    const viewportPoints = points(
      open ? [screen[0] - 1, screen[1] - 1, screen[2] + 1, screen[3] + 1] : [screen[0], screen[1], screen[0], screen[1]],
      svg.getScreenCTM()!.inverse(),
    );
    const viewport: [number, number, number, number] = [
      viewportPoints[0]!.x,
      viewportPoints[0]!.y,
      viewportPoints[1]!.x,
      viewportPoints[1]!.y,
    ];
    const ink = [...new Set(indices.flatMap(index => expected.alternatives?.find(group => group.includes(index)) ?? [index]))].map((index) => {
      const e = elements[index]!,
        b = e.getBBox(),
        matrix = svg.getScreenCTM()!.inverse().multiply(e.getScreenCTM()!);
      const paint = getComputedStyle(e),
        half = paint.stroke !== 'none' && Number(paint.strokeOpacity) > 0 ? parseFloat(paint.strokeWidth) / 2 : 0;
      const source = expected.records[index]!, rootMatrix = svg.getScreenCTM()!, actualMatrix = e.getScreenCTM()!;
      const declaredGeometry = strokeRecordSet.has(index) ? document.createElementNS('http://www.w3.org/2000/svg', 'path') : null;
      declaredGeometry?.style.setProperty('d', `path("${source.attrs.d ?? ''}")`);
      const authoredD = declaredGeometry?.style.getPropertyValue('d');
      // Exact attributes alone do not bind CSS d, stroke geometry or transforms.
      // This certificate intentionally refuses every unsupported effect.
      let sourceStroke = !!declaredGeometry && source.transform === null && !(source.tx || source.ty) &&
        ['a', 'b', 'c', 'd', 'e', 'f'].every(key => Number.isFinite(rootMatrix[key as keyof DOMMatrix] as number) && rootMatrix[key as keyof DOMMatrix] === actualMatrix[key as keyof DOMMatrix]) &&
        rootMatrix.a > 0 && rootMatrix.d > 0 && rootMatrix.b === 0 && rootMatrix.c === 0 &&
        paint.transform === 'none' && paint.translate === 'none' && paint.rotate === 'none' && paint.scale === 'none' && paint.offsetPath === 'none' &&
        paint.vectorEffect === 'none' && paint.fill === 'none' && paint.stroke !== 'none' &&
        /^\d+(?:\.\d+)?px$/.test(paint.strokeWidth) && parseFloat(paint.strokeWidth) === Number(source.attrs['stroke-width']) &&
        paint.strokeLinecap === (source.attrs['stroke-linecap'] ?? 'butt') && paint.strokeLinejoin === (source.attrs['stroke-linejoin'] ?? 'miter') &&
        Number(paint.strokeMiterlimit) === Number(source.attrs['stroke-miterlimit'] ?? 4) && paint.strokeDasharray === 'none' &&
        !!authoredD && authoredD === paint.getPropertyValue('d');
      for (let ancestor: Element | null = sourceStroke ? e : null; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        sourceStroke &&= style.filter === 'none' && style.backdropFilter === 'none' && style.maskImage === 'none' && style.mixBlendMode === 'normal' &&
          style.markerStart === 'none' && style.markerMid === 'none' && style.markerEnd === 'none' &&
          style.perspective === 'none' && style.translate === 'none' && style.rotate === 'none' && style.scale === 'none';
        if (style.transform !== 'none') {
          const transform = new DOMMatrix(style.transform);
          sourceStroke &&= transform.is2D && transform.a > 0 && transform.d > 0 && transform.b === 0 && transform.c === 0;
        }
        if (ancestor === document.fullscreenElement) break;
      }
      let box = [b.x - half, b.y - half, b.x + b.width + half, b.y + b.height + half];
      const p = points(box, matrix);
      box = [p[0]!.x, p[0]!.y, p[1]!.x, p[1]!.y];
      const alphaZero = (p: string) =>
        p === 'none' ||
        p === 'transparent' ||
        /\/\s*0(?:\.0+)?\s*\)$/.test(p) ||
        /^(?:rgba|hsla)\([^,]*,[^,]*,[^,]*,\s*0(?:\.0+)?\s*\)$/.test(p);
      let visible =
        (!alphaZero(paint.fill) && Number(paint.fillOpacity) > 0) ||
        (!alphaZero(paint.stroke) && Number(paint.strokeOpacity) > 0 && parseFloat(paint.strokeWidth) > 0);
      let opacity = 1;
      for (let a: Element | null = e; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        opacity *= Number(s.opacity);
        if (s.display === 'none' || s.visibility !== 'visible') visible = false;
        if (s.clipPath !== 'none') {
          const declared = /^url\(#([^)]*)\)$/.exec(e.getAttribute('clip-path') ?? '')?.[1];
          const effective = /^url\(["']?([^"')]+)["']?\)$/.exec(s.clipPath)?.[1]?.split('#').at(-1);
          if (a !== e || !declared || effective !== declared) visible = false;
        }
        if (a === document.fullscreenElement) break;
      }
      visible &&= open && opacity > 0.01;
      // A target clipped by its own viewport must not earn coverage for the missing ink.
      const clip = e.getAttribute('clip-path');
      let complete = true,
        shown = [...box];
      if (clip) {
        const id = /^url\(#([^)]*)\)$/.exec(clip)?.[1];
        const definition = id ? svg.querySelector(`[id="${id}"]`) : null;
        const r = definition?.firstElementChild as SVGGraphicsElement | null;
        if (!definition || !r) throw new Error(`unresolved target clip ${clip}`);
        // The renderer emits one rectangular user-space clip. Other shapes,
        // units or transforms cannot be credited using an axis-aligned rect.
        const clipStyle = getComputedStyle(r);
        const rectangular =
          definition.tagName.toLowerCase() === 'clippath' &&
          definition.children.length === 1 &&
          r.tagName.toLowerCase() === 'rect' &&
          definition.getAttribute('clipPathUnits') === 'userSpaceOnUse' &&
          [definition, r].every((n) => {
            const style = getComputedStyle(n);
            // getBBox() stays in local coordinates: CSS individual transforms or a
            // nested clip can change the actual aperture without changing these bounds.
            return !n.hasAttribute('transform') && style.transform === 'none' &&
              style.translate === 'none' && style.rotate === 'none' && style.scale === 'none' &&
              style.offsetPath === 'none' && style.display !== 'none' && style.visibility === 'visible' &&
              style.clipPath === 'none';
          }) &&
          Number(r.getAttribute('rx') ?? 0) === 0 &&
          Number(r.getAttribute('ry') ?? 0) === 0 &&
          [clipStyle.rx, clipStyle.ry].every(radius => radius === 'auto' || /^0(?:\.0+)?(?:px|%)?$/.test(radius));
        if (!rectangular) visible = false;
        // Native geometry also observes CSS x/y/width/height overrides.
        const bounds = r.getBBox();
        const c = [bounds.x, bounds.y, bounds.x + bounds.width, bounds.y + bounds.height];
        complete = box[0]! >= c[0]! - 1 && box[1]! >= c[1]! - 1 && box[2]! <= c[2]! + 1 && box[3]! <= c[3]! + 1;
        shown = [
          Math.max(box[0]!, c[0]!),
          Math.max(box[1]!, c[1]!),
          Math.min(box[2]!, c[2]!),
          Math.min(box[3]!, c[3]!),
        ];
      }
      // One SVG unit is 0.001 scene units: accommodate path formatting at its
      // declared precision, not a percentage of an arbitrarily cropped target.
      const epsilon = Math.min(1, (box[2]! - box[0]!) / 4, (box[3]! - box[1]!) / 4);
      return {
        index,
        visible,
        complete,
        ...(sourceStroke ? {sourceStroke: true} : {}),
        shown: shown as [number, number, number, number],
        box: [box[0]! + epsilon, box[1]! + epsilon, box[2]! - epsilon, box[3]! - epsilon] as [
          number,
          number,
          number,
          number,
        ],
        author,
        // Record the browser's effective transform, including CSS transforms on
        // an individual path. Authored font size alone cannot prove readability.
        scale: (() => {
          const m = e.getScreenCTM()!;
          const x = m.a * m.a + m.b * m.b,
            y = m.c * m.c + m.d * m.d;
          const largest = Math.sqrt((x + y + Math.hypot(x - y, 2 * (m.a * m.c + m.b * m.d))) / 2);
          return largest ? (Math.abs(m.a * m.d - m.b * m.c) / largest) * units : 0;
        })(),
      };
    });
    return { viewport, visibleViewport, visibleScreen: screen, ink, stage: rect(stage), viewBox: svg.getAttribute('viewBox'),
      omittedLabels: [...new Set(painted.flatMap(e => e.hasAttribute('data-reader-clipped') ? [e.getAttribute('data-reader-clipped')!] : []))] };
  }, { expected: frame, slots, indices, authorBox: userBox(frame.camera as Box), units: UNITS, strokeRecords });
  // Geometry establishes the obligation. The composited image establishes
  // whether the paths actually contribute at this particular tour stop.
  // Labels share one core mask; routes need contribution, allowing genuine
  // endpoint nodes and label plates to cover parts of their stroke.
  const subjects = storyPaintSubjects(frame);
  const paint = composite ? await inspectStoryPaint(page, frame, subjects, view.visibleScreen) : [];
  return { ...view, ink: view.ink.map(ink => ({ ...ink,
    painted: required.has(ink.index) && (!composite || paint.some(subject => subject.indices.includes(ink.index)) &&
      paint.filter(subject => subject.indices.includes(ink.index)).every(subject => subject.painted)),
  })) };
}

/** Shared paint obligations for ordinary views and stronger narrow openings. */
function storyPaintSubjects(frame: StoryFrame, targets = frame.targets) {
  const indices = new Set(targets.flatMap(target => target.indices));
  const labels = frame.labels.filter(label => label.indices.some(index => indices.has(index)));
  const labelled = new Set(labels.flatMap(label => label.indices));
  const aliases = (index: number) => frame.alternatives?.find(group => group.includes(index)) ?? [index];
  return [
    ...[...indices].filter(index => !labelled.has(index)).map(index => ({ name: targets.find(target => target.indices.includes(index))!.name, indices: aliases(index) })),
    ...labels.map(label => ({ name: `label ${label.text}`, indices: [...new Set(label.indices.flatMap(aliases))], label: true })),
  ];
}

/** Build-time obligations come from authored main/detail metadata and the
 * independent caption declared, before the served reader produces any receipt. */
export async function narrowOpeningPlan(
  scenario: Pick<Project['scenarios'][number], 'Scene' | 'trace' | 'values'>,
  declared: readonly StorySubject[],
  frames?: Map<string, StoryFrame>,
): Promise<NarrowOpeningObligation[]> {
  const applicable = declared.filter((c) =>
    Object.entries(c.settings ?? {}).every(([key, value]) => scenario.values[key] === value),
  );
  const source = frames ?? (await storyFrames(scenario.Scene, applicable));
  return scenario.trace.steps.map((step, index) => {
    if (offPath(scenario.trace.steps, index)) return { step: step.step, reviewed: false, reason: 'detail-step' };
    const targets = [
      ...new Set(
        applicable
          .filter((c) => c.step === step.step && c.opening)
          .flatMap((c) => c.targets.map((t) => ('key' in t ? t.key : t.text))),
      ),
    ];
    if (!targets.length) return { step: step.step, reviewed: false, reason: 'no-opening-subject' };
    const frame = source.get(step.step)!;
    const wanted = new Set(targets);
    const indices = new Set(frame.targets.filter((t) => t.opening && wanted.has(t.name)).flatMap((t) => t.indices));
    const labels = frame.labels
      .filter((label) => label.indices.some((index) => indices.has(index)))
      .map((label) => label.text);
    return { step: step.step, reviewed: true, targets, labels };
  });
}

export type StoryView = Awaited<ReturnType<typeof inspectStoryFrame>>;
export function verifyStoryTargets(
  frame: StoryFrame,
  views: StoryView[],
  step: string,
  width: number,
  targets = frame.targets,
) {
  const opening = views[0]!;
  const verified = new Set<string>();
  for (const target of targets) {
    let seen = 0;
    for (const index of storyIndices(frame, [target])) {
      const bounded = target.camera || target.partial?.includes(index);
      const original = opening.ink.find((p) => p.index === index)!;
      // The obligation comes from the authored frame, never from a possibly
      // damaged live clip. Each stop contributes only its actual shown ink.
      const authoredClip = frame.records[index]!.clipBox;
      const expectedClip: Rect = authoredClip ? userBox(authoredClip) : (original.author as Rect);
      const clippedBox = bounded ? intersect(original.box as Rect, expectedClip) : null;
      const box = bounded ? clippedBox && intersect(clippedBox, original.author as Rect) : (original.box as Rect);
      if (!box) continue; // context outside an authored viewport is not newly shown ink
      const alternatives = frame.alternatives?.find(group => group.includes(index)) ?? [index];
      const visible = (view: StoryView) => view.ink.filter(ink => alternatives.includes(ink.index) &&
        ink.visible && (ink.painted || !intersect(ink.shown, view.viewport)) && (bounded || ink.complete));
      // Every credited stop needs actual visible carriers. A thin coincident
      // stroke must not hide the coverage supplied by its wider painted alias.
      const eligible = (target.opening ? [opening] : views).map(view => ({view, carriers: visible(view)})).filter(v => v.carriers.length);
      assert.ok(eligible.length, `${step} at ${width}px: ${target.name} has hidden or clipped ink, or missing or obscured paint; missing from ${target.opening ? 'the opening' : 'the close-up tour'}`);
      const ink = eligible[0]!.carriers[0]!;
      assert.ok(ink.box[2] > ink.box[0] && ink.box[3] > ink.box[1], `${step}: ${target.name} has empty ink`);
      const coverage = eligible.flatMap(({view, carriers}) => {
        if (!bounded) return [view.viewport];
        return carriers.map(({shown}) => [
          Math.max(view.viewport[0], shown[0]),
          Math.max(view.viewport[1], shown[1]),
          Math.min(view.viewport[2], shown[2]),
          Math.min(view.viewport[3], shown[3]),
        ] as Rect);
      });
      let coverageProved = covered(box, coverage);
      const support = !coverageProved && bounded && original.sourceStroke && eligible.every(({carriers}) => carriers.every(ink => ink.sourceStroke)) &&
        !frame.labels.some(label => label.indices.includes(index)) && alternatives.length === 1
        ? orthogonalStrokeSupport(frame.records[index]!) : null;
      if (support) {
        const supportedCoverage = eligible.flatMap(({view, carriers}) => carriers.map(({shown}) => intersect(shown, view.viewport)).filter((rect): rect is Rect => !!rect));
        const pieces = support.map(rect => intersect(rect, box)).filter((rect): rect is Rect => !!rect);
        coverageProved = !!pieces.length && pieces.every(rect => covered(rect, supportedCoverage));
      }
      assert.ok(
        coverageProved,
        `${step} at ${width}px: ${target.name} is missing from ${target.opening ? 'the opening' : 'the close-up tour'}: ${JSON.stringify({ box, views: coverage })}`,
      );
      verified.add(target.name);
      seen++;
    }
    if (target.required) assert.ok(seen, `${step}: ${target.name} is outside the authored picture`);
  }
  return verified;
}

/** Named subjects must contribute pixels and their labels must retain their
 * glyph cores in the actual reader view. Small native-browser rasters preserve
 * clips, paint order and effective styles without per-glyph screenshots. */
async function inspectStoryPaint(page: Page | Frame, frame: StoryFrame, named: { name: string; indices: number[]; label?: boolean }[], visibleScreen: Rect) {
  // Record indices to painted-element indices: the player leaves its heading's records out.
  const slots = elementSlots(frame);
  const subjects = named.map((subject) => ({ ...subject, indices: subject.indices.map((index) => {
    assert.ok(slots[index]! >= 0, `${subject.name} names a record this stage does not draw`);
    return slots[index]!;
  }) }));
  const alternatives = (frame.alternatives ?? []).filter(group => group.some(index => named.some(subject => subject.indices.includes(index))))
    .map(group => group.map(index => slots[index]!));
  const evidence = await page.locator('.stage svg:not(.leaving)').evaluate(async (node, {subjects, visibleScreen, alternatives}) => {
    const svg = node as SVGSVGElement, clone = svg.cloneNode(true) as SVGSVGElement;
    const painted = [...svg.children].filter(element => element.tagName.toLowerCase() !== 'defs');
    // The authored Style model has no mask/filter contract. Letting such an
    // effect shrink both the actual picture and its expected glyph-core mask
    // could make a partly erased word prove its own completeness. Shapes have
    // the same unsupported-effect policy, even though their interiors can be
    // covered by legitimate artwork such as endpoint nodes and label plates.
    for (const element of [svg, ...svg.querySelectorAll('*')])
      if (getComputedStyle(element).offsetPath !== 'none') throw new Error('unsupported offset-path on story paint');
    for (let ancestor = svg.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (getComputedStyle(ancestor).offsetPath !== 'none') throw new Error('unsupported ancestor offset-path on story paint');
      if (ancestor === document.fullscreenElement) break;
    }
    const effects = new Map<Element, boolean>();
    for (const subject of [...subjects.filter(subject => subject.label), ...subjects.filter(subject => !subject.label)])
      for (const index of subject.indices) {
        const path = painted[index]!, paint = getComputedStyle(path);
        // Authored paths use solid colors. A transparent paint-server region
        // must not erase the same glyph cores that the receipt is meant to prove.
        if (['fill', 'stroke'].some(property => {
          const value = paint.getPropertyValue(property);
          return value !== 'none' && !CSS.supports('color', value);
        })) throw new Error(`${subject.name}: unsupported paint server on a required story subject`);
        // CSS can replace a path's d without changing its declared attribute.
        // Normalize the declaration with the browser's CSS parser before
        // comparing, so harmless SVG spacing/command serialization is allowed.
        if (path.tagName.toLowerCase() === 'path') {
          const declaration = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          declaration.style.setProperty('d', `path("${path.getAttribute('d') ?? ''}")`);
          if (paint.getPropertyValue('d') !== declaration.style.getPropertyValue('d'))
            throw new Error(`${subject.name}: CSS overrides declared subject path`);
        }
        for (let element: Element | null = path; element; element = element.parentElement) {
          if (!effects.has(element)) {
            const style = getComputedStyle(element);
            effects.set(element, style.maskImage !== 'none' || style.filter !== 'none' || style.backdropFilter !== 'none');
          }
          if (effects.get(element)) throw new Error(`${subject.name}: unsupported mask/filter on a required story subject`);
        }
      }
    // The detached SVG has no HTML ancestor transform context. Refuse an
    // individual ancestor transform rather than silently changing that context.
    // SVG ancestors, including the root, are captured with the paint below.
    for (let ancestor = svg.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      for (const property of ['translate', 'rotate', 'scale']) {
        const value = style.getPropertyValue(property);
        if (value && value !== 'none') throw new Error(`unsupported ancestor ${property} on a required story subject`);
      }
      if (ancestor === document.fullscreenElement) break;
    }
    for (const group of alternatives) {
      const geometry = group.map(index => {
        const element = painted[index] as SVGGraphicsElement, matrix = element.getScreenCTM()!, style = getComputedStyle(element);
        return JSON.stringify([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f, style.clipPath]);
      });
      if (geometry.some(value => value !== geometry[0])) throw new Error('coincident carriers differ in effective transform or clip');
    }
    const original = [svg, ...svg.querySelectorAll('*')], copies = [clone, ...clone.querySelectorAll('*')];
    // Image SVGs have no access to the reader stylesheet. Capture the effective
    // paint, including CSSOM overrides, before drawing the detached clone.
    const properties = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-opacity', 'stroke-width',
      'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset',
      'opacity', 'visibility', 'display', 'clip-path', 'clip-rule', 'filter', 'mask', 'paint-order',
      'vector-effect', 'd', 'transform', 'translate', 'rotate', 'scale', 'transform-origin', 'transform-box', 'mix-blend-mode'];
    // Individual transforms do not appear in computed `transform`. Keep them
    // as properties so Chromium applies translate, rotate, scale and transform
    // in its own composition order, including on later opaque occluders.
    for (const [index, source] of original.entries()) {
      const target = copies[index] as SVGElement, computed = getComputedStyle(source);
      target.removeAttribute('style');
      for (const property of properties) {
        const value = computed.getPropertyValue(property).replace(/url\(["']?[^"')]*#([^"')]+)["']?\)/g, 'url(#$1)');
        if (value) target.style.setProperty(property, value);
      }
      // Clip rectangles may have CSS geometry overrides as well as paint.
      if (source.tagName.toLowerCase() === 'rect')
        for (const property of ['x', 'y', 'width', 'height', 'rx', 'ry']) {
          const value = computed.getPropertyValue(property);
          if (value) target.style.setProperty(property, value);
        }
    }
    const bounds = svg.parentElement!.getBoundingClientRect(), width = Math.ceil(bounds.width), height = Math.ceil(bounds.height);
    clone.setAttribute('width', String(width)); clone.setAttribute('height', String(height));
    const snapshot = () => new XMLSerializer().serializeToString(clone);
    type Region = {left: number; top: number; width: number; height: number};
    const raster = async (source: string, region: Region = {left: 0, top: 0, width, height}) => {
      const image = new Image();
      // Crop the immutable image viewport before native SVG rasterization,
      // rather than asking Chromium to materialize a full desktop bitmap for
      // every small label. The nested original retains its viewport and the
      // outer integer viewBox preserves the exact original pixel-grid phase.
      const patch = region.left || region.top || region.width !== width || region.height !== height
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="${region.width}" height="${region.height}" viewBox="${region.left} ${region.top} ${region.width} ${region.height}">${source}</svg>` : source;
      const canvas = document.createElement('canvas');
      try {
        image.src = 'data:image/svg+xml,' + encodeURIComponent(patch);
        await image.decode();
        // Every asynchronous task owns its immutable SVG and canvas. Drawing at
        // the original pixel-grid offset clips the readback without rescaling.
        canvas.width = region.width; canvas.height = region.height;
        const context = canvas.getContext('2d')!;
        // Ancestor scrollports clip the real reader independently of the SVG.
        // Raster evidence must use the same visible screen patch as geometry.
        context.beginPath();
        context.rect(visibleScreen[0] - bounds.left - region.left, visibleScreen[1] - bounds.top - region.top,
          Math.max(0, visibleScreen[2] - visibleScreen[0]), Math.max(0, visibleScreen[3] - visibleScreen[1]));
        context.clip();
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, region.width, region.height).data;
      } finally {
        image.removeAttribute('src');
        // getImageData owns a copy, so release the canvas backing surface and
        // the image resource before the next phase or job. Browser caches can
        // still retain decoded data; the worker limit is not a cache bound.
        canvas.width = 0; canvas.height = 0;
      }
    };
    const elements = [...clone.children].filter(e => e.tagName.toLowerCase() !== 'defs') as SVGElement[];
    // Full-stage difference arrays per glyph group are expensive on a desktop.
    // Bound only the readback, with stroke/miter/AA margins, keeping the same
    // SVG, viewport and native pixel grid on both sides of each comparison.
    const patches = painted.map(element => {
      const box = element.getBoundingClientRect(), style = getComputedStyle(element),
        matrix = (element as SVGGraphicsElement).getScreenCTM()!;
      const scale = Math.hypot(matrix.a, matrix.b, matrix.c, matrix.d);
      const stroke = style.stroke !== 'none' ? parseFloat(style.strokeWidth) / 2 : 0;
      const margin = 2 + stroke * scale * Math.max(1, Number(style.strokeMiterlimit), Math.SQRT2);
      return {left: Math.max(0, Math.floor(box.left - bounds.left - margin)),
        top: Math.max(0, Math.floor(box.top - bounds.top - margin)),
        right: Math.min(width, Math.ceil(box.right - bounds.left + margin)),
        bottom: Math.min(height, Math.ceil(box.bottom - bounds.top + margin))};
    });
    const keyed = subjects.map(subject => {
      const indices = [...new Set(subject.indices)].sort((a, b) => a - b);
      return {...subject, indices, key: indices.join(',')};
    });
    const unique = new Map<string, typeof keyed[number]>();
    for (const subject of keyed) if (!unique.has(subject.key) || subject.label) unique.set(subject.key, subject);
    const tasks = [...unique.values()].map(subject => {
      const {indices, key} = subject, areas = indices.map(index => patches[index]!);
      const left = Math.max(0, Math.min(width - 1, ...areas.map(area => area.left))),
        top = Math.max(0, Math.min(height - 1, ...areas.map(area => area.top)));
      const region = {left, top, width: Math.max(1, Math.max(...areas.map(area => area.right)) - left),
        height: Math.max(1, Math.max(...areas.map(area => area.bottom)) - top)};
      return {key, indices, region, label: subject.label};
    });
    // A batch is valid only when every other changed subject's full possible
    // support misses this subject's entire comparison rectangle. Unknown SVG
    // effects keep the singleton oracle; they never excuse a subject.
    type Support = {left: number; top: number; right: number; bottom: number};
    const finite = (...values: number[]) => values.every(Number.isFinite);
    const neutral = (style: CSSStyleDeclaration) =>
      ['transform', 'translate', 'rotate', 'scale', 'perspective'].every(property => {
        const value = style.getPropertyValue(property);
        return !value || value === 'none';
      });
    const plain = (element: Element) => {
      const style = getComputedStyle(element);
      if (style.filter !== 'none' || style.backdropFilter !== 'none' || style.maskImage !== 'none' ||
          style.mixBlendMode !== 'normal' || style.isolation !== 'auto' ||
          style.vectorEffect !== 'none' || style.perspective !== 'none' ||
          style.outlineStyle !== 'none' || style.boxShadow !== 'none' ||
          !['', '1', 'normal'].includes(style.getPropertyValue('zoom')) ||
          element.getAnimations().some(animation => animation.playState !== 'finished' && animation.playState !== 'idle')) return false;
      if (['marker-start', 'marker-mid', 'marker-end'].some(property => {
        const value = style.getPropertyValue(property);
        return value && value !== 'none';
      })) return false;
      if (['fill', 'stroke'].some(property => {
        const value = style.getPropertyValue(property);
        return value !== 'none' && !CSS.supports('color', value);
      })) return false;
      if (!['butt', 'round', 'square'].includes(style.strokeLinecap) ||
          !['miter', 'round', 'bevel'].includes(style.strokeLinejoin) ||
          !/^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:px)?$/.test(style.strokeWidth) ||
          !finite(parseFloat(style.strokeWidth), Number(style.strokeMiterlimit)) || Number(style.strokeMiterlimit) < 1) return false;
      try {
        if (style.transform !== 'none' && !new DOMMatrix(style.transform).is2D) return false;
      } catch {return false;}
      if (style.translate !== 'none' && (!/^[-+\d.px\s]+$/.test(style.translate) || style.translate.split(/\s+/).length > 2) ||
          style.scale !== 'none' && (!/^[-+\d.\s]+$/.test(style.scale) || style.scale.split(/\s+/).length > 2) ||
          style.rotate !== 'none' && !/^[-+\d.]+(?:deg|rad|grad|turn)$/.test(style.rotate) ||
          !/^(?:[-+\d.]+px\s+){1,2}[-+\d.]+px$/.test(style.transformOrigin) ||
          !['view-box', 'fill-box'].includes(style.transformBox)) return false;
      return true;
    };
    const simpleClip = (element: Element) => {
      const value = getComputedStyle(element).clipPath;
      if (value === 'none') return true;
      const declared = /^url\(#([^)]*)\)$/.exec(element.getAttribute('clip-path') ?? '')?.[1];
      const reference = /^url\(["']?([^"')]+)["']?\)$/.exec(value)?.[1];
      if (!declared || !reference) return false;
      try {
        const resolved = new URL(reference, document.baseURI), location = new URL(document.URL);
        if (resolved.hash !== '#' + declared || resolved.origin !== location.origin || resolved.pathname !== location.pathname || resolved.search !== location.search) return false;
      } catch {return false;}
      const definition = original.find(node => node.id === declared), rectangle = definition?.firstElementChild as SVGGraphicsElement | null;
      if (!definition || definition.tagName.toLowerCase() !== 'clippath' || definition.children.length !== 1 ||
          definition.getAttribute('clipPathUnits') !== 'userSpaceOnUse' || rectangle?.tagName.toLowerCase() !== 'rect') return false;
      if (![definition, rectangle].every(node => {
        const style = getComputedStyle(node);
        return !node.hasAttribute('transform') && neutral(style) && style.clipPath === 'none' &&
          style.offsetPath === 'none' && style.visibility === 'visible' && style.display !== 'none';
      })) return false;
      const style = getComputedStyle(rectangle), box = rectangle.getBBox();
      return Number(rectangle.getAttribute('rx') ?? 0) === 0 && Number(rectangle.getAttribute('ry') ?? 0) === 0 &&
        [style.rx, style.ry].every(radius => radius === 'auto' || /^0(?:\.0+)?(?:px|%)?$/.test(radius)) &&
        finite(box.x, box.y, box.width, box.height);
    };
    const uniformAncestor = (style: CSSStyleDeclaration) => {
      if (['translate', 'rotate', 'scale', 'perspective'].some(property => {
        const value = style.getPropertyValue(property);
        return value && value !== 'none';
      })) return false;
      try {
        const matrix = style.transform === 'none' ? new DOMMatrix() : new DOMMatrix(style.transform);
        return matrix.is2D && finite(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f) &&
          matrix.a === matrix.d && matrix.a > 0 && matrix.b === 0 && matrix.c === 0;
      } catch {return false;}
    };
    let batchable = original.every(element => {
      const tag = element.tagName.toLowerCase();
      return ['svg', 'defs', 'path', 'clippath', 'rect'].includes(tag) &&
        (tag !== 'svg' || element === svg) &&
        (tag !== 'rect' || element.parentElement?.tagName.toLowerCase() === 'clippath') && plain(element) && simpleClip(element);
    }) && neutral(getComputedStyle(svg));
    for (let ancestor = svg.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      batchable &&= uniformAncestor(style) && style.filter === 'none' && style.backdropFilter === 'none' &&
        style.maskImage === 'none' && style.mixBlendMode === 'normal' && style.isolation === 'auto' &&
        ['', '1', 'normal'].includes(style.getPropertyValue('zoom')) &&
        !ancestor.getAnimations().some(animation => animation.playState !== 'finished' && animation.playState !== 'idle');
      if (ancestor === document.fullscreenElement) break;
    }
    // Resolve supports in the detached image's exact viewport, not by assuming
    // that a fractional DOM stage and its integer native bitmap have one CTM.
    let nativeRoot = new DOMMatrix();
    // getScreenCTM can return the legacy SVGMatrix without an is2D property.
    // Style guards above exclude nonplanar transforms; copy its six finite
    // affine coefficients into an actual DOMMatrix before composing supports.
    const affine = (matrix: DOMMatrix) => new DOMMatrix([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f]);
    const camera = svg.viewBox.baseVal, aspect = svg.preserveAspectRatio.baseVal, screen = svg.getScreenCTM(),
      screenMatrix = screen && affine(screen);
    if (!finite(camera.x, camera.y, camera.width, camera.height) || camera.width <= 0 || camera.height <= 0 ||
        !screenMatrix || screen?.is2D === false || !finite(screenMatrix.a, screenMatrix.b, screenMatrix.c, screenMatrix.d, screenMatrix.e, screenMatrix.f) ||
        screenMatrix.a * screenMatrix.d - screenMatrix.b * screenMatrix.c === 0) batchable = false;
    else {
      let sx = width / camera.width, sy = height / camera.height, ox = 0, oy = 0;
      if (aspect.align !== 1) {
        if (aspect.align < 2 || aspect.align > 10 || ![1, 2].includes(aspect.meetOrSlice)) batchable = false;
        const scale = aspect.meetOrSlice === 2 ? Math.max(sx, sy) : Math.min(sx, sy);
        sx = sy = scale;
        ox = (width - camera.width * scale) * ((aspect.align - 2) % 3) / 2;
        oy = (height - camera.height * scale) * Math.floor((aspect.align - 2) / 3) / 2;
      }
      nativeRoot = new DOMMatrix([sx, 0, 0, sy, ox - camera.x * sx, oy - camera.y * sy]);
    }
    const supports: Support[] = [];
    if (batchable) {
      const inverse = screenMatrix!.inverse();
      for (const element of painted as SVGGraphicsElement[]) {
        const screen = element.getScreenCTM();
        if (!screen || screen.is2D === false) {batchable = false; break;}
        const box = element.getBBox(), local = inverse.multiply(affine(screen)), matrix = nativeRoot.multiply(local), style = getComputedStyle(element);
        if (!matrix.is2D || !finite(box.x, box.y, box.width, box.height, matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f) ||
            matrix.a * matrix.d - matrix.b * matrix.c === 0) {batchable = false; break;}
        const points = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]
          .map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix));
        const half = style.stroke !== 'none' && Number(style.strokeOpacity) > 0 ? parseFloat(style.strokeWidth) / 2 : 0;
        const margin = 2 + half * Math.hypot(matrix.a, matrix.b, matrix.c, matrix.d) * Math.max(Number(style.strokeMiterlimit), Math.SQRT2);
        const support = {left: Math.floor(Math.min(...points.map(point => point.x)) - margin),
          top: Math.floor(Math.min(...points.map(point => point.y)) - margin),
          right: Math.ceil(Math.max(...points.map(point => point.x)) + margin),
          bottom: Math.ceil(Math.max(...points.map(point => point.y)) + margin)};
        if (!finite(support.left, support.top, support.right, support.bottom)) {batchable = false; break;}
        supports.push(support);
      }
    }
    const overlaps = (a: Support, b: Support) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const comparison = (task: typeof tasks[number]): Support => ({left: task.region.left, top: task.region.top,
      right: task.region.left + task.region.width, bottom: task.region.top + task.region.height});
    const support = (task: typeof tasks[number]): Support => ({left: Math.min(...task.indices.map(index => supports[index]!.left)),
      top: Math.min(...task.indices.map(index => supports[index]!.top)), right: Math.max(...task.indices.map(index => supports[index]!.right)),
      bottom: Math.max(...task.indices.map(index => supports[index]!.bottom))});
    const groups: (typeof tasks)[] = [];
    for (const task of tasks) {
      const area = batchable ? support(task) : null, box = comparison(task);
      const interior = area && area.left > 0 && area.top > 0 && area.right < width && area.bottom < height &&
        box.left > 0 && box.top > 0 && box.right < width && box.bottom < height;
      const group = interior ? groups.find(members => members.every(other => {
        const otherSupport = support(other), otherBox = comparison(other);
        return otherSupport.left > 0 && otherSupport.top > 0 && otherSupport.right < width && otherSupport.bottom < height &&
          otherBox.left > 0 && otherBox.top > 0 && otherBox.right < width && otherBox.bottom < height &&
          !task.indices.some(index => other.indices.includes(index)) && !overlaps(area, otherBox) && !overlaps(otherSupport, box);
      })) : undefined;
      if (group) group.push(task); else groups.push([task]);
    }
    const batches = groups.map(members => {
      const left = Math.min(...members.map(task => task.region.left)), top = Math.min(...members.map(task => task.region.top));
      return {members, indices: [...new Set(members.flatMap(task => task.indices))].sort((a, b) => a - b),
        labels: [...new Set(members.filter(task => task.label).flatMap(task => task.indices))].sort((a, b) => a - b),
        region: {left, top, width: Math.max(...members.map(task => task.region.left + task.region.width)) - left,
          height: Math.max(...members.map(task => task.region.top + task.region.height)) - top}};
    });
    const originalPaint = elements.map(element => ({display: element.style.display,
      opacity: element.style.opacity, fill: element.style.fill, stroke: element.style.stroke,
      fillOpacity: element.style.fillOpacity, strokeOpacity: element.style.strokeOpacity}));
    // Queue metadata, not every full SVG. Each capture restores the shared
    // detached clone synchronously, before any decoder can yield control.
    const removedSnapshot = (indices: number[]) => {
      try {
        indices.forEach(index => elements[index]!.style.display = 'none');
        return snapshot();
      } finally {
        indices.forEach(index => elements[index]!.style.display = originalPaint[index]!.display);
      }
    };
    const lastSnapshot = (indices: number[]) => {
      try {
        indices.forEach(index => clone.append(elements[index]!));
        return snapshot();
      } finally {
        elements.forEach(element => clone.append(element));
      }
    };
    const paintedColor = (value: string) => value !== 'none' && value !== 'transparent' &&
      !/\/\s*0(?:\.0+)?\s*\)$/.test(value) && !/^(?:rgba|hsla)\([^,]*,[^,]*,[^,]*,\s*0(?:\.0+)?\s*\)$/.test(value);
    const maskSnapshot = (indices: number[]) => {
      const selected = new Set(indices);
      try {
        elements.forEach((element, index) => {
          if (!selected.has(index)) element.style.display = 'none';
          else {
            element.style.opacity = '1';
            if (Number(element.style.fillOpacity) > 0) element.style.fillOpacity = '1';
            if (Number(element.style.strokeOpacity) > 0) element.style.strokeOpacity = '1';
            // Keep stroke geometry and paint order active. A white backing
            // stroke separates a halo from black glyph coverage.
            const filled = paintedColor(element.style.fill) && Number(element.style.fillOpacity) > 0;
            if (filled) element.style.fill = '#000000';
            if (paintedColor(element.style.stroke) && Number(element.style.strokeOpacity) > 0)
              element.style.stroke = filled && element.style.getPropertyValue('paint-order').startsWith('stroke') ? '#ffffff' : '#000000';
          }
        });
        return snapshot();
      } finally {
        elements.forEach((element, index) => Object.assign(element.style, originalPaint[index]!));
      }
    };
    const patchPixels = (source: Uint8ClampedArray, whole: Region, region: Region) => {
      const pixels = new Uint8ClampedArray(region.width * region.height * 4);
      for (let row = 0; row < region.height; row++) {
        const start = ((region.top - whole.top + row) * whole.width + region.left - whole.left) * 4;
        pixels.set(source.subarray(start, start + region.width * 4), row * region.width * 4);
      }
      return pixels;
    };
    const checked = new Map<string, {contributes: boolean; coreCoverage?: number; unpaintedCore?: number}>();
    let cursor = 0, stopped = false;
    let firstFailure: unknown;
    const inspect = async (batch: typeof batches[number]) => {
      // The existing native-support proof also bounds every carrier's possible
      // ink in the full image. A strictly off-bitmap singleton has no pixels to
      // contribute; keep its ordinary negative evidence without decoding SVGs.
      if (batchable && batch.members.length === 1) {
        const task = batch.members[0]!;
        if (task.indices.length && task.indices.every(index => supports[index])) {
          const area = support(task);
          if (finite(area.left, area.top, area.right, area.bottom) && area.left < area.right && area.top < area.bottom &&
              (area.right < 0 || area.bottom < 0 || area.left > width || area.top > height)) {
            checked.set(task.key, task.label ? {contributes: false, coreCoverage: 0, unpaintedCore: 0} : {contributes: false});
            return;
          }
        }
      }
      // Identical native crops keep unrelated clip-edge antialiasing from
      // masquerading as contribution by the removed subject.
      const baseline = await raster(snapshot(), batch.region);
      if (stopped) return;
      const removedBatch = await raster(removedSnapshot(batch.indices), batch.region);
      if (stopped) return;
      let lastBatch: Uint8ClampedArray | undefined, maskBatch: Uint8ClampedArray | undefined;
      if (batch.labels.length) {
        lastBatch = await raster(lastSnapshot(batch.labels), batch.region);
        if (stopped) return;
        maskBatch = await raster(maskSnapshot(batch.labels), batch.region);
        if (stopped) return;
      }
      for (const task of batch.members) {
        const {region} = task, actual = patchPixels(baseline, batch.region, region), removed = patchPixels(removedBatch, batch.region, region);
        const delta = new Uint8Array(region.width * region.height);
        const difference = (a: Uint8ClampedArray, b: Uint8ClampedArray, pixel: number) => Math.max(
          Math.abs(a[pixel * 4]! - b[pixel * 4]!), Math.abs(a[pixel * 4 + 1]! - b[pixel * 4 + 1]!),
          Math.abs(a[pixel * 4 + 2]! - b[pixel * 4 + 2]!), Math.abs(a[pixel * 4 + 3]! - b[pixel * 4 + 3]!),
        );
        for (let pixel = 0; pixel < delta.length; pixel++) delta[pixel] = difference(actual, removed, pixel);
        const evidence: {contributes: boolean; coreCoverage?: number; unpaintedCore?: number} = {contributes: delta.some(value => value > 0)};
        if (task.label) {
          const last = patchPixels(lastBatch!, batch.region, region), mask = patchPixels(maskBatch!, batch.region, region);
          const coverage = new Uint8Array(delta.length);
          let peak = 0;
          for (let pixel = 0; pixel < coverage.length; pixel++) {
            coverage[pixel] = Math.round(mask[pixel * 4 + 3]! * (255 - mask[pixel * 4]!) / 255);
            peak = Math.max(peak, coverage[pixel]!);
          }
          let core = 0, shown = 0, unpainted = 0;
          for (let pixel = 0; pixel < delta.length; pixel++)
            if (coverage[pixel]! > 0 && coverage[pixel]! >= peak / 2) {
              const full = difference(last, removed, pixel);
              core++; if (full <= 0) unpainted++;
              if (full > 0 && delta[pixel]! >= full / 2) shown++;
            }
          evidence.coreCoverage = core ? shown / core : 0;
          evidence.unpaintedCore = unpainted;
        }
        checked.set(task.key, evidence);
      }
    };
    const worker = async () => {
      while (!stopped && cursor < batches.length) {
        try {await inspect(batches[cursor++]!);}
        catch (error) {
          if (!stopped) {stopped = true; firstFailure = error;}
          throw error;
        }
      }
    };
    // On failure, stop issuing phases/jobs and wait for bounded in-flight
    // decodes to release their resources before returning the first error.
    await Promise.allSettled(Array.from({length: Math.min(4, batches.length)}, worker));
    if (stopped) throw firstFailure;
    return keyed.map(subject => {
      const evidence = checked.get(subject.key)!;
      // Ignore antialias edges and at most 1% of core pixels for rounding;
      // the rest must retain half their unobscured contribution.
      return {painted: evidence.contributes && (!subject.label || evidence.coreCoverage! >= .99),
        detail: `${subject.name} (contributes: ${evidence.contributes}, glyph core: ${evidence.coreCoverage ?? 'shape'}, unpainted core: ${evidence.unpaintedCore ?? 'shape'})`};
    });
  }, {subjects, visibleScreen, alternatives});
  return named.map((subject, index) => ({ ...subject, ...evidence[index]! }));
}

async function reviewNarrowOpening(
  page: Page,
  url: string,
  scenario: Project['scenarios'][number],
  step: string,
  frame: StoryFrame,
  framed = false,
): Promise<NarrowOpeningReview> {
  await page.setViewportSize({ width: 320, height: 568 });
  const reader = await openReviewReader(page, `${url}?${stepQuery(scenario.values, step)}`, framed);
  await reader.waitForSelector('[data-ready=true]');
  await reader.waitForFunction(
    (name) =>
      (window as unknown as { raynerReviewStep?: string }).raynerReviewStep === name &&
      document.querySelector('[aria-current=step]')?.getAttribute('data-step') === name &&
      !document.querySelector('#content.loading'),
    step,
  );
  await reader.locator('.leaving').waitFor({ state: 'detached' });
  await reader.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  assert.equal(await reader.evaluate(() => innerWidth), 320);
  assert.equal(
    await reader.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    `${step} at 320px: page overflows`,
  );
  const opening = await inspectStoryFrame(reader, frame, false),
    targets = frame.targets.filter((target) => target.opening);
  const verified = verifyStoryTargets(frame, [opening], step, 320, targets);
  const indices = new Set(storyIndices(frame, targets));
  const labels = frame.labels.filter((label) => label.indices.some((index) => indices.has(index)));
  let minimumLabelPx: number | null = null;
  for (const label of labels) {
    const pixels =
      label.size *
      Math.min(
        ...label.indices
          .filter((index) => indices.has(index))
          .map(index => {
            const carriers = frame.alternatives?.find(group => group.includes(index)) ?? [index];
            const ink = opening.ink.find(ink => carriers.includes(ink.index) && ink.visible && ink.complete &&
              covered(ink.box, [opening.viewport]));
            assert.ok(ink, `${step} at 320px: ${label.text} has no complete visible glyph carrier`);
            return ink.scale;
          }),
      );
    assert.ok(readableOpeningLabel(pixels), `${step} at 320px: ${label.text} reads at ${pixels}px, below 12px`);
    minimumLabelPx = minimumLabelPx === null ? pixels : Math.min(minimumLabelPx, pixels);
  }
  assert.ok(verified.size, `${step} at 320px: no opening subject is painted`);
  const paint = await inspectStoryPaint(reader, frame, storyPaintSubjects(frame, targets), opening.visibleScreen);
  const missing = paint.filter(subject => !subject.painted).map(subject => subject.detail);
  assert.deepEqual(missing, [], `${step} at 320px: subjects have missing or obscured paint: ${missing.join(', ')}`);
  return {
    reviewed: true,
    width: 320,
    height: 568,
    targets: [...verified],
    labels: labels.map((label) => label.text),
    minimumLabelPx,
  };
}

/** Visit every step at a real viewport width, with a fresh reader opening per width. */
const initialized = new WeakSet<Page>();
export async function reviewStoryScenario(
  page: Page,
  url: string,
  scenario: Project['scenarios'][number],
  declared: readonly StorySubject[] = [],
  directory?: string,
  shell?: ReaderShell,
  framed = false,
) {
  if (directory && !framed) await midplayFrames(scenario, directory);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (!initialized.has(page)) {
    await page.addInitScript((type) => {
      const w = window as unknown as { raynerReviewStep: string | null };
      w.raynerReviewStep = null;
      document.addEventListener(type, (e) => {
        w.raynerReviewStep = (e as CustomEvent).detail.step;
      });
    }, STEP_TYPE);
    initialized.add(page);
  }
  let reader: Frame = page.mainFrame();
  const applicable = declared.filter((c) => Object.entries(c.settings ?? {}).every(([k, v]) => scenario.values[k] === v));
  const frames = await storyFrames(scenario.Scene, applicable),
    results = [];
  const narrow = new Map<string, NarrowOpeningReview>();
  const obligations = await narrowOpeningPlan(scenario, applicable, frames);
  for (const obligation of obligations) {
    if (!obligation.reviewed) narrow.set(obligation.step, { reviewed: false, reason: obligation.reason });
    else
      narrow.set(
        obligation.step,
        await reviewNarrowOpening(page, url, scenario, obligation.step, frames.get(obligation.step)!, framed),
      );
  }
  assert.equal(narrow.size, scenario.trace.steps.length, 'every step has a narrow-opening review or explicit exclusion');
  assert.equal(frames.size, scenario.trace.steps.length, 'every traced step has a resting frame');
  for (const viewport of (framed ? [PHONE_VIEWPORT] : REVIEW_VIEWPORTS)) {
    await page.setViewportSize(viewport);
    for (const [index, step] of scenario.trace.steps.entries()) {
      const query = stepQuery(scenario.values, step.step);
      // Start each width as a fresh reader. Then use the real step buttons:
      // Next view preserves automatic following, and each step must reset its
      // tour to the opening. This also exercises retained/restored DOM frames.
      if (index === 0) reader = await openReviewReader(page, `${url}?${query}`, framed);
      else
        await reader.locator('button[data-step]').evaluateAll((buttons, name) => {
          const button = buttons.find((b) => b.getAttribute('data-step') === name) as HTMLButtonElement | undefined;
          if (!button) throw new Error(`missing step button ${name}`);
          button.click();
        }, step.step);
      await reader.waitForSelector('[data-ready=true]');
      await reader.waitForFunction(
        (name) =>
          (window as unknown as { raynerReviewStep?: string }).raynerReviewStep === name &&
          document.querySelector('[aria-current=step]')?.getAttribute('data-step') === name &&
          !document.querySelector('#content.loading'),
        step.step,
      );
      await reader.locator('.leaving').waitFor({ state: 'detached' });
      await reader.evaluate(
        () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      );
      if (index === 0 && shell) {
        assert.deepEqual(await reader.evaluate(readerShellProblems, shell), [], 'reader shell');
        if (viewport.width === DESKTOP_VIEWPORT.width && shell.crop) assert.deepEqual(await reader.evaluate(cropTest, shell.crop), [], 'standalone tile');
      }
      assert.equal(await reader.evaluate(() => innerWidth), viewport.width, 'review must use the declared viewport');
      assert.equal(await reader.locator('.caption').innerText(), stepWords(step).caption);
      assert.ok(await reader.locator('.stage path').count(), `${step.step}: no artwork`);
      assert.equal(
        await reader.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `${step.step}: page overflows`,
      );
      const frame = frames.get(step.step)!;
      const measured = { ...frame, measure: [...(frame.measure ?? []), ...frame.labels.flatMap(label => label.indices)] };
      const opening = await inspectStoryFrame(reader, measured),
        views = [opening];
      if (directory)
        await reader.locator('.stage').screenshot({
          path: join(directory, `${encodeURIComponent(step.step)}.${viewport.width}.png`),
          animations: 'disabled',
        });
      const next = reader.locator('.view-controls > button').first();
      const visited = new Set([opening.viewBox]);
      if ((await next.isVisible()) && (await next.isEnabled()))
        for (let n = 0; n < frame.records.length + 1; n++) {
          await next.click();
          await reader.evaluate(
            () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
          );
          const view = await inspectStoryFrame(reader, measured),
            key = view.viewBox;
          if (visited.has(key)) break;
          visited.add(key);
          views.push(view);
          if (directory) await reader.locator('.stage').screenshot({
            path: join(directory, `${encodeURIComponent(step.step)}.${viewport.width}.view${views.length}.png`), animations: 'disabled',
          });
          assert.ok(n < frame.records.length, `${step.step}: close-up tour did not terminate`);
        }
      const verified = verifyStoryTargets(frame, views, step.step, viewport.width);
      assert.ok(verified.size, `${step.step}: no story subject is painted in a reader view`);
      // The smallest label on the whole picture: after Whole picture, on a phone that offers it;
      // otherwise the step's opening view, which is all of the picture a reader is shown.
      let wholePicture = opening, measuredOn: 'whole picture' | 'opening view' = 'opening view';
      const wholeButton = reader.locator('button[aria-keyshortcuts="0"]');
      if (viewport.width === PHONE_VIEWPORT.width && await wholeButton.isVisible()) {
        measuredOn = 'whole picture';
        await wholeButton.click();
        await reader.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        wholePicture = await inspectStoryFrame(reader, measured);
        if (directory) await reader.locator('.stage').screenshot({
          path: join(directory, `${encodeURIComponent(step.step)}.${viewport.width}.whole.png`), animations: 'disabled',
        });
        await reader.getByRole('button', { name: chromeFor(scenario.Scene.meta?.lang).closeUp, exact: true }).click();
        await reader.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      }
      const wholeLabelPixels = frame.labels.flatMap(label => {
        const ink = wholePicture.ink.filter(p => label.indices.includes(p.index) && p.visible && intersect(p.shown, wholePicture.viewport));
        return ink.length ? [label.size * Math.min(...ink.map(p => p.scale))] : [];
      });
      const partiallyVisibleLabels = views.flatMap((view, index) => {
        const labels = frame.labels.filter(label => {
          const ink = view.ink.filter(p => label.indices.includes(p.index));
          return ink.some(p => p.visible && intersect(p.box, view.visibleViewport)) &&
            !ink.every(p => p.visible && p.complete && covered(p.box, [view.viewport]));
        }).map(label => label.text);
        return labels.length ? [{ view: index + 1, labels }] : [];
      });
      assert.equal(partiallyVisibleLabels.length, 0, `${step.step} at ${viewport.width} px: a reader view cuts visible label ink; reflow the picture or frame complete parts: ${JSON.stringify(partiallyVisibleLabels)}`);
      let maximumTourOverlap = 0;
      for (const [i, a] of views.entries()) for (const b of views.slice(i + 1)) {
        const overlap = intersect(a.viewport, b.viewport);
        const area = (r: Rect) => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);
        if (overlap) maximumTourOverlap = Math.max(maximumTourOverlap, area(overlap) / (area(a.viewport) + area(b.viewport) - area(overlap)));
      }
      results.push({
        step: step.step,
        maximumTourOverlap,
        minimumLabelPxWholeStage: wholeLabelPixels.length ? Math.min(...wholeLabelPixels) : null,
        wholeStageMeasuredOn: measuredOn,
        partiallyVisibleLabels,
        omittedContextLabels: views.flatMap((view,index) => view.omittedLabels.length ? [{view:index+1,labels:view.omittedLabels}] : []),
        width: viewport.width,
        views: views.length,
        targets: [...verified],
        ...(viewport.width === PHONE_VIEWPORT.width ? { openingAt320: narrow.get(step.step)! } : {}),
      });
    }
  }
  assert.deepEqual(
    results.map(({ step, width }) => ({ step, width })),
    (framed ? [PHONE_VIEWPORT.width] : REVIEW_WIDTHS).flatMap((width) => scenario.trace.steps.map((step) => ({ step: step.step, width }))),
    'every traced step must be reviewed exactly once at each width',
  );
  if (directory) await reviewContactSheet(directory);
  return results;
}
