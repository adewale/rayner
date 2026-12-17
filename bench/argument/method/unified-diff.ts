import { page } from '../page.ts'
import { PATCH, HUNK, BEFORE, COPIES, LOOKALIKE, WIDE, apply, sectionAt } from '../../../scenes/explainers/unified-diff/model.ts'

// Evidence: unified-diff/model.test.ts checks these files and both context widths against git apply.
function result(title: string, file: readonly string[], h=HUNK) {
  const r = apply(file,[h])
  const at = r.ok ? r.placements[0]!.at : null
  const tried = r.ok ? r.placements[0]!.tried : r.tried
  return `<tr><td>${title}</td><td>${tried.join(' → ')}</td><td>${at ? `Line ${at} ${sectionAt(file,at)}` : '<b>Refused</b>'}</td></tr>`
}
const head='<tr><th>Copy</th><th>Starts tried</th><th>Result</th></tr>'

export default page('Why does a patch still apply after the file has changed?',`
<p>Git uses a hunk’s line numbers to start looking. For this edit to apply, its <strong>old lines must match in order, side by side</strong>. Moving the whole block preserves that match. Changing a single line inside can break it.</p>
<pre>${PATCH.trimEnd()}</pre>
<p>Read <code>-2,3</code> as three lines beginning at line 2 in the old file. Read <code>+2,4</code> as four lines beginning at line 2 in the new file. Count context lines on both sides.</p>
<p>Skip the plus lines to see what Git looks for. Port 8080, two workers, then timeout 30. Only once those match can Git replace the worker count and add the backlog.</p>
<figure><table>${head}
${result('Original',BEFORE)}${result('Two extra lines above',COPIES.moved)}${result('Port now 8081',COPIES.edited)}
</table><figcaption>With two extra lines, Git checks line 2, one down, one up, then two down. With a changed port even an untouched worker line can’t save the match.</figcaption></figure>
<details><summary>What if [admin] repeats all three lines before [web]?</summary>
<p>Git takes the first match. The narrow hunk says nothing about the section heading, so a clean application can edit the wrong section.</p>
<table>${head}${result('One context line',LOOKALIKE)}${result('Three context lines',LOOKALIKE,WIDE)}</table>
<p>With Git’s default three lines of context, this hunk includes the heading and starts at line 1. That anchors it at the top, so it fails here. It also fails on the shifted copy even though all the text is still present.</p></details>
<p><b>Review the resulting diff</b> wherever similar blocks repeat. These examples use ordinary <code>git apply</code> with exact context matching.</p>
`)
