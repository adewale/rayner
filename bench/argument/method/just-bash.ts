import { page } from '../page.ts'
import { exec, FILE, PIPELINE, sessionOfShells, type Shell } from '../../../scenes/explainers/just-bash/model.ts'
// Evidence: just-bash/model.test.ts checks immutable redirects over generated shells and every scripted command order. Teaching model only.
const s0=sessionOfShells().shells[0]!
const written=exec(s0,PIPELINE,FILE)
const read=(s:Shell)=>JSON.stringify(exec(s,[['cat',FILE]]).stdout)
const plain=exec(s0,PIPELINE)
const second=(s:Shell)=>Object.keys(exec(s,[['echo','bye']],'b.txt').shell.fs).join(', ')
export default page("Which shell holds the file after a redirect?",`<p>You run <code>echo hello | tr a-z A-Z &gt; shout.txt</code>. The call succeeds. Then <code>cat shout.txt</code> prints nothing. In this in-memory teaching shell, the write lives in <strong>the shell returned by exec</strong>. The one you passed in still has no files.</p>
<pre>const s0 = { fs: {}, steps: 0 }
const stages = [
  ["echo", "hello"],
  ["tr", "a-z", "A-Z"]
]
const s1 = exec(s0, stages, "${FILE}").shell</pre>
<figure><table><tr><th>Shell</th><th>Files</th><th>cat shout.txt</th></tr>${[s0,written.shell].map((s,i)=>`<tr><th>s${i}</th><td>${Object.keys(s.fs).join(', ')||'none'}</td><td><code>${read(s)}</code></td></tr>`).join('')}</table><figcaption>Same read, different starting shell. Quotes show the returned text. A backslash followed by n marks the newline.</figcaption></figure>
<h2>Follow the output</h2>
<p>The model passes a string from echo to tr, which uppercases it. Without a redirect the result is <code>${JSON.stringify(plain.stdout)}</code> on standard output. The redirect copies the file map, puts that text under ${FILE} and clears standard output to <code>${JSON.stringify(written.stdout)}</code>.</p>
<p>So an empty output from the write is expected. To read it, pass <code>s1</code> into the next call.</p>
<pre>exec(s1, [["cat", "${FILE}"]]).stdout
// ${read(written.shell)}</pre>
<details><summary>What if a second write starts from s0?</summary>
<p>Run <code>echo bye &gt; b.txt</code> on s0. Its result contains only ${second(s0)}. Run the same command on s1 and its result contains ${second(written.shell)}. Keeping old shells lets you branch from an earlier state.</p></details>
<p><small>This example models a tiny interface, separate from upstream JustBash. It supports echo, uppercase tr and cat. Missing files give empty output here. Running ls raises an unknown-command error regardless of the files present.</small></p>`)
