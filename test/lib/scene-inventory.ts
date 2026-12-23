import { EXPLAINERS } from '../../scenes/explainers/catalog.ts';

// Keep the original paths for source oracles, recorded diagrams and benchmark comparisons.
// Only tests and local diagnostics use this inventory. Builds select from EXPLAINERS alone.
export const TEST_FIXTURES: readonly string[] = [
  'fork', 'gnome-files', 'just-bash', 'layout-direction', 'mr-cache', 'wcag-map',
  // Retired from the collection in 0.2.0; kept for the tests that use them.
  'cache-policies', 'glyph', 'lantern', 'melody-rhythm', 'pen-and-pencil', 'poppy-coverage',
];

export const TEST_SCENES: readonly { id: string }[] = [
  ...EXPLAINERS,
  ...TEST_FIXTURES.map(id => ({ id })),
];
