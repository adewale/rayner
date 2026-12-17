// Collection-only artwork. Each renderer follows the recorded narrative.
// Only the six retired fixtures and engine regression tests use production().
import { Scene, type SceneClass, type SceneInputs } from '../../../src/index.ts';
import type { ExplainerMeta, LayoutDirection, Setting, Settings, StageOptions } from '../../../explain/index.ts';
import { settingsOf, stage, type EngineFixture } from '../../../explain/collection.ts';

export { illustrate, measure } from '../../../explain/collection.ts';
export type { View } from '../../../explain/collection.ts';

export function production<const D extends readonly Setting[] = [], S extends object = object, Sh extends object = object, Y = unknown>(
  spec: Omit<StageOptions, 'direction'> & {
    direction?: LayoutDirection | ((settings: Settings<D>) => LayoutDirection);
    settings?: D;
    meta?: ExplainerMeta;
    model?: (settings: Settings<D>) => S;
    shown?: Sh;
    construct: EngineFixture<S, Sh, D, Y>;
  },
): SceneClass<SceneInputs<S, Sh>> & Pick<typeof Scene, 'captionWpm'> & { settings: D; meta: ExplainerMeta & Record<string, unknown> } {
  return class Fixture extends Scene {
    static settings = (spec.settings ?? []) as D;
    static meta = { ...spec.meta };
    override state = structuredClone(spec.model?.(settingsOf(this, Fixture)) ?? {}) as S;
    override shown = structuredClone(spec.shown ?? {}) as Sh;
    override async construct() {
      const settings = settingsOf(this, Fixture);
      const direction = typeof spec.direction === 'function' ? spec.direction(settings) : spec.direction;
      const story = stage<S, Sh>(this, { ...spec, direction });
      const script = await spec.construct.call(this, story, settings);
      if (!script) return;
      if (typeof script === 'function') return script();
      for await (const cue of script) {
        if (typeof cue === 'function') await cue();
        else if (cue.id !== undefined) await story.present<Y>(cue);
        else await story.action(cue);
      }
    }
  };
}
