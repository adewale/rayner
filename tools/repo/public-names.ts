// node tools/repo/public-names.ts [--write] [--docs]
// Print each exported value, its written purpose and its example users. --write refreshes
// the usage tables in the reference, the explainer skill and docs/FEATURE-TOUR.md.
// --docs reports documentation coverage for the whole public surface, including types and members.
import { writeFileSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { ROOT, classOf, publicNames, problems, readLedger, reasonOf, rendered, usage, usersOf } from './lib/public-names.ts';
import type { NameClass } from './lib/public-names.ts';
import { UNDOCUMENTED, docsProblems, docsReport } from './lib/public-docs.ts';

if (process.argv.includes('--docs')) {
  const report = docsReport();
  for (const r of report.rows) {
    const key = `${r.name} (${r.entry})`;
    console.log(`${r.documented ? 'documented  ' : UNDOCUMENTED[key] ? 'no purpose  ' : 'MISSING     '}${r.kind.padEnd(7)}${key}`);
  }
  console.log();
  for (const kind of ['value', 'type', 'member'] as const) {
    const rows = report.rows.filter((r) => r.kind === kind);
    console.log(`${kind}s: ${rows.length} public, ${rows.filter((r) => r.documented).length} documented`);
  }
  const found = docsProblems(report);
  if (found.length) { console.log(`\n${found.join('\n')}`); process.exitCode = 1; }
  process.exit();
}

const ledger = readLedger();
const u = usage();
const counts: Record<NameClass, number> = { used: 0, unused: 0, tooling: 0 };
for (const [entry, names] of await publicNames()) {
  console.log(`\n${entry}`);
  for (const name of names) {
    const who = usersOf(u, name, entry), cls = classOf(u, entry, name);
    counts[cls]++;
    console.log(`  ${name.padEnd(26)} ${cls.padEnd(10)}${reasonOf(ledger, entry, name) ?? 'MISSING PURPOSE'}${who.length ? '  [' + who.join(', ') + ']' : ''}`);
  }
}
console.log(`\n${Object.entries(counts).map(([c, n]) => `${n} ${c}`).join(', ')}`);
if (process.argv.includes('--write'))
  for (const [file, text] of rendered(ledger, ROOT, u))
    if (readFileSync(file, 'utf8') !== text) { writeFileSync(file, text); console.log(`\nwrote ${relative(ROOT, file)}`); }
const found = await problems(ledger, ROOT, u);
if (found.length) {
  console.log(`\n${found.length} problem${found.length > 1 ? 's' : ''}:\n${found.map((p) => `  ${p}`).join('\n')}`);
  process.exitCode = 1;
}
