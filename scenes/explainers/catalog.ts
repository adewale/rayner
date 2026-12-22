import { HOME } from '../../app/embed-share.ts';

/**
 * The collection, in gallery order. `topic` explainers are about subjects a
 * reader might search for; `toolchain` explainers show how these explanations
 * are made (the engine, the diagrams, the text outlines). `step` chooses
 * the default scenario's poster step; gallery links open at step one instead.
 */
/** What one build publishes, in the words of PRODUCT.description's last sentence. */
const PUBLISHES = 'one interactive HTML page, with no runtime network requests';

export const PRODUCT = {
  /** The project's home, where every page's footer mark links (app/embed-share.ts). */
  home: HOME,
  /**
   * The one summary and audience: README.md's opening paragraph is `${summary} ${audience}`, and the gallery's.
   * package.json's description is the summary, word for word (test/front-doors.test.ts), and so is GitHub's About text.
   */
  summary: 'Rayner makes step-by-step explanations of how a system works, drawn from a model you can test, and shows readers what it was checked against.',
  audience: 'Readers step through the story, change a setting to see what differs, or read the whole thing as an essay.',
  description: `You write the model and the story in TypeScript. Rayner draws each step from the model’s state and animates the change between steps. It records the values on screen, so a test can compare them with the real system or a recording of it. The result is ${PUBLISHES}.`,
  /** What a build publishes, as the description says it: catalog.json's `facts.publishes`. */
  publishes: PUBLISHES[0]!.toUpperCase() + PUBLISHES.slice(1) + '.',
  requirements: 'Node 24 or later on Ubuntu or macOS. Chromium only for rayner review and for capturing diagrams with natural lettering.',
  tutorial: 'https://github.com/adewale/rayner/blob/main/docs/TUTORIAL.md',
  reference: 'https://github.com/adewale/rayner/blob/main/docs/REFERENCE.md',
  skill: 'https://github.com/adewale/rayner/blob/main/skills/rayner-explainers/SKILL.md',
  /**
   * How to install the version this checkout describes, for the gallery and catalog.json (a host's
   * project page reads it there). It names package.json's version, so a release revisits it
   * (test/explain-gallery.test.ts); say only what npm actually has (`npm view rayner versions`).
   */
  install: 'Rayner 0.2.0, which these guides describe, is not on npm yet: npm has rayner 0.1.0, an earlier release. Build the package from the repository, as the quick start shows.',
  installGuide: 'https://github.com/adewale/rayner#quick-start',
  /**
   * What each evidence label on a gallery card means, strongest first. A host's own gallery prints
   * these from catalog.json instead of describing the levels again.
   */
  evidence: [
    { grade: 'live', label: 'Run live', means: 'the tests run the real system and compare the model with it.' },
    { grade: 'recorded', label: 'Recorded', means: 'the tests compare the model with saved results from the real system.' },
    { grade: 'read', label: 'Read, not run', means: 'the model follows a specification or source code that the tests do not run.' },
    { grade: 'none', label: 'No outside check', means: 'the model is tested only against its own arithmetic and rules.' },
  ],
  entry: {
    id: 'bloom-filter',
    step: 'question',
    settings: { bits: '16' },
    label: 'See why a Bloom filter answers “maybe”',
  },
} as const;

/**
 * Where an explainer is shown. `showcase`: the selected exemplars, leading the gallery;
 * mostly subjects, plus any toolchain lesson that stands on its own, each with a model run against
 * the real system or checked against a recording of it (its script's Grounding is `live` or
 * `recorded`; test/explain-gallery.test.ts). Selection is editorial; it is not evidence of learning or benchmark superiority.
 * `gallery`: listed behind "More". The catalog contains only published lessons.
 */
export type Tier = 'showcase' | 'gallery';

