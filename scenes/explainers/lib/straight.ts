import { VMobject, type Scene } from '../../../src/index.ts';
import { seenPictures, type Vec3, type Viewpoint } from '../../../explain/geo.ts';

/** Give the geometric reason a selected stroke must be straight in this view. */
export function checkStraight(scene: Scene, reason: (key: string, view: Viewpoint, from: Vec3, to: Vec3) => string | undefined) {
  let checked: true | undefined;
  for (const g of seenPictures(scene)) {
    for (const piece of g.children) {
      if (!(piece instanceof VMobject) || !piece.key || !piece.seen) continue;
      const { lines } = piece.seen;
      if (lines.reduce((count, line) => count + line.length, 0) < 3) continue;
      const why = reason(piece.key, g.seenPicture.viewpoint, lines[0]![0]!, lines.at(-1)!.at(-1)!);
      if (!why) continue;
      const first = piece.subpaths[0], last = piece.subpaths.at(-1);
      if (!first || !last) return `${piece.key} is missing its stroke`;
      const x = first[0]!, y = first[1]!, dx = last.at(-2)! - x, dy = last.at(-1)! - y;
      const length = Math.hypot(dx, dy);
      if (!(length >= 1e-6)) return `${piece.key} has collapsed or invalid endpoints`;
      // Include cubic handles. Even a stroke whose anchors line up can bow between them.
      for (const path of piece.subpaths) {
        for (let i = 0; i < path.length; i += 2) {
          const off = Math.abs(dx * (path[i + 1]! - y) - dy * (path[i]! - x)) / length;
          if (!(off <= 1e-3)) return `${piece.key} ${why} but drawn ${off.toFixed(3)} off a straight line`;
        }
      }
      checked = true;
    }
  }
  return checked;
}
