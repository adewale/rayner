// No ARI. The validity period starts 58.5 minutes early and ends one second short.
function schedule(hours) {
  const life = hours - 1/3600, start = -58.5/60
  const next = threshold => Math.max(1,Math.floor(threshold / 12) + 1)*12
  const fixed = start + life - 720
  const fraction = start + life * (life < 240 ? .5 : 2/3)
  return {hours,fixed,fraction,firstFixed:next(fixed),firstDefault:next(fraction)}
}

export function lantern(L) {
  return class Margins extends L.Scene {
    async construct() {
      const text = (s,x,y,color=L.WHITE) => new L.Text(s,{fontSize:.5,color}).moveTo([x,y])
      const expiry = 6, scale = 12/2160, margin = expiry-720*scale
      const bar = (n,y) => new L.Rectangle({width:n*scale,height:.58,stroke:'none',fill:L.BLUE}).moveTo([expiry-n*scale/2,y])
      const row = async (hours,y) => {
        const s = schedule(hours)
        await this.play(new L.Create(bar(hours,y)))
        const x = expiry - (hours - s.fraction)*scale
        this.add(new L.Dot({color:L.GOLD,radius:.16}).moveTo([x,y]),
          text(hours===160?'160 hours':hours/24+' days',-4.3,y+.65),
          text('First run',-4.3,y-.75),text('Fixed  '+s.firstFixed+' h',-.6,y-.75,L.TEAL),
          text('Default  '+s.firstDefault+' h',4.23,y-.75,L.GOLD))
        this.state = {...this.state,[hours]:s}
      }
      await this.step('agree',{caption:'Align expiry on the right. For 90 days, both rules first renew at day 60 on a twelve-hour schedule.'})
      this.add(text('30 days left',margin,3.2,L.TEAL),text('Expiry',expiry,3.2),
        text('Certbot 4.1 default',-3.9,3.2,L.GOLD))

      const line = new L.Line([margin,2.8],[margin,-2.4],{stroke:L.TEAL,strokeWidth:.1})
      await this.play(new L.Create(line))
      await row(2160,1.51)
      await this.step('short',{caption:'A 160-hour certificate starts inside the 720-hour margin. It qualifies immediately. The first check comes twelve hours later.'})
      await row(160,-1.51)
      this.add(text('Default threshold near hour 80   /   next check at hour 84',0,-3.3,L.GOLD))
    }
  }
}

export function plain() {
  return `<!doctype html><style>
  body{font:16px/1.45 system-ui;color:#153947;padding:2%}
  select{font:inherit}section{position:relative;margin:1.6em 0;border-right:2px solid #153947;padding:1.2em 0}
  div{margin-left:auto;height:1.4em;background:#9dced9}
  i{position:absolute;right:33.333%;top:0;bottom:0;border-left:3px solid #b04934}
  b{position:absolute;top:1.5em;width:.75em;height:.75em;background:#163f53;border-radius:50%;transform:translateX(50%)}
  output{display:block;font-weight:bold}small{color:#465e68}
  </style><label>Certificate lifetime <select>
  <option value="2160">90 days</option><option value="1080">45 days</option><option value="160" selected>160 hours</option></select></label>
  <p>Both bars end at expiry. The red line marks 30 days left. Dots mark the Certbot 4.1 default.</p>
  <section>90 days<div></div><b style="right:33.333%"></b>
  Selected lifetime<div id="life"></div><b id="due" style="top:auto;bottom:1.55em"></b><i></i></section>
  <output></output><p>Checks run every 12 hours. No ARI.</p>
  <small>Bars use nominal lifetimes. Checks include 58.5 minutes of backdating and the one-second adjustment.</small>
  <script>
  const schedule=${schedule}, pick=document.querySelector('select')
  function show(){
    const s=schedule(+pick.value)
    document.querySelector('#life').style.width=s.hours/21.6+'%'
    document.querySelector('#due').style.right=(s.hours-s.fraction-58.5/60)/21.6+'%'
    document.querySelector('output').textContent=(s.fixed<0?'Already due at issue. ':'')+
      'First eligible checks after issue — fixed margin '+s.firstFixed+' h, default '+s.firstDefault+' h.'
  }
  pick.onchange=show
  show()
  </script>`
}

export const review = {
  claim:'When does the first twice-daily check renew a 160-hour certificate under each rule?',
  lantern:'The 30-day marker stays put as the second bar appears to its right. The two run times stay visible.',
  plain:'Changing the lifetime exposes the intermediate 45-day case. The small bar compresses the difference between threshold and poll.',
  rayner:'The longer simulation follows refusals. The margin caption now asks readers to reconsider eligibility at the instant of replacement.',
  lesson:'Show the threshold and the first scheduled check separately. A negative threshold never implies a run before issue.'
}
