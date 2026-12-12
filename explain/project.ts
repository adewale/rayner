// An explainer loaded from its folder for an author's tests (rayner/testing): its pinned diagram
// snapshots, and every scenario run against them, as the rayner command runs it but without
// capturing, cutting lettering or checking. The snapshot folder's format is read here once, and
// the command's tools (tools/lib/explain-project.ts) read it through readSnapshotStore too.
import type { SnapshotStore } from './diagram-snapshot.ts';
import type { EndedStep, Scene, SceneClass, SceneState } from '../src/scene.ts';
import { bindLettering, letteringOf, pinnedFor, usesOutlineLettering } from '../src/lettering-outlines.ts';
import type { StoredLetteringSnapshot } from '../src/lettering-outlines.ts';
import { withLettering } from '../src/lettering.ts';
import type { LetteringFaces } from '../src/lettering.ts';
import { traceRun } from '../src/trace.ts';
import type { Trace, TraceOf } from '../src/trace.ts';
import { adoptIntent, declaredMetaOf, parseIntent } from './intent.ts';
import { bindSnapshots, captureProjectSettings, checkExplainerMeta, identifierRule, isIdentifier, resolveSettings, scenariosOf, withSettings } from './settings.ts';
import type { ExplainerClass, ExplainerMeta, Settings } from './settings.ts';

/** The author's instance and static members. The loaded script can supply metadata the class narrowed or omitted. */
type LoadedClass<C extends SceneClass> = (new (...args: ConstructorParameters<C>) => InstanceType<C>)
  & Omit<C, 'meta'> & Pick<ExplainerClass, 'meta' | 'settings'>;

/**
 * One scenario of a loaded explainer: its setting values, the scene bound to them and its
 * snapshots, and its trace, whose states are typed `S` and `Sh` as Trace's are.
 */
export interface LoadedScenario<S extends object = SceneState, Sh extends object = SceneState, C extends SceneClass = ExplainerClass> {
  values: Settings;
  Scene: LoadedClass<C>;
  trace: Trace<S, Sh>;
}
/** An explainer as `loadProject` loads it, its traces typed `S` and `Sh` as Trace's are. */
export interface LoadedProject<S extends object = SceneState, Sh extends object = SceneState, C extends SceneClass = ExplainerClass> {
  /** A subclass with this load's metadata and settings declarations. */
  Scene: LoadedClass<C>;
  /** The pinned diagram snapshots from `scene.snapshots/` (empty for a scene with no diagrams). */
  snapshots: SnapshotStore;
  /** Every scenario of the scene's settings, in `scenariosOf` order. */
  scenarios: LoadedScenario<S, Sh, C>[];
  /** The scenario these values choose, every other setting at its default, as a page link chooses one. */
  scenario(values?: Settings): LoadedScenario<S, Sh, C>;
}
/** The project loadProject loads for scene class `C`, typed from its initialized model and presentation. */
type ProjectOf<C extends SceneClass> = 0 extends 1 & C ? LoadedProject
  : TraceOf<C> extends Trace<infer S, infer Sh> ? LoadedProject<S, Sh, C> : never;

/** Freeze a load's private copy, including nested options, source lists and reader questions. */
function freezeDeclarations<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) freezeDeclarations(item);
  }
  return value;
}

/**
 * The pinned diagram snapshots of the scene at `where`: a scene file, or a folder holding
 * `scene.ts`. They are read from the `scene.snapshots/` folder beside the scene, which the rayner
 * command writes; a scene with no such folder has none. Runs under Node.
 */
export async function loadSnapshots(where: string): Promise<SnapshotStore> {
  const read = nodeReader();
  return readSnapshotStore((name) => read(`${baseOf(where)}.snapshots/${name}`));
}

type RestObserver<S extends Scene = Scene> = (scene: S, step: EndedStep, values: Settings) => unknown;

