// Labels, native or imported: a label's words and size, and the size a reader sees it at once
// it is scaled or moved. The diagrams draw their imported labels with ImportedLabel; the player's
// close-ups and the checks read any picture's labels with labelOf and readingLabelSize. A page
// without diagram code still carries this module, and none of explain/diagrams.ts.

import { Group, Text, VMobject } from '../src/index.ts';
import type { Box, Mobject, Vec } from '../src/index.ts';
import { matchingFrameFor, interpolateData, paintsFill, paintsStroke } from '../src/mobject.ts';
import { intersect, pad, unionBoxes } from '../src/box.ts';
import { opaqueFillCovers, paintReach } from '../src/svg.ts';
import { textRun, advanceBox } from '../src/text.ts';
import type { TextShaping } from '../src/text-context.ts';
import { SVG_PX_PER_UNIT } from './diagram-snapshot.ts';
import type { SnapshotShape } from './diagram-snapshot.ts';

/** The words and size of a label: a native Text, or a diagram label imported as outlines. */
export interface LabelInfo {
  text: string;
  fontSize: number;
  /** Original font size per unit of ink height. Use readingLabelSize after transforming a label. */
  emRatio: number;
}
/** A label's words and size, or undefined for a mobject that is not a label. */
export function labelOf(m: Mobject): LabelInfo | undefined {
  if (m instanceof Text) return { text: m.text, fontSize: m[textRun].fontSize, emRatio: m[textRun].fontSize / (m[textRun].ascent + m[textRun].descent) };
  const info = m as Partial<LabelInfo>;
  return typeof info.text === 'string' && info.emRatio ? (info as LabelInfo) : undefined;
}

/** A diagram legend's mark and words form one reader item. Snapshot keys retain
 * this relationship even though the imported outlines are sibling groups. */
export function labelCompanions(label: Mobject, byKey: ReadonlyMap<string, Mobject>): readonly Mobject[] {
  for (let m: Mobject | null = label; m; m = m.parent) {
    if (!m.key) continue;
    const mark = m.key.replace(/(^|:)legend-label:/, '$1legend:');
    const companion = mark !== m.key ? byKey.get(mark) : undefined;
    return companion ? [companion] : [];
  }
  return [];
}

// Primitive certificates survive Mobject.copy(), unlike references to the original
// siblings. Only Diagram's canonical ER source certificate creates this relation.
// The player still checks the physical siblings and their live ink, not their keys.
const framingPair = Symbol('label framing pair'), framingBorder = Symbol('label framing border'), framingPaper = Symbol('label framing paper');
type FramingPart = Mobject & {[framingPair]?: symbol; [framingBorder]?: number; [framingPaper]?: string};
export function bindLabelFraming(label: Mobject, background: Mobject, border: Mobject, paper: string): void {
  const pair = Symbol();
  (label as FramingPart)[framingPair] = pair;
  (background as FramingPart)[framingPair] = pair;
  (background as FramingPart)[framingBorder] = background.children.indexOf(border);
  (background as FramingPart)[framingPaper] = paper;
  for (const m of [...label.children, ...background.children]) (m as FramingPart)[framingPair] = pair;
}

/** Complete, live paper framing for a constructor-certified ER word. This is
 * planning only: unlike legend companions, it must not hide paper at clipped stops.
 * Local clips and faded or unsafe paint refuse; a shared frame limits live bounds.
 */
