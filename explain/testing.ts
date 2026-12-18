// rayner/testing: author tooling. What an author's tests, scripts and tools use to run, trace,
// describe and check a scene. The collection limits non-test imports to artwork and the fixture harness
// (test/scene-imports.test.ts). The scene vocabulary is rayner, rayner/model, rayner/explain, rayner/drawing,
// rayner/geo and rayner/extras; rayner itself draws a frame outside the page (renderFrame, toSvgString).

export * from '../src/testing.ts';
// Low-level harness for exercising a fixture or inspecting a running narrative.
export { stage, studio, measure } from './stage.ts';
export type { View } from './view.ts';
export type { Action } from './action.ts';
export type { Stage, EngineFixture } from './stage.ts';
export { exploreModel } from './machine.ts';
export { describeExplainer } from './describe.ts';
export type { ExplainerDescription, ScenarioDescription, StepDescription } from './describe.ts';
export { settingsOf, withSettings } from './settings.ts';
export { withIntent } from './intent.ts';
export { loadProject, loadSnapshots } from './project.ts';
export type { LoadedProject, LoadedScenario } from './project.ts';
export { pictureWordsAt } from './trace.ts';
export type { PictureWords } from './trace.ts';
export { diagramFindings } from './diagram-snapshot.ts';
export { assertStepState, assertSteps, assertViewFollowsState, diagramOf } from './test-helpers.ts';
export type { StepPath } from './test-helpers.ts';

export type { SnapshotStore, DiagramResolver } from './diagram-snapshot.ts';