/**
 * Load the explainer at `where` (a scene file, or a folder holding `scene.ts`) for a test, given
 * its scene class: refuse a `meta` key ExplainerMeta does not name, as collection does, adopt the
 * intent of the `script.md` beside it, give it its folder's name as
 * `meta.id` when it declares none, read its pinned snapshots, and
 * trace every scenario against them, as `rayner check` and `rayner describe` run it. A scene
 * with `meta.lettering` draws from the `scene.lettering.json` beside it, as its page does. A
 * diagram with no pinned snapshot fails, and so does lettering with none: run `rayner snapshots`
 * first. It captures nothing, cuts no lettering and runs none of the checks. Runs under Node.
 * Optional `atRest` inspects each step's live picture during that trace. It is awaited with
 * lettering in use. Don't mutate or retain the scene or await another lettered run here.
 *
 *     import Explainer from './scene.ts';
 *     const project = await loadProject(Explainer, import.meta.dirname);
 *     for (const { values, trace } of project.scenarios) check(trace, values);
 */
export async function loadProject<C extends SceneClass>(
  Explainer: C, where: string, { atRest }: { atRest?: RestObserver<InstanceType<C>> } = {},
): Promise<ProjectOf<C>> {
  const Source: ExplainerClass = Explainer;
  const read = nodeReader(), file = sceneFile(where);
  const declaredMeta = declaredMetaOf(Source) as ExplainerMeta | undefined;
  checkProjectMeta(declaredMeta, `loadProject(): ${file}`);
  // A scene module can be shared by projects or reloaded after its script changes. Capture this
  // load's declarations before reading the files. All scenario subclasses inherit from here.
  class ProjectScene extends Source {
    static override meta = structuredClone(declaredMeta);
    static override settings = freezeDeclarations(structuredClone(Source.settings));
  }
  captureProjectSettings(ProjectScene, Source);
  adoptScript(ProjectScene, file, await read(scriptOf(file)));
  freezeDeclarations(ProjectScene.meta);
  const snapshots = await readSnapshotStore((name) => read(`${baseOf(file)}.snapshots/${name}`));
  const { Lettered, faces } = await pinnedLettering(ProjectScene, file, read);
  // Subset lettering is the fonts' (useLettering), as on the page, for the scenarios' runs only, and
  // a scene with none traces with the embedded faces alone. Either way the runs take their turn
  // (withLettering): another loadProject or lettered run overlapping this one waits, so each traces
  // with its own faces.
  // The project, lettering and setting bindings all subclass the supplied constructor.
  const runs = await withLettering(faces ?? null, () =>
    traceScenarios(Lettered, snapshots, 'loadProject()', atRest as RestObserver | undefined));
  const scenarios = runs.map(({ values, Scene, trace }) => ({ values, Scene, trace }));
  const project: LoadedProject = {
    Scene: Lettered,
    snapshots,
    scenarios,
    scenario(values = {}) {
      const want = resolveSettings(ProjectScene, values);
      const found = scenarios.find((v) => Object.keys(want).every((key) => v.values[key] === want[key]));
      if (!found) throw new RangeError(`project.scenario(): no scenario has ${JSON.stringify(want)}`);
      return found;
    },
  };
  // Each trace holds the states the scene class declares, which stateJson() validated as JSON.
  return project as ProjectOf<C>;
}

/** The script beside a scene file, which holds its intent. */
export const scriptOf = (file: string) => file.replace(/[^/\\]*$/, '') + 'script.md';

/**
 * What loadProject and the rayner command do to a scene class before it runs, given its file and the
 * text of the script beside it (null for none): refuse a `meta` key ExplainerMeta does not name, adopt
 * the script's intent afresh (so a header removed since an earlier run takes its keys with it), and
 * give the scene its file's id (sceneIdOf) when it declares none. Returns what it adopted. `api` is
 * the prefix of what it throws: `loadProject(): <file>`, or the scene's file for the command.
 */
export function adoptExplainer(Scene: ExplainerClass, file: string, script: string | null, api: string): ReturnType<typeof adoptIntent> {
  checkProjectMeta(Scene.meta, api);
  return adoptScript(Scene, file, script);
}

