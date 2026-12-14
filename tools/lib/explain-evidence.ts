// An explainer folder's own evidence, which `rayner check` holds the scene to before anything else:
// the model's test (model.test.ts), the reader questions' answers computed from the model (answers.ts) and the
// files the script's Checked against line names. See docs/REFERENCE.md, "Checks".
import { spawn } from 'node:child_process';
import { access, realpath, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { isPlaceholder, normalise, placeholdersIn, stepWords } from '../../explain/internal.ts';
import { COMPILED, ROOT } from './roots.ts';
import { entryPoints } from './entry-points.ts';

/** The model test beside the scene and what its run found: how many tests ran and passed, how many were skipped, and the names of those that failed. */
export interface ModelTestReport {
  file: string;
  tests: number;
  passed: number;
  /** Tests skipped or marked todo: they ran nothing, so they are not counted in `tests`. */
  skipped: number;
  failed: string[];
}

const exists = (file: string) => access(file).then(() => true, () => false);

/** The package's entry points, as the model test's imports name them, and the module each is. */
/**
 * A module hook for the model test's process: a `rayner` import that Node cannot resolve from the
 * explainer's folder (one outside a project that installs Rayner) is this Rayner, the one running
 * the check. Where Node can resolve it, it is left alone.
 */
function raynerResolution(): string {
  const built = COMPILED;
  const map = Object.fromEntries(
    [...entryPoints()].map(([name, path]) => [name, pathToFileURL(join(ROOT, built ? `dist/${path}.js` : `${path}.ts`)).href]),
  );
  const hook = `const map=${JSON.stringify(map)};export async function resolve(s,c,next){try{return await next(s,c)}catch(e){if(Object.hasOwn(map,s))return{url:map[s],shortCircuit:true};throw e}}`;
  const register = `import{register}from'node:module';register(${JSON.stringify('data:text/javascript,' + encodeURIComponent(hook))});`;
  return 'data:text/javascript,' + encodeURIComponent(register);
}

/**
 * Emit one JSON array only after the reporter finishes. A truncated stream must
 * never look like a shorter successful run. Suites are left out.
 */
const REPORTER =
  'data:text/javascript,' +
  encodeURIComponent(
    `export default async function*(events){const path=[],rows=[];for await(const {type,data:d} of events){` +
      `if(type==='test:start')path[d.nesting]=d.name;` +
      `if((type==='test:pass'||type==='test:fail')&&d.details?.type!=='suite'){` +
      `const e=d.details?.error,c=e?.cause instanceof Error?e.cause.message:e?.cause?.message??e?.message;` +
      `rows.push({name:[...path.slice(0,d.nesting),d.name].join(' > '),passed:type==='test:pass',skipped:d.skip!==undefined||d.todo!==undefined,comparison:e?.cause?.code==='ERR_ASSERTION'&&['strictEqual','deepStrictEqual'].includes(e.cause.operator),error:typeof c==='string'?c:undefined})}}yield JSON.stringify(rows)}`,
  );

/** Keep Node's own rendering of assertion values. The first three lines of a
 * comparison often stop at the opening bracket. Read each side in order so a
 * moved item is distinguishable from a replacement. Clip by Unicode code point. */
function failureSummary(error: string, comparison?: boolean): string {
  const lines = stripVTControlCharacters(error).split('\n').map(line => line.trim()).filter(Boolean);
  const divider = comparison ? lines.lastIndexOf('+ actual - expected') : -1;
  const hint = ' · run node --test model.test.ts in the scene folder for details';
  const clip = (text: string[], from = 0, width = 90) =>
    (from ? '…' : '') + text.slice(from, from + width).join('') + (text.length > from + width ? '…' : '');
  const body = lines.slice(divider + 1).filter(line => !/^\^+$/.test(line) && line !== '... Skipped lines');
  if (divider < 0 || !body.some(line => /^[+-] /.test(line))) {
    const short = Array.from(lines.slice(0, 3).join(' '));
    return clip(short, 0, 260) + (short.length > 260 || lines.length > 3 ? hint : '');
  }
  // An unchanged final item can retain the comma of its old position.
  const side = (omit: string) => body.filter(line => !line.startsWith(omit))
    .map(line => line.replace(/^[+-]\s+/, ''))
    .map((line, i, all) => (all[i + 1] === ']' || all[i + 1] === '}') ? line.replace(/,$/, '') : line)
    .join(' ');
  const label = Array.from(lines.slice(0, divider).join(' ').replace(/:$/, ''));
  const actual = side('- '), expected = side('+ ');
  if (actual === expected) return `${clip(label)} · Node shows no visible difference${hint}`;
  const a = Array.from(actual), b = Array.from(expected);
  let at = 0;
  while (at < a.length && a[at] === b[at]) at++;
  const long = Math.max(a.length, b.length) > 90;
  const start = long ? Math.max(0, at - 25) : 0;
  const more = long || label.length > 90 || lines.includes('... Skipped lines') || body.includes('...');
  return `${clip(label)} · actual ${clip(a, start)} · expected ${clip(b, start)}${more ? hint : ''}`;
}

/**
 * Run the `model.test.ts` beside `sceneFile` with `node --test` in a child process, and report it;
 * undefined when the folder has none. Only the model test: a folder's scene tests run the scene,
 * which check runs anyway, and are for the project's test suite.
 */
export async function runModelTest(sceneFile: string): Promise<ModelTestReport | undefined> {
  const file = join(dirname(sceneFile), 'model.test.ts');
  if (!(await exists(file))) return undefined;
  // A check run from inside a test run must not make the model test report to that run.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const { stdout, stderr, code } = await new Promise<{ stdout: string; stderr: string; code: number | null }>((done, fail) => {
    const child = spawn(process.execPath, ['--import', raynerResolution(), '--test', `--test-reporter=${REPORTER}`, file], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '',
      stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => (stdout += d));
    child.stderr.setEncoding('utf8').on('data', (d: string) => (stderr += d));
    child.on('error', fail);
    child.on('close', (code) => done({ stdout, stderr, code }));
  });
  type Result = { name: string; passed: boolean; skipped: boolean; comparison?: boolean; error?: string };
  let ended: Result[] = [];
  try {
    const rows = JSON.parse(stdout);
    if (Array.isArray(rows) && rows.every(r => typeof r?.name === 'string' && typeof r.passed === 'boolean' && typeof r.skipped === 'boolean'))
      ended = rows;
  } catch {
    // Missing or incomplete reporter output is not evidence of a passing test.
  }
  const results = ended.filter((r) => !r.skipped);
  const failed = results
    .filter((r) => !r.passed)
    .map((r) => {
      const said = r.error && failureSummary(r.error, r.comparison);
      return said ? `${r.name} (${said})` : r.name;
    });
  // A run that fails with no test failing (it could not start) says why on its stderr.
  if (code !== 0 && !failed.length) failed.push(`node --test exited with ${code}: ${stderr.trim().split('\n').slice(-3).join(' ')}`);
  if (code === 0 && !ended.length)
    failed.push('node --test reported no test results. Run node --test model.test.ts in the scene folder and check that the expected test names appear');
  const shown = relative(process.cwd(), file);
  return { file: shown.startsWith('..') ? file : shown, tests: results.length, passed: results.filter((r) => r.passed).length, skipped: ended.length - results.length, failed };
}