export function labelFramingBox(label: Mobject): Box | null {
  const part = label.parent as FramingPart | null, owner = part?.parent;
  if (!part?.[framingPair] || !owner || part.children.length !== 1 || part.children[0] !== label ||
      (label as FramingPart)[framingPair] !== part[framingPair] || part.style.opacity !== 1 ||
      (part.style.drawFraction ?? 1) !== 1 || part.clipBox || label.clipBox || !labelOf(label)) return null;
  const background = owner.children[owner.children.indexOf(part) - 1] as FramingPart | undefined;
  if (!background || background.parent !== owner || background[framingPair] !== part[framingPair] || background.clipBox) return null;
  const index = background[framingBorder], paper = background[framingPaper];
  if ((index !== 0 && index !== 1) || background.children.length !== index + 1 || !paper) return null;
  // Only drawable glyph descendants count; an ImportedLabel's basis and Group's
  // default stroke are not painted. Local glyph clips make this association refuse.
  const glyphs = label.family();
  if (glyphs.some(m => m.clipBox || m.style.opacity !== 1 || (m.style.drawFraction ?? 1) !== 1)) return null;
  const ink = unionBoxes(glyphs.flatMap(m => m instanceof VMobject && m.hasPoints() &&
    (paintsFill(m.style) || paintsStroke(m.style)) && m.box() ? [pad(m.box()!, paintReach(m))] : []));
  if (!ink) return null;
  const border = background.children[index]!;
  if (!paintsStroke(border.style) || !opaqueFillCovers(border, ink, paper)) return null;
  const boxes: Box[] = [];
  for (const m of background.children) {
    if ((m as FramingPart)[framingPair] !== part[framingPair] || m.clipBox || !opaqueFillCovers(m, ink, paper)) return null;
    let box = pad(m.box()!, paintReach(m) + .001);
    // The siblings share the same authored frame, but its live clip still limits
    // the paper that is actually present. Never frame clipped-away decoration.
    for (let at: Mobject | null = m.parent; at; at = at.parent) if (at.clipBox) {
      const seen = intersect(box, at.clipBox);
      if (!seen) return null;
      box = seen;
    }
    boxes.push(box);
  }
  return unionBoxes(boxes);
}

/** Reader framing and clipping share the actual outline bounds, including text
 * halos. One extra SVG unit accommodates the renderer's path formatting. */
export function labelPaintBox(parts: readonly Mobject[]): Box | null {
  return unionBoxes(parts.flatMap(part => part.family()).filter(m => !m.children.length && m.hasPoints()).map(m => {
    const box = m.box();
    return box && pad(box, (m.style.stroke !== 'none' && m.style.strokeOpacity > 0 ? m.style.strokeWidth / 2 : 0) + .001);
  }));
}

/** The smaller affine scale: rotation preserves size; squash and shear reduce it. */
function smallestScale(a: number, b: number, c: number, d: number): number {
  const x = a * a + b * b, y = c * c + d * d;
  const largest = Math.sqrt((x + y + Math.hypot(x - y, 2 * (a * c + b * d))) / 2);
  return largest > 0 ? Math.abs(a * d - b * c) / largest : 0;
}

/** A canonical one-em parallelogram, centred on the label. Its point order
 * matches Text's frame indexing, but its dimensions are always one font em. */
function emFrame(center: Vec, a: number, b: number, c: number, d: number): Float32Array {
  const x = center[0] - (a + c) / 2, y = center[1] - (b + d) / 2;
  return new Float32Array([x, y, x + a + c, y + b + d, x + c, y + d, x + a, y + b]);
}
function nativeEmBasis(text: Text): [number, number, number, number] {
  const f = text[advanceBox], height = text[textRun].ascent + text[textRun].descent, size = text[textRun].fontSize;
  if (!(height > 0 && size > 0 && Number.isFinite(height) && Number.isFinite(size))) return [0, 0, 0, 0];
  const c = (f[4]! - f[0]!) / height, d = (f[5]! - f[1]!) / height;
  const a = text[textRun].width > 0 ? (f[6]! - f[0]!) / text[textRun].width : d;
  const b = text[textRun].width > 0 ? (f[7]! - f[1]!) / text[textRun].width : -c;
  return [a * size, b * size, c * size, d * size];
}
/** Imported glyphs have no Text advance box. A separate one-em basis follows
 * affine maps and animation, including captured SVG transforms and forced
 * text widths, without contributing to glyph geometry or any layout bounds. */
