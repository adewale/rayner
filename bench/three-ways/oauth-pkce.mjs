// Precomputed S256 for RFC 7636 Appendix B and a distinct fictional verifier.
// Only the prefixes appear on the diagram. The comparison uses both full values.
const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
const other = 'X4OLkcBHvNsGhgg9C1LrdtO7tMJuBUL9EKtkBNQIduc'
function attempt(bound, presented, spent) {
  const accepted = !spent && (!bound || presented===bound)
  return {answer:accepted?'Access token':'invalid_grant',spent:spent || accepted}
}

export function lantern(L) {
  return class Binding extends L.Scene {
    async construct() {
      const t = (s,x,y,color=L.WHITE) => new L.Text(s,{fontSize:.46,color,font:'mono'}).moveTo([x,y])
      const row = async (y,who,bound,presented,spent) => {
        const reply = attempt(bound,presented,spent)
        const color = reply.answer==='Access token'?L.TEAL:L.ORANGE
        this.add(t(who,-4.85,y+.35),t(bound?presented.slice(0,6)+'...':'code only',-4.85,y-.35,L.BLUE),
          new L.Rectangle({width:3.35,height:1.44,stroke:L.GOLD}).moveTo([0,y]),
          t('Challenge',0,y+.35),t(bound?bound.slice(0,6)+'...':'none',0,y-.35,L.GOLD))
        await this.play(new L.Create(new L.Arrow([-3.36,y],[-1.85,y],{stroke:L.BLUE})))
        await this.play(new L.Create(new L.Arrow([1.85,y],[2.98,y],{stroke:color})))
        this.add(t(reply.answer,4.94,y+.35,color),t(reply.spent?'spent':'unused',4.94,y-.35))
        this.state = {...this.state,[who+y]:{bound,presented,...reply}}
        return reply
      }
      await this.step('unbound',{caption:'Two separate sign-ins. In the first, the public client sets no challenge. The first valid code request spends the code.'})
      this.add(t('Request       Server record       Result',0,3.4))
      await row(1.98,'Other app',null,null,false)
      await this.step('bound',{caption:'In the second, the same app arrives first. S256 of its guess differs from the stored challenge. The code remains unused in this model.'})
      this.add(new L.Line([-6.5,.96],[6.5,.96],{stroke:L.GREY}))
      const denied = await row(-.14,'Other app',challenge,other,false)
      await this.step('client',{caption:'The client submits its original verifier with the code. The server compares the full hashes. Only prefixes appear here.'})
      await row(-2.55,'Client',challenge,challenge,denied.spent)
    }
  }
}

export function plain() {
  return `<!doctype html><style>
  body{font:16px/1.5 system-ui;color:#153447;padding:2%}
  button{font:inherit;padding:.38em;margin:.25em 0}
  section{background:#eef5fa;border-left:.3em solid #2c709a;padding:.7em;margin:.8em 0}
  code{display:block;overflow-wrap:anywhere}li{margin:.4em 0}output{font-weight:bold}
  </style><b>One unused code, two apps</b>
  <p><label><input type="checkbox" checked> Bind a fresh code with S256</label></p>
  <section>Stored challenge<code></code>Code status · <output></output></section>
  <button>Other app tries</button> <button>Client tries</button> <button>Reset</button>
  <ol aria-live="polite"></ol>
  Both apps have the redirect code. Only the client has the verifier. Digests are precomputed. Other checks pass.
  <script>
  const attempt=${attempt}, challenge='${challenge}', other='${other}'
  const [app,client,reset]=document.querySelectorAll('button')
  const box=document.querySelector('input'), rows=document.querySelector('ol'), statusLabel=document.querySelector('output')
  let bound, spent
  function start(){
    bound=box.checked?challenge:null
    spent=client.disabled=app.disabled=false
    document.querySelector('code').textContent=bound||'None'
    statusLabel.textContent='unused'
    rows.replaceChildren()
  }
  function send(button,name,digest){
    const reply=attempt(bound,digest,spent), row=document.createElement('li')
    row.textContent=name+' → '+(spent?'already spent':bound?'S256 '+digest.slice(0,6)+'…':'code only')+' → '+reply.answer
    button.disabled=true
    spent=reply.spent
    statusLabel.textContent=spent?'spent':'unused'
    rows.append(row)
  }
  app.onclick=()=>send(app,'Other app',other)
  client.onclick=()=>send(client,'Client',challenge)
  box.onchange=reset.onclick=start
  start()
  </script>`
}

export const review = {
  claim:'Does reaching the token endpoint first suffice when a code is bound to an S256 challenge?',
  lantern:'The server record sits between the request and reply. A second row isolates the effect of binding with precomputed digests.',
  plain:'Changing who goes first separates a spent code from a mismatch. It assumes both apps received the code.',
  rayner:'The full exchange shows where the verifier travels and computes S256. The replay caption now fixes both order and initial code status.',
  lesson:'Require the reason for refusal and the resulting code status. The same error can follow different checks.'
}