/** A step as the trace records it: its name, its words and what it shows. */
type TracedStep = { step: string; meta: Record<string, unknown>; derived?: unknown };
/** `a, b and c`. */
const listed = (items: readonly string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0] ?? '');

/**
 * What an explainer still holds of the placeholders `rayner init --blank` writes (text marked TODO:),
 * as a to-do list in the order to work through it: the script's intent header; its Checked against
 * and Grounding lines; the model's oracle test, while model.test.ts fails; then the picture, every
 * step whose words or picture still say TODO (`scene` names the scene's file). Empty when nothing is a placeholder, so a finished
 * explainer whose model test fails is reported as before, by the model test alone.
 */
export function placeholderTodo(script: string | null, model: ModelTestReport | undefined, steps: readonly TracedStep[], scene = 'scene.ts'): string[] {
  const { header, evidence } = placeholdersIn(script ?? '');
  const pictures = new Map<string, string[]>();
  for (const s of steps) {
    const words = stepWords(s);
    const parts: string[] = (['title', 'line', 'caption'] as const).filter((k) => isPlaceholder(words[k]));
    if (isPlaceholder(JSON.stringify(s.derived ?? null))) parts.push('picture');
    if (parts.length && !pictures.has(s.step)) pictures.set(s.step, parts);
  }
  if (!header.length && !evidence.length && !pictures.size) return [];
  const todo: string[] = [];
  if (header.length) todo.push(`script.md: fill in the intent header: write ${listed(header)} in place of each TODO`);
  if (evidence.length)
    todo.push(`script.md: write ${listed(evidence)}: the real system model.test.ts compares the model with, and how (live, recorded, read or none, then the system and its version)`);
  if (model?.failed.length) todo.push(`model.test.ts fails: ${model.failed.join('; ')}`);
  for (const [step, parts] of pictures)
    todo.push(`${scene}: step "${step}" still says TODO in its ${listed(parts)}: draw the model's state and say what the picture shows`);
  return todo;
}

/** A reader question as answers.ts computes it: its answer, or its question, its answer or both. */
type Computed = string | { question?: string; answer?: string };
/** What answers.ts exports: the script's answer, and the reader questions' answers by 1-based number or by question. */
export interface AnswersModule {
  answer?: () => string;
  questions?: Record<string, () => Computed>;
}
export interface AnswersReport {
  file: string;
  /** How many of the script's parts were computed from the model and compared: the answer counts as one. */
  compared: number;
  problems: string[];
}

/**
 * Hold the script's answer and its reader questions' answers to those `answers.ts` computes from the model, compared
 * as the answer gate compares (explain/script.ts normalise). `load` imports answers.ts.
 */