function checkProjectMeta(meta: unknown, api: string): void {
  try { checkExplainerMeta(meta); } catch (e) {
    throw e instanceof RangeError ? new RangeError(`${api}: ${e.message}`) : new TypeError(`${api}: ${(e as Error).message}`);
  }
}

function adoptScript(Scene: ExplainerClass, file: string, script: string | null): ReturnType<typeof adoptIntent> {
  const intent = adoptIntent(Scene as { meta?: Record<string, unknown> }, script === null ? null : parseIntent(script, scriptOf(file)), scriptOf(file));
  if (Scene.meta?.id === undefined) Scene.meta = { ...Scene.meta, id: sceneIdOf(file) };
  return intent;
}

/**
 * Every scenario of `Explainer`, in `scenariosOf` order, bound to its values and `snapshots` and
 * traced, its steps held to checkScenarioSteps (`api` prefixes what that throws); with the scene each
 * run left, which the command reads its colours and live steps from. loadProject and the rayner
 * command both collect a project's scenarios by it.
 */
export async function traceScenarios(Explainer: ExplainerClass, snapshots: SnapshotStore, api: string, atRest?: RestObserver): Promise<(LoadedScenario & { scene: Scene })[]> {
  const out: (LoadedScenario & { scene: Scene })[] = [];
  for (const values of scenariosOf(Explainer)) {
    const Bound = withSettings(bindSnapshots(Explainer, snapshots), values);
    const { trace, scene } = await traceRun(Bound, {}, atRest && ((scene, step) => atRest(scene, step, values)));
    checkScenarioSteps(trace, values, api);
    out.push({ values, Scene: Bound, trace, scene });
  }
  return out;
}

/**
 * What every scenario's steps must be, which loadProject and the rayner command both hold: at least
 * one, each named, the names unique ignoring case (a share page is a file named by its step, and
 * Push and push are one file on macOS and Windows), and each drawing a frame of its own. A step
 * that draws none rests on the step before's last frame, the same frame a link and the checks
 * would show for it, so it would show the step before's picture. `api` is the call that collected
 * the steps, and the prefix of what it throws: `loadProject()`, or the scene's file for the command.
 */
export function checkScenarioSteps(trace: Pick<Trace, 'steps'>, values: Readonly<Record<string, string>>, api: string): void {
  const names = trace.steps.map((s) => s.step);
  if (!names.length || names.some((name) => !name.trim()))
    throw new Error(`${api}: the scenario ${JSON.stringify(values)} has no step, or a step with an empty name; every scenario needs named steps`);
  const folded = names.map((name) => name.toLowerCase()), twice = names.find((_, i) => folded.indexOf(folded[i]!) !== i);
  if (twice !== undefined)
    throw new Error(`${api}: two steps of the scenario ${JSON.stringify(values)} share the name ${JSON.stringify(twice)}, ignoring case; name each step once, so each has its own link and share page`);
  const still = trace.steps.find((s) => s.frame1 === s.frame0);
  if (still)
    throw new Error(`${api}: step ${JSON.stringify(still.step)} of the scenario ${JSON.stringify(values)} draws no frame of its own, so it shows the step before's picture; play or wait in it, or give it a caption to hold`);
}

/**
 * A scene's id when its meta declares none: its folder's name for a file named scene.ts, else its
 * file's name without the extension. loadProject and the rayner command both name a scene by it,
 * and refuse a name that is not a page id, as they refuse such a `meta.id`.
 */
export function sceneIdOf(file: string): string {
  const parts = file.split(/[/\\]+/).filter(Boolean), name = parts.at(-1) ?? '';
  const id = name === 'scene.ts' ? parts.at(-2) ?? '' : name.replace(/\.[^.]+$/, '');
  if (!isIdentifier('id', id))
    throw new RangeError(`meta.id: the scene has none, and its ${name === 'scene.ts' ? 'folder' : 'file'} name ${JSON.stringify(id)} is not a page id; give it a meta.id, or rename it, since an id is ${identifierRule('id')}`);
  return id;
}

