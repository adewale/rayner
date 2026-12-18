// Evidence: model.test.ts checks the WCAG Recommendations and W3C WCAG22-20241212 criterion lists, cumulative levels and Parsing removal.
import { page } from '../page.ts';
import { VERSIONS, LEVELS, totals, change, criteria } from '../../../scenes/explainers/wcag-map/model.ts';
const table=totals(), current=table['2.2'], delta=change('2.1','2.2','AA');
const byLevel=LEVELS.map(level=>`<tr><th>${level}</th>${['2.4.7','2.4.2'].map(n=>`<td>${criteria('2.2',level).some(c=>c.num===n)?'Required':'Outside this level'}</td>`).join('')}</tr>`);
export default page("What does a WCAG conformance level require?", `
<p>You tab through a checkout. The keyboard focus indicator vanishes. Will Enter choose “Back” or “Pay”? If there’s no way to see which control has focus, the checkout fails <b>2.4.7 Focus Visible</b>. Whether that criterion is required depends on the target level.</p>
<figure><table><tr><th>2.2 target</th><th>Focus Visible</th><th>Page Titled</th></tr>${byLevel.join('')}</table><figcaption>Restore the focus indicator, then remove the page title. Can the checkout now pass AA?</figcaption></figure>
<p>No. Without a descriptive page title the page fails 2.4.2, a Level A criterion. AA includes every A criterion as well as the AA ones. AAA includes both sets and adds its own.</p>
<h2>Pick a version, then a level</h2>
<table><tr><th>WCAG</th><th>A</th><th>AA</th><th>AAA</th></tr>${VERSIONS.map(v=>`<tr><th>${v}</th>${LEVELS.map(l=>`<td>${table[v][l]}</td>`).join('')}</tr>`).join('')}</table>
<p>These are cumulative totals. WCAG 2.2 AA means ${current.A} at A plus ${current.AA-current.A} labelled AA. Missing one requirement can’t be offset by passing extra ones.</p>
<aside>Check the version in the contract. From 2.1 to 2.2 the AA list gained ${delta.added.length} criteria and dropped ${delta.removed.join(', ')} Parsing. That gives ${table['2.1'].AA} + ${delta.added.length} − 1 = ${current.AA}. The new list alone won’t tell you whether someone checked Parsing.</aside>
<p>These lists come from the published Recommendations. An actual conformance review also considers each criterion’s conditions, full pages, complete processes and any conforming alternate version.</p>
`, 'en');
