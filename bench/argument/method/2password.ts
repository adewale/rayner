import { page } from '../page.ts'
// Evidence: scenes/explainers/2password/model.test.ts rotation and title-only lookup cases, kitlangton/2password e011177.
import { find, run, ITEMS, ROTATED } from '../../../scenes/explainers/2password/model.ts'
const launches = [ITEMS, ROTATED].map(items=>{
  const answer = find(['cloud api'], items).matches[0]!
  return run('desktop', { API_KEY: answer.ref }, ['node','app.js'], items)
})
const first = launches[0]!
const miss = find(['cloud key'])
export default page('Can an agent use a key it never sees?',`
<p>Yes, by starting a trusted app and giving 1Password the address of the key. The agent can write the command using that address. The app gets the actual value.</p>
<h2>Find the address</h2>
<p>In this example, the 2password wrapper searches item titles. Searching for “cloud key” gives ${miss.matches.length} matches. “Cloud API” finds an item and returns a reference to its concealed field.</p>
<pre>2password run --env 'API_KEY=${first.opEnv.API_KEY}' -- node app.js</pre>
<p>The reference names a vault, an item and a field. It grants no access by itself. The wrapper starts <code>${first.argv.join(' ')}</code> with that reference in the environment. An authorized <code>op</code> session resolves it before the app starts.</p>
<figure>
<b>Change the key in the vault. Run the same command again.</b>
<table><tr><th>Launch</th><th>API_KEY into op</th><th>API_KEY into app</th></tr>
${launches.map((r,i)=>`<tr><th>${i?'After':'Before'}</th><td><code>${r.opEnv.API_KEY}</code></td><td><code>${r.childEnv.API_KEY}</code></td></tr>`).join('')}</table>
<figcaption>These are fictional keys in a simulated vault. The transcript alone can’t tell you which key yesterday’s app received.</figcaption>
</figure>
<aside>Trust the program you launch and whoever can change it. The app can read its environment. An agent free to run arbitrary code with that access could arrange to get the key.</aside>
<p>The wrapper handles item details even though its reply leaves out the value. Keep the reference private too if the names are sensitive.</p>`)
