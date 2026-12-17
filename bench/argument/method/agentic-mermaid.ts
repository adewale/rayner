import { page } from '../page.ts'
// Evidence: agentic-mermaid/scene.test.ts, the pinned verifier on a two-exit decision.
import { verifyMermaid } from 'agentic-mermaid/agent'
const cases = [
  ['Unfinished arrow', 'A{Cached} -->|yes| B[Reply]\nA -->'],
  ['Both labels missing', 'A{Cached} --> B[Reply]\nA --> C[Database]'],
  ['Yes → Database', 'A{Cached} -->|no| B[Reply]\nA -->|yes| C[Database]'],
  ['Yes → Reply', 'A{Cached} -->|yes| B[Reply]\nA -->|no| C[Database]'],
] as const
const reports = cases.map(([name, edges]) => {
  const {ok,warnings} = verifyMermaid('graph LR\n'+edges)
  return `<tr><td>${name}</td><td>${ok}</td><td>${warnings.length}</td></tr>`
})
export default page('What does a Mermaid verifier check?',`
<p>“It passed” means Agentic Mermaid could draw the diagram. Ask for the warnings too. Even a clean report leaves you responsible for checking what each path <strong>means</strong>.</p>
<h2>Would a hit go straight to Reply?</h2>
<p>A cache hit means we already have the answer. The agent submits this flowchart for review.</p>
<pre>graph LR
${cases[2][1]}</pre>
<p>Read the second arrow. A “yes” still sends the request to the database. What will verification say?</p>
<figure><table><thead><tr><th>Edit</th><th>ok</th><th>Findings</th></tr></thead><tbody>${reports.join('')}</tbody></table>
<figcaption>Reports from Agentic Mermaid 0.5.1. The last two diagrams exchange only the labels.</figcaption></figure>
<p>A dangling arrow prevents rendering. A decision diamond with two unlabelled exits still draws, but earns one <code>DECISION_BRANCH_UNLABELED</code> warning per exit. Swapping two existing labels satisfies the structural check either way.</p>
<aside><strong>Ask for two path tests.</strong> Follow yes to Reply without a database visit. Follow no to Database. Testing only the hit would let a diagram that sends both branches to Reply pass.</aside>
<details><summary>What if the agent changes the diamond to a rectangle?</summary><p>With two blank exits the warning disappears. It applies to decisions with multiple exits. The change hasn’t explained either path.</p></details>`)