export async function compareAnswers(
  sceneFile: string,
  meta: { answer?: unknown; questions?: unknown } | undefined,
  load: (file: string) => Promise<Record<string, unknown>>,
): Promise<AnswersReport | undefined> {
  const file = join(dirname(sceneFile), 'answers.ts');
  if (!(await exists(file))) return undefined;
  const module = (await load(file)) as AnswersModule;
  const shown = relative(process.cwd(), file) || file;
  const problems: string[] = [];
  let compared = 0;
  if (module.answer === undefined && module.questions === undefined)
    problems.push('answers.ts exports neither answer nor questions');
  const differs = (what: string, script: string, model: string) =>
    problems.push(`${what}: script.md says "${script}", the model gives "${model}"`);
  if (module.answer !== undefined) {
    if (typeof module.answer !== 'function') problems.push('answers.ts: answer must be a function of the model');
    else {
      compared++;
      const model = module.answer();
      if (typeof meta?.answer !== 'string') problems.push('answers.ts computes an answer, and the script has none');
      else if (normalise(meta.answer) !== normalise(model)) differs('The answer', meta.answer, model);
    }
  }
  const questions = (Array.isArray(meta?.questions) ? meta.questions : []) as { question: string; answer: string }[];
  for (const [key, compute] of Object.entries(module.questions ?? {})) {
    if (typeof compute !== 'function') {
      problems.push(`answers.ts: questions[${JSON.stringify(key)}] must be a function of the model`);
      continue;
    }
    // A number is the question's place in ## Check yourself, from 1; any other key is the question itself.
    const at = /^[1-9]\d*$/.test(key) ? Number(key) - 1 : questions.findIndex((c) => normalise(c.question) === normalise(key));
    const asked = questions[at];
    if (!asked) {
      problems.push(/^\d+$/.test(key) ? `answers.ts computes question ${key}, and the script asks ${questions.length}` : `answers.ts computes the answer to "${key}", and the script asks no such question`);
      continue;
    }
    compared++;
    const computed = compute();
    const model = typeof computed === 'string' ? { answer: computed } : computed;
    if (typeof model.question !== 'string' && typeof model.answer !== 'string') {
      problems.push(`answers.ts: question ${at + 1} gives neither a question nor an answer`);
      continue;
    }
    if (typeof model.question === 'string' && normalise(asked.question) !== normalise(model.question)) differs(`Question ${at + 1}`, asked.question, model.question);
    if (typeof model.answer === 'string' && normalise(asked.answer) !== normalise(model.answer)) differs(`The answer to question ${at + 1} ("${asked.question}")`, asked.answer, model.answer);
  }
  return { file: shown, compared, problems };
}

/** Slash paths exclude code punctuation, URLs and packages. Bare dotted names use any suffix;
 * ambiguous member references must be plain prose or explicit expressions such as `math.comb()`.
 */
const PATHLIKE = /^(?![a-z]+:\/\/)[^\s()'"=,;<>`@]+$/i;
const FILENAME = /^[\p{L}\p{N}_.-]*\.[\p{L}\p{N}_-]+$/u;
/** The backticked file paths in a Checked against line, as written. */
export function namedPaths(checkedAgainst: string): string[] {
  const paths = [...checkedAgainst.matchAll(/`([^`]+)`/g)]
    .map((m) => m[1]!)
    .filter((text) => PATHLIKE.test(text) && (text.includes('/') || FILENAME.test(text)));
  return [...new Set(paths)];
}
export interface CheckedAgainstReport {
  /** Each backticked path the line names, all of them there. */
  files: string[];
  problems: string[];
}
/** Every backticked relative path in the script's Checked against line must be a file or folder in the explainer's folder. */
export async function checkedAgainstFiles(sceneFile: string, checkedAgainst: unknown): Promise<CheckedAgainstReport | undefined> {
  if (typeof checkedAgainst !== 'string') return undefined;
  const folder = resolve(dirname(sceneFile)),
    files = namedPaths(checkedAgainst),
    problems: string[] = [];
  const canonicalFolder = await realpath(folder);
  const outside = (root: string, target: string) => {
    const part = relative(root, target);
    return isAbsolute(part) || part === '..' || part.startsWith('..' + sep);
  };
  for (const path of files) {
    if (isAbsolute(path) || outside(folder, resolve(folder, path)))
      problems.push(`\`${path}\` is outside the explainer's folder; name a file in it, relative to script.md`);
    else {
      try {
        // Preserve the authored lookup: resolving `..` before following a symlink changes its
        // target, and normalising a missing component or trailing slash can admit no file at all.
        const canonical = await realpath(folder + sep + path);
        if (outside(canonicalFolder, canonical))
          problems.push(`\`${path}\` resolves outside the explainer's folder; name a file in it, relative to script.md`);
        else {
          const type = await stat(canonical);
          if (!type.isFile() && !type.isDirectory()) problems.push(`\`${path}\` is not a regular file or folder in the explainer's folder`);
        }
      } catch (error) {
        if (!['ENOENT', 'ENOTDIR', 'ELOOP'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
        problems.push(`\`${path}\` is not in the explainer's folder (${relative(process.cwd(), folder) || '.'})`);
      }
    }
  }
  return { files, problems };
}
