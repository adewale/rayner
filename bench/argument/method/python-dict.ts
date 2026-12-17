import { page } from '../page.ts'
import { lookup, remove, deleteFirst, dictionary, type DictTable } from '../../../scenes/explainers/python-dict/model.ts'

// Evidence: python-dict/model.test.ts compares with fixtures/cpython-dict.json (CPython 3.12.14). Clearing is counterfactual.
const marked = deleteFirst('marker')
const cleared = deleteFirst('clear')
const twice = remove(marked,8,'marker')!
function row(table: DictTable, key: number) {
  const {slots, value} = lookup(table,key)
  return `<tr><td>d[${key}]</td><td>${slots.join(' → ')}</td><td>${value ?? 'KeyError'}</td></tr>`
}
const initial = dictionary().entries.map(e => `${e.key}: '${e.value}'`).join(', ')

export default page('Why does a deleted dictionary slot need a marker?',`
<p>“Never used” means a search can stop. “Deleted” means <strong>keep looking</strong>. If Python erased that distinction, deleting one key could hide another.</p>
<pre>d = {${initial}}
del d[0]</pre>
<p>In this eight-slot CPython table, these small integers hash to themselves. The low three bits are zero for all three, so they all try slot 0 first. Key 0 got there first. Key 8 had to move on to slot 1, then key 16 had to continue to slot 6. Those slots point to the stored entries.</p>
<figure><b>Suppose deletion left slot 0 empty</b>
<table><tr><th>Read</th><th>Slots tried</th><th>Result</th></tr>${row(cleared,8)}${row(cleared,16)}</table>
<p><b>CPython leaves a deletion marker instead</b></p>
<table><tr><th>Read</th><th>Slots tried</th><th>Result</th></tr>${row(marked,8)}${row(marked,16)}${row(marked,24)}</table>
<figcaption>The pear and plum stayed in place both times. Only the signal at slot 0 changed.</figcaption></figure>
<h2>Why stop for 24?</h2>
<p>Insertion follows the same sequence as lookup. It would have used the first available slot on that route. A slot that has never held a key proves the search cannot succeed farther along. Empty slots the search jumps over tell us nothing.</p>
<details><summary>Now delete 8 as well. Can 16 still be found?</summary>
<p>Yes. The first two slots both say “deleted”. The search continues to slot 6.</p>
<table><tr><th>Read</th><th>Slots tried</th><th>Result</th></tr>${row(twice,16)}</table></details>
`)
