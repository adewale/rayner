export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const label = (s,x,y,color=L.WHITE) => new L.Text(s,{fontSize:.54,color}).moveTo([x,y]);
      const column = (x, key) => {
        const status = [200, key ? 200 : 401, !key ? 401 : key==='Read' ? 403 : 200];
        this.state[key || 'Signed out'] = status;
        return new L.Group(label(key || 'Signed out',x,1.95,L.BLUE), ...status.map((n,i) => {
          const c = n===200 ? L.GREEN : n===403 ? L.GOLD : L.RED;
          const y = .6-i*1.45;
          return new L.Group(new L.Rectangle({width:2.75,height:1.05,cornerRadius:.17,stroke:c,fill:c,fillOpacity:.12}).moveTo([x,y]),label(String(n),x,y,c));
        }));
      };
      await this.step('read',{caption:'Each request has a fresh signature for the same Session. A read token opens the order but the exchange needs write permission.'});
      this.add(label('One jacket, three requests',0,3.25), label('Add to cart',-5.2,.6),label('Read order',-5.2,-.85),label('Exchange',-5.2,-2.3));
      await this.play(new L.FadeIn(column(-1.65,'Read'),{shift:[0,-.45]}));
      await this.step('write',{caption:'Approve read and write instead. Only the exchange changes, from 403 insufficient_scope to 200.'});
      await this.play(new L.FadeIn(column(1.75,'Read + write'),{shift:[0,-.45]}));
      await this.step('out',{caption:'Take the token away. The shop still accepts cart additions. Both account requests now need a token.'});
      await this.play(new L.FadeIn(column(5.15,null),{shift:[0,-.45]}));
    }
  };
}

export function plain() {
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;color:#192c41;margin:5%;background:#fff}
  label{display:inline-flex;gap:4px;margin-right:10px;padding:.5em 0}
  table{margin:1em 0;width:100%;border-collapse:collapse;text-align:left}
  td,th{padding:.52em .35em;border-bottom:1px solid #ccd7dd}
  td:last-child{font-weight:bold;color:#a23b18;background:#fff1e8;text-align:center}
  td.ok{color:#005848;background:#e1f9ef}
  </style><b>One Session · Fresh signature on each request</b>
  <form><label><input type=radio name=token value=0>Signed out</label>
  <label><input type=radio name=token value=1 checked>Read</label>
  <label><input type=radio name=token value=2>Read + write</label></form>
  <table><thead><tr><th>Request<th>Scope needed<th>Reply</thead>
  <tbody><tr><td>Add to cart<td>None<td>
  <tr><td>Read order<td>orders:read<td>
  <tr><td>Exchange<td>orders:write<td></tbody></table>
  <output aria-live=polite></output><script>
  const f=document.forms[0];
  function show(){
    const level=Number(f.elements.token.value);
    document.querySelectorAll('td:last-child').forEach((cell,need)=>{
      cell.textContent=need<=level?200:level?403:401;
      cell.className=need<=level?'ok':'';
    });
    document.querySelector('output').textContent=['401 means this request needs an account token. The cart stays in the Session.',
    '403 means the token is valid but lacks orders:write. Try signing out. Which requests change?',
    'The exchange now succeeds. Removing write leaves the other two replies unchanged.'][level];
  }
  f.onchange=show;show()</script>`;
}

export const review = {
  claim:'Does signing out stop every request in a Session?',
  lantern:'The growing matrix keeps all nine replies visible. It assumes fresh signatures throughout.',
  plain:'Changing token scope updates three replies together. Earlier replies disappear.',
  rayner:'The cart survives sign-out on screen. The closing caption now compares both account requests under fresh signatures.',
  lesson:'Compare the same operations across grants. A single success or refusal cannot establish which permission changed.'
};