export class ImportedLabel extends Group implements LabelInfo {
  text: string;
  fontSize: number;
  emRatio: number;
  private basis: Float32Array = new Float32Array();

  constructor(paths: VMobject[], shape: SnapshotShape, shaping?: TextShaping) {
    super(...paths);
    this.text = shape.text!;
    this.fontSize = shape.fontSize!;
    this.emRatio = this.fontSize / Math.max(0.001, this.height());
    const run = shape.textRun;
    let [a, b, c, d] = [this.fontSize, 0, 0, this.fontSize];
    if (run) {
      const advance = !run.natural && run.width != null ? new Text(run.text, {fontSize: run.size, shaping}).advance() : 0;
      const width = advance ? run.width! / advance : 1;
      // outlineText maps SVG's downward y axis into the scene's upward y axis.
      a = run.matrix[0]! * run.size * width / SVG_PX_PER_UNIT;
      b = -run.matrix[1]! * run.size * width / SVG_PX_PER_UNIT;
      c = -run.matrix[2]! * run.size / SVG_PX_PER_UNIT;
      d = run.matrix[3]! * run.size / SVG_PX_PER_UNIT;
    }
    this.basis = emFrame(this.center(), a, b, c, d);
  }
  override pointArrays(): Float32Array[] { return [this.basis]; }
  override boundingPointArrays(): Float32Array[] { return []; }
  override pointKind(): string { return 'imported-label-basis'; }
  protected override copyData(src: Mobject): void { this.basis = new Float32Array((src as ImportedLabel).basis); }
  /** @internal */
  override [matchingFrameFor](source: Mobject): Mobject {
    if (!(source instanceof Text)) return this;
    if (!(source[textRun].fontSize > 0 && Number.isFinite(source[textRun].fontSize))) return this;
    const p = this.basis, frame = source.copy(), run = source[textRun];
    const width = run.width / run.fontSize, height = (run.ascent + run.descent) / run.fontSize;
    frame[advanceBox] = emFrame(this.center(), (p[6]! - p[0]!) * width, (p[7]! - p[1]!) * width,
      (p[4]! - p[0]!) * height, (p[5]! - p[1]!) * height);
    frame.invalidateBox();
    return frame;
  }
  /** @internal */
  override [interpolateData](a: Mobject, b: Mobject, alpha: number): void {
    super[interpolateData](a, b, alpha);
    if (a instanceof ImportedLabel && (b instanceof ImportedLabel || b instanceof Text)) {
      if (b instanceof Text) {
        // Text's advance frame is a different kind of point data. Only this
        // imported label opts into it; native Text interpolation stays intact.
        const target = emFrame(b.center(), ...nativeEmBasis(b));
        for (let i = 0; i < this.basis.length; i += 2) {
          const from: Vec = [a.basis[i]!, a.basis[i + 1]!], to: Vec = [target[i]!, target[i + 1]!];
          const point = alpha === 0 ? from : alpha === 1 ? to : [from[0] + (to[0] - from[0]) * alpha, from[1] + (to[1] - from[1]) * alpha];
          this.basis[i] = point[0]!; this.basis[i + 1] = point[1]!;
        }
      }
      if (alpha >= 1) {
        const label = labelOf(b)!;
        this.text = label.text; this.fontSize = label.fontSize; this.emRatio = label.emRatio;
      }
    }
  }
  readingSize(): number {
    if (!this.basis.length) return 0;
    const p = this.basis;
    const x = p[6]! - p[0]!, y = p[7]! - p[1]!, z = p[4]! - p[0]!, w = p[5]! - p[1]!;
    return smallestScale(x, y, z, w);
  }
}

/** Conservative font em in world units, for native and imported labels; undefined for other artwork. */
export function readingLabelSize(m: Mobject): number | undefined {
  if (m instanceof ImportedLabel) return m.readingSize();
  if (m instanceof Text) return smallestScale(...nativeEmBasis(m));
  const label = labelOf(m);
  return label ? m.height() * label.emRatio : undefined;
}
