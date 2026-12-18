import { page } from '../page.ts'
// Evidence: git-branches/model.test.ts replays each history, including empty C, with merge.ff=true.
import { gitStory, currentFiles, moveMainToFeature, unreachable, history } from '../../../scenes/explainers/git-branches/model.ts'
const cases = [gitStory(false),gitStory(true),gitStory(true,null)]
const rows=cases.map((frames,i)=>{
  const before=frames.at(-2)!, after=frames.at(-1)!
  const lost=unreachable(moveMainToFeature(before))
  const commit=after.commits.find(c=>c.id===after.main)!
  return `<tr><th>${['Stays at A','C adds a title','C changes no files'][i]}</th>
    <td>${lost.join(', ')||'Nothing'}</td><td>${after.main} → ${commit.parents.join(' + ')}<br>${after.merge}</td></tr>`
})
const before=cases[1]!.at(-2)!
export default page('Why does a merge sometimes need a new commit?',`
<p>A branch is a label on a commit. Follow the arrows to its parents and you can find everything the branch remembers. A merge can just move the label if its new home already remembers the old one.</p>
<h2>Try moving main to B</h2>
<p>Start both branches at A. On feature, B turns the colour green. On main, C adds a title. Run <code>git merge feature</code> from main.</p>
<pre>feature   B ──→ A
                ↑
main      C ────┘</pre>
<p>Starting at B reaches only ${history(before,'B').join(' and ')}. Move main there and its files would have the colour ${currentFiles(moveMainToFeature(before)).colour} but no title. Neither branch would lead to C, though Git still stores the commit.</p>
<figure><table><tr><th>Main before</th><th>Lost by moving to B</th><th>Actual tip → parents</th></tr>${rows.join('')}</table>
<figcaption>Feature stays at B. Ordinary merges with fast-forwards enabled.</figcaption></figure>
<p>When main stays at A, moving it to B keeps all the history. That’s a <strong>fast-forward</strong>. When the histories split, a new commit M has two parents so you can reach both C and B.</p>
<aside>Even an <strong>empty C</strong> needs that second path. M can have exactly B’s files and still do important work connecting the histories.</aside>
<details><summary>Merge feature again from M. What changes?</summary><p>Nothing. M already reaches B. In the reverse direction feature can fast-forward to M. Using <code>--no-ff</code> can request a commit even for that fast-forward.</p></details>`)
