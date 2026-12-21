// Capture through Agentic Mermaid's public resolved-scene API: the paths and text the style's
// backend actually painted, already in root user space with resolved paint, so capture needs no
// browser and no hook into the backend. Natural lettering still needs the host text-measurement
// profile, which this API does not accept yet, so those diagrams keep the backend capture.
import { getStyle, renderMermaidSVG, renderResolvedScene } from 'agentic-mermaid';
import type { ResolvedPaint, ResolvedPrimitive, ResolvedScene, SceneNode } from 'agentic-mermaid';
import type { DiagramSpec } from '../../explain/drawing.ts';
import type { SnapshotShape } from '../../explain/internal.ts';
import type { Palette, Style } from '../../src/index.ts';
import { lowerShapes } from './read-svg.ts';
import type { RawShape } from './read-svg.ts';

export interface Resolved {
  family: string;
  width: number;
  height: number;
  parts: { node: SceneNode }[];
  /** Lowered shapes by part index; -1 holds the frame. */
  shapes: Map<number, SnapshotShape[]>;
  palette: Palette;
}

/** The style the stage reads: paint in Lantern's units, where 100 SVG user units are one scene unit. */
function styleOf(paint: ResolvedPaint, scale: number): Style {
  return {
    fill: paint.fill,
    stroke: paint.stroke,
    strokeWidth: (paint.strokeWidth * scale) / 100,
    fillOpacity: paint.fillOpacity,
    strokeOpacity: paint.strokeOpacity,
    opacity: paint.opacity,
    lineCap: paint.lineCap as 'butt',
    lineJoin: paint.lineJoin as 'round',
    fillRule: paint.fillRule,
    miterLimit: paint.miterLimit,
    paintOrder: paint.paintOrder,
    ...(paint.dashArray
      ? {
          dashArray: paint.dashArray.map((v) => (v * scale) / 100).join(' '),
          dashOffset: ((paint.dashOffset ?? 0) * scale) / 100,
        }
      : {}),
  };
}

function rawOf(p: ResolvedPrimitive, owner: number): RawShape {
  const [a, b, c, d] = p.matrix;
  const style = styleOf(p.paint, Math.sqrt(Math.abs(a * d - b * c)));
  if (p.kind === 'path') return { owner, d: p.d, matrix: [...p.matrix], style };
  if (p.letterSpacing) throw new Error(`Unsupported letter spacing on ${JSON.stringify(p.text)}`);
  return {
    owner,
    matrix: [...p.matrix],
    style,
    text: p.text,
    x: p.x,
    y: p.y,
    size: p.fontSize,
    anchor: p.anchor,
    ...(p.baseline && p.baseline !== 'auto' ? { baseline: p.baseline } : {}),
    ...(p.textLength != null ? { width: p.textLength } : {}),
  };
}

export function resolveDiagram(spec: DiagramSpec): Resolved {
  if (spec.lettering === 'natural') throw new Error('resolveDiagram(): natural lettering needs the host measurement profile');
  const options = spec.style && spec.style !== 'default' ? { style: spec.style } : {};
  const scene: ResolvedScene = renderResolvedScene(spec.source, options);
  // The documented contract; checked so a release that breaks it fails here, not in a picture.
  if (scene.svg !== renderMermaidSVG(spec.source, options)) throw new Error('Resolved scene does not match Agentic Mermaid output');
  const raw: RawShape[] = [...scene.frame.map((p) => rawOf(p, -1))];
  scene.parts.forEach((part, i) => raw.push(...part.primitives.map((p) => rawOf(p, i))));
  const colors = spec.style && spec.style !== 'default' ? getStyle(spec.style)?.colors : undefined;
  return {
    family: scene.family,
    width: scene.width,
    height: scene.height,
    parts: scene.parts.map(({ node }) => ({ node })),
    shapes: lowerShapes(raw),
    palette: {
      paper: colors?.bg ?? scene.colors.bg,
      ink: colors?.fg ?? scene.colors.fg,
      accent: colors?.accent ?? scene.colors.accent ?? scene.colors.fg,
      muted: colors?.muted ?? scene.colors.fg,
    },
  };
}
