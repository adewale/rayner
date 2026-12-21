// Fictional records: ten blocks of ten attempts. A makes 9 short and 3 long
// per block, B makes 8 and 2. Only the number of short blocks changes.
function shots(a, b) {
  const row = (short, near, far) => ({ short, long: 10 - short, near, far, made: short * near + (10 - short) * far })
  return { A: row(a, 9, 3), B: row(b, 8, 2) }
}

export function lantern(L) {
  return class extends L.Scene {
    async construct() {
      const text = (s, x, y, color = L.WHITE, fontSize = .44) => new L.Text(s, { color, fontSize }).moveTo([x, y])
      const strip = (r, name, y) => new L.Group(text(name + '  ' + r.made, -6.1, y, L.WHITE, .5),
        ...Array.from({ length: 10 }, (_, i) => {
          const near = i < r.short, color = near ? L.GOLD : L.BLUE, x = -4.5 + i * .95
          return new L.Group(new L.Rectangle({ width: .85, height: .8, stroke: color, fill: color, fillOpacity: .3 }).moveTo([x, y]),
            text(String(near ? r.near : r.far), x, y, color))
        }))
      const show = async ({ A, B }, y) => {
        const rows = [strip(A, 'A', y), strip(B, 'B', y - 1)]
        await this.play(new L.FadeIn(new L.Group(...rows), { lagRatio: .2 }))
        return rows
      }
      this.add(text('Short block', -2, 3.5, L.GOLD), text('Long block', 2, 3.5, L.BLUE), ...[[2.9, .8], [-.9, -2.9]].map(([y0, y1]) => new L.Line([-.225, y0], [-.225, y1], { stroke: L.GREY })))
      await this.step('mix', { caption: 'A makes 9 of 10 short shots and 3 of 10 long. B makes 8 and 2. A took two short blocks and B took eight, so B wins the practice 68 to 42.' })
      this.state = { scores: shots(2, 8) }
      await show(shots(2, 8), 2.3)
      await this.step('swap', { caption: 'Swapping a long block for a short one adds six baskets for either player. B’s six extra short blocks are worth 36, which covers A’s one-basket edge in all ten blocks with 26 to spare.' })
      this.state = { scores: shots(2, 8), perBlock: 6 }
      this.add(text('6 extra short blocks x 6 = 36      A’s edge 10 x 1 = 10      36 - 10 = 26', 0, -.3, L.WHITE, .4))
      await this.step('matched', { caption: 'Give both players five short and five long blocks. A makes 45 plus 15 for 60. B makes 40 plus 10 for 50. With matched shots A leads by ten.' })
      this.state = { scores: shots(5, 5) }
      await show(shots(5, 5), -1.4)
    }
  }
}

export function plain() {
  return `<style>body{font:16px system-ui;color:#1f3045}label{display:block;margin:6px 0}input{vertical-align:middle}div{display:flex;gap:2px;margin:4px 0 12px;position:relative}span{flex:1;text-align:center;padding:6px 0;background:#b9d4e6}span.s{background:#f3c06b}div:after{content:"";position:absolute;left:50%;top:-4px;bottom:-4px;border-left:2px solid #1f3045}output{display:block;font-weight:600}</style>
  <label>A’s short blocks <input type=range min=0 max=10 value=2></label><div></div>
  <label>B’s short blocks <input type=range min=0 max=10 value=8></label><div></div>
  <output></output>
  <p>Each block is ten attempts. A makes 9 short and 3 long per block, B makes 8 and 2. Gold blocks are short. Line both mixes up at the halfway tick.</p>
  <script>
  ${shots}
  const inputs = document.querySelectorAll('input'), strips = document.querySelectorAll('div')
  function draw() {
    const s = shots(+inputs[0].value, +inputs[1].value)
    ;[s.A, s.B].forEach((r, k) => strips[k].innerHTML = Array.from({length:10}, (_, i) => i < r.short ? '<span class=s>'+r.near+'</span>' : '<span>'+r.far+'</span>').join(''))
    const lead = s.A.made - s.B.made
    document.querySelector('output').textContent = 'A ' + s.A.made + ' · B ' + s.B.made + ' · ' + (lead > 0 ? 'A leads by ' + lead : lead < 0 ? 'B leads by ' + -lead : 'Tie')
  }
  inputs.forEach(i => i.oninput = draw)
  draw()
  </script>`
}

export const review = {
  claim: 'A shoots better from both distances, yet two short blocks against eight give B a 68 to 42 win. Matched five-and-five practices give A 60 to 50.',
  lantern: 'Block strips make the six-basket value of a short block countable. Captions carry the arithmetic that the frozen frames cannot vary.',
  plain: 'Two sliders let the reader find that B needs at least two more short blocks than A to win. Nothing stops them reading a mix change as a causal claim.',
  rayner: 'The lesson reveals one distance at a time, asks for a prediction before the totals, then separates who scored more today from who has the higher rate at a given spot.',
  lesson: 'Check that the reader attributes the reversal to unequal weights, not to a change in either player’s rates.',
}
