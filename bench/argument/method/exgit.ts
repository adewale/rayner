import { page } from '../page.ts'
// Evidence: exgit/model.test.ts checks these four secondCommit object sets against the Git CLI.
import { secondCommit } from '../../../scenes/explainers/exgit/objects.ts'
import { parseTree } from '../../../scenes/explainers/exgit/model.ts'
const short = (id:string) => id.slice(0,7)
const initial = secondCommit('edit')
const rows = (['edit','rename','add','copy'] as const).map(change => {
  const {repo,t2,written,hello} = secondCommit(change)
  const files = parseTree(repo.objects[t2]!.bytes).map(([,file,id]) =>
    `${file} → ${id===hello?'<b>'+short(id)+'</b>':short(id)}`)
  const types = written.map(id=>repo.objects[id]!.type).reverse()
  return `<tr><th>${change}</th><td>${files.join('<br>')}</td><td>${types.join(', ')}</td></tr>`
})
export default page('What does Git store when a file changes?',`
<p>Git saves a complete list of what belongs in the snapshot. The list can point to file contents Git already has. That’s why editing one file leaves every unchanged file available without copying its bytes.</p>
<h2>Follow three IDs</h2>
<p>Commit a file called hello.txt containing “hello” and a newline. These are the first seven digits of each object’s ID in a SHA-1 repository.</p>
<pre>${short(initial.c1)}  commit  → ${short(initial.t1)}
${short(initial.t1)}  tree    → hello.txt → ${short(initial.hello)}
${short(initial.hello)}  blob    → hello\\n</pre>
<p>The blob ID comes from hashing <code>blob 6\\0hello\\n</code>. That’s a type, byte count, zero byte and six content bytes. The filename lives one level up in the tree. The commit records the tree ID, history and metadata.</p>
<figure><table><tr><th>Change</th><th>New snapshot</th><th>New objects</th></tr>${rows.join('')}</table>
<figcaption>Each change starts over from hello.txt. <b>${short(initial.hello)}</b> marks the reused blob.</figcaption></figure>
<p>Edit the text to “hello again” and its new ID changes the tree, which changes the commit. Rename the original and only the tree and commit are new. Adding “world” needs another blob. Copying “hello” gives two names to the same bytes.</p>
<aside>In a nested project, only the trees along affected paths need updating. The old snapshot stays reachable through the parent commit. These are logical objects, before any packfile compression.</aside>`)
