import { palette as theme } from './palettes.ts';
import type { Palette } from '../src/color.ts';
import type { TextShaping } from '../src/text-context.ts';
import type { LayoutDirection } from './layout-direction.ts';
import { checkPalette, lookOf } from './look.ts';
import type { Look } from './look.ts';
import type { Group } from '../src/mobject.ts';
import type { DiagramPicture } from './diagrams.ts';

/** Everything a picture needs from its stage, captured at the time it is drawn. */
export interface DrawContext {
  readonly palette: Readonly<Palette>;
  readonly look: Look;
  readonly direction: LayoutDirection;
  readonly lang: string;
  /** null selects the embedded faces even when another scene supplies ambient lettering. */
  readonly shaping: Readonly<Omit<TextShaping, 'prepare'>> | null;
  /**
   * A diagram the explanation declared (`explain({ diagrams: { name: source } })`), drawn whole for
   * this picture: `marks` colours the named parts, `notes` writes beside them and `dim` fades the
   * rest, as `d.picture` takes them. `marks` may be a list of part ids, each marked in the look's
   * emphasis. The picture carries the diagram's keys and describes itself, marks included.
   */
  diagram(name: string, picture?: DeclaredPicture): Group;
}
/** What `drawing.diagram` draws on a declared diagram: a `DiagramPicture`, or its marks as a list of part ids. */
export type DeclaredPicture = Omit<DiagramPicture, 'marks'> & { marks?: DiagramPicture['marks'] | readonly string[] };

/** A picture drawn on its own has no explanation to declare diagrams. */
const undeclared: DrawContext['diagram'] = (name) => {
  throw new RangeError(`drawing.diagram(): no diagram named ${JSON.stringify(name)} is declared here. Name its Mermaid source in explain({ diagrams: { ${JSON.stringify(name)}: source } }) and draw it from that explanation's steps`);
};
/** Build the same detached drawing input a stage supplies, for a picture drawn on its own. */
export function drawContext({ palette, direction = 'ltr', lang = 'en', shaping, diagram = undeclared }: {
  palette: Palette; direction?: LayoutDirection; lang?: string; shaping?: TextShaping | null;
  /** The stage's own: how it draws the diagrams its explanation declared. */
  diagram?: DrawContext['diagram'];
} = { palette: theme('nord') }): DrawContext {
  checkPalette('drawContext()', palette);
  if (direction !== 'ltr' && direction !== 'rtl') throw new RangeError('drawContext(): direction must be ltr or rtl');
  if (typeof lang !== 'string' || !lang.trim()) throw new TypeError('drawContext(): lang must be a nonempty language tag');
  const { paper, ink, accent, muted } = palette;
  const colors = Object.freeze({ paper, ink, accent, muted });
  const service = shaping ? Object.freeze({
    shape: shaping.shape.bind(shaping),
    ...(shaping.realBold && { realBold: shaping.realBold.bind(shaping) }),
    ...(shaping.spanBox && { spanBox: shaping.spanBox.bind(shaping) }),
    ...(shaping.clusterKey && { clusterKey: shaping.clusterKey.bind(shaping) }),
  }) : null;
  return Object.freeze({ palette: colors, look: lookOf(colors), direction, lang, shaping: service, diagram });
}