/**
 * The scene with the lettering pinned in the `scene.lettering.json` beside it, as its page draws
 * it: outline lettering (faces, styles, maths, or a script the subset faces lack) is bound to the
 * class from the snapshot, and subset lettering gives the faces to put in place. A scene that asks
 * for none is returned as it is. A missing or stale file throws: the rayner command writes it.
 */
async function pinnedLettering(Scene: ExplainerClass, file: string, read: (path: string) => Promise<string | null>): Promise<{ Lettered: ExplainerClass; faces?: LetteringFaces }> {
  const request = letteringOf(Scene);
  if (request === undefined) return { Lettered: Scene };
  const text = await read(`${baseOf(file)}.lettering.json`);
  if (text === null) throw new Error(`loadProject(): ${file} asks for lettering (meta.lettering) and has no scene.lettering.json beside it; run rayner snapshots ${file}`);
  const stale = () => new Error(`scene.lettering.json: it does not hold the lettering ${file} asks for; run rayner snapshots ${file}`);
  let pinned: { version?: unknown; request?: unknown; scripts?: unknown; faces?: Record<string, { woff2?: unknown }> };
  try { pinned = JSON.parse(text); } catch { throw stale(); }
  if (usesOutlineLettering(Scene)) {
    // The snapshot the page binds: a run it lacks throws when the scene draws it.
    if (!pinnedFor(pinned, request, true)) throw stale();
    return { Lettered: bindLettering(Scene, pinned as StoredLetteringSnapshot) };
  }
  if (!pinnedFor(pinned, request, false)) throw stale();
  const face = (family: 'sans' | 'mono') => {
    const woff2 = pinned.faces?.[family]?.woff2;
    return typeof woff2 === 'string' ? { [family]: woff2 } : {};
  };
  return { Lettered: Scene, faces: { ...face('sans'), ...face('mono') } };
}

/**
 * The snapshot store in a `scene.snapshots/` folder, given a reader of the folder's files by name
 * (null for a missing file). `index.json` maps each diagram key to its own file, named by a short
 * hash of the key; an entry naming any other file is skipped, so the index cannot point outside
 * the folder. A file that is not JSON throws.
 */
export async function readSnapshotStore(read: (name: string) => Promise<string | null>): Promise<SnapshotStore> {
  const json = async (name: string): Promise<unknown> => {
    const text = await read(name);
    return text === null ? null : JSON.parse(text);
  };
  const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const index = await json('index.json');
  const store: SnapshotStore = {};
  if (!isObject(index) || index.version !== 2) return store;
  for (const [key, name] of Object.entries(isObject(index.diagrams) ? index.diagrams : {})) {
    if (name !== (await sha256(key)).slice(0, 16) + '.json') continue;
    const snapshot = await json(name);
    // Own data properties, so a key such as `__proto__` is a key like any other.
    if (snapshot) Object.defineProperty(store, key, { value: snapshot, enumerable: true, writable: true, configurable: true });
  }
  return store;
}

const sceneFile = (where: string) => (/\.[cm]?[jt]sx?$/.test(where) ? where : where.replace(/[/\\]+$/, '') + '/scene.ts');
const baseOf = (where: string) => sceneFile(where).replace(/\.[^./\\]+$/, '');

async function sha256(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A reader of text files that answers null for a missing one, from Node's file system. */
function nodeReader(): (path: string) => Promise<string | null> {
  type Fs = { readFile(path: string, encoding: 'utf8'): Promise<string> };
  const node = (globalThis as { process?: { getBuiltinModule?(id: string): unknown } }).process;
  const fs = node?.getBuiltinModule?.('node:fs/promises') as Fs | undefined;
  if (!fs) throw new Error('loadProject(): it reads files from disk, as loadSnapshots() does; run it under Node');
  return (path) =>
    fs.readFile(path, 'utf8').catch((error: { code?: string }) => {
      if (error?.code === 'ENOENT') return null;
      throw error;
    });
}