export const EXPLAINERS: readonly { id: string; step: string; group: 'topic' | 'toolchain'; tier: Tier }[] = [
  { id: 'python-dict', step: 'marker', group: 'topic', tier: 'showcase' },
  { id: 'bloom-filter', step: 'false-positive', group: 'topic', tier: 'showcase' },
  { id: 'git-branches', step: 'merge', group: 'topic', tier: 'showcase' },
  { id: 'pg-page', step: 'swap', group: 'topic', tier: 'showcase' },
  { id: 'send-sync', step: 'arc-cell', group: 'topic', tier: 'showcase' },
  { id: 'ext4-space', step: 'reserve', group: 'topic', tier: 'showcase' },
  { id: 'token-bucket', step: 'later', group: 'topic', tier: 'showcase' },
  { id: 'float-sum', step: 'round', group: 'topic', tier: 'showcase' },
  { id: 'unified-diff', step: 'search', group: 'topic', tier: 'showcase' },
  { id: 'latest-search', step: 'reader-guard', group: 'topic', tier: 'showcase' },
  { id: 'monty-hall', step: 'worlds', group: 'topic', tier: 'gallery' },
  { id: 'reservoir-sampling', step: 'third', group: 'topic', tier: 'gallery' },
  { id: 'birthday-paradox', step: 'chance', group: 'topic', tier: 'gallery' },
  { id: 'galton-board', step: 'pile', group: 'topic', tier: 'gallery' },
  { id: 'melody-rhythm', step: 'bar', group: 'topic', tier: 'gallery' },
  { id: 'seasons', step: 'latitude', group: 'topic', tier: 'gallery' },
  { id: 'bus-bunching', step: 'boarding', group: 'topic', tier: 'gallery' },
  { id: 'simpsons-paradox', step: 'pooled', group: 'topic', tier: 'gallery' },
  { id: 'foucault-pendulum', step: 'drift', group: 'topic', tier: 'gallery' },
  { id: 'henge', step: 'crossings', group: 'topic', tier: 'showcase' },
  { id: 'analemma', step: 'year', group: 'topic', tier: 'gallery' },
  { id: 'great-circle', step: 'turn', group: 'topic', tier: 'gallery' },
  { id: 'oauth-pkce', step: 'attack', group: 'topic', tier: 'gallery' },
  { id: 'poppy', step: 'both', group: 'topic', tier: 'gallery' },
  { id: 'poppy-discovery', step: 'handshake', group: 'topic', tier: 'gallery' },
  { id: 'poppy-sessions', step: 'send', group: 'topic', tier: 'gallery' },
  { id: 'poppy-sign-in', step: 'key', group: 'topic', tier: 'gallery' },
  { id: 'poppy-browser', step: 'submit', group: 'topic', tier: 'gallery' },
  { id: 'poppy-refusals', step: 'slip', group: 'topic', tier: 'gallery' },
  { id: 'poppy-conversations', step: 'direct', group: 'topic', tier: 'gallery' },
  { id: 'poppy-coverage', step: 'sort', group: 'topic', tier: 'gallery' },
  { id: 'exgit', step: 'change', group: 'topic', tier: 'gallery' },
  { id: 'state-machine', step: 'answer', group: 'topic', tier: 'gallery' },
  { id: 'statecharts', step: 'frother', group: 'topic', tier: 'showcase' },
  { id: 'ring-buffer', step: 'result', group: 'topic', tier: 'gallery' },
  { id: 'cache-policies', step: 'try', group: 'topic', tier: 'gallery' },
  { id: '2password', step: 'reader-boundary', group: 'topic', tier: 'gallery' },
  { id: 'cert-renewal', step: 'year', group: 'topic', tier: 'gallery' },
  { id: 'quotient-familial', step: 'multiplie', group: 'topic', tier: 'gallery' },
  { id: 'gtfs', step: 'day', group: 'topic', tier: 'gallery' },
  { id: 'traffic-policy', step: 'shares', group: 'topic', tier: 'gallery' },
  { id: 'isdigit', step: 'outcome', group: 'topic', tier: 'showcase' },
  { id: 'string-length', step: 'characters', group: 'topic', tier: 'gallery' },
  { id: 'periodic-groups', step: 'stack', group: 'topic', tier: 'showcase' },
  { id: 'ical-recurrence', step: 'copy', group: 'topic', tier: 'gallery' },
  { id: 'tailwind-gamut', step: 'reader-display', group: 'topic', tier: 'gallery' },
  { id: 'lantern', step: 'seek', group: 'toolchain', tier: 'showcase' },
  { id: 'agentic-mermaid', step: 'meaning', group: 'toolchain', tier: 'gallery' },
  { id: 'glyph', step: 'measure', group: 'toolchain', tier: 'gallery' },
  { id: 'font-metrics', step: 'diagram', group: 'toolchain', tier: 'gallery' },
  { id: 'pen-and-pencil', step: 'plate', group: 'toolchain', tier: 'gallery' },
];

/** The showcase tier, in gallery order. */
export const SHOWCASE: readonly string[] = EXPLAINERS.filter((e) => e.tier === 'showcase').map((e) => e.id);
