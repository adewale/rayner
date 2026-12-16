import { Scene, Text, Rectangle } from '../../../src/index.ts';
import { stage } from '../../../explain/index.ts';
import { settingsOf } from '../../../explain/testing.ts';
export default class References extends Scene {
  static meta = { id: 'references', title: 'Reference navigation' };
  static settings = [
    {
      id: 'case',
      label: 'Case',
      default: 'one',
      options: [
        { value: 'one', label: 'One' },
        { value: 'two', label: 'Two' },
        { value: 'all', label: 'All notes' },
      ],
    },
  ];
  override async construct() {
    const s = stage(this);
    // The second scenario adds a note of its own, so a scenario change can alter the source
    // steps while the teaching steps stay fixed.
    const steps: (readonly [string, boolean])[] = [
      ['alpha', false],
      ['note', true],
      ['omega', false],
      ['source', true],
    ];
    if (settingsOf(this).case === 'two') steps.push(['appendix', true]);
    for (const [id, detail] of steps) {
      await this.step(id, {
        title: id,
        caption: `${id} in ${settingsOf(this).case}`,
        kind: settingsOf(this).case === 'all' || detail ? 'detail' : 'main',
      });
      await s.clear();
      if (detail) await s.present({ add: new Rectangle({ width: 4, height: 2, fill: '#ff0044', stroke: 'none' }) });
      await s.present({ add: new Text(id, { fontSize: 1, color: s.look.ink }) });
    }
  }
}
