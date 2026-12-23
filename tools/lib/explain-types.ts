// Type-check an explainer's own files before running them. Node runs a scene with its types
// stripped, so a call with the wrong arguments still runs and draws something else (a Line given
// one options object has no points). TypeScript reads the same files as an editor would and names
// the line first.
import ts from 'typescript';
import { join, relative, sep } from 'node:path';
import { COMPILED, ROOT } from './roots.ts';
import { entryPoints } from './entry-points.ts';

/** The package's own folders: their files are the engine's, checked by the engine's own build. */
const ENGINE = ['src', 'explain', 'extras', 'app', 'vendor', 'dist', 'tools', 'integrations', 'node_modules'].map((name) => join(ROOT, name) + sep);

/**
 * What TypeScript refuses in the scene and the modules it imports from the author's own folders, as
 * `file:line:column: message`, in reading order. The scene's `rayner` imports resolve to the
 * library this command runs, as they do when the command loads the scene. Strict, with the browser's
 * and the language's own names: what a page's scene may use.
 */
export function typeProblems(sceneFile: string, cwd = process.cwd()): string[] {
  const paths: Record<string, string[]> = {};
  for (const [name, module] of entryPoints()) paths[name] = [join(ROOT, COMPILED ? `dist/${module}.d.ts` : `${module}.ts`)];
  const program = ts.createProgram([sceneFile], {
    noEmit: true, strict: true, skipLibCheck: true,
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'], types: [],
    allowImportingTsExtensions: true, resolveJsonModule: true, paths,
  });
  const own = program.getSourceFiles().filter((file) =>
    !file.isDeclarationFile && !file.fileName.includes('/node_modules/') && !ENGINE.some((folder) => join(file.fileName).startsWith(folder)));
  return own
    .flatMap((file) => [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)])
    .map((d) => {
      const message = ts.flattenDiagnosticMessageText(d.messageText, ' ').replace(/\s+/g, ' ');
      if (!d.file || d.start === undefined) return message;
      const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
      const near = relative(cwd, d.file.fileName);
      return `${near && !near.startsWith('..') ? near : d.file.fileName}:${line + 1}:${character + 1}: ${message}`;
    });
}

/** Throws with the scene's type errors, the first ten of them, or returns when there are none. */
export function assertTypes(sceneFile: string, cwd = process.cwd()): void {
  const problems = typeProblems(sceneFile, cwd);
  if (!problems.length) return;
  const more = problems.length > 10 ? `\n(${problems.length - 10} more)` : '';
  throw new Error(`The scene does not type-check. Node runs it with its types stripped, so each of these would run and draw or say something else:\n${problems.slice(0, 10).join('\n')}${more}`);
}
