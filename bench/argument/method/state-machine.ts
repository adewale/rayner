import { page } from '../page.ts'
import { socketReplay, type SocketEvent } from '../../../scenes/explainers/state-machine/model.ts'
// Evidence: state-machine/model.test.ts drives Node’s global WebSocket against oracle/socket.ts and compares throws and received messages.
const events: SocketEvent[]=['server accepts','close()','server answers close()']
const rows=Array.from({length:4},(_,i)=>socketReplay([...events.slice(0,i),'send()']))
const program=(early:boolean)=>socketReplay(['server accepts','send()',...(early?['send()','close()']:['close()','send()']) as SocketEvent[],'server answers close()'])
export default page("What does send() do before a WebSocket opens and after close()?",`<p>Call <code>send("bye")</code> too early and it throws <strong>InvalidStateError</strong>. Call it just after closing an open socket and it returns normally, but the message goes nowhere. Only an open socket queues your message.</p>
<table><tr><th>readyState at the call</th><th>What send() does</th></tr>${rows.map(r=>`<tr><td><code>${r.ready}</code></td><td>${r.branch==='queue'?'Queues the message':r.result}</td></tr>`).join('')}</table>
<p>The server’s handshake opens the socket. Calling close() then puts it in CLOSING immediately. The closing handshake finishes later. Sending a message never changes the state.</p>
<h2>Two calls return. How many messages arrive?</h2>
<pre>const ws = new WebSocket(url)
ws.onopen = () =&gt; {
  ws.send("hi")
  ws.close()
  ws.send("bye")
}</pre>
<p>On a healthy connection, the server gets <strong>${program(false).delivered} message</strong>. “hi” was queued before close(). “bye” came too late. Waiting for the close event would only move the last call to CLOSED.</p>
<details><summary>Move “bye” one line earlier</summary>
<pre>ws.send("hi")
ws.send("bye")
ws.close()</pre>
<p>Both sends now run in OPEN. The server in this example receives ${program(true).delivered} messages. Moving close() is the only change.</p></details>
<h2>What if I catch the early error?</h2>
<p>Right after construction the socket is CONNECTING. Catching the exception lets the program continue, but nothing waits to be sent when the socket opens. Move the send into the open handler or keep your own pending messages.</p>
<p>For later sends check <code>ws.readyState === WebSocket.OPEN</code>. A normal return alone gives no delivery guarantee. If you need to know the server received a message, have it acknowledge that message.</p>
<small>These examples follow Node’s WebSocket on a successful connection closed by the client. A browser can log a warning even when the late send returns normally.</small>`)
