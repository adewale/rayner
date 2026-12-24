// The package ships the skill and guides an agent reads after `npm install rayner`. A relative link
// in a shipped Markdown file that points at a file the package leaves out is dead for that reader:
// the skill would send an agent to docs/REFERENCE.md and find nothing. This test packs the package
// (a dry run: nothing is written) and fails on each such link, naming the file and the target.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { ROOT } from '../tools/lib/explain-project.ts';
import { slug } from '../tools/repo/lib/public-names.ts';

export function relativeLinks(markdown: string): string[] {
  const links: string[] = [];
  const prose = markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const [, target] of prose.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target!) || target!.startsWith('#')) continue;
    links.push(target!.split('#')[0]!);
  }
  return links;
}

test('relativeLinks finds file links and skips URLs, anchors and code', () => {
  assert.deepEqual(
    relativeLinks('See [a](../docs/A.md#x), [b](https://x.y/B.md), [c](#here), `[d](D.md)`, [e](img.png "t").\n```\n[f](F.md)\n```'),
    ['../docs/A.md', 'img.png'],
  );
});

test('every relative link in a shipped Markdown file points at a shipped file', () => {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const out = execFileSync(npm, ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  const shipped = new Set((JSON.parse(out) as { files: { path: string }[] }[])[0]!.files.map((f) => normalize(f.path)));
  const dead: string[] = [];
  let checked = 0;
  for (const file of [...shipped].filter((f) => f.endsWith('.md')).sort()) {
    for (const link of relativeLinks(readFileSync(join(ROOT, file), 'utf8'))) {
      if (!link) continue;
      checked++;
      const target = normalize(join(dirname(file), decodeURIComponent(link)));
      if (!shipped.has(target) && ![...shipped].some((f) => f.startsWith(target.replace(/\/?$/, '/')))) dead.push(`${file} → ${link}`);
    }
  }
  assert.ok(checked > 20, `checked ${checked} links`);
  assert.deepEqual(dead, [], 'links that are dead in the installed package: ship the target, or link to the repository');
});

// A link to this repository's main branch is how a shipped file, or a reader's source list, points at
// a file the package leaves out. After a file moves, such a link still resolves today and breaks once
// the move is merged, so each must name a file in this checkout.
test('every link to a file on the repository\'s main branch names a file in the checkout', () => {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0');
  const link = /(?:github\.com\/adewale\/rayner\/(?:blob|tree)\/main|raw\.githubusercontent\.com\/adewale\/rayner\/main)\/([^\s)'"`#?<>\]]+)/g;
  const dead: string[] = [];
  let checked = 0;
  for (const file of tracked.filter((f) => /\.(ts|md|json)$/.test(f) && existsSync(join(ROOT, f)))) {
    for (const [, path] of readFileSync(join(ROOT, file), 'utf8').matchAll(link)) {
      checked++;
      const target = decodeURIComponent(path!.replace(/[.,;:]+$/, ''));
      if (!existsSync(join(ROOT, target))) dead.push(`${file} → ${target}`);
    }
  }
  assert.ok(checked > 20, `checked ${checked} links`);
  assert.deepEqual(dead, [], 'links to files that are not in the checkout: point them at where the file is now');
});

/** The anchors GitHub gives a Markdown file's headings (repeats numbered from -1) and its explicit `<a id>` targets. */
export function headingAnchors(markdown: string): Set<string> {
  const out = new Set<string>(), seen = new Map<string, number>();
  // A fence opens and closes at the start of a line. Three backticks inside a sentence are not one,
  // and pairing two of them would swallow every heading between.
  for (const [, heading] of markdown.replace(/^[ \t]*```[\s\S]*?^[ \t]*```/gm, '').matchAll(/^#{1,6} (.+)$/gm)) {
    const anchor = slug(heading!.replace(/`/g, '')), n = seen.get(anchor) ?? 0;
    out.add(n ? `${anchor}-${n}` : anchor);
    seen.set(anchor, n + 1);
  }
  for (const [, id] of markdown.matchAll(/<a (?:id|name)="([^"]+)"/g)) out.add(id!);
  return out;
}

test('headingAnchors numbers repeated headings and keeps explicit ids', () => {
  assert.deepEqual([...headingAnchors('# A b\n## `x()` and y\n## A b\n```\n# not\n```\n<a id="z"></a>')], ['a-b', 'x-and-y', 'a-b-1', 'z']);
  assert.deepEqual([...headingAnchors('Reply in a ```html block.\n## Kept\nAnd close the ```html block.')], ['kept']);
});

// A renamed heading leaves every link to its old anchor opening the top of the file. The skill is
// the guide most likely to be followed literally, so it is checked with the README, FAQ and docs/.
test('every link to a heading in a guide names a heading that exists', () => {
  const guides = ['README.md', 'FAQ.md', 'CHANGELOG.md', 'skills/rayner-explainers/SKILL.md', 'skills/rayner-explainers/STORY.md', 'specs/rayner.md',
    ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];
  const dead: string[] = [];
  let checked = 0;
  for (const file of guides) {
    const prose = readFileSync(join(ROOT, file), 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const [, target] of prose.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const onMain = target!.match(/^https:\/\/github\.com\/adewale\/rayner\/blob\/main\/([^#]+\.md)#(.+)$/);
      let path: string, anchor: string | undefined;
      if (onMain) [path, anchor] = [onMain[1]!, onMain[2]];
      else if (/^[a-z][a-z0-9+.-]*:/i.test(target!)) continue;
      else {
        const [p, a] = target!.split('#');
        if (a === undefined) continue;
        [path, anchor] = [p ? normalize(join(dirname(file), p)) : file, a];
      }
      if (!path.endsWith('.md') || !existsSync(join(ROOT, path))) continue;
      checked++;
      if (!headingAnchors(readFileSync(join(ROOT, path), 'utf8')).has(decodeURIComponent(anchor!))) dead.push(`${file} → ${target}`);
    }
  }
  assert.ok(checked > 50, `checked ${checked} heading links`);
  assert.deepEqual(dead, [], 'links to headings that no longer exist: point them at the heading as it is now');
});
