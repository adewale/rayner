import { page } from '../page.ts'
import { layer,OPENING,OPENING_TYPE,INNERS,build,CHECK_TYPES } from '../../../scenes/explainers/send-sync/model.ts'
// Evidence: send-sync/model.test.ts checks the Rust 1.99.1 impls and rustc results for these wrappers.
const rows=[layer(INNERS.cell),layer(OPENING_TYPE),...build('arc-mutex','cell').slice(1),layer(CHECK_TYPES[0]!)].map(r=>`<tr><td><code>${r.name.replaceAll('<','&lt;')}</code></td><td>${r.send?'Yes':'No'}</td><td>${r.sync?'Yes':'No'}</td></tr>`).join('')
export default page("Can this Rust value cross a thread boundary?",`
<p>Moving an <code>Arc</code> into a thread moves one handle. Other handles can still point to the very same value. Rust therefore asks whether the inside value is safe to <strong>share as well as move</strong>.</p>
<pre>${OPENING.join('\n')}</pre>
<p>This fails even if you never clone the handle. The type permits another owner. Both owners could call <code>set</code> through shared references, and <code>Cell</code> has no synchronization for competing writes.</p>
<h2>Which thing crosses?</h2>
<p><b>Send</b> means ownership of a value can cross threads. <b>Sync</b> means a shared reference to it can cross. Equivalently, <code>&amp;T</code> is Send if T is Sync.</p>
<table><tr><th>Type of x</th><th>Move x</th><th>Share &amp;x</th></tr>${rows}</table>
<small>These columns isolate Send and Sync. All borrows must also live long enough, even in a scoped thread.</small>
<p>For a plain <code>Cell&lt;i32&gt;</code>, moving the whole cell leaves its original owner without it. That’s safe. Sharing a reference would let both threads change the same storage.</p>
<p><code>Arc&lt;T&gt;</code> makes its owner count atomic. It requires T to be Sync so owners can share access, and Send because another thread can take ownership of the inner value when it holds the last handle.</p>
<h2>Protect the access too</h2>
<pre>let x = Arc::new(Mutex::new(Cell::new(0)));
let y = Arc::clone(&amp;x);
thread::spawn(move || {
    y.lock().unwrap().set(1);
}).join().unwrap();</pre>
<p>One thread at a time gets the lock. <code>Mutex&lt;T&gt;</code> can therefore be shared if T is Send, even when T lacks Sync. Now the inner mutex satisfies both requirements of Arc. For just an integer, <code>Mutex&lt;i32&gt;</code> inside the Arc would suffice.</p>
<aside>Check each layer from the inside out. An outer <code>Rc</code> still has a non-atomic owner count even when its contents are protected by a mutex.</aside>`)
